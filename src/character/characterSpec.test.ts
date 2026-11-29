import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  BODY_BUILDS,
  BodyBuildId,
  POSES,
  PoseId,
  OPERATIVE_PROFILES,
  computeFootGroundError,
  computeGroundedPelvisY,
  evaluatePoseAtTime,
  evaluateRunPose,
  getAdjustedPoseForBuild,
} from './characterSpec';
import {
  CAMERA_PRESETS,
  LIGHTING_PRESETS,
  PART_CATALOG,
  computeExplodeOffset,
} from '../showroom/characterStudioSpec';
import {
  ArmIKResult,
  GearCollider,
  computeWeaponPosFromStock,
  solveArmWithColliderAvoidance,
  solveTwoBoneIKWorld,
} from './armIk';
import { CharacterMaterialLibrary } from './materials';
import { buildPhoenixOperative } from './phoenixOperative';
import { buildSasOperative } from './sasOperative';
import { createEmptyRigIKFrameState, solveRigWeaponAndArmIK } from './rigIkSolver';

function createTestMaterials(): CharacterMaterialLibrary {
  const std = new THREE.MeshStandardMaterial();
  const phys = new THREE.MeshPhysicalMaterial();
  return new Proxy(
    {
      gasMaskLens: phys,
      dispose: () => {
        std.dispose();
        phys.dispose();
      },
    } as unknown as CharacterMaterialLibrary,
    {
      get(target, prop) {
        const map = target as unknown as Record<string | symbol, unknown>;
        if (prop in target) return map[prop];
        return std;
      },
    }
  );
}

test('upright A-Pose keeps both boots grounded near y=0', () => {
  const apose = POSES.apose;
  const leftErr = Math.abs(
    computeFootGroundError(apose.pelvisY, apose.leftHip.x, apose.leftKnee.x)
  );
  const rightErr = Math.abs(
    computeFootGroundError(apose.pelvisY, apose.rightHip.x, apose.rightKnee.x)
  );
  assert.ok(leftErr < 0.005, `Left foot error too high: ${leftErr}`);
  assert.ok(rightErr < 0.005, `Right foot error too high: ${rightErr}`);
  assert.equal(apose.weaponVisible, false);
});

test('crouch and idle poses lower pelvis proportionally without sinking below y=0', () => {
  const aposeY = POSES.apose.pelvisY;
  const idleY = POSES.idle.pelvisY;
  const crouchY = POSES.crouch.pelvisY;

  assert.ok(idleY < aposeY, 'Idle combat stance pelvis should be lower than upright A-pose');
  assert.ok(crouchY < idleY, 'Crouch pelvis should be lower than standing idle pose');
  assert.ok(crouchY > 0.45 && crouchY < 0.85, `Unexpected crouch pelvis height: ${crouchY}`);

  const crouchLowestFootErr = Math.min(
    Math.abs(computeFootGroundError(crouchY, POSES.crouch.leftHip.x, POSES.crouch.leftKnee.x)),
    Math.abs(computeFootGroundError(crouchY, POSES.crouch.rightHip.x, POSES.crouch.rightKnee.x))
  );
  assert.ok(crouchLowestFootErr < 0.002, `Lowest crouched foot must sit on ground, got ${crouchLowestFootErr}`);
});

test('computeGroundedPelvisY adjusts symmetrically for bent legs', () => {
  const y = computeGroundedPelvisY(-0.5, 1.0, -0.5, 1.0);
  const err = computeFootGroundError(y, -0.5, 1.0);
  assert.ok(Math.abs(err) < 0.001);
});

test('explode offsets scale linearly and clamp within [0, 1]', () => {
  assert.deepEqual(computeExplodeOffset('gas_mask', 0), [0, 0, 0]);
  const half = computeExplodeOffset('gas_mask', 0.5);
  const full = computeExplodeOffset('gas_mask', 1.0);
  assert.ok(Math.abs(half[2] * 2 - full[2]) < 0.001);
  assert.deepEqual(computeExplodeOffset('gas_mask', 2.0), full);
  assert.deepEqual(computeExplodeOffset('nonexistent_part', 1.0), [0, 0, 0]);
});

test('heavy body build widens shoulders/hips and advances armed weapon clearance without altering pelvis height', () => {
  assert.ok(BODY_BUILDS.heavy.shoulderX > BODY_BUILDS.standard.shoulderX);
  assert.ok(BODY_BUILDS.heavy.hipX > BODY_BUILDS.standard.hipX);
  assert.ok(BODY_BUILDS.heavy.weaponForwardOffsetZ > 0);

  const aposeHeavy = getAdjustedPoseForBuild(POSES.apose, 'heavy');
  assert.equal(aposeHeavy, POSES.apose);

  const idleStandard = getAdjustedPoseForBuild(POSES.idle, 'standard');
  const idleHeavy = getAdjustedPoseForBuild(POSES.idle, 'heavy');
  assert.equal(idleStandard, POSES.idle);
  assert.equal(idleHeavy.pelvisY, POSES.idle.pelvisY);
  assert.ok(idleHeavy.weaponPos[2] > POSES.idle.weaponPos[2]);

  const crouchHeavy = getAdjustedPoseForBuild(POSES.crouch, 'heavy');
  assert.equal(crouchHeavy.pelvisY, POSES.crouch.pelvisY);
  assert.ok(crouchHeavy.weaponPos[2] > POSES.crouch.weaponPos[2]);
});

