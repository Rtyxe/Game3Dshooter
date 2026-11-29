import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Architectural Solid Wall Shell, Cutout Partitioning, Plinth/Quoin Trim & Volumetric Masonry Damage (src/map/walls.js)
 * Guarantees closed, outward-facing THREE.FrontSide volumes with zero missing walls.
 */

export function pushScaledBox(bucket, w, h, d, x, y, z, uvScale = 0.22) {
  if (w <= 0.01 || h <= 0.01 || d <= 0.01) return;
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const pos = g.attributes.position;
  const norm = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    if (ny > 0.5) {
      uv.setXY(i, (pos.getX(i) + w * 0.5) * uvScale, (pos.getZ(i) + d * 0.5) * uvScale);
    } else if (nx > 0.5) {
      uv.setXY(i, (pos.getZ(i) + d * 0.5) * uvScale, (pos.getY(i) + h * 0.5) * uvScale);
    } else {
      uv.setXY(i, (pos.getX(i) + w * 0.5) * uvScale, (pos.getY(i) + h * 0.5) * uvScale);
    }
  }
  g.translate(x, y, z);
  bucket.push(g);
}

/**
 * Partitions a rectangular wall (`span` wide x `wallH` tall) around openings `{ cx, cy, w, h }`
 * into non-overlapping solid segments with zero Z-fighting.
 */
export function computeWallGridAroundOpenings(span, wallH, openings) {
  const halfSpan = span * 0.5;
  if (!openings || openings.length === 0) {
    return [{ x: 0, y: wallH * 0.5, w: span, h: wallH }];
  }

  const ySet = new Set([0, wallH]);
  const clamped = [];
  for (const op of openings) {
    const minY = Math.max(0, op.cy - op.h * 0.5);
    const maxY = Math.min(wallH, op.cy + op.h * 0.5);
    const minX = Math.max(-halfSpan, op.cx - op.w * 0.5);
    const maxX = Math.min(halfSpan, op.cx + op.w * 0.5);
    if (maxY - minY > 0.05 && maxX - minX > 0.05) {
      ySet.add(Number(minY.toFixed(4)));
      ySet.add(Number(maxY.toFixed(4)));
      clamped.push({ minX, maxX, minY, maxY });
    }
  }

  const ys = Array.from(ySet).sort((a, b) => a - b);
  const rects = [];

  for (let yi = 0; yi < ys.length - 1; yi++) {
    const y0 = ys[yi];
    const y1 = ys[yi + 1];
    const bandH = y1 - y0;
    if (bandH < 0.04) continue;
    const bandMidY = (y0 + y1) * 0.5;

    const holes = clamped
      .filter((op) => bandMidY > op.minY && bandMidY < op.maxY)
      .sort((a, b) => a.minX - b.minX);

    let cursorX = -halfSpan;
    for (const h of holes) {
      if (h.minX > cursorX + 0.04) {
        const segW = h.minX - cursorX;
        rects.push({ x: cursorX + segW * 0.5, y: bandMidY, w: segW, h: bandH });
      }
      cursorX = Math.max(cursorX, h.maxX);
    }
    if (halfSpan > cursorX + 0.04) {
      const segW = halfSpan - cursorX;
      rects.push({ x: cursorX + segW * 0.5, y: bandMidY, w: segW, h: bandH });
    }
  }

  return rects;
}

/**
 * Generates closed solid 0.5m exterior wall segments around openings, plus deep dark stone
 * reveals inside every window/door cutout so openings never expose hollow geometry.
 * @param {{
 *   span: number,
 *   wallH: number,
 *   wallT?: number,
 *   openings?: Array<{ cx: number, cy: number, w: number, h: number }>,
 *   faceCenter: THREE.Vector3,
 *   rotY?: number,
 *   wallBucket: THREE.BufferGeometry[],
 *   revealBucket: THREE.BufferGeometry[],
 *   uvScale?: number,
 * }} params
 */
