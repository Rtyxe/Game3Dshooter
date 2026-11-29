import * as THREE from 'three';
import { OperativeRig } from './anatomy';
import {
  ArmIKResult,
  HAND_PALM_GRIP_LOCAL,
  WeaponCollisionReport,
  applyArmIKToJoints,
  checkWeaponBodyIntersections,
  computeWeaponPosFromStock,
  computeWristTargetFromGrip,
  poseHandGrip,
  solveArmWithColliderAvoidance,
} from './armIk';
import { BODY_BUILDS, WeaponRigPoseParams } from './characterSpec';

const L1 = 0.285;
const L2 = 0.255;

// Chest-local orientation for left hand drawing/stowing upright magazine at front-left chest pouch
const POUCH_WRIST_LOCAL_QUAT = (() => {
  const zAx = new THREE.Vector3(-0.08, 0.98, 0.16).normalize();
  const xAx = new THREE.Vector3(0.86, 0.02, 0.51).normalize();
  const yAx = new THREE.Vector3().crossVectors(zAx, xAx).normalize();
  xAx.crossVectors(yAx, zAx).normalize();
  const mat = new THREE.Matrix4().makeBasis(xAx, yAx, zAx);
  return new THREE.Quaternion().setFromRotationMatrix(mat);
})();

// Pre-allocated scratch math helpers
const _chestWorldPos = new THREE.Vector3();
const _chestWorldQuat = new THREE.Quaternion();
const _chestMatWorld = new THREE.Matrix4();
const _rootWorldQuatInv = new THREE.Quaternion();
const _rootMatWorldInv = new THREE.Matrix4();
const _aimQuat = new THREE.Quaternion();
const _aimEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const _weaponWorldQuat = new THREE.Quaternion();
const _weaponWorldQuatInv = new THREE.Quaternion();
const _weaponWorldPos = new THREE.Vector3();
const _shoulderAnchorWorld = new THREE.Vector3();
const _stockOffsetWorld = new THREE.Vector3();
const _shoulderTargetWorld = new THREE.Vector3();
const _gripRWorld = new THREE.Vector3();
const _gripLWorld = new THREE.Vector3();
const _magGripWorld = new THREE.Vector3();
const _magApproachWorld = new THREE.Vector3();
const _magDropWorld = new THREE.Vector3();
const _pouchWorld = new THREE.Vector3();
const _magArcWorld = new THREE.Vector3();
const _boltTapWorld = new THREE.Vector3();
const _stockWorld = new THREE.Vector3();
const _muzzleWorld = new THREE.Vector3();
const _magBottomWorld = new THREE.Vector3();
const _wristTargetR = new THREE.Vector3();
const _wristTargetL = new THREE.Vector3();
const _shoulderPosR = new THREE.Vector3();
const _shoulderPosL = new THREE.Vector3();
const _poleWorldR = new THREE.Vector3();
const _poleWorldL = new THREE.Vector3();
const _desiredWristQuatR = new THREE.Quaternion();
const _desiredWristQuatL = new THREE.Quaternion();
const _magWristQuatL = new THREE.Quaternion();
const _pouchWristQuatL = new THREE.Quaternion();
const _boltWristQuatL = new THREE.Quaternion();
const _magGripQuatInv = new THREE.Quaternion();
const _magWorldQuat = new THREE.Quaternion();
const _palmOffsetLocal = new THREE.Vector3();
const _palmOffsetWorld = new THREE.Vector3();
const _actualPalmWorld = new THREE.Vector3();
const _palmLocalGun = new THREE.Vector3();
const _rotatedMagAnchorGun = new THREE.Vector3();

export interface RigIKFrameState {
  ikActive: boolean;
  ikR: ArmIKResult;
  ikL: ArmIKResult;
  weaponReport: WeaponCollisionReport;
  gripRWorld: THREE.Vector3;
  gripLWorld: THREE.Vector3;
  stockWorld: THREE.Vector3;
  muzzleWorld: THREE.Vector3;
  shoulderTargetWorld: THREE.Vector3;
  magAnchorWorld: THREE.Vector3;
  leftPalmWorld: THREE.Vector3;
}

export function createEmptyRigIKFrameState(): RigIKFrameState {
  const mkIk = (): ArmIKResult => ({
    shoulderPos: new THREE.Vector3(),
    elbowPos: new THREE.Vector3(),
    wristPos: new THREE.Vector3(),
    polePos: new THREE.Vector3(),
    collidingIds: [],
    clamped: false,
  });
  return {
    ikActive: false,
    ikR: mkIk(),
    ikL: mkIk(),
    weaponReport: { collidingIds: [], contactPoints: [] },
    gripRWorld: new THREE.Vector3(),
    gripLWorld: new THREE.Vector3(),
    stockWorld: new THREE.Vector3(),
    muzzleWorld: new THREE.Vector3(),
    shoulderTargetWorld: new THREE.Vector3(),
    magAnchorWorld: new THREE.Vector3(),
    leftPalmWorld: new THREE.Vector3(),
  };
}

