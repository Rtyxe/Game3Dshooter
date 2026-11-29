import * as THREE from 'three';
import { armoryAudio } from '../weapons/audio';
import { EquippedWeapon, WeaponAssetPool } from '../weapons/weaponFactory';
import {
  DEFAULT_FPS_LOADOUT,
  FinishId,
  WEAPON_SPECS,
  WeaponId,
  isPistolId,
  isSniperId,
} from '../weapons/weaponSpec';

export interface PlayerWeaponHudSnapshot {
  weaponId: WeaponId;
  code: string;
  title: string;
  caliber: string;
  ammo: number;
  magCapacity: number;
  reloading: boolean;
  finish: FinishId;
  slotIndex: number;
  loadout: WeaponId[];
}

export interface ViewmodelUpdateInput {
  dt: number;
  elapsed: number;
  isFpsMode: boolean;
  isMoving: boolean;
  isSprinting: boolean;
  isCrouching: boolean;
  grounded: boolean;
  isLoupe: boolean;
  lookDeltaX: number;
  lookDeltaY: number;
}

/**
 * First-person camera-attached 3D weapon viewmodel controller for Mirage Sector.
 * Renders any of the 20 procedural Armory weapons in the player's hands with
 * procedural sway, sprint/walk bobbing, ADS/loupe centering, recoil kick, and gunfire audio.
 */
export class PlayerWeaponViewmodel {
  public readonly root = new THREE.Group();
  private readonly swayGroup = new THREE.Group();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly weaponPool: WeaponAssetPool;

  private loadout: WeaponId[] = [...DEFAULT_FPS_LOADOUT];
  private slotIndex = 0;
  private currentWeaponId: WeaponId = DEFAULT_FPS_LOADOUT[0];
  private currentFinish: FinishId = 'standard';
  private equipped: EquippedWeapon | null = null;

  private ammoMap = new Map<WeaponId, number>();
  private fireCooldown = 0;
  private reloading = false;
  private reloadTimer = 0;
  private readonly reloadDuration = 1.15;

  private recoilZ = 0;
  private recoilPitch = 0;
  private swayX = 0;
  private swayY = 0;
  private adsBlend = 0;
  private bobPhase = 0;
  private audioMuted = false;

  constructor(camera: THREE.PerspectiveCamera, weaponPool: WeaponAssetPool) {
    this.camera = camera;
    this.weaponPool = weaponPool;

    this.root.name = 'PlayerViewmodelRoot';
    this.root.visible = false;
    this.swayGroup.name = 'PlayerViewmodelSway';
    this.root.add(this.swayGroup);
    this.camera.add(this.root);

    this.equipWeapon(this.loadout[0], this.currentFinish);
  }

  public setAudioMuted(muted: boolean): void {
    this.audioMuted = muted;
    armoryAudio.setMuted(muted);
  }

  public getLoadout(): WeaponId[] {
    return [...this.loadout];
  }

  public switchSlot(index: number): boolean {
    if (index < 0 || index >= this.loadout.length) return false;
    this.slotIndex = index;
    this.equipWeapon(this.loadout[index], this.currentFinish);
    return true;
  }

  public equipWeapon(weaponId: WeaponId, finish: FinishId = this.currentFinish): void {
    if (this.equipped) {
      this.swayGroup.remove(this.equipped.root);
      this.weaponPool.disposeWeaponGeometries(this.equipped.root);
      this.equipped = null;
    }

    // Update current loadout slot if weapon isn't already in another slot
    const existingSlot = this.loadout.indexOf(weaponId);
    if (existingSlot !== -1) {
      this.slotIndex = existingSlot;
    } else {
      this.loadout[this.slotIndex] = weaponId;
    }

    const next = this.weaponPool.createEquippedWeapon(weaponId, finish, {
      castShadow: false,
      receiveShadow: false,
    });
    // Rotate +PI around Y so +Z barrel aligns with camera -Z forward & +X aligns right
    next.root.rotation.y = Math.PI;

    this.swayGroup.add(next.root);
    this.equipped = next;
    this.currentWeaponId = weaponId;
    this.currentFinish = finish;
    this.reloading = false;
    this.reloadTimer = 0;
    this.fireCooldown = 0.08;

    if (!this.ammoMap.has(weaponId)) {
      this.ammoMap.set(weaponId, WEAPON_SPECS[weaponId].magCapacity);
    }
  }

  public setFinish(finish: FinishId): void {
    if (finish === this.currentFinish) return;
    this.equipWeapon(this.currentWeaponId, finish);
  }

  public triggerFire(): boolean {
    if (!this.equipped || !this.root.visible || this.reloading || this.fireCooldown > 0) {
      return false;
    }
    const spec = WEAPON_SPECS[this.currentWeaponId];
    const currentAmmo = this.ammoMap.get(this.currentWeaponId) ?? spec.magCapacity;
    if (currentAmmo <= 0) {
      this.triggerReload();
      return false;
    }

    this.ammoMap.set(this.currentWeaponId, currentAmmo - 1);
    this.fireCooldown = 60 / Math.max(30, spec.fireRateRpm);

    const pistol = isPistolId(this.currentWeaponId);
    const sniper = isSniperId(this.currentWeaponId);
    this.recoilZ = Math.min(0.11, this.recoilZ + (sniper ? 0.075 : pistol ? 0.045 : 0.036));
    this.recoilPitch = Math.min(0.14, this.recoilPitch + (sniper ? 0.085 : pistol ? 0.052 : 0.034));

    this.equipped.triggerFire();
    if (!this.audioMuted) {
      armoryAudio.playShot(this.currentWeaponId);
    }
    return true;
  }