export function buildFacadeWallFace({
  span,
  wallH,
  wallT = 0.5,
  openings = [],
  faceCenter,
  rotY = 0,
  wallBucket,
  revealBucket,
  uvScale = 0.34,
}) {
  const segments = computeWallGridAroundOpenings(span, wallH, openings);
  const m = new THREE.Matrix4();
  const rotM = new THREE.Matrix4().makeRotationY(rotY);
  const transM = new THREE.Matrix4().makeTranslation(faceCenter.x, faceCenter.y, faceCenter.z);
  m.multiplyMatrices(transM, rotM);

  const addWorldBox = (bucket, w, h, d, lx, ly, lz, scale = uvScale) => {
    if (w <= 0.01 || h <= 0.01 || d <= 0.01) return;
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv;
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      const nx = Math.abs(norm.getX(i));
      const ny = Math.abs(norm.getY(i));
      if (ny > 0.5) {
        uv.setXY(i, (pos.getX(i) + w * 0.5) * scale, (pos.getZ(i) + d * 0.5) * scale);
      } else if (nx > 0.5) {
        uv.setXY(i, (pos.getZ(i) + d * 0.5) * scale, (pos.getY(i) + h * 0.5) * scale);
      } else {
        uv.setXY(i, (pos.getX(i) + w * 0.5) * scale, (pos.getY(i) + h * 0.5) * scale);
      }
    }
    g.translate(lx, ly, lz);
    g.applyMatrix4(m);
    bucket.push(g);
  };

  // Wall shell sits from z = -wallT (inner face) to z = 0 (outer face)
  for (const seg of segments) {
    addWorldBox(wallBucket, seg.w, seg.h, wallT, seg.x, seg.y, -wallT * 0.5, uvScale);
  }

  // Solid recessed stone reveal jambs & backing seal inside every opening
  const revealDepth = Math.min(wallT - 0.06, 0.42);
  for (const op of openings) {
    const jThick = 0.055;
    addWorldBox(
      revealBucket,
      jThick,
      op.h,
      revealDepth,
      op.cx - op.w * 0.5 + jThick * 0.5,
      op.cy,
      -revealDepth * 0.5,
      0.34,
    );
    addWorldBox(
      revealBucket,
      jThick,
      op.h,
      revealDepth,
      op.cx + op.w * 0.5 - jThick * 0.5,
      op.cy,
      -revealDepth * 0.5,
      0.34,
    );
    addWorldBox(
      revealBucket,
      op.w,
      jThick,
      revealDepth,
      op.cx,
      op.cy + op.h * 0.5 - jThick * 0.5,
      -revealDepth * 0.5,
      0.34,
    );
    addWorldBox(
      revealBucket,
      op.w,
      jThick,
      revealDepth,
      op.cx,
      op.cy - op.h * 0.5 + jThick * 0.5,
      -revealDepth * 0.5,
      0.34,
    );
  }
}

/**
 * Adds solid architectural plinths, corner pilasters/quoins, rounded corners, belt courses,
 * and dentil cornices to the building buckets.
 */