/**
 * Post-animation weapon stock-to-shoulder placement + Two-Bone Arm IK + gear collision avoidance.
 * Runs at the end of each frame after skeletal pose / interpolation so IK is never overwritten.
 */
export function solveRigWeaponAndArmIK(
  rig: OperativeRig,
  rigIk: WeaponRigPoseParams,
  outState: RigIKFrameState,
  aimQuatOverride?: THREE.Quaternion
): void {
  const shoulderX = rig.isHeavy ? BODY_BUILDS.heavy.shoulderX : BODY_BUILDS.standard.shoulderX;
  const gun = rig.weaponAnchor.children[0];
  const magGroup = gun?.userData?.magGroup as THREE.Object3D | undefined;
  const bodyRootScale = gun?.children[0]?.scale.x || 1;

  if (!rigIk.ikEnabled || !rig.weaponAnchors) {
    rig.leftShoulder.position.set(shoulderX, 0.195, -0.008);
    if (magGroup) {
      magGroup.position.set(0, 0, 0);
      magGroup.quaternion.identity();
    }
    poseHandGrip(rig.rightWrist, 'relaxed');
    poseHandGrip(rig.leftWrist, 'relaxed');
    rig.weaponAnchor.visible = false;
    rig.root.updateMatrixWorld(true);
    outState.ikActive = false;
    outState.ikR.collidingIds.length = 0;
    outState.ikL.collidingIds.length = 0;
    outState.weaponReport.collidingIds.length = 0;
    outState.weaponReport.contactPoints.length = 0;
    return;
  }

  rig.weaponAnchor.visible = true;
  rig.leftShoulder.position.set(
    shoulderX - rigIk.leftShoulderInwardX,
    0.195,
    -0.008 + rigIk.leftShoulderProtractionZ
  );
  if (magGroup && !rigIk.reloadMagDetached) {
    magGroup.position.set(0, 0, 0);
    magGroup.quaternion.identity();
  }

  // Ensure torso, chest, shoulderAnchor, colliders, and shoulder pivots reflect latest animation
  rig.root.updateMatrixWorld(true);

  rig.root.getWorldQuaternion(_rootWorldQuatInv).invert();
  _rootMatWorldInv.copy(rig.root.matrixWorld).invert();

  _chestMatWorld.copy(rig.chest.matrixWorld);
  rig.chest.getWorldPosition(_chestWorldPos);
  rig.chest.getWorldQuaternion(_chestWorldQuat);

  // 1. Place weapon from stock -> shoulderAnchor (plus calibrated pose offset)
  rig.shoulderAnchor.getWorldPosition(_shoulderAnchorWorld);
  _stockOffsetWorld
    .set(rigIk.stockOffset[0], rigIk.stockOffset[1], rigIk.stockOffset[2])
    .applyQuaternion(_chestWorldQuat);
  _shoulderTargetWorld.copy(_shoulderAnchorWorld).add(_stockOffsetWorld);
  outState.shoulderTargetWorld.copy(_shoulderTargetWorld);

  if (aimQuatOverride) {
    _aimQuat.copy(aimQuatOverride);
  } else {
    _aimEuler.set(rigIk.aimEuler[0], rigIk.aimEuler[1], rigIk.aimEuler[2], 'XYZ');
    _aimQuat.setFromEuler(_aimEuler);
  }
  _weaponWorldQuat.copy(_chestWorldQuat).multiply(_aimQuat);
  _weaponWorldQuatInv.copy(_weaponWorldQuat).invert();

  const anchors = rig.weaponAnchors;
  computeWeaponPosFromStock(
    _shoulderTargetWorld,
    _weaponWorldQuat,
    anchors.stock.position,
    _weaponWorldPos
  );

  // Store on weaponAnchor in rig.root local space
  rig.weaponAnchor.position.copy(_weaponWorldPos).applyMatrix4(_rootMatWorldInv);
  rig.weaponAnchor.quaternion.copy(_rootWorldQuatInv).multiply(_weaponWorldQuat);
  rig.weaponAnchor.updateMatrixWorld(true);

  // Nominal anchor world positions
  _gripRWorld.copy(anchors.gripR.position).applyQuaternion(_weaponWorldQuat).add(_weaponWorldPos);
  _gripLWorld.copy(anchors.gripL.position).applyQuaternion(_weaponWorldQuat).add(_weaponWorldPos);
  _stockWorld.copy(anchors.stock.position).applyQuaternion(_weaponWorldQuat).add(_weaponWorldPos);
  _muzzleWorld.copy(anchors.muzzle.position).applyQuaternion(_weaponWorldQuat).add(_weaponWorldPos);
  const magAnchorObj = anchors.magGrip ?? anchors.gripL;
  _magGripWorld
    .copy(magAnchorObj.position)
    .applyQuaternion(_weaponWorldQuat)
    .add(_weaponWorldPos);

  outState.gripRWorld.copy(_gripRWorld);
  outState.gripLWorld.copy(_gripLWorld);
  outState.stockWorld.copy(_stockWorld);
  outState.muzzleWorld.copy(_muzzleWorld);

  // 2. Desired hand grip world orientations & wrist targets
  _desiredWristQuatR.copy(_weaponWorldQuat).multiply(anchors.gripR.quaternion);
  computeWristTargetFromGrip('right', _gripRWorld, _desiredWristQuatR, rig.isHeavy, _wristTargetR);

  _desiredWristQuatL.copy(_weaponWorldQuat).multiply(anchors.gripL.quaternion);

  if (rigIk.reloadLeftBlend > 0.001 || rigIk.reloadBoltBlend > 0.001) {
    // Magazine extraction / insertion target below magwell along weapon's down axis
    _magDropWorld.set(0, rigIk.reloadMagDropY, 0).applyQuaternion(_weaponWorldQuat);
    _magApproachWorld.copy(_magGripWorld).add(_magDropWorld);

    // Front-left magazine pouch mouth right over the vest's chest mag pouches
    _pouchWorld
      .set(
        rig.isHeavy ? 0.148 : 0.126,
        (rig.isHeavy ? 0.046 : 0.012) - 0.028 * rigIk.reloadPouchDip,
        rig.isHeavy ? 0.268 : 0.214
      )
      .applyMatrix4(_chestMatWorld);

    _magApproachWorld.lerp(_pouchWorld, rigIk.reloadPouchBlend);
    // Natural outward sweep arc so hand & magazine clear chest pouches cleanly during transfer
    if (rigIk.reloadPouchBlend > 0.001 && rigIk.reloadPouchBlend < 0.999) {
      const sweep = Math.sin(Math.PI * rigIk.reloadPouchBlend);
      _magArcWorld.set(0.058 * sweep, 0.012 * sweep, 0.042 * sweep).applyQuaternion(_chestWorldQuat);
      _magApproachWorld.add(_magArcWorld);
    }

    _magWristQuatL.copy(_weaponWorldQuat).multiply(magAnchorObj.quaternion);
    _pouchWristQuatL.copy(_chestWorldQuat).multiply(POUCH_WRIST_LOCAL_QUAT);
    _magWristQuatL.slerp(_pouchWristQuatL, rigIk.reloadPouchBlend);

    // Blend between handguard gripL and magazine target with downward clearance under handguard
    _gripLWorld.lerp(_magApproachWorld, rigIk.reloadLeftBlend);
    if (
      rigIk.reloadLeftBlend > 0.001 &&
      rigIk.reloadLeftBlend < 0.999 &&
      !rigIk.reloadMagDetached &&
      rigIk.reloadBoltBlend < 0.01
    ) {
      const reachArc = Math.sin(Math.PI * rigIk.reloadLeftBlend);
      _magArcWorld.set(0.052 * reachArc, -0.062 * reachArc, 0).applyQuaternion(_chestWorldQuat);
      _gripLWorld.add(_magArcWorld);
    }
    _desiredWristQuatL.slerp(_magWristQuatL, rigIk.reloadLeftBlend);

    // Optional bolt-catch / charging-handle action after fresh mag locks in
    if (rigIk.reloadBoltBlend > 0.001 && anchors.boltTap) {
      _boltTapWorld
        .copy(anchors.boltTap.position)
        .applyQuaternion(_weaponWorldQuat)
        .add(_weaponWorldPos);
      _boltWristQuatL.copy(_weaponWorldQuat).multiply(anchors.boltTap.quaternion);
      _gripLWorld.lerp(_boltTapWorld, rigIk.reloadBoltBlend);
      if (rigIk.reloadBoltBlend < 0.999) {
        const boltArc = Math.sin(Math.PI * rigIk.reloadBoltBlend);
        _magArcWorld.set(0.062 * boltArc, 0.028 * boltArc, 0).applyQuaternion(_weaponWorldQuat);
        _gripLWorld.add(_magArcWorld);
      }
      _desiredWristQuatL.slerp(_boltWristQuatL, rigIk.reloadBoltBlend);
    }

    outState.gripLWorld.copy(_gripLWorld);
  }

  const magGripWeight = THREE.MathUtils.clamp(rigIk.reloadLeftBlend * 1.4, 0, 1) * (1 - rigIk.reloadBoltBlend);
  _palmOffsetLocal.copy(HAND_PALM_GRIP_LOCAL.left).lerp(HAND_PALM_GRIP_LOCAL.leftMag, magGripWeight);
  computeWristTargetFromGrip(
    'left',
    _gripLWorld,
    _desiredWristQuatL,
    rig.isHeavy,
    _wristTargetL,
    _palmOffsetLocal
  );

  // 3. Solve Two-Bone Arm IK with gear collider avoidance
  rig.rightShoulder.getWorldPosition(_shoulderPosR);
  rig.leftShoulder.getWorldPosition(_shoulderPosL);

  _poleWorldR.set(rigIk.poleR[0], rigIk.poleR[1], rigIk.poleR[2]).applyMatrix4(_chestMatWorld);
  _poleWorldL.set(rigIk.poleL[0], rigIk.poleL[1], rigIk.poleL[2]).applyMatrix4(_chestMatWorld);

  const armRadius = rig.isHeavy ? 0.052 : 0.044;
  solveArmWithColliderAvoidance(
    _shoulderPosR,
    _wristTargetR,
    _poleWorldR,
    L1,
    L2,
    rig.colliders,
    armRadius,
    outState.ikR
  );
  solveArmWithColliderAvoidance(
    _shoulderPosL,
    _wristTargetL,
    _poleWorldL,
    L1,
    L2,
    rig.colliders,
    armRadius,
    outState.ikL
  );

  // 4. Apply solved bone orientations & finger grip curl at end of frame
  applyArmIKToJoints(
    rig.rightShoulder,
    rig.rightElbow,
    rig.rightWrist,
    outState.ikR,
    _desiredWristQuatR
  );
  applyArmIKToJoints(
    rig.leftShoulder,
    rig.leftElbow,
    rig.leftWrist,
    outState.ikL,
    _desiredWristQuatL
  );

  const isAimPitch = rigIk.aimEuler[0] < 0.02 && rigIk.reloadPhase < 0;
  poseHandGrip(rig.rightWrist, isAimPitch ? 'aim_trigger' : 'grip_pistol');

  const leftGripMode =
    rigIk.reloadBoltBlend > 0.35
      ? 'bolt_tap'
      : rigIk.reloadLeftBlend > 0.45
        ? 'grip_magazine'
        : 'grip_handguard';
  poseHandGrip(rig.leftWrist, leftGripMode);

  // 5. Lock physical magazine mesh to the left palm whenever detached from the magwell (zero mid-air float)
  _palmOffsetWorld.copy(_palmOffsetLocal);
  if (rig.isHeavy) {
    _palmOffsetWorld.x *= 1.14;
    _palmOffsetWorld.y *= 1.04;
    _palmOffsetWorld.z *= 1.14;
  }
  _palmOffsetWorld.applyQuaternion(_desiredWristQuatL);
  _actualPalmWorld.copy(outState.ikL.wristPos).add(_palmOffsetWorld);
  outState.leftPalmWorld.copy(_actualPalmWorld);

  if (magGroup && rigIk.reloadMagDetached) {
    _magGripQuatInv.copy(magAnchorObj.quaternion).invert();
    _magWorldQuat.copy(_desiredWristQuatL).multiply(_magGripQuatInv);
    magGroup.quaternion.copy(_weaponWorldQuatInv).multiply(_magWorldQuat);

    _palmLocalGun.copy(_actualPalmWorld).sub(_weaponWorldPos).applyQuaternion(_weaponWorldQuatInv);
    _rotatedMagAnchorGun.copy(magAnchorObj.position).applyQuaternion(magGroup.quaternion);
    magGroup.position
      .copy(_palmLocalGun)
      .sub(_rotatedMagAnchorGun)
      .divideScalar(bodyRootScale);
  }

  rig.root.updateMatrixWorld(true);

  if (magGroup) {
    if (rigIk.reloadMagDetached) {
      outState.magAnchorWorld.copy(_actualPalmWorld);
    } else {
      outState.magAnchorWorld.copy(_magGripWorld);
    }
  }

  // 6. Evaluate weapon-vs-torso/vest intersection report for tests & F3 debug highlight
  let magCheckWorld: THREE.Vector3 | null = null;
  if (!rigIk.reloadMagDetached || rigIk.reloadPouchBlend < 0.2) {
    _magBottomWorld
      .set(0, -0.04 * bodyRootScale + rigIk.reloadMagDropY, 0)
      .applyQuaternion(_weaponWorldQuat)
      .add(_magGripWorld);
    magCheckWorld = _magBottomWorld;
  }
  checkWeaponBodyIntersections(
    _stockWorld,
    _muzzleWorld,
    _gripLWorld,
    magCheckWorld,
    rig.colliders,
    outState.weaponReport
  );
  outState.ikActive = true;
}
