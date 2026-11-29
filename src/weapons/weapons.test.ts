import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildPhoenixOperative } from '../character/phoenixOperative';
import { buildSasOperative } from '../character/sasOperative';
import { CharacterMaterialLibrary } from '../character/materials';
import { evaluatePoseAtTime } from '../character/characterSpec';
import { createEmptyRigIKFrameState, solveRigWeaponAndArmIK } from '../character/rigIkSolver';
import { WeaponAssetPool } from './weaponFactory';
import { ALL_WEAPON_IDS, WEAPON_SPECS } from './weaponSpec';

function createTestCharMaterials(): CharacterMaterialLibrary {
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

test('all 20 Armory weapons build cleanly and scale accurately to real meters along +Z', () => {
  const pool = new WeaponAssetPool(1);

  for (const id of ALL_WEAPON_IDS) {
    const equipped = pool.createEquippedWeapon(id, 'standard');
    const spec = WEAPON_SPECS[id];
    equipped.root.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(equipped.root);
    const size = new THREE.Vector3();
    box.getSize(size);

    assert.ok(
      Number.isFinite(size.x) && Number.isFinite(size.y) && Number.isFinite(size.z),
      `Weapon ${id} must produce finite bounding box`,
    );

    const expectedLengthM = spec.lengthMm / 1000;
    assert.ok(
      Math.abs(size.z - expectedLengthM) < 0.03,
      `Weapon ${id} Z length=${size.z.toFixed(3)}m expected ~${expectedLengthM.toFixed(3)}m`,
    );

    // Verify all IK anchors exist and are finite
    const anchors = equipped.anchors;
    for (const [key, obj] of Object.entries(anchors)) {
      assert.ok(obj, `Weapon ${id} missing anchor ${key}`);
      const wp = new THREE.Vector3();
      obj.getWorldPosition(wp);
      assert.ok(
        Number.isFinite(wp.x) && Number.isFinite(wp.y) && Number.isFinite(wp.z),
        `Weapon ${id} anchor ${key} has non-finite coords`,
      );
    }

    // Muzzle sits ahead of stock along +Z
    assert.ok(
      anchors.muzzle.position.z > anchors.stock.position.z,
      `Weapon ${id} muzzle (${anchors.muzzle.position.z}) must sit ahead of stock (${anchors.stock.position.z})`,
    );

    // Firing pulse runs without throwing and resets muzzle flash (p < 0.18 at dt=0.01)
    equipped.triggerFire();
    equipped.update(0.01);
    assert.equal(equipped.built.muzzleFlash.visible, true);
    equipped.update(0.6);
    assert.equal(equipped.built.muzzleFlash.visible, false);

    pool.disposeWeaponGeometries(equipped.root);
  }

  pool.dispose();
});

test('all key Armory weapons solve OperativeRig aim arm IK without clamping', () => {
  const charMats = createTestCharMaterials();
  const pool = new WeaponAssetPool(1);

  const sampleTeams: Array<{ name: string; build: () => ReturnType<typeof buildSasOperative> }> = [
    { name: 'sas', build: () => buildSasOperative(charMats, 'standard') },
    { name: 'phoenix', build: () => buildPhoenixOperative(charMats, 'standard') },
  ];

  for (const team of sampleTeams) {
    const rig = team.build();
    const ikState = createEmptyRigIKFrameState();
    const { pose, rigIk } = evaluatePoseAtTime('aim', 0, 'standard');

    for (const weaponId of ALL_WEAPON_IDS) {
      while (rig.weaponAnchor.children.length > 0) {
        rig.weaponAnchor.remove(rig.weaponAnchor.children[0]);
      }

      const equipped = pool.createEquippedWeapon(weaponId, 'standard');
      rig.weaponAnchor.add(equipped.root);
      rig.weaponAnchors = equipped.anchors;

      rig.applyPoseImmediate(pose);
      rig.root.updateMatrixWorld(true);
      solveRigWeaponAndArmIK(rig, rigIk, ikState);

      assert.equal(ikState.ikActive, true, `${team.name} + ${weaponId} IK should be active`);
      assert.equal(
        ikState.ikR.clamped,
        false,
        `${team.name} + ${weaponId} right arm clamped in aim pose`,
      );
      assert.equal(
        ikState.ikL.clamped,
        false,
        `${team.name} + ${weaponId} left arm clamped in aim pose`,
      );

      pool.disposeWeaponGeometries(equipped.root);
    }
  }

  pool.dispose();
  charMats.dispose();
});
