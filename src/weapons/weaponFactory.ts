import * as THREE from 'three';
import {
  WeaponAnchors,
  createHandGripQuaternion,
  createMagGripQuaternion,
  createBoltTapQuaternion,
  createAkBoltRackQuaternion,
} from '../character/armIk';
import { BuiltWeapon, buildWeaponModel } from './buildWeapons';
import { WeaponMaterialSet, createWeaponMaterialSet } from './materials';
import { ProceduralTexturePack, createProceduralTextures } from './textures';
import {
  FinishId,
  WEAPON_SPECS,
  WeaponId,
  isBoltSniperId,
  isPistolId,
} from './weaponSpec';

export interface EquippedWeapon {
  id: WeaponId;
  finish: FinishId;
  /** Root in character local meters: +Z forward, +Y up, +X left, receiver centered around origin */
  root: THREE.Group;
  built: BuiltWeapon;
  meterScale: number;
  anchors: WeaponAnchors;
  /** Trigger shot recoil + bolt blowback + muzzle flash animation */
  triggerFire: () => void;
  /** Advance firing animation (returns true while animating) */
  update: (dt: number) => boolean;
}

interface AnchorOffsetsRaw {
  gripR: [number, number, number];
  gripL: [number, number, number];
  stock: [number, number, number];
  magGrip: [number, number, number];
  magTiltX: number;
  boltTap: [number, number, number];
  akBoltStyle?: boolean;
  gripCant?: number;
}

/**
 * Calibrated raw (pre-scale, +X forward, +Y up, -Z left) grip/stock/mag coordinates
 * matching the procedural weapon builders in src/weapons/.
 */
