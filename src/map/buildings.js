import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  BUILDINGS,
  PASSABLE_ROOMS,
  PERIMETER_WALLS,
} from './layout';
import { createSignMaterial } from './textures.js';
import { buildFallbackWallShell, pushScaledBox } from './walls.js';
import { buildProceduralBuilding } from './buildingFactory.js';

function mergeBucket(geos, mat, parent, disposables, castShadow = true, receiveShadow = true, meshName = '') {
  if (!geos || geos.length === 0) return null;
  const normalized = [];
  for (const g of geos) {
    const ng = g.index ? g.toNonIndexed() : g;
    if (!ng.attributes.position || ng.attributes.position.count === 0) continue;
    if (!ng.attributes.normal) ng.computeVertexNormals();
    if (!ng.attributes.uv) {
      ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ng.attributes.position.count * 2), 2));
    }
    for (const attr of Object.keys(ng.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
        ng.deleteAttribute(attr);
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
  if (!merged) {
    console.warn(`[buildings] mergeGeometries returned null for "${meshName || 'bucket'}"`);
    return null;
  }
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  if (merged.attributes.uv && !merged.attributes.uv2) {
    merged.setAttribute('uv2', merged.attributes.uv.clone());
  }
  const mesh = new THREE.Mesh(merged, mat);
  if (meshName) mesh.name = meshName;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  disposables.push(merged);
  return mesh;
}

function disposeGroupResources(obj) {
  obj.traverse((child) => {
    if (child.isMesh) {
      child.geometry?.dispose?.();
    }
  });
}

/**
 * Builds all playable map buildings, passable interiors, Mid-CT sculpted stone archway,
 * Apartments walkable balcony & stairs, perimeter fortified walls, horizon skyline + Minaret,
 * and overhead catenary cables.
 *
 * Exposes `buildingEntries` for LOD switching and live seed regeneration (`rebuild(newSeed)`).
 */
export function buildBuildings(texLib, matLib, options = {}) {
  const { customSeeds = null } = options;
  const group = new THREE.Group();
  group.name = 'BuildingsGroup';

  const buildingsContainer = new THREE.Group();
  buildingsContainer.name = 'ProceduralBuildingsContainer';
  group.add(buildingsContainer);

  const staticExtrasGroup = new THREE.Group();
  staticExtrasGroup.name = 'BuildingsExtrasGroup';
  group.add(staticExtrasGroup);

  const disposables = [];
  const interiorLights = [];
  const buildingEntries = [];

  const signFactory = (text) =>
    createSignMaterial(text, texLib.maxAniso || 4, texLib.signMaterials, texLib.disposables);

  // 1. Primary Architectural Buildings via buildingFactory.js
  const ensureBuildingWallsReady = (builtObj, spec, idx) => {
    let hasWallTriangles = false;
    builtObj.group.traverse((obj) => {
      if (obj.isMesh && obj.userData?.isWallMesh && obj.geometry?.attributes?.position?.count > 0) {
        hasWallTriangles = true;
      }
    });
    if (!hasWallTriangles) {
      console.warn(`[buildings] Building #${idx} (${builtObj.group.name}) missing wall mesh; generating fallback wall shell.`);
      builtObj.wallMesh = buildFallbackWallShell(
        spec,
        matLib.fallbackWallMat || matLib.wallMaterials[0],
        builtObj.group,
        builtObj.disposables,
      );
    }
  };

  BUILDINGS.forEach((spec, idx) => {
    const initialSeed = customSeeds?.[idx] ?? 1100 + idx * 137;
    const tagBuildingDevItem = (builtObj) => {
      builtObj.group.userData.devItem = {
        id: `bld-${idx}`,
        name: spec.signText ? `Building #${idx} (${spec.signText})` : `Building #${idx} (${builtObj.archetype})`,
        category: 'building',
        colliderId: `bld-${idx}`,
        x: spec.x,
        y: spec.baseY ?? 0,
        z: spec.z,
      };
    };
    let built = buildProceduralBuilding(spec, idx, matLib, signFactory, { seed: initialSeed });
    ensureBuildingWallsReady(built, spec, idx);
    tagBuildingDevItem(built);
    buildingsContainer.add(built.group);

    const record = {
      id: `bld-${idx}`,
      index: idx,
      spec,
      archetype: built.archetype,
      seed: built.seed,
      entry: built,
      rebuild: (nextSeed) => {
        const fresh = buildProceduralBuilding(spec, idx, matLib, signFactory, { seed: nextSeed });
        ensureBuildingWallsReady(fresh, spec, idx);
        tagBuildingDevItem(fresh);
        fresh.group.visible = built.group.visible;
        buildingsContainer.remove(built.group);
        disposeGroupResources(built.group);
        for (const d of built.disposables) d.dispose();
        buildingsContainer.add(fresh.group);
        built = fresh;
        record.entry = fresh;
        record.seed = fresh.seed;
        record.archetype = fresh.archetype;
        return fresh;
      },
    };
    buildingEntries.push(record);
  });

  // Static buckets for architectural landmarks, rooms, perimeter, skyline & wires
  const wallBuckets = [0, 1, 2, 3].map(() => []);
  const plinthBucket = [];
  const corniceBucket = [];
  const darkJambBucket = [];
  const woodBucket = [];
  const ironBucket = [];
  const concreteBucket = [];
  const interiorFloorBucket = [];
  const tealBucket = [];
  const wireBucket = [];

  // 2. Mid-CT Gatehouse Sculpted Stone Archway Underpass (inset cleanly inside B21/B22/B23)
  const archSpan = 9.36;
  const archShape = new THREE.Shape();
  archShape.moveTo(-archSpan / 2, 0);
  archShape.lineTo(-archSpan / 2, 4.12);
  archShape.lineTo(archSpan / 2, 4.12);
  archShape.lineTo(archSpan / 2, 0);
  archShape.lineTo(3.4, 0);
  archShape.absarc(0, 2.1, 3.4, 0, Math.PI, false);
  archShape.lineTo(-3.4, 0);
  archShape.closePath();

  const archGeo = new THREE.ExtrudeGeometry(archShape, {
    depth: 7.72,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
    curveSegments: 18,
  });
  archGeo.rotateY(Math.PI / 2);
  archGeo.translate(33.14, 0, 0);
  archGeo.computeBoundingBox();
  archGeo.computeBoundingSphere();
  if (archGeo.attributes.uv && !archGeo.attributes.uv2) {
    archGeo.setAttribute('uv2', archGeo.attributes.uv.clone());
  }
  const archMesh = new THREE.Mesh(archGeo, matLib.wallMaterials[1]);
  archMesh.name = 'mid_ct_arch_walls';
  archMesh.userData.isWallMesh = true;
  archMesh.castShadow = true;
  archMesh.receiveShadow = true;
  staticExtrasGroup.add(archMesh);
  disposables.push(archGeo);

  // Sculpted stone voussoir trim & keystone proud of West & East arch faces
  for (const ax of [33.0, 41.0]) {
    for (let i = 0; i < 11; i++) {
      const a = Math.PI * (0.08 + (i / 10) * 0.84);
      const isKey = i === 5;
      const vGeo = new THREE.BoxGeometry(isKey ? 0.26 : 0.17, isKey ? 0.44 : 0.31, isKey ? 0.48 : 0.37);
      vGeo.rotateX(a - Math.PI / 2);
      vGeo.translate(ax, 2.1 + Math.sin(a) * 3.5, Math.cos(a) * 3.5);
      (isKey ? darkJambBucket : corniceBucket).push(vGeo);
    }
    for (const az of [-4.05, 4.05]) {
      pushScaledBox(plinthBucket, 0.96, 0.95, 1.36, ax, 0.475, az, 0.3);
    }
  }

  // 3. Apartments Walkable Balcony & Exterior Stairs (Z = -40.5..-38.2, Y = 0 -> 3.6)
  pushScaledBox(concreteBucket, 58, 0.28, 2.4, -19, 3.48, -39.35, 0.25);
  for (let x = -46; x <= 8; x += 4.5) {
    pushScaledBox(darkJambBucket, 0.26, 0.48, 2.0, x, 3.12, -39.55, 0.3);
  }
  pushScaledBox(ironBucket, 58, 0.06, 0.06, -19, 4.46, -38.24);
  pushScaledBox(ironBucket, 58, 0.04, 0.04, -19, 3.66, -38.24);
  for (let x = -47.5; x <= 9.5; x += 0.9) {
    const isPost = Math.abs((x + 47.5) % 4.5) < 0.5;
    pushScaledBox(ironBucket, isPost ? 0.07 : 0.025, 0.92, isPost ? 0.07 : 0.025, x, 4.02, -38.24);
  }
  const aptSteps = 14;
  for (let s = 0; s < aptSteps; s++) {
    const sx = -34 + (s + 0.5) * (6 / aptSteps);
    const sh = ((s + 1) / aptSteps) * 3.6;
    pushScaledBox(concreteBucket, 6 / aptSteps + 0.02, sh, 2.2, sx, sh / 2, -39.35, 0.3);
  }

  // 4. Passable Ground-Floor Interior Rooms (nw-shop-room, sw-corridor-room)
  const wallT = 0.45;
  for (const room of PASSABLE_ROOMS) {
    const hw = room.w / 2;
    const hd = room.d / 2;
    const bucket = wallBuckets[room.paletteIndex % wallBuckets.length];
    const sides = ['N', 'S', 'E', 'W'];

    for (const side of sides) {
      const door = room.doors.find((d) => d.side === side);
      const isNS = side === 'N' || side === 'S';
      // Inset E/W walls inside N/S walls so corners butt-joint cleanly without overlapping
      const span = isNS ? room.w : room.d - wallT * 2;
      const fixedCoord = isNS ? (side === 'N' ? room.z - hd : room.z + hd) : side === 'W' ? room.x - hw : room.x + hw;
      const centerAlong = isNS ? room.x : room.z;
      const wallPlinthH = isNS ? 0.65 : 0.63;

      if (!door) {
        pushScaledBox(
          bucket,
          isNS ? span : wallT,
          room.h,
          isNS ? wallT : span,
          isNS ? room.x : fixedCoord,
          room.h / 2,
          isNS ? fixedCoord : room.z,
        );
        pushScaledBox(
          plinthBucket,
          isNS ? span + 0.08 : wallT + 0.08,
          wallPlinthH,
          isNS ? wallT + 0.08 : span,
          isNS ? room.x : fixedCoord,
          wallPlinthH * 0.5,
          isNS ? fixedCoord : room.z,
        );
      } else {
        const doorMin = centerAlong + door.offset - door.width / 2;
        const doorMax = centerAlong + door.offset + door.width / 2;
        const wallMin = centerAlong - span / 2;
        const wallMax = centerAlong + span / 2;

        if (doorMin > wallMin + 0.1) {
          const len = doorMin - wallMin;
          const mid = wallMin + len / 2;
          pushScaledBox(bucket, isNS ? len : wallT, room.h, isNS ? wallT : len, isNS ? mid : fixedCoord, room.h / 2, isNS ? fixedCoord : mid);
          pushScaledBox(plinthBucket, isNS ? len + 0.04 : wallT + 0.08, wallPlinthH, isNS ? wallT + 0.08 : len, isNS ? mid : fixedCoord, wallPlinthH * 0.5, isNS ? fixedCoord : mid);
        }
        if (doorMax < wallMax - 0.1) {
          const len = wallMax - doorMax;
          const mid = doorMax + len / 2;
          pushScaledBox(bucket, isNS ? len : wallT, room.h, isNS ? wallT : len, isNS ? mid : fixedCoord, room.h / 2, isNS ? fixedCoord : mid);
          pushScaledBox(plinthBucket, isNS ? len + 0.04 : wallT + 0.08, wallPlinthH, isNS ? wallT + 0.08 : len, isNS ? mid : fixedCoord, wallPlinthH * 0.5, isNS ? fixedCoord : mid);
        }

        // Lintel, dark stone reveal header & timber door frame jambs
        const lH = room.h - door.height;
        const lMid = centerAlong + door.offset;
        pushScaledBox(bucket, isNS ? door.width : wallT, lH, isNS ? wallT : door.width, isNS ? lMid : fixedCoord, door.height + lH / 2, isNS ? fixedCoord : lMid);
        pushScaledBox(darkJambBucket, isNS ? door.width + 0.32 : wallT + 0.16, 0.24, isNS ? wallT + 0.16 : door.width + 0.32, isNS ? lMid : fixedCoord, door.height + 0.06, isNS ? fixedCoord : lMid);
        pushScaledBox(woodBucket, isNS ? 0.14 : wallT + 0.08, door.height, isNS ? wallT + 0.08 : 0.14, isNS ? doorMin + 0.07 : fixedCoord, door.height / 2, isNS ? fixedCoord : doorMin + 0.07);
        pushScaledBox(woodBucket, isNS ? 0.14 : wallT + 0.08, door.height, isNS ? wallT + 0.08 : 0.14, isNS ? doorMax - 0.07 : fixedCoord, door.height / 2, isNS ? fixedCoord : doorMax - 0.07);
      }
    }

    pushScaledBox(interiorFloorBucket, room.w, 0.08, room.d, room.x, 0.02, room.z, 0.35);
    pushScaledBox(bucket, room.w + 0.24, 0.45, room.d + 0.24, room.x, room.h + 0.22, room.z, 0.2);
    for (let j = -hd + 1.0; j <= hd - 1.0; j += 1.6) {
      pushScaledBox(woodBucket, room.w - 0.5, 0.16, 0.14, room.x, room.h - 0.1, room.z + j);
    }

    if (room.interiorProps?.includes('table')) {
      pushScaledBox(woodBucket, 2.0, 0.08, 0.9, room.x - 1.5, 0.78, room.z - 1.8);
      for (const lx of [-0.85, 0.85]) {
        for (const lz of [-0.35, 0.35]) {
          pushScaledBox(woodBucket, 0.08, 0.76, 0.08, room.x - 1.5 + lx, 0.38, room.z - 1.8 + lz);
        }
      }
    }
    if (room.interiorProps?.includes('lamp')) {
      const pLight = new THREE.PointLight('#FFB96A', 5.2, 14, 1.7);
      pLight.position.set(room.x, room.h - 0.65, room.z);
      staticExtrasGroup.add(pLight);
      interiorLights.push(pLight);

      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.55, 6), matLib.wroughtIronMat);
      cord.position.set(room.x, room.h - 0.28, room.z);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.22, 10, 1, true), matLib.wroughtIronMat);
      shade.position.set(room.x, room.h - 0.5, room.z);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 8, 8),
        new THREE.MeshBasicMaterial({ color: '#FFE0A3' }),
      );
      bulb.position.set(room.x, room.h - 0.56, room.z);
      staticExtrasGroup.add(cord, shade, bulb);
      disposables.push(cord.geometry, shade.geometry, bulb.geometry, bulb.material);
    }
  }

  // 5. Perimeter Fortified Walls with plinths, buttress pilasters, and stone coping (staggered per wall to prevent corner Z-fighting)
  PERIMETER_WALLS.forEach((w, wIdx) => {
    const bIdx = w.paletteIndex % wallBuckets.length;
    const isEW = w.w > w.d;
    const effW = isEW ? w.w : w.w - 0.03;
    const effD = isEW ? w.d : w.d - 0.03;
    const effH = w.h - (isEW ? 0 : 0.025) - (wIdx % 3) * 0.008;
    const plinthH = 0.72 - (isEW ? 0 : 0.02) - (wIdx % 3) * 0.008;
    const corniceH = isEW ? 0.22 : 0.20;

    pushScaledBox(wallBuckets[bIdx], effW, effH, effD, w.x, effH / 2, w.z, 0.22);
    pushScaledBox(
      plinthBucket,
      isEW ? effW : effW + 0.14,
      plinthH,
      isEW ? effD + 0.14 : effD,
      w.x,
      plinthH * 0.5,
      w.z,
      0.28,
    );
    pushScaledBox(
      corniceBucket,
      isEW ? effW : effW + 0.22,
      corniceH,
      isEW ? effD + 0.22 : effD,
      w.x,
      effH + corniceH * 0.5,
      w.z,
      0.25,
    );

    const len = isEW ? effW : effD;
    if (len >= 12) {
      const count = Math.floor(len / 8.0);
      for (let i = 1; i < count; i++) {
        const off = -len / 2 + (i / count) * len;
        pushScaledBox(
          darkJambBucket,
          isEW ? 0.42 : effW + 0.28,
          effH - 0.1,
          isEW ? effD + 0.28 : 0.42,
          isEW ? w.x + off : w.x,
          effH * 0.5,
          isEW ? w.z : w.z + off,
          0.25,
        );
      }
    }
  });

  // 6. Distant Horizon Skyline + Minaret Landmark
  const vistaBlocks = [
    [-105, -75, 22, 18, 16, 0],
    [-82, -85, 18, 16, 21, 1],
    [-40, -88, 28, 18, 18, 2],
    [10, -86, 24, 16, 22, 0],
    [65, -82, 26, 20, 17, 1],
    [98, -50, 22, 24, 19, 2],
    [102, 5, 24, 28, 15, 0],
    [96, 56, 20, 22, 20, 1],
    [45, 84, 26, 18, 14, 2],
    [-25, 86, 30, 20, 16, 0],
    [-88, 74, 22, 20, 19, 1],
    [-104, 18, 20, 28, 15, 2],
  ];
  for (const [vx, vz, vw, vd, vh, pIdx] of vistaBlocks) {
    pushScaledBox(wallBuckets[pIdx % wallBuckets.length], vw, vh, vd, vx, vh / 2, vz, 0.12);
    pushScaledBox(corniceBucket, vw + 0.45, 0.45, vd + 0.45, vx, vh + 0.22, vz, 0.2);
    pushScaledBox(corniceBucket, vw * 0.38, 2.2, vd * 0.38, vx, vh + 1.1, vz, 0.2);
  }

  // Minaret tower landmark in NE skyline (X=72, Z=-72)
  pushScaledBox(wallBuckets[0], 4.4, 28, 4.4, 72, 14, -72, 0.2);
  pushScaledBox(corniceBucket, 5.4, 0.55, 5.4, 72, 21.5, -72, 0.2);
  pushScaledBox(ironBucket, 5.3, 0.85, 5.3, 72, 22.2, -72);
  const minaretDome = new THREE.SphereGeometry(2.1, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62);
  minaretDome.translate(72, 28, -72);
  tealBucket.push(minaretDome);
  const spire = new THREE.CylinderGeometry(0.05, 0.08, 2.6, 8);
  spire.translate(72, 30.8, -72);
  ironBucket.push(spire);

  // 7. Overhead Catenary Power & Telephone Cables across Streets
  const wireSpans = [
    [new THREE.Vector3(-27, 9.5, -6), new THREE.Vector3(-33, 9.0, 6)],
    [new THREE.Vector3(-7, 10.2, -6), new THREE.Vector3(-8, 9.6, 6)],
    [new THREE.Vector3(15, 11.5, -6), new THREE.Vector3(12, 8.2, 6)],
    [new THREE.Vector3(-44, 9.5, -40.5), new THREE.Vector3(-42, 8.5, -31)],
    [new THREE.Vector3(-20, 11.0, -40.5), new THREE.Vector3(-27, 10.0, -31)],
    [new THREE.Vector3(17.5, 6.6, 29), new THREE.Vector3(14, 5.2, 47)],
  ];
  for (const [a, b] of wireSpans) {
    const mid = a.clone().lerp(b, 0.5);
    mid.y -= 1.15;
    const curve = new THREE.CatmullRomCurve3([a, mid, b]);
    wireBucket.push(new THREE.TubeGeometry(curve, 12, 0.025, 5, false));
  }

  wallBuckets.forEach((b, i) => mergeBucket(b, matLib.wallMaterials[i], staticExtrasGroup, disposables));
  mergeBucket(plinthBucket, matLib.plinthMat, staticExtrasGroup, disposables);
  mergeBucket(corniceBucket, matLib.corniceMat, staticExtrasGroup, disposables);
  mergeBucket(darkJambBucket, matLib.darkJambMat || matLib.corniceMat, staticExtrasGroup, disposables);
  mergeBucket(concreteBucket, matLib.concreteMat, staticExtrasGroup, disposables);
  mergeBucket(woodBucket, matLib.woodMat, staticExtrasGroup, disposables);
  mergeBucket(ironBucket, matLib.wroughtIronMat, staticExtrasGroup, disposables);
  mergeBucket(tealBucket, matLib.tealShutterMat, staticExtrasGroup, disposables);
  mergeBucket(interiorFloorBucket, matLib.sidewalkMat, staticExtrasGroup, disposables, false, true);
  mergeBucket(wireBucket, matLib.wroughtIronMat, staticExtrasGroup, disposables, false, false);

  return {
    group,
    buildingEntries,
    interiorLights,
    disposables,
  };
}
