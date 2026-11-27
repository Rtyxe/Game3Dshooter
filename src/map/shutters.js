import * as THREE from 'three';
import { seededRand } from './textures.js';

/**
 * Volumetric Wooden Plank Window Shutters (src/map/shutters.js)
 * Rebuilt from scratch to eliminate flat/furry textures:
 * - Individual beveled vertical wooden planks (3.2cm thick) with 4mm physical air gaps
 * - 2-3 horizontal cross-battens + diagonal Z-brace
 * - Wrought-iron strap hinges, pivot pins & slide latch bolts
 * - 5 realistic states: 'closed' | 'ajar' | 'wide_open' | 'hanging' | 'detached'
 */

export const SHUTTER_STATES = ['closed', 'ajar', 'wide_open', 'hanging', 'detached'];

export function resolveShutterWoodMaterial(color, matLib) {
  if (color === 'teal') return matLib.tealShutterMat;
  if (color === 'blue') return matLib.blueShutterMat;
  if (color === 'olive') return matLib.oliveShutterMat || matLib.tealShutterMat;
  return matLib.woodMat;
}

/**
 * Builds a single hinged shutter leaf pivoted at its outer vertical hinge edge (x = 0).
 * side = -1 (left leaf, extends +X toward center) or +1 (right leaf, extends -X toward center).
 */
export function buildDetailedShutterLeaf({
  leafW,
  leafH,
  side = -1,
  woodMat,
  ironMat,
  rand = Math.random,
  disposables = [],
}) {
  const leafPivot = new THREE.Group();
  const dir = side < 0 ? 1 : -1; // direction from hinge edge toward window center
  const plankCount = Math.max(3, Math.round(leafW / 0.11));
  const gap = 0.005;
  const plankW = (leafW - gap * (plankCount - 1)) / plankCount;
  const plankThick = 0.032;

  const plankGeo = new THREE.BoxGeometry(plankW, leafH, plankThick);
  disposables.push(plankGeo);

  for (let p = 0; p < plankCount; p++) {
    const px = dir * (plankW * 0.5 + p * (plankW + gap));
    const plank = new THREE.Mesh(plankGeo, woodMat);
    // Tiny organic twist/offset per plank so each board catches directional sunlight distinctly
    plank.position.set(px, 0, (rand() - 0.5) * 0.003);
    plank.rotation.z = (rand() - 0.5) * 0.006;
    plank.castShadow = true;
    plank.receiveShadow = true;
    leafPivot.add(plank);
  }

  // Horizontal cross-battens (top, bottom, and optional middle for tall shutters)
  const battenH = 0.068;
  const battenThick = 0.024;
  const battenGeo = new THREE.BoxGeometry(leafW * 0.94, battenH, battenThick);
  const battenYs = leafH > 1.35 ? [-leafH * 0.36, 0, leafH * 0.36] : [-leafH * 0.35, leafH * 0.35];
  disposables.push(battenGeo);

  for (const by of battenYs) {
    const batten = new THREE.Mesh(battenGeo, woodMat);
    batten.position.set(dir * leafW * 0.5, by, plankThick * 0.5 + battenThick * 0.45);
    batten.castShadow = true;
    batten.receiveShadow = true;
    leafPivot.add(batten);
  }

  // Diagonal Z-brace between top and bottom battens
  const braceSpanY = leafH * 0.68;
  const braceSpanX = leafW * 0.82;
  const braceLen = Math.hypot(braceSpanX, braceSpanY);
  const braceGeo = new THREE.BoxGeometry(0.052, braceLen, 0.02);
  const brace = new THREE.Mesh(braceGeo, woodMat);
  brace.position.set(dir * leafW * 0.5, 0, plankThick * 0.5 + battenThick * 0.32);
  brace.rotation.z = dir * Math.atan2(braceSpanX, braceSpanY);
  brace.castShadow = true;
  leafPivot.add(brace);
  disposables.push(braceGeo);

  // Forged iron strap hinges + hinge pin barrels + slide latch bolt
  const strapLen = Math.min(leafW * 0.72, 0.34);
  const strapGeo = new THREE.BoxGeometry(strapLen, 0.032, 0.012);
  const pinGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.065, 8);
  disposables.push(strapGeo, pinGeo);

  for (const hy of [-leafH * 0.36, leafH * 0.36]) {
    const strap = new THREE.Mesh(strapGeo, ironMat);
    strap.position.set(dir * strapLen * 0.5, hy, plankThick * 0.5 + battenThick + 0.004);
    strap.castShadow = true;
    leafPivot.add(strap);

    const pin = new THREE.Mesh(pinGeo, ironMat);
    pin.position.set(0, hy, plankThick * 0.5 + 0.008);
    leafPivot.add(pin);
  }

  // Latch bar & ring handle near center meeting edge
  const latchGeo = new THREE.BoxGeometry(0.085, 0.022, 0.018);
  const latch = new THREE.Mesh(latchGeo, ironMat);
  latch.position.set(dir * (leafW - 0.055), -0.04, plankThick * 0.5 + battenThick + 0.008);
  leafPivot.add(latch);
  disposables.push(latchGeo);

  return leafPivot;
}

