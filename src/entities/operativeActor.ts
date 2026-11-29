import * as THREE from 'three';
import { OperativeRig } from '../character/anatomy';
import { CharacterAssetPool } from '../character/characterFactory';
import {
  BodyBuildId,
  OperativeId,
  PoseId,
  evaluatePoseAtTime,
} from '../character/characterSpec';
import {
  RigIKFrameState,
  createEmptyRigIKFrameState,
  solveRigWeaponAndArmIK,
} from '../character/rigIkSolver';
import { PLAYER_RADIUS, STAND_HEIGHT, sampleFloorHeight } from '../engine/physics';
import { AABBCollider, ZoneId, getZoneAt } from '../map/layout';

export type OperativeTeam = 'ct' | 't';

export interface PatrolWaypoint {
  x: number;
  z: number;
}

export interface OperativeSpawnConfig {
  id: string;
  callsign: string;
  team: OperativeTeam;
  operativeId: OperativeId;
  bodyBuild?: BodyBuildId;
  poseId?: PoseId;
  x: number;
  y?: number;
  z: number;
  /** Standard Y-rotation in radians (0 = +Z, +PI/2 = +X, -PI/2 = -X, PI = -Z) */
  yaw: number;
  phaseOffset?: number;
  patrolWaypoints?: PatrolWaypoint[];
  patrolSpeed?: number;
}

export interface OperativeSnapshot {
  id: string;
  callsign: string;
  team: OperativeTeam;
  operativeId: OperativeId;
  bodyBuild: BodyBuildId;
  poseId: PoseId;
  zone: ZoneId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  health: number;
  alive: boolean;
}

function shortestAngleDiff(from: number, to: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Game entity bridging procedural character rigs (`src/character/`)
 * with the Mirage Sector map coordinate system and floor physics (`src/engine/physics.ts`).
 */
export class OperativeActor {
  public readonly id: string;
  public readonly callsign: string;
  public readonly team: OperativeTeam;
  public readonly operativeId: OperativeId;
  public readonly bodyBuild: BodyBuildId;
  public readonly rig: OperativeRig;
  public poseId: PoseId;
  public readonly position: THREE.Vector3;
  public yaw: number;
  public health = 100;
  public alive = true;

  private readonly pool: CharacterAssetPool;
  private readonly ikState: RigIKFrameState;
  private readonly phaseOffset: number;
  private readonly patrolWaypoints: PatrolWaypoint[];
  private readonly patrolSpeed: number;
  private patrolIndex = 0;

  constructor(pool: CharacterAssetPool, config: OperativeSpawnConfig) {
    this.pool = pool;
    this.id = config.id;
    this.callsign = config.callsign;
    this.team = config.team;
    this.operativeId = config.operativeId;
    this.bodyBuild = config.bodyBuild ?? 'standard';
    this.poseId = config.poseId ?? 'aim';
    this.phaseOffset = config.phaseOffset ?? 0;
    this.patrolWaypoints = config.patrolWaypoints ? [...config.patrolWaypoints] : [];
    this.patrolSpeed = config.patrolSpeed ?? 1.85;

    const initialY = config.y ?? sampleFloorHeight(config.x, 0, config.z);
    this.position = new THREE.Vector3(config.x, initialY, config.z);
    this.yaw = config.yaw;

    this.rig = this.pool.createOperativeRig(this.operativeId, this.bodyBuild, {
      enableSelectionLayer: false,
      castShadow: true,
      receiveShadow: true,
    });
    this.rig.root.name = `operative_${this.id}`;
    this.rig.root.userData.operativeId = this.id;
    this.rig.root.userData.team = this.team;
    this.ikState = createEmptyRigIKFrameState();

    // Apply initial grounded pose immediately so frame 0 is posed accurately
    this.syncTransformAndPose(0);
  }

  public setPose(poseId: PoseId): void {
    this.poseId = poseId;
  }

  public lookAt(targetX: number, targetZ: number): void {
    this.yaw = Math.atan2(targetX - this.position.x, targetZ - this.position.z);
  }

  public update(dt: number, elapsed: number): void {
    if (!this.alive) return;

    if (this.patrolWaypoints.length >= 2 && (this.poseId === 'walk' || this.poseId === 'run')) {
      const target = this.patrolWaypoints[this.patrolIndex];
      const dx = target.x - this.position.x;
      const dz = target.z - this.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.25) {
        this.patrolIndex = (this.patrolIndex + 1) % this.patrolWaypoints.length;
      } else if (dt > 0) {
        const targetYaw = Math.atan2(dx, dz);
        const turnAlpha = 1 - Math.exp(-8 * dt);
        this.yaw += shortestAngleDiff(this.yaw, targetYaw) * turnAlpha;

        const speed = this.poseId === 'run' ? this.patrolSpeed * 1.9 : this.patrolSpeed;
        const step = Math.min(dist, speed * dt);
        this.position.x += (dx / dist) * step;
        this.position.z += (dz / dist) * step;
        this.position.y = sampleFloorHeight(this.position.x, this.position.y, this.position.z);
      }
    }

    this.syncTransformAndPose(elapsed);
  }

  private syncTransformAndPose(elapsed: number): void {
    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.set(0, this.yaw, 0);

    const evalResult = evaluatePoseAtTime(
      this.poseId,
      elapsed + this.phaseOffset,
      this.bodyBuild,
    );
    this.rig.applyPoseImmediate(evalResult.pose);
    this.rig.root.updateMatrixWorld(true);
    solveRigWeaponAndArmIK(this.rig, evalResult.rigIk, this.ikState);
  }

  public getCollider(): AABBCollider {
    return {
      id: `operative_col_${this.id}`,
      minX: this.position.x - PLAYER_RADIUS,
      maxX: this.position.x + PLAYER_RADIUS,
      minY: this.position.y,
      maxY: this.position.y + STAND_HEIGHT,
      minZ: this.position.z - PLAYER_RADIUS,
      maxZ: this.position.z + PLAYER_RADIUS,
      tag: 'prop',
    };
  }

  public getSnapshot(): OperativeSnapshot {
    return {
      id: this.id,
      callsign: this.callsign,
      team: this.team,
      operativeId: this.operativeId,
      bodyBuild: this.bodyBuild,
      poseId: this.poseId,
      zone: getZoneAt(this.position.x, this.position.y, this.position.z),
      x: this.position.x,
      y: this.position.y,
      z: this.position.z,
      yaw: this.yaw,
      health: this.health,
      alive: this.alive,
    };
  }

  public dispose(): void {
    this.rig.root.parent?.remove(this.rig.root);
    this.pool.disposeRigGeometries(this.rig);
  }
}
