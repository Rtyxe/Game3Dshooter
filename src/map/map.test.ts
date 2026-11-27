import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { computeWallGridAroundOpenings } from './walls.js';
import { BUILDING_ARCHETYPES, assignBuildingArchetype } from './buildingFactory.js';
import { WINDOW_TYPES, buildDetailedWindow } from './windows.js';
import { SHUTTER_STATES, buildWindowShutters } from './shutters.js';
import { DOOR_TYPES, buildDetailedDoor } from './doors.js';
import { buildAnchoredBalcony } from './balconies.js';
import { buildBuildingRoof } from './roofs.js';
import { groundHeightAt } from './streets.js';
import { PROP_TYPE_CATALOG } from './props.js';
import { QUALITY_PRESETS, validateBuildingWalls } from './lod.js';
import { buildTextureLibrary } from './textures.js';
import { buildMaterialLibrary } from './materials.js';
import { buildBuildings } from './buildings.js';

test('computeWallGridAroundOpenings cuts exact non-overlapping segments with zero gap loss', () => {
  const span = 12;
  const wallH = 6;
  const openings = [
    { cx: -3, cy: 2.2, w: 1.2, h: 1.5 },
    { cx: 3, cy: 2.2, w: 1.2, h: 1.5 },
    { cx: 0, cy: 1.15, w: 1.3, h: 2.3 },
  ];

  const segments = computeWallGridAroundOpenings(span, wallH, openings);
  assert.ok(segments.length >= 6, 'should partition facade into solid bands and piers around openings');

  const solidArea = segments.reduce((sum, s) => sum + s.w * s.h, 0);
  const openingArea = openings.reduce((sum, o) => sum + o.w * o.h, 0);
  const totalArea = span * wallH;
  assert.ok(
    Math.abs(solidArea + openingArea - totalArea) < 0.01,
    `expected solidArea (${solidArea}) + openingArea (${openingArea}) == ${totalArea}`,
  );

  for (let i = 0; i < segments.length; i++) {
    for (let j = i + 1; j < segments.length; j++) {
      const a = segments[i];
      const b = segments[j];
      const overlapX = Math.abs(a.x - b.x) < (a.w + b.w) * 0.5 - 0.001;
      const overlapY = Math.abs(a.y - b.y) < (a.h + b.h) * 0.5 - 0.001;
      assert.equal(overlapX && overlapY, false, 'solid wall segments must never overlap');
    }
  }
});

test('groundHeightAt keeps sewers stairwells, rooms, and sites level at Y = 0 while undulating outdoors', () => {
  assert.equal(groundHeightAt(-20.5, 41), 0);
  assert.equal(groundHeightAt(11.5, 41), 0);
  assert.equal(groundHeightAt(35, -35), 0);
  assert.equal(groundHeightAt(43, 31), 0);
  assert.equal(groundHeightAt(55, 0), 0);
  assert.equal(groundHeightAt(-31, -39), 0);

  assert.ok(groundHeightAt(110, 95) > 1.5, 'outer desert dunes must rise above street plane');
  const midY = groundHeightAt(-4, 1.5);
  assert.ok(midY >= -0.12 && midY <= 0.12, `street elevation (${midY}) must stay playable`);
});

test('PROP_TYPE_CATALOG contains >= 80 distinct procedural prop types', () => {
  const unique = new Set(PROP_TYPE_CATALOG);
  assert.ok(unique.size >= 80, `expected >= 80 distinct prop types, got ${unique.size}`);
});

test('QUALITY_PRESETS scales lod0Dist and lod1Dist monotonically from low to ultra', () => {
  const tiers = ['low', 'medium', 'high', 'ultra'] as const;
  for (let i = 1; i < tiers.length; i++) {
    const prev = QUALITY_PRESETS[tiers[i - 1]];
    const curr = QUALITY_PRESETS[tiers[i]];
    assert.ok(curr.lod0Dist > prev.lod0Dist, `${tiers[i]} lod0Dist must exceed ${tiers[i - 1]}`);
    assert.ok(curr.lod1Dist > prev.lod1Dist, `${tiers[i]} lod1Dist must exceed ${tiers[i - 1]}`);
  }
});