test('evaluateRunPose produces symmetric grounded running gait with forward weapon clearance', () => {
  const pose0 = evaluateRunPose(0, 'standard');
  const poseHalf = evaluateRunPose(Math.PI, 'standard');
  assert.equal(pose0.id, 'run');
  assert.equal(pose0.weaponVisible, true);

  assert.ok(Math.abs(pose0.leftHip.x - poseHalf.rightHip.x) < 1e-6);
  assert.ok(Math.abs(pose0.leftKnee.x - poseHalf.rightKnee.x) < 1e-6);
  assert.ok(Math.abs(pose0.leftAnkle.x - poseHalf.rightAnkle.x) < 1e-6);

  for (let i = 0; i < 16; i++) {
    const theta = (i / 16) * Math.PI * 2;
    const p = evaluateRunPose(theta, 'heavy');
    const leftErr = computeFootGroundError(p.pelvisY, p.leftHip.x, p.leftKnee.x);
    const rightErr = computeFootGroundError(p.pelvisY, p.rightHip.x, p.rightKnee.x);
    const lowestErr = Math.min(leftErr, rightErr);
    assert.ok(lowestErr >= -0.002 && lowestErr <= 0.035, `Unexpected run ground clearance ${lowestErr} at phase ${theta}`);
    assert.ok(p.leftKnee.x >= 0.18 && p.rightKnee.x >= 0.18, `Knee hyperextension risk at phase ${theta}`);
    assert.ok(p.weaponPos[2] > evaluateRunPose(theta, 'standard').weaponPos[2]);
  }
});

test('solveTwoBoneIKWorld preserves exact bone lengths and reaches target', () => {
  const L1 = 0.285;
  const L2 = 0.255;
  const S = new THREE.Vector3(0.2, 1.4, 0);
  const T = new THREE.Vector3(0.05, 1.25, 0.35);
  const P = new THREE.Vector3(0.25, 1.0, 0.2);
  const E = new THREE.Vector3();
  const W = new THREE.Vector3();

  const clamped = solveTwoBoneIKWorld(S, T, P, L1, L2, E, W);
  assert.equal(clamped, false);
  assert.ok(Math.abs(E.distanceTo(S) - L1) < 1e-5, `Upper arm length drift: ${E.distanceTo(S)}`);
  assert.ok(Math.abs(W.distanceTo(E) - L2) < 1e-5, `Forearm length drift: ${W.distanceTo(E)}`);
  assert.ok(W.distanceTo(T) < 1e-5, `Wrist missed target by ${W.distanceTo(T)}`);
});

test('solveArmWithColliderAvoidance deflects forearm out of vest collider', () => {
  const parent = new THREE.Group();
  parent.updateMatrixWorld(true);
  const colliders: GearCollider[] = [
    {
      id: 'test_chest',
      parent,
      localA: new THREE.Vector3(-0.08, 1.30, 0.12),
      localB: new THREE.Vector3(0.08, 1.30, 0.12),
      radius: 0.08,
      kind: 'vest',
    },
  ];

  const S = new THREE.Vector3(-0.20, 1.42, 0.0);
  const T = new THREE.Vector3(0.02, 1.26, 0.28);
  // Pole intentionally pointed inward toward chest to verify deflection pushes elbow outward
  const P = new THREE.Vector3(0.05, 1.28, 0.12);
  const res: ArmIKResult = {
    shoulderPos: new THREE.Vector3(),
    elbowPos: new THREE.Vector3(),
    wristPos: new THREE.Vector3(),
    polePos: new THREE.Vector3(),
    collidingIds: [],
    clamped: false,
  };

  solveArmWithColliderAvoidance(S, T, P, 0.285, 0.255, colliders, 0.045, res);
  assert.equal(res.collidingIds.length, 0, `Expected arm to clear collider, still hit: ${res.collidingIds}`);
  assert.ok(res.elbowPos.x < -0.15, `Expected right elbow deflected outward (-X), got x=${res.elbowPos.x}`);
});

