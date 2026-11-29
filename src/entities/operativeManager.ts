import * as THREE from 'three';
import { CharacterAssetPool } from '../character/characterFactory';
import { PoseId } from '../character/characterSpec';
import {
  OperativeActor,
  OperativeSnapshot,
  OperativeSpawnConfig,
} from './operativeActor';

export const DEFAULT_TACTICAL_DEPLOYMENT: OperativeSpawnConfig[] = [
  {
    id: 'ct_alpha',
    callsign: 'SAS-1',
    team: 'ct',
    operativeId: 'sas',
    bodyBuild: 'heavy',
    poseId: 'aim',
    x: 50,
    z: 1.5,
    yaw: -Math.PI / 2,
    phaseOffset: 0.0,
  },
  {
    id: 'ct_bravo',
    callsign: 'SAS-2',
    team: 'ct',
    operativeId: 'sas',
    bodyBuild: 'standard',
    poseId: 'idle',
    x: 24,
    z: -31,
    yaw: -Math.PI / 2,
    phaseOffset: 1.35,
  },
  {
    id: 'ct_charlie',
    callsign: 'SAS-3',
    team: 'ct',
    operativeId: 'sas',
    bodyBuild: 'standard',
    poseId: 'crouch',
    x: 36,
    z: 30,
    yaw: -Math.PI * 0.65,
    phaseOffset: 2.1,
  },
  {
    id: 't_alpha',
    callsign: 'PHX-1',
    team: 't',
    operativeId: 'phoenix',
    bodyBuild: 'heavy',
    poseId: 'aim',
    x: -51,
    z: 3.5,
    yaw: Math.PI / 2,
    phaseOffset: 0.7,
  },
  {
    id: 't_bravo',
    callsign: 'PHX-2',
    team: 't',
    operativeId: 'phoenix',
    bodyBuild: 'standard',
    poseId: 'reload',
    x: -53,
    z: -4.2,
    yaw: Math.PI * 0.42,
    phaseOffset: 0.4,
  },
  {
    id: 't_scout',
    callsign: 'PHX-3',
    team: 't',
    operativeId: 'phoenix',
    bodyBuild: 'standard',
    poseId: 'walk',
    x: -22,
    z: -1.5,
    yaw: Math.PI / 2,
    phaseOffset: 1.8,
    patrolWaypoints: [
      { x: -24, z: -1.5 },
      { x: -6, z: -1.5 },
    ],
    patrolSpeed: 1.75,
  },
];

export class OperativeManager {
  public readonly group = new THREE.Group();
  private readonly pool: CharacterAssetPool;
  private readonly actors = new Map<string, OperativeActor>();

  constructor(maxAnisotropy: number, isSoftwareGl: boolean) {
    this.group.name = 'TacticalOperatives';
    this.pool = new CharacterAssetPool(maxAnisotropy, isSoftwareGl);
  }

  public spawnDefaultSquads(): void {
    for (const cfg of DEFAULT_TACTICAL_DEPLOYMENT) {
      this.spawnOperative(cfg);
    }
  }

  public spawnOperative(config: OperativeSpawnConfig): OperativeActor {
    if (this.actors.has(config.id)) {
      this.removeOperative(config.id);
    }
    const actor = new OperativeActor(this.pool, config);
    this.actors.set(config.id, actor);
    this.group.add(actor.rig.root);
    return actor;
  }

  public removeOperative(id: string): boolean {
    const existing = this.actors.get(id);
    if (!existing) return false;
    existing.dispose();
    this.actors.delete(id);
    return true;
  }

  public setOperativePose(id: string, poseId: PoseId): boolean {
    const actor = this.actors.get(id);
    if (!actor) return false;
    actor.setPose(poseId);
    return true;
  }

  public update(dt: number, elapsed: number): void {
    for (const actor of this.actors.values()) {
      actor.update(dt, elapsed);
    }
  }

  public getActors(): OperativeActor[] {
    return Array.from(this.actors.values());
  }

  public getSnapshots(): OperativeSnapshot[] {
    const result: OperativeSnapshot[] = [];
    for (const actor of this.actors.values()) {
      result.push(actor.getSnapshot());
    }
    return result;
  }

  public dispose(): void {
    for (const actor of this.actors.values()) {
      actor.dispose();
    }
    this.actors.clear();
    this.pool.dispose();
  }
}