const RAW_ANCHOR_TABLE: Record<WeaponId, AnchorOffsetsRaw> = {
  // AK Series
  ak47: {
    gripR: [-0.96, -0.62, 0],
    gripL: [2.15, -0.14, 0],
    stock: [-3.64, -0.34, 0],
    magGrip: [0.48, -1.06, 0],
    magTiltX: 0.34,
    boltTap: [0.55, 0.24, 0.22],
    akBoltStyle: true,
  },
  ak12: {
    gripR: [-1.00, -0.62, 0],
    gripL: [1.55, -0.14, 0],
    stock: [-3.84, -0.22, 0],
    magGrip: [0.40, -1.04, 0],
    magTiltX: 0.28,
    boltTap: [0.55, 0.24, 0.22],
    akBoltStyle: true,
  },
  ak15: {
    gripR: [-1.00, -0.62, 0],
    gripL: [1.55, -0.16, 0],
    stock: [-3.84, -0.22, 0],
    magGrip: [0.42, -1.06, 0],
    magTiltX: 0.32,
    boltTap: [0.55, 0.24, 0.22],
    akBoltStyle: true,
  },
  ak200: {
    gripR: [-1.00, -0.62, 0],
    gripL: [1.55, -0.14, 0],
    stock: [-3.84, -0.22, 0],
    magGrip: [0.40, -1.04, 0],
    magTiltX: 0.28,
    boltTap: [0.55, 0.24, 0.22],
    akBoltStyle: true,
  },
  akr: {
    gripR: [-0.96, -0.62, 0],
    gripL: [1.65, -0.12, 0],
    stock: [-3.32, -0.24, 0],
    magGrip: [0.44, -1.02, 0],
    magTiltX: 0.30,
    boltTap: [0.55, 0.24, 0.22],
    akBoltStyle: true,
  },

  // US Rifle Series
  m1garand: {
    gripR: [-1.25, -0.34, 0],
    gripL: [0.65, -0.22, 0],
    stock: [-4.28, -0.44, 0],
    magGrip: [0.22, -0.26, 0],
    magTiltX: 0.05,
    boltTap: [1.05, 0.14, 0.18],
    gripCant: 0.28,
  },
  m14: {
    gripR: [-1.25, -0.34, 0],
    gripL: [0.65, -0.22, 0],
    stock: [-4.28, -0.44, 0],
    magGrip: [0.25, -0.82, 0],
    magTiltX: 0.08,
    boltTap: [1.05, 0.14, 0.18],
    gripCant: 0.28,
  },
  m16: {
    gripR: [-0.94, -0.64, 0],
    gripL: [1.10, -0.10, 0],
    stock: [-3.86, -0.24, 0],
    magGrip: [0.70, -0.96, 0],
    magTiltX: 0.12,
    boltTap: [-0.30, 0.06, -0.24],
  },
  m16a1: {
    gripR: [-0.94, -0.64, 0],
    gripL: [1.10, -0.10, 0],
    stock: [-3.86, -0.24, 0],
    magGrip: [0.70, -0.78, 0],
    magTiltX: 0.06,
    boltTap: [-0.30, 0.06, -0.24],
  },
  m4: {
    gripR: [-0.94, -0.64, 0],
    gripL: [1.55, -0.18, 0],
    stock: [-3.62, -0.20, 0],
    magGrip: [0.70, -0.96, 0],
    magTiltX: 0.14,
    boltTap: [-0.30, 0.06, -0.24],
  },

  // Sniper Series
  m82a1: {
    gripR: [-1.58, -0.66, 0],
    gripL: [0.40, -0.22, 0],
    stock: [-4.25, -0.18, 0],
    magGrip: [0.10, -0.92, 0],
    magTiltX: 0.12,
    boltTap: [0.40, 0.24, 0.22],
    akBoltStyle: true,
  },
  ssg08: {
    gripR: [-1.05, -0.58, 0],
    gripL: [0.95, -0.18, 0],
    stock: [-3.88, -0.22, 0],
    magGrip: [0.18, -0.68, 0],
    magTiltX: 0.08,
    boltTap: [-0.18, 0.16, 0.22],
  },
  ssg3000: {
    gripR: [-1.05, -0.58, 0],
    gripL: [0.95, -0.18, 0],
    stock: [-3.88, -0.22, 0],
    magGrip: [0.18, -0.62, 0],
    magTiltX: 0.08,
    boltTap: [-0.18, 0.16, 0.22],
  },
  m40a5: {
    gripR: [-1.05, -0.56, 0],
    gripL: [0.95, -0.18, 0],
    stock: [-3.88, -0.22, 0],
    magGrip: [0.18, -0.56, 0],
    magTiltX: 0.08,
    boltTap: [-0.18, 0.16, 0.22],
  },

  // Pistols Series (virtual rear stock projection so two-handed aim stance holds sidearm clear forward)
  glock17: {
    gripR: [-0.66, -0.46, 0],
    gripL: [-0.52, -0.48, 0.08],
    stock: [-4.15, -0.22, 0],
    magGrip: [-0.72, -0.64, 0],
    magTiltX: 0.22,
    boltTap: [-0.25, 0.24, -0.16],
  },
  deagle: {
    gripR: [-0.76, -0.48, 0],
    gripL: [-0.58, -0.50, 0.08],
    stock: [-3.90, -0.22, 0],
    magGrip: [-0.82, -0.66, 0],
    magTiltX: 0.20,
    boltTap: [-0.45, 0.28, -0.18],
  },
  usp: {
    gripR: [-0.64, -0.44, 0],
    gripL: [-0.50, -0.46, 0.08],
    stock: [-3.65, -0.20, 0],
    magGrip: [-0.68, -0.62, 0],
    magTiltX: 0.20,
    boltTap: [-0.25, 0.26, -0.16],
  },
  r8: {
    gripR: [-0.78, -0.46, 0],
    gripL: [-0.60, -0.48, 0.08],
    stock: [-3.95, -0.20, 0],
    magGrip: [-0.10, -0.10, 0],
    magTiltX: 0.12,
    boltTap: [-0.25, 0.20, -0.16],
  },
  tec9: {
    gripR: [-0.78, -0.44, 0],
    gripL: [0.32, -0.68, 0],
    stock: [-3.95, -0.20, 0],
    magGrip: [0.32, -0.92, 0],
    magTiltX: 0.10,
    boltTap: [-0.10, 0.24, -0.18],
  },
  p250: {
    gripR: [-0.62, -0.42, 0],
    gripL: [-0.48, -0.44, 0.08],
    stock: [-4.15, -0.20, 0],
    magGrip: [-0.66, -0.58, 0],
    magTiltX: 0.22,
    boltTap: [-0.25, 0.24, -0.16],
  },
};

/**
 * Converts a raw weapon-space point (+X barrel, +Y up, -Z left)
 * into character-space meters (+Z forward, +Y up, +X left) under rotation.y = -PI/2.
 */
function rawPointToGunMeters(raw: [number, number, number], scale: number): THREE.Vector3 {
  return new THREE.Vector3(-raw[2] * scale, raw[1] * scale, raw[0] * scale);
}