  public triggerReload(): boolean {
    const spec = WEAPON_SPECS[this.currentWeaponId];
    const currentAmmo = this.ammoMap.get(this.currentWeaponId) ?? spec.magCapacity;
    if (this.reloading || currentAmmo >= spec.magCapacity) return false;
    this.reloading = true;
    this.reloadTimer = 0;
    if (!this.audioMuted) {
      armoryAudio.playSelectorClick();
    }
    return true;
  }

  public update(input: ViewmodelUpdateInput): boolean {
    this.root.visible = input.isFpsMode;
    if (!input.isFpsMode || !this.equipped) return false;

    const dt = Math.min(Math.max(input.dt, 0.001), 0.05);
    let animating = this.equipped.update(dt);

    if (this.fireCooldown > 0) {
      this.fireCooldown = Math.max(0, this.fireCooldown - dt);
      animating = true;
    }

    let reloadDipY = 0;
    let reloadRollZ = 0;
    if (this.reloading) {
      this.reloadTimer += dt;
      animating = true;
      if (this.reloadTimer >= this.reloadDuration) {
        this.reloading = false;
        this.reloadTimer = 0;
        this.ammoMap.set(this.currentWeaponId, WEAPON_SPECS[this.currentWeaponId].magCapacity);
      } else {
        const p = this.reloadTimer / this.reloadDuration;
        const dip = Math.sin(p * Math.PI);
        reloadDipY = -0.19 * dip;
        reloadRollZ = 0.42 * dip;
      }
    }

    // ADS / Loupe optical zoom centering
    const targetAds = input.isLoupe && !this.reloading ? 1 : 0;
    this.adsBlend = THREE.MathUtils.damp(this.adsBlend, targetAds, 14, dt);

    // Subtle mouse sway
    const targetSwayX = THREE.MathUtils.clamp(-input.lookDeltaX * 0.0005, -0.028, 0.028);
    const targetSwayY = THREE.MathUtils.clamp(input.lookDeltaY * 0.0005, -0.024, 0.024);
    this.swayX = THREE.MathUtils.damp(this.swayX, targetSwayX, 12, dt);
    this.swayY = THREE.MathUtils.damp(this.swayY, targetSwayY, 12, dt);

    // Recoil spring decay
    this.recoilZ = THREE.MathUtils.damp(this.recoilZ, 0, 16, dt);
    this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 14, dt);
    if (this.recoilZ > 0.0005 || this.recoilPitch > 0.0005) {
      animating = true;
    }

    // Walk / sprint bobbing
    const moveMul = !input.grounded ? 0.15 : input.isMoving ? (input.isSprinting ? 1.55 : 1.0) : 0;
    if (moveMul > 0) {
      this.bobPhase += dt * (input.isSprinting ? 12.5 : 8.5);
    }
    const bobAmp = (input.isLoupe ? 0.0025 : 0.009) * moveMul;
    const bobX = Math.cos(this.bobPhase * 0.5) * bobAmp;
    const bobY = Math.abs(Math.sin(this.bobPhase)) * -bobAmp * 1.15;
    const breathY = Math.sin(input.elapsed * 1.9) * 0.0022 * (1 - this.adsBlend * 0.7);

    const pistol = isPistolId(this.currentWeaponId);
    const sniper = isSniperId(this.currentWeaponId);
    const hipPos = pistol
      ? { x: 0.19, y: -0.18, z: -0.46 }
      : sniper
        ? { x: 0.22, y: -0.21, z: -0.60 }
        : { x: 0.20, y: -0.19, z: -0.56 };

    const adsPos = pistol
      ? { x: 0.0, y: -0.11, z: -0.44 }
      : { x: 0.0, y: -0.12, z: -0.48 };

    const baseX = THREE.MathUtils.lerp(hipPos.x, adsPos.x, this.adsBlend);
    const baseY = THREE.MathUtils.lerp(hipPos.y, adsPos.y, this.adsBlend) - (input.isCrouching ? 0.012 : 0);
    const baseZ = THREE.MathUtils.lerp(hipPos.z, adsPos.z, this.adsBlend);

    const sprintYaw = input.isSprinting && input.isMoving && !this.reloading ? 0.22 * (1 - this.adsBlend) : 0;
    const sprintPitch = input.isSprinting && input.isMoving && !this.reloading ? -0.10 * (1 - this.adsBlend) : 0;

    this.swayGroup.position.set(
      baseX + this.swayX + bobX,
      baseY + this.swayY + bobY + breathY + reloadDipY,
      baseZ + this.recoilZ
    );
    this.swayGroup.rotation.set(
      this.recoilPitch + sprintPitch,
      sprintYaw,
      reloadRollZ - this.swayX * 0.65
    );

    return animating;
  }

  public getSnapshot(): PlayerWeaponHudSnapshot {
    const spec = WEAPON_SPECS[this.currentWeaponId];
    return {
      weaponId: this.currentWeaponId,
      code: spec.code,
      title: spec.title,
      caliber: spec.caliber,
      ammo: this.ammoMap.get(this.currentWeaponId) ?? spec.magCapacity,
      magCapacity: spec.magCapacity,
      reloading: this.reloading,
      finish: this.currentFinish,
      slotIndex: this.slotIndex,
      loadout: [...this.loadout],
    };
  }

  public dispose(): void {
    if (this.equipped) {
      this.swayGroup.remove(this.equipped.root);
      this.weaponPool.disposeWeaponGeometries(this.equipped.root);
      this.equipped = null;
    }
    this.camera.remove(this.root);
  }
}
