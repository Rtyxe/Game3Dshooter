import * as THREE from 'three';
import { seededRand } from './textures.js';
import { mergeWallBucketToMesh, pushScaledBox } from './walls.js';

/**
 * Rebuilt Procedural Roof Superstructures (src/map/roofs.js)
 * - Varied parapets: crenellated merlons, flat stone coping, or unfinished rebar/columns
 * - Perimeter roof gutters & clamped vertical downspouts down building corners
 * - Brick chimneys, HVAC spiral/box ducts, mushroom exhaust vents, water tanks on steel stands
 * - Guyed antennas/masts with stay wires, stair penthouses, access hatches, mosque ribbed domes
 * - Tar/gravel patches, dust puddles, stacked broken roof tiles
 */
export function buildBuildingRoof(spec, archetype, matLib, options = {}) {
  const { seed = 101, disposables = [] } = options;
  const rand = seededRand(seed + 713);
  const { x, z, w, d, h } = spec;
  const baseY = spec.baseY ?? 0;
  const roofY = baseY + h;

  const group = new THREE.Group();
  group.name = `Roof_${archetype}`;

  const concreteBucket = [];
  const parapetBucket = [];
  const brickBucket = [];
  const steelBucket = [];
  const rustBucket = [];
  const ironBucket = [];
  const tealBucket = [];
  const terracottaBucket = [];

  // 1. Roof slab + recessed tar/gravel surface patches + dust corner drifts
  pushScaledBox(concreteBucket, w - 0.24, 0.20, d - 0.24, x, roofY - 0.12, z, 0.2);

  const patchCount = 2 + Math.floor(rand() * 3);
  for (let p = 0; p < patchCount; p++) {
    const pw = Math.min(w * 0.45, 1.8 + rand() * 2.5);
    const pd = Math.min(d * 0.45, 1.8 + rand() * 2.5);
    const px = x + (rand() - 0.5) * Math.max(0.5, w - pw - 1.0);
    const pz = z + (rand() - 0.5) * Math.max(0.5, d - pd - 1.0);
    pushScaledBox(concreteBucket, pw, 0.04, pd, px, roofY + 0.005 + p * 0.015, pz, 0.4);
  }

  // 2. Varied Parapets: 'unfinished' (rebar + raw concrete stubs), 'crenellated' (merlons), or 'flat' coping
  if (spec.hasParapet !== false) {
    const pThick = 0.36;
    const pHeight = archetype === 'unfinished' ? 0.55 : archetype === 'warehouse' ? 0.65 : 0.92;

    if (archetype === 'unfinished') {
      // Half-built low parapet walls + protruding corner columns & vertical steel rebar
      pushScaledBox(concreteBucket, w, pHeight, pThick, x, roofY + pHeight * 0.5, z - d * 0.5 + pThick * 0.5, 0.25);
      pushScaledBox(concreteBucket, w * 0.65, pHeight, pThick, x - w * 0.15, roofY + pHeight * 0.5, z + d * 0.5 - pThick * 0.5, 0.25);
      pushScaledBox(concreteBucket, pThick, pHeight, d * 0.72, x - w * 0.5 + pThick * 0.5, roofY + pHeight * 0.5, z, 0.25);

      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const cx = x + sx * (w * 0.5 - 0.28);
          const cz = z + sz * (d * 0.5 - 0.28);
          pushScaledBox(concreteBucket, 0.46, 1.65, 0.46, cx, roofY + 0.82, cz, 0.3);
          for (const rx of [-0.1, 0.1]) {
            for (const rz of [-0.1, 0.1]) {
              const bar = new THREE.CylinderGeometry(0.015, 0.015, 0.9, 5);
              bar.translate(cx + rx, roofY + 2.05, cz + rz);
              rustBucket.push(bar);
            }
          }
        }
      }
    } else {
      // Solid 4-sided parapet walls + coping cap
      pushScaledBox(parapetBucket, w, pHeight, pThick, x, roofY + pHeight * 0.5, z + d * 0.5 - pThick * 0.5, 0.25);
      pushScaledBox(parapetBucket, w, pHeight, pThick, x, roofY + pHeight * 0.5, z - d * 0.5 + pThick * 0.5, 0.25);
      pushScaledBox(parapetBucket, pThick, pHeight, d - pThick * 2, x + w * 0.5 - pThick * 0.5, roofY + pHeight * 0.5, z, 0.25);
      pushScaledBox(parapetBucket, pThick, pHeight, d - pThick * 2, x - w * 0.5 + pThick * 0.5, roofY + pHeight * 0.5, z, 0.25);

      // Coping stones along parapet top
      pushScaledBox(parapetBucket, w + 0.12, 0.1, pThick + 0.12, x, roofY + pHeight + 0.05, z + d * 0.5 - pThick * 0.5, 0.3);
      pushScaledBox(parapetBucket, w + 0.12, 0.1, pThick + 0.12, x, roofY + pHeight + 0.05, z - d * 0.5 + pThick * 0.5, 0.3);

      // Crenellated stepped merlons on mosque/residential rooftops
      if (archetype === 'mosque' || archetype === 'residential') {
        const step = 1.65;
        for (let mx = -w * 0.5 + 0.7; mx <= w * 0.5 - 0.7; mx += step) {
          pushScaledBox(parapetBucket, 0.68, 0.34, pThick + 0.04, x + mx, roofY + pHeight + 0.22, z + d * 0.5 - pThick * 0.5, 0.35);
          pushScaledBox(parapetBucket, 0.68, 0.34, pThick + 0.04, x + mx, roofY + pHeight + 0.22, z - d * 0.5 + pThick * 0.5, 0.35);
        }
      }
    }
  }

  // 3. Perimeter Roof Gutter & Clamped Vertical Downspout down a building corner
  const dsCornerX = x + (rand() > 0.5 ? 1 : -1) * (w * 0.5 - 0.18);
  const dsCornerZ = z + d * 0.5 + 0.06;
  const dsPipe = new THREE.CylinderGeometry(0.055, 0.055, h + 0.2, 6);
  dsPipe.translate(dsCornerX, baseY + h * 0.5, dsCornerZ);
  steelBucket.push(dsPipe);

  // Wall bracket clamps every 3.2m along downspout
  for (let cy = baseY + 1.2; cy < roofY - 0.4; cy += 3.2) {
    pushScaledBox(ironBucket, 0.16, 0.04, 0.12, dsCornerX, cy, dsCornerZ - 0.03);
  }
  // Curved discharge shoe at bottom
  pushScaledBox(steelBucket, 0.12, 0.12, 0.22, dsCornerX, baseY + 0.16, dsCornerZ + 0.08);

  // 4. Mosque Ribbed Teal Dome & Crescent Finial
  if (archetype === 'mosque') {
    const drumR = Math.min(w, d) * 0.28;
    const drum = new THREE.CylinderGeometry(drumR, drumR * 1.04, 1.35, 12);
    drum.translate(x, roofY + 0.68, z);
    parapetBucket.push(drum);

    const dome = new THREE.SphereGeometry(drumR * 0.98, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6);
    dome.translate(x, roofY + 1.32, z);
    tealBucket.push(dome);

    const finial = new THREE.CylinderGeometry(0.03, 0.055, 1.35, 5);
    finial.translate(x, roofY + drumR * 0.95 + 1.9, z);
    ironBucket.push(finial);
  }

  // 5. Staircase Penthouse / Roof Access Hatch
  if (w >= 9 && d >= 8 && archetype !== 'unfinished' && archetype !== 'mosque') {
    if (rand() < 0.65) {
      // Masonry stair penthouse with iron access door
      const phW = 2.4;
      const phD = 2.8;
      const phH = 2.15;
      const px = x - w * 0.24;
      const pz = z - d * 0.2;
      pushScaledBox(parapetBucket, phW, phH, phD, px, roofY + phH * 0.5, pz, 0.28);
      pushScaledBox(parapetBucket, phW + 0.18, 0.14, phD + 0.18, px, roofY + phH + 0.07, pz, 0.3);
      pushScaledBox(ironBucket, 0.9, 1.85, 0.08, px, roofY + 0.92, pz + phD * 0.5 + 0.02);
    } else {
      // Steel roof access hatch
      pushScaledBox(ironBucket, 1.1, 0.24, 1.1, x + w * 0.18, roofY + 0.12, z);
    }
  }

  // 6. Brick Chimneys, HVAC Ducts & Mushroom Exhaust Vents
  if (archetype === 'residential' || archetype === 'shop' || rand() < 0.55) {
    const chX = x + (rand() - 0.5) * Math.max(1, w * 0.45);
    const chZ = z - d * 0.25;
    pushScaledBox(brickBucket, 0.62, 1.45, 0.62, chX, roofY + 0.72, chZ, 0.4);
    pushScaledBox(parapetBucket, 0.74, 0.1, 0.74, chX, roofY + 1.48, chZ, 0.35);
    const flue = new THREE.CylinderGeometry(0.11, 0.13, 0.32, 6);
    flue.translate(chX, roofY + 1.66, chZ);
    terracottaBucket.push(flue);
  }

  if (spec.rooftopProps?.includes('vent') || archetype === 'warehouse' || archetype === 'office' || archetype === 'shop') {
    const hx = x + w * 0.15;
    const hz = z + d * 0.12;
    pushScaledBox(steelBucket, 1.35, 0.85, 1.1, hx, roofY + 0.43, hz);
    // Horizontal galvanized duct run + elbow
    pushScaledBox(steelBucket, Math.min(w * 0.45, 3.2), 0.36, 0.38, hx - 1.4, roofY + 0.32, hz);
    // Mushroom exhaust vent
    const stem = new THREE.CylinderGeometry(0.14, 0.16, 0.48, 6);
    stem.translate(hx + 1.35, roofY + 0.24, hz - 0.6);
    const cap = new THREE.ConeGeometry(0.32, 0.18, 8);
    cap.translate(hx + 1.35, roofY + 0.54, hz - 0.6);
    steelBucket.push(stem, cap);
  }

  // 7. Elevated Water Tank on Steel Frame Stand
  if (spec.rooftopProps?.includes('tank') || archetype === 'residential' || archetype === 'courtyard') {
    const tx = x + w * 0.24;
    const tz = z - d * 0.18;
    for (const lx of [-0.52, 0.52]) {
      for (const lz of [-0.52, 0.52]) {
        pushScaledBox(ironBucket, 0.08, 1.25, 0.08, tx + lx, roofY + 0.625, tz + lz);
      }
    }
    pushScaledBox(ironBucket, 1.18, 0.08, 1.18, tx, roofY + 1.26, tz);
    const tankGeo = new THREE.CylinderGeometry(0.64, 0.64, 1.45, 10);
    tankGeo.translate(tx, roofY + 2.02, tz);
    steelBucket.push(tankGeo);
    const lidGeo = new THREE.ConeGeometry(0.66, 0.22, 10);
    lidGeo.translate(tx, roofY + 2.84, tz);
    steelBucket.push(lidGeo);
  }

  // 8. Rooftop AC Condensers
  if (spec.rooftopProps?.includes('ac') || archetype === 'office' || archetype === 'shop') {
    const acCount = w > 14 ? 2 : 1;
    for (let a = 0; a < acCount; a++) {
      const ax = x - w * 0.18 + a * 1.45;
      const az = z + d * 0.18;
      pushScaledBox(steelBucket, 0.92, 0.62, 0.48, ax, roofY + 0.35, az);
      pushScaledBox(ironBucket, 0.4, 0.4, 0.04, ax - 0.14, roofY + 0.35, az + 0.25);
    }
  }

  // 9. Guyed Antenna Mast + Satellite Dish
  if (spec.rooftopProps?.includes('antenna') || rand() < 0.6) {
    const mx = x - w * 0.32;
    const mz = z + d * 0.26;
    const mastH = 3.4 + rand() * 1.6;
    const mast = new THREE.CylinderGeometry(0.032, 0.045, mastH, 5);
    mast.translate(mx, roofY + mastH * 0.5, mz);
    steelBucket.push(mast);

    // Crossbar dipoles
    for (const dy of [mastH * 0.72, mastH * 0.88]) {
      pushScaledBox(steelBucket, 0.95, 0.025, 0.025, mx, roofY + dy, mz);
    }
    // 3 diagonal stay wires anchoring mast down to roof (lightweight 4-sided open cylinders)
    const upVec = new THREE.Vector3(0, 1, 0);
    for (let k = 0; k < 3; k++) {
      const ang = (k / 3) * Math.PI * 2 + 0.4;
      const anchor = new THREE.Vector3(mx + Math.cos(ang) * 1.15, roofY + 0.06, mz + Math.sin(ang) * 1.15);
      const top = new THREE.Vector3(mx, roofY + mastH * 0.68, mz);
      const dir = top.clone().sub(anchor);
      const len = dir.length();
      const wire = new THREE.CylinderGeometry(0.01, 0.01, len, 4, 1, true);
      wire.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(upVec, dir.normalize()));
      wire.translate((top.x + anchor.x) * 0.5, (top.y + anchor.y) * 0.5, (top.z + anchor.z) * 0.5);
      ironBucket.push(wire);
    }
  }

  if (spec.rooftopProps?.includes('dish') || rand() < 0.5) {
    const dx = x + w * 0.28;
    const dz = z + d * 0.28;
    const dishPost = new THREE.CylinderGeometry(0.035, 0.045, 0.65, 5);
    dishPost.translate(dx, roofY + 0.32, dz);
    steelBucket.push(dishPost);
    const dishBowl = new THREE.SphereGeometry(0.45, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.35);
    dishBowl.rotateX(Math.PI * 0.32);
    dishBowl.translate(dx, roofY + 0.72, dz);
    steelBucket.push(dishBowl);
  }

  // 10. Stacked Terracotta Broken Roof Tiles Pile on Corner
  if (rand() < 0.55) {
    const tx = x - w * 0.3;
    const tz = z - d * 0.3;
    for (let t = 0; t < 4; t++) {
      pushScaledBox(
        terracottaBucket,
        0.34,
        0.045,
        0.24,
        tx + (t % 2) * 0.24,
        roofY + 0.03 + Math.floor(t / 2) * 0.05,
        tz + (t % 2) * 0.14,
        0.5,
      );
    }
  }

  // Merge buckets cleanly into the roof group
  mergeWallBucketToMesh(concreteBucket, matLib.concreteMat, group, disposables, { meshName: 'roof_concrete' });
  mergeWallBucketToMesh(parapetBucket, matLib.corniceMat, group, disposables, { meshName: 'roof_parapet' });
  mergeWallBucketToMesh(brickBucket, matLib.exposedBrickMat, group, disposables, { meshName: 'roof_brick' });
  mergeWallBucketToMesh(steelBucket, matLib.cleanSteelMat, group, disposables, { meshName: 'roof_steel' });
  mergeWallBucketToMesh(rustBucket, matLib.rustySteelMat, group, disposables, { meshName: 'roof_rust' });
  mergeWallBucketToMesh(ironBucket, matLib.wroughtIronMat, group, disposables, { meshName: 'roof_iron' });
  mergeWallBucketToMesh(tealBucket, matLib.tealShutterMat, group, disposables, { meshName: 'roof_dome' });
  mergeWallBucketToMesh(terracottaBucket, matLib.terracottaMat, group, disposables, { meshName: 'roof_tiles' });

  return group;
}
