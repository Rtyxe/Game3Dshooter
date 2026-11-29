import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STAND_HEIGHT,
  resolveHorizontalCollisions,
  sampleFloorHeight,
} from '../engine/physics';
import { buildStaticColliders, getZoneAt } from '../map/layout';
import { DEFAULT_TACTICAL_DEPLOYMENT } from './operativeManager';

test('all default tactical operative spawns are unobstructed by static colliders and grounded', () => {
  const colliders = buildStaticColliders();

  assert.ok(DEFAULT_TACTICAL_DEPLOYMENT.length >= 6);

  for (const cfg of DEFAULT_TACTICAL_DEPLOYMENT) {
    const floorY = sampleFloorHeight(cfg.x, 0, cfg.z);
    const pos = { x: cfg.x, z: cfg.z };
    resolveHorizontalCollisions(pos, floorY, STAND_HEIGHT, colliders);

    const drift = Math.hypot(pos.x - cfg.x, pos.z - cfg.z);
    assert.ok(
      drift < 0.01,
      `Operative ${cfg.callsign} at (${cfg.x}, ${cfg.z}) overlapped static collider (drift=${drift.toFixed(3)}m)`,
    );

    const zone = getZoneAt(cfg.x, floorY, cfg.z);
    assert.ok(zone.length > 0, `Operative ${cfg.callsign} must resolve to a valid map zone`);

    if (cfg.patrolWaypoints) {
      for (const wp of cfg.patrolWaypoints) {
        const wpFloorY = sampleFloorHeight(wp.x, 0, wp.z);
        const wpPos = { x: wp.x, z: wp.z };
        resolveHorizontalCollisions(wpPos, wpFloorY, STAND_HEIGHT, colliders);
        const wpDrift = Math.hypot(wpPos.x - wp.x, wpPos.z - wp.z);
        assert.ok(
          wpDrift < 0.01,
          `Patrol waypoint for ${cfg.callsign} at (${wp.x}, ${wp.z}) overlapped static collider`,
        );
      }
    }
  }
});