function createHeadlessTexturePack(): ProceduralTexturePack {
  const tex = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
  tex.needsUpdate = true;
  return {
    metalRoughness: tex as unknown as THREE.CanvasTexture,
    metalBump: tex as unknown as THREE.CanvasTexture,
    woodAlbedo: tex as unknown as THREE.CanvasTexture,
    woodBump: tex as unknown as THREE.CanvasTexture,
    polymerBump: tex as unknown as THREE.CanvasTexture,
    bakeliteAlbedo: tex as unknown as THREE.CanvasTexture,
    floorGrid: tex as unknown as THREE.CanvasTexture,
    contactShadow: tex as unknown as THREE.CanvasTexture,
    dispose: () => {
      tex.dispose();
    },
  };
}

/**
 * Shared GPU pool for procedural weapon textures and finish-specific PBR materials.
 * Prevents duplicating CanvasTextures / Materials across 20 weapons and multiple actors.
 */
export class WeaponAssetPool {
  public readonly textures: ProceduralTexturePack;
  private readonly materialSets = new Map<FinishId, WeaponMaterialSet>();
  private disposed = false;

  constructor(maxAnisotropy: number) {
    this.textures =
      typeof document !== 'undefined'
        ? createProceduralTextures(maxAnisotropy)
        : createHeadlessTexturePack();
  }

  public getMaterials(finish: FinishId = 'standard'): WeaponMaterialSet {
    if (this.disposed) {
      throw new Error('Cannot access WeaponAssetPool after disposal');
    }
    let set = this.materialSets.get(finish);
    if (!set) {
      set = createWeaponMaterialSet(this.textures);
      set.applyFinish(finish);
      this.materialSets.set(finish, set);
    }
    return set;
  }

  /**
   * Builds a studio-scale (+X forward) BuiltWeapon sharing the pooled textures & materials.
   */
  public createStudioWeapon(id: WeaponId, finish: FinishId = 'standard'): BuiltWeapon {
    const mats = this.getMaterials(finish);
    return buildWeaponModel(id, mats);
  }