test('assignBuildingArchetype assigns coherent Dust 2 architectural archetypes', () => {
  assert.equal(BUILDING_ARCHETYPES.length, 8);
  assert.equal(assignBuildingArchetype(0, { x: 0, z: 0, w: 12, d: 12, h: 9, signText: 'MATJAR' }), 'shop');
  assert.equal(assignBuildingArchetype(1, { x: 0, z: 0, w: 14, d: 12, h: 12, signText: 'APTS' }), 'residential');
  assert.equal(assignBuildingArchetype(2, { x: 0, z: 0, w: 22, d: 18, h: 11 }), 'warehouse');
  assert.equal(assignBuildingArchetype(11, { x: 0, z: 0, w: 14, d: 14, h: 10 }), 'mosque');
  assert.equal(assignBuildingArchetype(20, { x: 0, z: 0, w: 12, d: 12, h: 10 }), 'unfinished');
});

test('all 11 WINDOW_TYPES, 5 SHUTTER_STATES, 5 DOOR_TYPES, balconies & roofs construct valid geometry', () => {
  assert.equal(WINDOW_TYPES.length, 11);
  assert.equal(SHUTTER_STATES.length, 5);
  assert.equal(DOOR_TYPES.length, 5);

  const texLib = buildTextureLibrary(null, { quality: 'high', isSoftwareGl: false });
  const matLib = buildMaterialLibrary(texLib, { quality: 'high', isSoftwareGl: false });
  const disposables: { dispose: () => void }[] = [];

  for (const wType of WINDOW_TYPES) {
    const win = buildDetailedWindow(
      { type: wType, w: 1.2, h: 1.45, hasShutters: true, hasGrille: true, hasAC: true, use3DRoom: true },
      matLib,
      disposables,
    );
    assert.ok(win.children.length > 0, `window type ${wType} must produce meshes`);
  }

  for (const sState of SHUTTER_STATES) {
    const sh = buildWindowShutters(
      { w: 1.2, h: 1.45, leftState: sState, rightState: sState, color: 'teal' },
      matLib,
      disposables,
    );
    assert.ok(sh instanceof THREE.Group);
  }

  for (const dType of DOOR_TYPES) {
    const door = buildDetailedDoor({ type: dType, w: 1.4, h: 2.35, hasCanopy: true }, matLib, disposables);
    assert.ok(door.children.length > 0, `door type ${dType} must produce meshes`);
  }

  const balcony = buildAnchoredBalcony({ width: 3.4, depth: 1.3, hasDoor: true, hasPots: true }, matLib, disposables);
  assert.ok(balcony.children.length > 0);

  const roof = buildBuildingRoof({ x: 0, z: 0, w: 12, d: 10, h: 8 }, 'mosque', matLib, { seed: 42, disposables });
  assert.ok(roof.children.length > 0);

  for (const d of disposables) d.dispose();
  for (const d of matLib.disposables) d.dispose();
  for (const d of texLib.disposables) d.dispose();
});

test('all 24 buildings build valid FrontSide wall meshes with non-zero triangles and finite bounding boxes', () => {
  const texLib = buildTextureLibrary(null, { quality: 'high', isSoftwareGl: false });
  const matLib = buildMaterialLibrary(texLib, { quality: 'high', isSoftwareGl: false });
  const built = buildBuildings(texLib, matLib);
  const audit = validateBuildingWalls(built.buildingEntries, matLib.fallbackWallMat);

  assert.equal(audit.total, 24, 'expected 24 buildings in map layout');
  assert.equal(audit.failed, 0, `expected 0 failed buildings, got: ${JSON.stringify(audit.details.filter((d) => !d.ok))}`);
  assert.equal(audit.passed, 24);

  for (const rec of built.buildingEntries) {
    const wallMesh = rec.entry.wallMesh;
    assert.ok(wallMesh, `${rec.id} must have a wallMesh`);
    const mat = Array.isArray(wallMesh.material) ? wallMesh.material[0] : wallMesh.material;
    assert.equal(mat.side, 0, `${rec.id} wall material must stay THREE.FrontSide (0), not DoubleSide`);
    assert.equal(mat.transparent, false, `${rec.id} wall material must remain opaque`);
  }

  for (const d of built.disposables) d.dispose();
  for (const b of built.buildingEntries) {
    for (const d of b.entry.disposables) d.dispose();
  }
  for (const d of matLib.disposables) d.dispose();
  for (const d of texLib.disposables) d.dispose();
});