/**
 * Attaches left & right shutters around an opening centered at (0, 0, 0) in local window space
 * (exterior face at z = 0). Supports all 5 states.
 */
export function buildWindowShutters(spec, matLib, disposables = []) {
  const {
    w = 1.15,
    h = 1.48,
    shutterColor = 'teal',
    shutterLeftState = 'ajar',
    shutterRightState = 'wide_open',
    seed = 101,
  } = spec;

  const group = new THREE.Group();
  group.name = 'WindowShuttersGroup';

  const rand = seededRand(seed + 41);
  const woodMat = resolveShutterWoodMaterial(shutterColor, matLib);
  const ironMat = matLib.wroughtIronMat;

  const leafW = Math.max(0.28, w * 0.49);
  const leafH = Math.max(0.55, h * 0.94);
  const hingeZ = 0.025;

  const placeLeaf = (side, state) => {
    const leaf = buildDetailedShutterLeaf({
      leafW,
      leafH,
      side,
      woodMat,
      ironMat,
      rand,
      disposables,
    });

    const hingeX = side * (w * 0.5 + 0.025);
    const dir = side < 0 ? 1 : -1; // +1 for left, -1 for right

    if (state === 'detached') {
      // Removed shutter leaning neatly beside the jamb/sill against the exterior wall at ~74°
      leaf.position.set(side * (w * 0.68), -h * 0.5 + leafH * 0.34, 0.22);
      leaf.rotation.set(-0.24, side * 0.14, side * 0.07);
      group.add(leaf);
      return;
    }

    leaf.position.set(hingeX, 0, hingeZ);

    if (state === 'closed') {
      leaf.rotation.y = dir * 0.02;
    } else if (state === 'ajar') {
      const openAngle = 0.62 + rand() * 0.68; // 35..75 deg ajar
      leaf.rotation.y = -dir * openAngle;
    } else if (state === 'wide_open') {
      // Folded back flat against the masonry wall beside the window + iron wall hook
      leaf.rotation.y = -dir * (Math.PI - 0.14 - rand() * 0.1);
      const hookGeo = new THREE.BoxGeometry(0.06, 0.02, 0.05);
      const hook = new THREE.Mesh(hookGeo, ironMat);
      hook.position.set(hingeX + side * (leafW * 0.85), -leafH * 0.42, 0.02);
      group.add(hook);
      disposables.push(hookGeo);
    } else if (state === 'hanging') {
      // Upper hinge sheared off: hangs crooked by lower hinge pin
      leaf.rotation.y = -dir * (1.85 + rand() * 0.55);
      leaf.rotation.z = side * (0.24 + rand() * 0.12);
      leaf.rotation.x = 0.12;
      leaf.position.y -= 0.08;
    }

    group.add(leaf);
  };

  placeLeaf(-1, shutterLeftState);
  placeLeaf(1, shutterRightState);

  return group;
}