  /**
   * Builds a real-meter-scaled weapon aligned to Three.js character/camera coordinates:
   * +Z barrel forward, +Y up, +X left, receiver centered near origin, with calibrated IK anchors.
   */
  public createEquippedWeapon(
    id: WeaponId,
    finish: FinishId = 'standard',
    options: { castShadow?: boolean; receiveShadow?: boolean } = {}
  ): EquippedWeapon {
    const mats = this.getMaterials(finish);
    const built = buildWeaponModel(id, mats);

    // Measure raw weapon length along X before studio offset
    built.root.position.set(0, 0, 0);
    built.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(built.root);
    const rawSize = new THREE.Vector3();
    box.getSize(rawSize);

    const spec = WEAPON_SPECS[id];
    const meterScale = Math.max(0.05, spec.lengthMm / 1000 / Math.max(rawSize.x, 0.5));

    const root = new THREE.Group();
    root.name = `Equipped_${id}`;

    // bodyPivot carries uniform scale & -PI/2 rotation (+X -> +Z)
    const bodyPivot = new THREE.Group();
    bodyPivot.name = 'bodyPivot';
    bodyPivot.scale.setScalar(meterScale);
    bodyPivot.rotation.y = -Math.PI / 2;
    bodyPivot.add(built.root);
    root.add(bodyPivot);

    // Detach magazine group into an unrotated meter-scaled carrier so rigIkSolver reload lock works identically
    const magChild = built.root.children.find((ch) =>
      /magazine|enblocclip/i.test(ch.name)
    );
    if (magChild) {
      const magCarrier = new THREE.Group();
      magCarrier.name = 'magGroup';
      magCarrier.scale.setScalar(meterScale);
      const magOrient = new THREE.Group();
      magOrient.rotation.y = -Math.PI / 2;
      built.root.remove(magChild);
      magOrient.add(magChild);
      magCarrier.add(magOrient);
      root.add(magCarrier);
      root.userData.magGroup = magCarrier;
    }

    const castShadow = options.castShadow ?? true;
    const receiveShadow = options.receiveShadow ?? true;
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = mesh.name === 'MuzzleFlash' ? false : castShadow;
      mesh.receiveShadow = mesh.name === 'MuzzleFlash' ? false : receiveShadow;
    });

    // Build calibrated WeaponAnchors in gun local meters (+Z forward)
    const raw = RAW_ANCHOR_TABLE[id];
    const gripR = new THREE.Object3D();
    gripR.name = 'gripR';
    gripR.position.copy(rawPointToGunMeters(raw.gripR, meterScale));
    gripR.quaternion.copy(createHandGripQuaternion('right', raw.gripCant ?? 0));
    root.add(gripR);

    const gripL = new THREE.Object3D();
    gripL.name = 'gripL';
    gripL.position.copy(rawPointToGunMeters(raw.gripL, meterScale));
    gripL.quaternion.copy(createHandGripQuaternion('left'));
    root.add(gripL);

    const stock = new THREE.Object3D();
    stock.name = 'stock';
    stock.position.copy(rawPointToGunMeters(raw.stock, meterScale));
    root.add(stock);

    const muzzle = new THREE.Object3D();
    muzzle.name = 'muzzle';
    muzzle.position.set(
      -built.muzzleTipLocal.z * meterScale,
      built.muzzleTipLocal.y * meterScale,
      built.muzzleTipLocal.x * meterScale
    );
    root.add(muzzle);

    const magGrip = new THREE.Object3D();
    magGrip.name = 'magGrip';
    magGrip.position.copy(rawPointToGunMeters(raw.magGrip, meterScale));
    magGrip.quaternion.copy(createMagGripQuaternion(raw.magTiltX));
    root.add(magGrip);

    const boltTap = new THREE.Object3D();
    boltTap.name = 'boltTap';
    boltTap.position.copy(rawPointToGunMeters(raw.boltTap, meterScale));
    boltTap.quaternion.copy(
      raw.akBoltStyle ? createAkBoltRackQuaternion() : createBoltTapQuaternion()
    );
    root.add(boltTap);

    const anchors: WeaponAnchors = { gripR, gripL, stock, muzzle, magGrip, boltTap };
    root.userData.anchors = anchors;
    root.userData.weaponId = id;

    // Lightweight per-instance firing animation state
    let firing = false;
    let fireTimer = 0;
    const pistol = isPistolId(id);
    const boltSniper = isBoltSniperId(id);
    const duration = boltSniper ? 0.42 : pistol ? 0.16 : 0.14;

    const triggerFire = () => {
      firing = true;
      fireTimer = 0;
      if (id === 'r8' && built.cylinderGroup) {
        built.cylinderGroup.rotation.x += Math.PI / 4;
      }
    };

    const update = (dt: number): boolean => {
      if (!firing) return false;
      fireTimer += dt;
      if (fireTimer >= duration) {
        firing = false;
        built.boltGroup.position.x = built.boltBaseX;
        built.boltGroup.rotation.x = 0;
        built.triggerMesh.rotation.z = 0;
        built.root.rotation.z = 0;
        built.muzzleFlash.visible = false;
        return false;
      }

      const p = fireTimer / duration;
      let boltPulse = 0;
      let boltLift = 0;
      if (boltSniper) {
        if (p > 0.35 && p < 0.92) {
          const bp = (p - 0.35) / 0.57;
          boltPulse = Math.sin(bp * Math.PI);
          boltLift = Math.sin(Math.min(bp * 2, 1) * Math.PI);
        }
      } else {
        boltPulse = Math.sin(p * Math.PI);
      }

      const recoilPulse = Math.sin(Math.min(p * 1.45, 1) * Math.PI);
      built.boltGroup.position.x =
        built.boltBaseX - boltPulse * (pistol ? 0.36 : boltSniper ? 0.65 : 0.46);
      built.boltGroup.rotation.x = boltSniper ? -boltLift * 0.48 : 0;
      built.triggerMesh.rotation.z = -boltPulse * 0.28;
      built.root.rotation.z =
        recoilPulse * (pistol ? 0.055 : id === 'm82a1' ? 0.05 : boltSniper ? 0.038 : 0.032);

      if (p < 0.18) {
        built.muzzleFlash.visible = true;
        (built.muzzleFlash.material as THREE.MeshBasicMaterial).opacity = 1 - p / 0.18;
        built.muzzleFlash.scale.setScalar(0.85 + p * 2.2);
      } else {
        built.muzzleFlash.visible = false;
      }
      return true;
    };

    return {
      id,
      finish,
      root,
      built,
      meterScale,
      anchors,
      triggerFire,
      update,
    };
  }

  /**
   * Disposes only per-instance BufferGeometries and unique per-instance MuzzleFlash material,
   * leaving the shared WeaponMaterialSet and textures intact.
   */
  public disposeWeaponGeometries(root: THREE.Object3D): void {
    const geos = new Set<THREE.BufferGeometry>();
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (mesh.geometry) geos.add(mesh.geometry);
      if (mesh.name === 'MuzzleFlash' && mesh.material && !Array.isArray(mesh.material)) {
        mesh.material.dispose();
      }
    });
    for (const g of geos) {
      g.dispose();
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const set of this.materialSets.values()) {
      set.dispose();
    }
    this.materialSets.clear();
    this.textures.dispose();
  }
}