export function addBuildingArchitecturalTrim({
  spec,
  archetype,
  index = 0,
  plinthBucket,
  corniceBucket,
  wallBucket,
  rand,
}) {
  const { x, z, w, d, h } = spec;
  const baseY = spec.baseY ?? 0;
  const trimEps = ((index % 5) - 2) * 0.008;

  // 1. Stone Plinth (0.65–0.92m tall on ground buildings)
  if (baseY === 0) {
    const plinthH = (archetype === 'mosque' || archetype === 'office' ? 0.88 : 0.68) + trimEps;
    pushScaledBox(plinthBucket, w + 0.14, plinthH, d + 0.14, x, plinthH * 0.5, z, 0.28);
  }

  // 2. Corner Quoins / Pilasters / Rounded Stone Piers
  const useRoundedCorners = archetype === 'mosque' || archetype === 'courtyard' || rand() < 0.25;
  const pilasterW = 0.36;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = x + sx * (w * 0.5 - 0.12);
      const pz = z + sz * (d * 0.5 - 0.12);
      if (useRoundedCorners) {
        const cyl = new THREE.CylinderGeometry(0.28, 0.32, h - 0.04, 10);
        cyl.translate(x + sx * (w * 0.5 - 0.08), baseY + (h - 0.04) * 0.5, z + sz * (d * 0.5 - 0.08));
        corniceBucket.push(cyl);
      } else {
        // Alternating rusticated quoins up the corner (prouder than pilaster so no coplanar overlap)
        const stepH = 0.58;
        for (let qy = 0.72; qy < h - 0.45; qy += stepH * 2) {
          const quoinSize = qy % (stepH * 4) < stepH ? 0.52 : 0.44;
          pushScaledBox(
            corniceBucket,
            quoinSize,
            stepH * 0.92,
            quoinSize,
            x + sx * (w * 0.5 - 0.12),
            baseY + qy + stepH * 0.46,
            z + sz * (d * 0.5 - 0.12),
            0.3,
          );
        }
        pushScaledBox(wallBucket, pilasterW, h - 0.04, pilasterW, px, baseY + (h - 0.04) * 0.5, pz, 0.25);
      }
    }
  }

  // 3. Floor Belt Courses & Dentil Cornices
  const floorH = 3.45;
  const numFloors = Math.max(1, Math.floor(h / floorH));
  for (let f = 1; f < numFloors; f++) {
    const by = baseY + f * floorH + trimEps;
    if (by < h + baseY - 0.55) {
      pushScaledBox(corniceBucket, w + 0.18, 0.16, d + 0.18, x, by, z, 0.26);
    }
  }

  // Crown cornice + dentils slightly below roof line so top never fights parapet/roof slab
  const crownY = baseY + h - 0.16 - Math.abs(trimEps) * 0.5;
  pushScaledBox(corniceBucket, w + 0.28, 0.22, d + 0.28, x, crownY, z, 0.25);
  const dentilSpacing = 0.55;
  for (let dx = -w * 0.5 + 0.6; dx <= w * 0.5 - 0.6; dx += dentilSpacing) {
    pushScaledBox(corniceBucket, 0.18, 0.14, 0.14, x + dx, crownY - 0.16, z + d * 0.5 + 0.08, 0.35);
    pushScaledBox(corniceBucket, 0.18, 0.14, 0.14, x + dx, crownY - 0.16, z - d * 0.5 - 0.08, 0.35);
  }
  for (let dz = -d * 0.5 + 0.6; dz <= d * 0.5 - 0.6; dz += dentilSpacing) {
    pushScaledBox(corniceBucket, 0.14, 0.14, 0.18, x + w * 0.5 + 0.08, crownY - 0.16, z + dz, 0.35);
    pushScaledBox(corniceBucket, 0.14, 0.14, 0.18, x - w * 0.5 - 0.08, crownY - 0.16, z + dz, 0.35);
  }
}

/**
 * Adds 3D protruding masonry stones (InstancedMesh), carved 3D cracks, spalled brick patches,
 * bent rebar, and bricked-up old niches into LOD0 detail group.
 */