test('computeWeaponPosFromStock aligns stock world position directly to shoulderAnchor target', () => {
  const shoulderWorld = new THREE.Vector3(-0.188, 1.38, 0.154);
  const aimQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.035, 0.44, 0.0));
  const stockLocal = new THREE.Vector3(0, -0.0155, -0.285);
  const weaponPos = new THREE.Vector3();

  computeWeaponPosFromStock(shoulderWorld, aimQuat, stockLocal, weaponPos);
  const reconstructedStock = stockLocal.clone().applyQuaternion(aimQuat).add(weaponPos);
  assert.ok(reconstructedStock.distanceTo(shoulderWorld) < 1e-5);
});

test('all armed poses across SAS/Phoenix and Standard/Heavy solve IK without clamping or gear clipping', () => {
  const mats = createTestMaterials();
  const state = createEmptyRigIKFrameState();
  const armedPoses: Array<{ id: PoseId; times: number[] }> = [
    { id: 'idle', times: [0, 0.6] },
    { id: 'walk', times: [0, 0.25, 0.5, 0.75] },
    { id: 'run', times: [0, 0.07, 0.14, 0.21, 0.28, 0.35, 0.42, 0.49] },
    { id: 'crouch', times: [0] },
    { id: 'aim', times: [0] },
    { id: 'reload', times: [0, 0.25, 0.45, 0.65, 0.95, 1.35, 1.55, 1.95, 2.28, 2.58, 2.75, 2.90] },
  ];
  const builds: BodyBuildId[] = ['standard', 'heavy'];

  for (const opId of ['sas', 'phoenix'] as const) {
    for (const buildId of builds) {
      const rig =
        opId === 'sas' ? buildSasOperative(mats, buildId) : buildPhoenixOperative(mats, buildId);
      assert.ok(rig.weaponAnchors, `${opId} ${buildId} missing weaponAnchors`);
      assert.ok(rig.colliders.length >= 6, `${opId} ${buildId} missing gear colliders`);

      for (const spec of armedPoses) {
        for (const t of spec.times) {
          const { pose, rigIk } = evaluatePoseAtTime(spec.id, t, buildId);
          rig.applyPoseImmediate(pose);
          solveRigWeaponAndArmIK(rig, rigIk, state);

          assert.equal(
            state.ikR.clamped,
            false,
            `${opId}/${buildId} ${spec.id}@${t}s right arm clamped (unreachable gripR)`
          );
          assert.equal(
            state.ikL.clamped,
            false,
            `${opId}/${buildId} ${spec.id}@${t}s left arm clamped (unreachable gripL)`
          );
          assert.deepEqual(
            state.ikR.collidingIds,
            [],
            `${opId}/${buildId} ${spec.id}@${t}s right arm collides with ${state.ikR.collidingIds.join(',')}`
          );
          assert.deepEqual(
            state.ikL.collidingIds,
            [],
            `${opId}/${buildId} ${spec.id}@${t}s left arm collides with ${state.ikL.collidingIds.join(',')}`
          );
          assert.deepEqual(
            state.weaponReport.collidingIds,
            [],
            `${opId}/${buildId} ${spec.id}@${t}s weapon intersects ${state.weaponReport.collidingIds.join(',')}`
          );
          assert.ok(
            state.stockWorld.distanceTo(state.shoulderTargetWorld) < 1e-4,
            `${opId}/${buildId} ${spec.id}@${t}s stock misaligned from shoulderAnchor`
          );

          if (spec.id === 'reload' && rigIk.reloadMagDetached && rig.weaponAnchors?.magGrip) {
            const gun = rig.weaponAnchor.children[0];
            const magGroup = gun?.userData?.magGroup as THREE.Object3D | undefined;
            const bodyRootScale = gun?.children[0]?.scale.x || 1;
            assert.ok(magGroup, 'Missing magGroup for reload check');
            const magGripLocalBody = rig.weaponAnchors.magGrip.position
              .clone()
              .divideScalar(bodyRootScale);
            const magWorldPt = magGripLocalBody.applyMatrix4(magGroup.matrixWorld);
            const drift = magWorldPt.distanceTo(state.leftPalmWorld);
            assert.ok(
              drift < 0.002,
              `${opId}/${buildId} reload@${t}s detached magazine drifted ${drift.toFixed(4)}m from left palm`
            );
          }
        }
      }
    }
  }
  mats.dispose();
});

test('all camera presets, lighting presets, profiles, and catalog entries are valid', () => {
  assert.ok(OPERATIVE_PROFILES.sas.partCount >= 30);
  assert.ok(OPERATIVE_PROFILES.phoenix.partCount >= 30);
  for (const preset of Object.values(CAMERA_PRESETS)) {
    assert.equal(preset.position.length, 3);
    assert.equal(preset.target.length, 3);
  }
  for (const light of Object.values(LIGHTING_PRESETS)) {
    assert.ok(light.keyIntensity > 0);
    assert.ok(light.hemiIntensity > 0);
  }
  assert.ok(Object.keys(PART_CATALOG).length >= 12);
});
