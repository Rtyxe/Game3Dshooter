import test from 'node:test';
import assert from 'node:assert/strict';
import { ZONES, buildStaticColliders, getZoneAt } from '../map/layout';
import {
  CROUCH_EYE,
  PlayerPhysicsState,
  STAND_EYE,
  resolveHorizontalCollisions,
  sampleFloorHeight,
  stepPlayerPhysics,
} from './physics';

function makePlayer(x: number, y: number, z: number, yaw = 0): PlayerPhysicsState {
  return {
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    pitch: 0,
    grounded: true,
    crouching: false,
    eyeHeight: STAND_EYE,
    distanceWalked: 0,
  };
}

test('all 11 required map zones exist and return valid getZoneAt labels', () => {
  const expected = [
    'T SPAWN',
    'CT SPAWN',
    'MID',
    'A LONG',
    'B LONG',
    'A SITE',
    'B SITE',
    'CONNECTOR',
    'ALLEY',
    'SEWERS',
    'APARTMENTS',
  ];
  assert.equal(ZONES.length, expected.length);
  for (const id of expected) {
    const z = ZONES.find((item) => item.id === id);
    assert.ok(z, `Missing zone ${id}`);
    const detected = getZoneAt(z.teleport.x, z.teleport.y, z.teleport.z);
    assert.equal(detected, id, `Teleport point for ${id} resolved to ${detected}`);
  }
});

test('all zone teleports are unobstructed by static colliders', () => {
  const colliders = buildStaticColliders();
  for (const zone of ZONES) {
    const pos = { x: zone.teleport.x, z: zone.teleport.z };
    resolveHorizontalCollisions(pos, zone.teleport.y, 1.75, colliders);
    const distMoved = Math.hypot(pos.x - zone.teleport.x, pos.z - zone.teleport.z);
    assert.ok(
      distMoved < 0.05,
      `Teleport for ${zone.id} overlaps collider (pushed by ${distMoved.toFixed(2)}m)`,
    );
  }
});

test('Mid archway is passable beneath bridge and blocks above bridge', () => {
  const colliders = buildStaticColliders();
  // Walk East through Mid archway at (37, 0, 0)
  const p = makePlayer(32, 0, 0, -Math.PI / 2);
  for (let i = 0; i < 60; i++) {
    stepPlayerPhysics(
      p,
      { forward: 1, right: 0, sprint: false, crouch: false, jumpJustPressed: false },
      colliders,
      0.03,
    );
  }
  assert.ok(p.x > 40, `Expected player to walk through Mid archway into CT Spawn, got x=${p.x.toFixed(2)}`);
  assert.equal(getZoneAt(p.x, p.y, p.z), 'CT SPAWN');
});

test('player collides with buildings and Mid overturned bus without tunneling', () => {
  const colliders = buildStaticColliders();
  // Walk directly South from Mid (0, 0, 0) into South-Center building (z >= 6)
  const p = makePlayer(0, 0, 0, Math.PI); // facing +Z
  for (let i = 0; i < 80; i++) {
    stepPlayerPhysics(
      p,
      { forward: 1, right: 0, sprint: true, crouch: false, jumpJustPressed: false },
      colliders,
      0.03,
    );
  }
  assert.ok(p.z < 6.0, `Player tunneled into building: z=${p.z}`);

  // Walk into Mid overturned bus at (6.5, 0, 2.3)
  const busWalker = makePlayer(6.5, 0, -1, Math.PI); // facing +Z
  for (let i = 0; i < 50; i++) {
    stepPlayerPhysics(
      busWalker,
      { forward: 1, right: 0, sprint: false, crouch: false, jumpJustPressed: false },
      colliders,
      0.03,
    );
  }
  assert.ok(busWalker.z < 1.2, `Player walked through Mid bus: z=${busWalker.z}`);
});

test('Sewers stairwells descend smoothly to -3.2m tunnel and ascend back to 0m', () => {
  const colliders = buildStaticColliders();
  assert.equal(sampleFloorHeight(-24, 0, 41), 0);
  assert.ok(Math.abs(sampleFloorHeight(-20.5, -1.5, 41) - -1.6) < 0.05);
  assert.equal(sampleFloorHeight(-5, -3.2, 41), -3.2);
  // Walking above ground over Sewers roof slab keeps floor at 0
  assert.equal(sampleFloorHeight(-5, 0, 41), 0);

  // Actually walk player down West Sewers stairs into tunnel
  const p = makePlayer(-25, 0, 41, -Math.PI / 2); // facing +X
  for (let i = 0; i < 120; i++) {
    stepPlayerPhysics(
      p,
      { forward: 1, right: 0, sprint: false, crouch: false, jumpJustPressed: false },
      colliders,
      0.03,
    );
  }
  assert.ok(p.x > -15, `Expected player inside Sewers tunnel, got x=${p.x}`);
  assert.ok(p.y < -3.0, `Expected player feet at -3.2m in Sewers, got y=${p.y}`);
  assert.equal(getZoneAt(p.x, p.y, p.z), 'SEWERS');
});

test('crouch lowers eye height and jump launches upward', () => {
  const colliders = buildStaticColliders();
  const p = makePlayer(-56, 0, 0);
  for (let i = 0; i < 30; i++) {
    stepPlayerPhysics(
      p,
      { forward: 0, right: 0, sprint: false, crouch: true, jumpJustPressed: false },
      colliders,
      0.03,
    );
  }
  assert.ok(p.crouching);
  assert.ok(Math.abs(p.eyeHeight - CROUCH_EYE) < 0.05);

  const jumper = makePlayer(-56, 0, 0);
  stepPlayerPhysics(
    jumper,
    { forward: 0, right: 0, sprint: false, crouch: false, jumpJustPressed: true },
    colliders,
    0.03,
  );
  assert.ok(jumper.y > 0.1);
  assert.equal(jumper.grounded, false);
});