export function addWallMicroDamageAndRelief({
  spec,
  archetype,
  matLib,
  rand,
  lod0Group,
  disposables,
}) {
  const { x, z, w, d, h } = spec;
  const baseY = spec.baseY ?? 0;

  // 1. Protruding volumetric stone blocks (1-3cm relief) via InstancedMesh
  const stoneGeo = new THREE.BoxGeometry(0.42, 0.2, 0.045);
  const blockCount = Math.min(44, Math.max(12, Math.floor((w + d) * 0.65)));
  const stoneInst = new THREE.InstancedMesh(stoneGeo, matLib.corniceMat, blockCount);
  const dummy = new THREE.Object3D();

  for (let i = 0; i < blockCount; i++) {
    const side = i % 4;
    const ry = baseY + 0.8 + rand() * Math.max(1.2, h - 1.4);
    const sx = 0.75 + rand() * 0.65;
    const sy = 0.75 + rand() * 0.55;
    const sz = 0.65 + rand() * 0.75; // 1.5 - 3.5cm proud
    if (side === 0) {
      dummy.position.set(x + (rand() - 0.5) * (w - 1.2), ry, z + d * 0.5 + 0.015);
      dummy.rotation.set(0, 0, (rand() - 0.5) * 0.04);
    } else if (side === 1) {
      dummy.position.set(x + (rand() - 0.5) * (w - 1.2), ry, z - d * 0.5 - 0.015);
      dummy.rotation.set(0, Math.PI, (rand() - 0.5) * 0.04);
    } else if (side === 2) {
      dummy.position.set(x + w * 0.5 + 0.015, ry, z + (rand() - 0.5) * (d - 1.2));
      dummy.rotation.set(0, Math.PI / 2, (rand() - 0.5) * 0.04);
    } else {
      dummy.position.set(x - w * 0.5 - 0.015, ry, z + (rand() - 0.5) * (d - 1.2));
      dummy.rotation.set(0, -Math.PI / 2, (rand() - 0.5) * 0.04);
    }
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    stoneInst.setMatrixAt(i, dummy.matrix);
  }
  stoneInst.instanceMatrix.needsUpdate = true;
  stoneInst.computeBoundingSphere();
  stoneInst.castShadow = true;
  stoneInst.receiveShadow = true;
  lod0Group.add(stoneInst);
  disposables.push(stoneGeo);

  // 2. Spalled plaster patches revealing recessed exposed brick + 3D carved cracks + bent rebar
  const patchCount = archetype === 'unfinished' ? 4 : 2;
  const crackMat = matLib.darkConcreteMat;

  for (let p = 0; p < patchCount; p++) {
    const face = p % 2 === 0 ? 'S' : 'E';
    const pw = 0.95 + rand() * 0.85;
    const ph = 0.75 + rand() * 0.65;
    const py = baseY + 1.4 + rand() * Math.max(1.0, h - 2.6);

    const patchGeo = new THREE.BoxGeometry(pw, ph, 0.028);
    const patchMesh = new THREE.Mesh(patchGeo, matLib.exposedBrickMat);
    patchMesh.castShadow = false;
    patchMesh.receiveShadow = true;

    if (face === 'S') {
      const px = x + (rand() - 0.5) * Math.max(1, w - 3.2);
      patchMesh.position.set(px, py, z + d * 0.5 + 0.016);
    } else {
      const pz = z + (rand() - 0.5) * Math.max(1, d - 3.2);
      patchMesh.rotation.y = Math.PI / 2;
      patchMesh.position.set(x + w * 0.5 + 0.016, py, pz);
    }
    lod0Group.add(patchMesh);
    disposables.push(patchGeo);

    const subPatchGeo = new THREE.BoxGeometry(pw * 0.55, ph * 0.58, 0.024);
    const subPatch = new THREE.Mesh(subPatchGeo, matLib.exposedBrickMat);
    subPatch.position.copy(patchMesh.position);
    subPatch.position.y -= ph * 0.24;
    if (face === 'S') {
      subPatch.position.x += pw * 0.28;
      subPatch.position.z += 0.012;
    } else {
      subPatch.position.z += pw * 0.28;
      subPatch.position.x += 0.012;
    }
    subPatch.rotation.copy(patchMesh.rotation);
    subPatch.receiveShadow = true;
    lod0Group.add(subPatch);
    disposables.push(subPatchGeo);

    // 3D stepped masonry crack beside the spalled patch
    const crackSegGeo = new THREE.BoxGeometry(0.035, 0.55, 0.032);
    const crack = new THREE.Mesh(crackSegGeo, crackMat);
    crack.position.copy(patchMesh.position);
    crack.position.y += ph * 0.48;
    if (face === 'S') crack.position.z += 0.008;
    else crack.position.x += 0.008;
    crack.rotation.copy(patchMesh.rotation);
    crack.rotation.z = (rand() - 0.5) * 0.55;
    lod0Group.add(crack);
    disposables.push(crackSegGeo);

    // Exposed bent rebar on damaged / unfinished buildings
    if (archetype === 'unfinished' || rand() < 0.45) {
      const rebarGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.52, 6);
      const rebar = new THREE.Mesh(rebarGeo, matLib.rustySteelMat);
      rebar.position.copy(patchMesh.position);
      rebar.position.y += ph * 0.2;
      if (face === 'S') rebar.position.z += 0.01;
      else rebar.position.x += 0.01;
      rebar.rotation.set(0.25, patchMesh.rotation.y, (rand() - 0.5) * 0.4);
      lod0Group.add(rebar);
      disposables.push(rebarGeo);
    }
  }
}

/**
 * Fallback solid opaque closed wall shell guaranteed never to fail validation.
 */
export function buildFallbackWallShell(spec, mat, parent, disposables) {
  const baseY = spec.baseY ?? 0;
  const geo = new THREE.BoxGeometry(spec.w, spec.h, spec.d);
  geo.translate(spec.x, baseY + spec.h * 0.5, spec.z);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  if (geo.attributes.uv && !geo.attributes.uv2) {
    geo.setAttribute('uv2', geo.attributes.uv.clone());
  }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = `fallback_wall_${spec.x}_${spec.z}`;
  mesh.userData.isWallMesh = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (parent) parent.add(mesh);
  if (disposables) disposables.push(geo);
  return mesh;
}

/**
 * Normalizes and merges a bucket of BufferGeometries cleanly into a single FrontSide Mesh.
 */
