import * as THREE from 'three';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import { AABBCollider, ZONES, ZoneId, getZoneAt } from '../map/layout';
import { PlayerPhysicsState, STAND_EYE, stepPlayerPhysics } from './physics';

export type CameraMode = 'flyover' | 'fps' | 'freecam' | 'topdown';

export interface PlayerHudSnapshot {
  zone: ZoneId;
  mode: CameraMode;
  stance: 'STAND' | 'CROUCH' | 'SPRINT' | 'AIR' | 'FLY' | 'TOP';
  x: number;
  y: number;
  z: number;
  yaw: number;
  pointerLocked: boolean;
}

const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _flyTarget = new THREE.Vector3();
const _topTargetPos = new THREE.Vector3(0, 128, 12);
const _topLookAt = new THREE.Vector3(0, 0, 0);

export class PlayerController {
  public readonly camera: THREE.PerspectiveCamera;
  public readonly controls: PointerLockControls;
  public readonly state: PlayerPhysicsState;
  public mode: CameraMode = 'flyover';
  public freePos = new THREE.Vector3(-42, 14, 18);

  private readonly colliders: AABBCollider[];
  private readonly keys = new Set<string>();
  private jumpQueued = false;
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private prevModeBeforeTopdown: 'fps' | 'freecam' = 'fps';
  private loupeEnabled = false;
  private lastFootstepDist = 0;

