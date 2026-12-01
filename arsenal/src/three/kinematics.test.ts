import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASSET_LIST,
  getAssetMeta,
  damp,
  createInitialRpgState,
  triggerRpgFire,
  stepRpgFireState,
  RPG_FLIGHT_DURATION,
  RPG_RELOAD_DURATION,
  createInitialMinigunState,
  stepMinigunFireState,
  MINIGUN_MAX_SPIN,
} from './kinematics';

test('ASSET_LIST defines all 5 requested models plus overview', () => {
  const ids = ASSET_LIST.map((a) => a.id);
  assert.deepEqual(ids, [
    'all',
    'rpg',
    'minigun',
    'medkit',
    'largeMedkit',
    'jerrycan',
  ]);
  assert.equal(getAssetMeta('rpg').title, 'РПГ-7');
  assert.equal(getAssetMeta('minigun').title, 'Большой миниган');
});

test('damp moves exponentially toward target without overshoot', () => {
  const next = damp(0, 10, 5, 0.016);
  assert.ok(next > 0 && next < 10);
  assert.equal(damp(4, 10, 5, 0), 4);
});

test('RPG firing state machine transitions idle -> firing -> reloading -> idle', () => {
  let state = createInitialRpgState();
  assert.equal(state.phase, 'idle');

  state = triggerRpgFire(state);
  assert.equal(state.phase, 'firing');
  assert.equal(state.shotCount, 1);
  assert.ok(state.recoilOffset < 0);
  assert.equal(state.backblastIntensity, 1);

  // Triggering again while firing should be ignored
  const ignored = triggerRpgFire(state);
  assert.equal(ignored.shotCount, 1);

  // Step through flight duration in 50ms increments
  const steps = Math.ceil(RPG_FLIGHT_DURATION / 0.05) + 1;
  for (let i = 0; i < steps; i++) {
    state = stepRpgFireState(state, 0.05);
  }
  assert.equal(state.phase, 'reloading');
  assert.ok(state.rocketDistance > 10);

  // Step through reload duration
  const reloadSteps = Math.ceil(RPG_RELOAD_DURATION / 0.05) + 1;
  for (let i = 0; i < reloadSteps; i++) {
    state = stepRpgFireState(state, 0.05);
  }
  assert.equal(state.phase, 'idle');
  assert.equal(state.reloadProgress, 1);
});

test('Minigun spins up, fires rounds, heats barrels, and spins down cleanly', () => {
  let state = createInitialMinigunState();
  assert.equal(state.spinSpeed, 0);
  assert.equal(state.totalRoundsFired, 0);

  // Hold trigger for 1 second in 50ms steps
  for (let i = 0; i < 20; i++) {
    state = stepMinigunFireState(state, true, 0.05);
  }

  assert.ok(state.spinSpeed > MINIGUN_MAX_SPIN * 0.8);
  assert.ok(state.totalRoundsFired > 5);
  assert.ok(state.barrelHeat > 0.1);
  assert.ok(state.muzzleFlash > 0);
  assert.ok(state.recoilPitch > 0);

  const firedAtPeak = state.totalRoundsFired;

  // Release trigger and coast down for 3 seconds
  for (let i = 0; i < 60; i++) {
    state = stepMinigunFireState(state, false, 0.05);
  }

  assert.equal(state.spinSpeed, 0);
  assert.equal(state.muzzleFlash, 0);
  assert.ok(state.recoilPitch < 0.001);
  assert.equal(state.totalRoundsFired, firedAtPeak);
});