export function mergeWallBucketToMesh(
  geos,
  mat,
  parent,
  disposables,
  { castShadow = true, receiveShadow = true, meshName = '', isWallMesh = false } = {},
) {
  if (!geos || geos.length === 0) return null;
  const normalized = [];
  for (const g of geos) {
    const ng = g.index ? g.toNonIndexed() : g;
    if (!ng.attributes.position || ng.attributes.position.count === 0) continue;
    if (!ng.attributes.normal) ng.computeVertexNormals();
    if (!ng.attributes.uv) {
      ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ng.attributes.position.count * 2), 2));
    }
    for (const key of Object.keys(ng.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        ng.deleteAttribute(key);
      }
    }
    normalized.push(ng);
  }
  const merged = normalized.length > 0 ? mergeGeometries(normalized, false) : null;
  const disposedSet = new Set();
  for (const g of geos) {
    if (!disposedSet.has(g)) {
      disposedSet.add(g);
      g.dispose();
    }
  }
  for (const g of normalized) {
    if (!disposedSet.has(g)) {
      disposedSet.add(g);
      g.dispose();
    }
  }
  if (!merged) return null;
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  if (merged.attributes.uv && !merged.attributes.uv2) {
    merged.setAttribute('uv2', merged.attributes.uv.clone());
  }
  const mesh = new THREE.Mesh(merged, mat);
  if (meshName) mesh.name = meshName;
  if (isWallMesh) mesh.userData.isWallMesh = true;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  disposables.push(merged);
  return mesh;
}

/**
 * Collapses nested static Meshes inside a LOD group into 1 merged Mesh per material & shadow config,
 * reducing thousands of per-window/door/trim draw calls down to a single batch while preserving InstancedMeshes.
 * @param {THREE.Group} targetGroup
 * @param {Array<any>} disposables
 * @param {string} [prefix='']
 */
export function mergeGroupMeshesByMaterial(targetGroup, disposables = [], prefix = '') {
  if (!targetGroup) return;
  targetGroup.updateMatrixWorld(true);
  const invRoot = targetGroup.matrixWorld.clone().invert();
  const relMat = new THREE.Matrix4();

  const keptInstanced = [];
  const buckets = new Map();
  const oldGeos = new Set();

  targetGroup.traverse((obj) => {
    if (obj === targetGroup) return;
    if (obj.isInstancedMesh) {
      keptInstanced.push(obj);
      return;
    }
    if (!obj.isMesh || !obj.geometry || !obj.material || Array.isArray(obj.material)) return;
    const mat = obj.material;
    const key = `${mat.uuid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}`;
    let entry = buckets.get(key);
    if (!entry) {
      entry = {
        mat,
        castShadow: obj.castShadow,
        receiveShadow: obj.receiveShadow,
        geos: [],
      };
      buckets.set(key, entry);
    }

    relMat.multiplyMatrices(invRoot, obj.matrixWorld);
    const baseGeo = obj.geometry;
    oldGeos.add(baseGeo);
    const ng = baseGeo.index ? baseGeo.toNonIndexed() : baseGeo.clone();
    if (!ng.attributes.position || ng.attributes.position.count === 0) {
      ng.dispose();
      return;
    }
    ng.applyMatrix4(relMat);
    if (!ng.attributes.normal) ng.computeVertexNormals();
    if (!ng.attributes.uv) {
      ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ng.attributes.position.count * 2), 2));
    }
    for (const attr of Object.keys(ng.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
        ng.deleteAttribute(attr);
      }
    }
    entry.geos.push(ng);
  });

  if (buckets.size === 0) return;

  // Clear child hierarchy & re-attach preserved InstancedMeshes
  while (targetGroup.children.length > 0) {
    targetGroup.remove(targetGroup.children[0]);
  }
  for (const inst of keptInstanced) {
    targetGroup.add(inst);
  }
  for (const g of oldGeos) {
    g.dispose();
  }

  let idx = 0;
  for (const entry of buckets.values()) {
    if (entry.geos.length === 0) continue;
    const merged = mergeGeometries(entry.geos, false);
    for (const g of entry.geos) g.dispose();
    if (!merged) continue;
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    if (merged.attributes.uv && !merged.attributes.uv2) {
      merged.setAttribute('uv2', merged.attributes.uv.clone());
    }
    const mesh = new THREE.Mesh(merged, entry.mat);
    mesh.name = `${prefix || targetGroup.name}_m${idx++}`;
    mesh.castShadow = entry.castShadow;
    mesh.receiveShadow = entry.receiveShadow;
    targetGroup.add(mesh);
    disposables.push(merged);
  }
}