  private readonly onModeOrStateChange?: () => void;
  private readonly onFootstep?: (surface: 'sand' | 'asphalt' | 'concrete' | 'metal' | 'water') => void;

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    colliders: AABBCollider[],
    onModeOrStateChange?: () => void,
    onFootstep?: (surface: 'sand' | 'asphalt' | 'concrete' | 'metal' | 'water') => void,
  ) {
    this.camera = camera;
    this.colliders = colliders;
    this.onModeOrStateChange = onModeOrStateChange;
    this.onFootstep = onFootstep;

    this.controls = new PointerLockControls(camera, domElement);
    this.controls.pointerSpeed = 0.85;

    const tSpawn = ZONES.find((z) => z.id === 'T SPAWN')!.teleport;
    this.state = {
      x: tSpawn.x,
      y: tSpawn.y,
      z: tSpawn.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: tSpawn.yaw,
      pitch: -0.02,
      grounded: true,
      crouching: false,
      eyeHeight: STAND_EYE,
      distanceWalked: 0,
    };

    // Place flyover camera immediately at an unobstructed elevated panoramic vista
    this.camera.position.set(-42, 24, 24);
    this.camera.lookAt(4, 2, 0);

    this.bindEvents(domElement);
  }

  public setLoupeEnabled(enabled: boolean) {
    this.loupeEnabled = enabled;
    const targetFov = enabled ? 29.6 : 74;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
  }

  public isLoupeEnabled(): boolean {
    return this.loupeEnabled;
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.repeat && e.code === 'Space') return;
    this.keys.add(e.code);

    if (e.code === 'Space') {
      this.jumpQueued = true;
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleBlur = () => {
    this.keys.clear();
    this.isDraggingLook = false;
  };

  private handleVisibilityChange = () => {
    if (document.hidden) {
      this.keys.clear();
      this.isDraggingLook = false;
    }
  };

  private handleMouseDown = (e: MouseEvent) => {
    if (this.mode === 'flyover' || this.mode === 'topdown') return;
    if (e.button === 0) {
      this.isDraggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (this.controls.isLocked) {
      _euler.setFromQuaternion(this.camera.quaternion, 'YXZ');
      this.state.yaw = _euler.y;
      this.state.pitch = _euler.x;
      return;
    }
    if (!this.isDraggingLook || this.mode === 'flyover' || this.mode === 'topdown') return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    this.state.yaw -= dx * 0.0032;
    this.state.pitch = THREE.MathUtils.clamp(
      this.state.pitch - dy * 0.0032,
      -Math.PI * 0.47,
      Math.PI * 0.47,
    );
    _euler.set(this.state.pitch, this.state.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(_euler);
  };

  private handleMouseUp = () => {
    this.isDraggingLook = false;
  };

  private handleLockChange = () => {
    this.onModeOrStateChange?.();
  };

  private bindEvents(domElement: HTMLElement) {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    domElement.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);
    this.controls.addEventListener('lock', this.handleLockChange);
    this.controls.addEventListener('unlock', this.handleLockChange);
  }

  public requestPointerLock() {
    if (this.mode === 'fps' || this.mode === 'freecam') {
      try {
        this.controls.lock();
      } catch {
        // Headless or sandbox browsers may decline pointer lock; drag-look still works
      }
    }
  }

  public exitPointerLock() {
    if (this.controls.isLocked) {
      this.controls.unlock();
    }
  }

  public startGameplay() {
    this.mode = 'fps';
    this.teleportTo('T SPAWN');
    this.keys.clear();
    this.jumpQueued = false;
  }

  public setMode(nextMode: CameraMode) {
    if (nextMode === this.mode) return;
    if (nextMode === 'topdown') {
      if (this.mode === 'fps' || this.mode === 'freecam') {
        this.prevModeBeforeTopdown = this.mode;
      }
      this.exitPointerLock();
      this.camera.position.copy(_topTargetPos);
      this.camera.lookAt(_topLookAt);
    } else if (nextMode === 'freecam') {
      this.freePos.copy(this.camera.position);
      if (this.mode === 'topdown') {
        this.freePos.set(this.state.x, this.state.y + 8, this.state.z);
      }
      this.camera.position.copy(this.freePos);
    } else if (nextMode === 'fps') {
      // Snap camera back to current player eye
      _euler.set(this.state.pitch, this.state.yaw, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(_euler);
      this.camera.position.set(this.state.x, this.state.y + this.state.eyeHeight, this.state.z);
    }
    this.mode = nextMode;
    this.onModeOrStateChange?.();
  }

  public toggleFreeCam() {
    if (this.mode === 'freecam') {
      this.setMode('fps');
    } else {
      this.setMode('freecam');
    }
  }

  public toggleTopDown() {
    if (this.mode === 'topdown') {
      this.setMode(this.prevModeBeforeTopdown);
    } else {
      this.setMode('topdown');
    }
  }

  public teleportTo(zoneId: ZoneId) {
    const zone = ZONES.find((z) => z.id === zoneId);
    if (!zone) return;
    this.state.x = zone.teleport.x;
    this.state.y = zone.teleport.y;
    this.state.z = zone.teleport.z;
    this.state.vx = 0;
    this.state.vy = 0;
    this.state.vz = 0;
    this.state.yaw = zone.teleport.yaw;
    this.state.pitch = -0.02;
    this.state.grounded = true;
    this.state.crouching = false;
    this.state.eyeHeight = STAND_EYE;

    if (this.mode === 'freecam') {
      this.freePos.set(zone.teleport.x, zone.teleport.y + 4.5, zone.teleport.z);
    }
    _euler.set(this.state.pitch, this.state.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(_euler);
    this.camera.position.set(this.state.x, this.state.y + this.state.eyeHeight, this.state.z);
  }

  public update(dt: number, elapsed: number, paused: boolean) {
    const clampedDt = Math.min(dt, 0.05);

    if (this.mode === 'flyover') {
      // Sweeping scenic flyover across Mid, A Site, and B Site (always well above 14m roofs)
      const t = elapsed * 0.14;
      const fx = Math.cos(t + 2.5) * 48;
      const fz = Math.sin((t + 2.5) * 1.1) * 30;
      const fy = Math.max(21, 24 + Math.sin(t * 1.4) * 4);
      _flyTarget.set(fx, fy, fz);
      this.camera.position.lerp(_flyTarget, 1 - Math.exp(-3.5 * clampedDt));
      this.camera.lookAt(Math.sin(t * 0.6) * 16, 2.5, Math.cos(t * 0.5) * 10);
      return;
    }

    if (paused) return;

    if (this.mode === 'topdown') {
      this.camera.position.lerp(_topTargetPos, 1 - Math.exp(-7 * clampedDt));
      this.camera.lookAt(_topLookAt);
      return;
    }

    // Sync yaw/pitch from PointerLockControls if locked
    if (this.controls.isLocked) {
      _euler.setFromQuaternion(this.camera.quaternion, 'YXZ');
      this.state.yaw = _euler.y;
      this.state.pitch = _euler.x;
    }

    const fwd =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const right =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const crouch =
      this.keys.has('ControlLeft') ||
      this.keys.has('ControlRight') ||
      this.keys.has('KeyC');

    if (this.mode === 'freecam') {
      const up =
        (this.keys.has('Space') ? 1 : 0) - (crouch ? 1 : 0);
      const speed = (sprint ? 28 : 13) * clampedDt;

      this.camera.getWorldDirection(_fwd);
      _right.crossVectors(_fwd, this.camera.up).normalize();

      this.freePos.addScaledVector(_fwd, fwd * speed);
      this.freePos.addScaledVector(_right, right * speed);
      this.freePos.y += up * speed;
      this.freePos.x = THREE.MathUtils.clamp(this.freePos.x, -110, 110);
      this.freePos.y = THREE.MathUtils.clamp(this.freePos.y, -4.0, 85);
      this.freePos.z = THREE.MathUtils.clamp(this.freePos.z, -95, 95);

      this.camera.position.copy(this.freePos);
      this.jumpQueued = false;
      return;
    }

    // FPS walking physics
    const jumpJustPressed = this.jumpQueued;
    this.jumpQueued = false;

    stepPlayerPhysics(
      this.state,
      {
        forward: fwd,
        right,
        sprint,
        crouch,
        jumpJustPressed,
      },
      this.colliders,
      clampedDt,
    );

    // Subtle distance-synced head-bob + surface-aware footsteps
    const speedMag = Math.hypot(this.state.vx, this.state.vz);
    const bobAmp = this.state.grounded ? Math.min(1, speedMag / 6.5) * 0.038 : 0;
    const bobOffset = Math.sin(this.state.distanceWalked * 2.2) * bobAmp;

    if (this.state.grounded && this.state.distanceWalked - this.lastFootstepDist >= 2.15) {
      this.lastFootstepDist = this.state.distanceWalked;
      let surf: 'sand' | 'asphalt' | 'concrete' | 'metal' | 'water' = 'sand';
      if (this.state.y < -0.6) surf = 'water';
      else if (this.state.y > 0.45) surf = 'concrete';
      else if (Math.abs(this.state.z) < 5.0 && this.state.x > -44 && this.state.x < 35) surf = 'asphalt';
      else if (Math.abs(this.state.z + 34.8) < 3.0 || Math.abs(this.state.z - 32.8) < 3.0) surf = 'asphalt';
      this.onFootstep?.(surf);
    }

    this.camera.position.set(
      this.state.x,
      this.state.y + this.state.eyeHeight + bobOffset,
      this.state.z,
    );
    _euler.set(this.state.pitch, this.state.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(_euler);
  }

  public getSnapshot(): PlayerHudSnapshot {
    const px = this.mode === 'freecam' ? this.freePos.x : this.state.x;
    const py = this.mode === 'freecam' ? this.freePos.y : this.state.y;
    const pz = this.mode === 'freecam' ? this.freePos.z : this.state.z;

    let stance: PlayerHudSnapshot['stance'] = 'STAND';
    if (this.mode === 'freecam') stance = 'FLY';
    else if (this.mode === 'topdown') stance = 'TOP';
    else if (!this.state.grounded) stance = 'AIR';
    else if (this.state.crouching) stance = 'CROUCH';
    else if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) stance = 'SPRINT';

    return {
      zone: getZoneAt(px, py, pz),
      mode: this.mode,
      stance,
      x: px,
      y: py,
      z: pz,
      yaw: this.state.yaw,
      pointerLocked: this.controls.isLocked,
    };
  }

  public dispose(domElement: HTMLElement) {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    domElement.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mouseup', this.handleMouseUp);
    this.controls.removeEventListener('lock', this.handleLockChange);
    this.controls.removeEventListener('unlock', this.handleLockChange);
    this.controls.dispose();
  }
}
