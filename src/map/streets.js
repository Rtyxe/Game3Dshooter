import * as THREE from 'three';
import { seededRand } from './textures.js';

/**
 * Streets, Non-Flat Terrain, Curbs, Gutters, Fences (4 types), Road Signs, Traffic Signals,
 * Utility Poles & Wires, Bus Shelter, Date Palms, Shrubs & Crack Grass Tufts (src/map/streets.js)
 *
 * Exports `groundHeightAt(x, z)` so every prop, curb, tree, and decal rests flush on the terrain.
 */

const FLAT_ZONES = [
  // Sewers stairwell cutouts + immediate aprons
  { minX: -26, maxX: -15, minZ: 36, maxZ: 46 },
  { minX: 6, maxX: 17, minZ: 36, maxZ: 46 },
  // Sewers buried tunnel top slab
  { minX: -18, maxX: 9, minZ: 36, maxZ: 46 },
  // Passable rooms
  { minX: -46, maxX: -38, minZ: -18, maxZ: -6 },
  { minX: -42, maxX: -30, minZ: 20, maxZ: 29 },
  // Sites A & B podium areas + CT parking & stairs
  { minX: 27, maxX: 43, minZ: -43, maxZ: -27 },
  { minX: 36, maxX: 50, minZ: 24, maxZ: 38 },
  { minX: 42, maxX: 70, minZ: -12, maxZ: 12 },
  // Apartments stairs footprint
  { minX: -36, maxX: -26, minZ: -41, maxZ: -37 },
];

export function groundHeightAt(x, z) {
  const distOutX = Math.max(0, Math.abs(x) - 76);
  const distOutZ = Math.max(0, Math.abs(z) - 56);
  const outerDist = Math.hypot(distOutX, distOutZ);
  if (outerDist > 0.1) {
    const wave =
      Math.sin(x * 0.045 + z * 0.025) * 1.4 +
      Math.cos(z * 0.055 - x * 0.03) * 1.1;
    return Math.min(8.5, outerDist * 0.07 + Math.max(0, wave) * Math.min(1, outerDist * 0.05));
  }

  for (const f of FLAT_ZONES) {
    if (x >= f.minX && x <= f.maxX && z >= f.minZ && z <= f.maxZ) {
      return 0;
    }
  }

  const ripple = Math.sin(x * 0.16) * Math.cos(z * 0.14) * 0.055 + Math.sin((x + z) * 0.08) * 0.035;
  let rut = 0;
  if (Math.abs(z) < 4.5 && x > -44 && x < 34) {
    const track = Math.min(Math.abs(Math.abs(z) - 1.4), Math.abs(Math.abs(z) - 2.9));
    rut = -Math.max(0, 0.035 - track * 0.04);
  }
  return THREE.MathUtils.clamp(ripple + rut, -0.09, 0.11);
}

function createSubdividedTerrainGeometry() {
  const buildAxisTicks = (min, max, step, required) => {
    const set = new Set();
    for (let v = min; v <= max; v += step) {
      set.add(Number(v.toFixed(3)));
    }
    for (const r of required) set.add(r);
    return Array.from(set).sort((a, b) => a - b);
  };

  const xs = buildAxisTicks(-170, 170, 5.0, [-76, -24, -17, 8, 15, 76]);
  const zs = buildAxisTicks(-170, 170, 5.0, [-56, 38.5, 43.5, 56]);

  const nx = xs.length;
  const nz = zs.length;

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let j = 0; j < nz; j++) {
    const z = zs[j];
    for (let i = 0; i < nx; i++) {
      const x = xs[i];
      const y = groundHeightAt(x, z);
      positions.push(x, y, z);
      uvs.push(x * 0.04, z * 0.04);
    }
  }

  const isHoleCell = (cx, cz) => {
    if (cz > 38.5 && cz < 43.5) {
      if ((cx > -24 && cx < -17) || (cx > 8 && cx < 15)) return true;
    }
    return false;
  };

  for (let j = 0; j < nz - 1; j++) {
    const cz = (zs[j] + zs[j + 1]) * 0.5;
    for (let i = 0; i < nx - 1; i++) {
      const cx = (xs[i] + xs[i + 1]) * 0.5;
      if (isHoleCell(cx, cz)) continue;

      const a = j * nx + i;
      const b = j * nx + (i + 1);
      const c = (j + 1) * nx + i;
      const d = (j + 1) * nx + (i + 1);

      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function buildChainLinkTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(130, 140, 145, 0.88)';
  ctx.lineWidth = 3;
  const step = 16;
  for (let i = -128; i < 256; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 128, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1.2);
  return tex;
}

function buildRoadSignTexture(symbol, bg = '#2D4D6B', fg = '#F4ECD8') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 112, 112);
  ctx.fillStyle = fg;
  ctx.font = 'bold 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, 64, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildDatePalm(x, z, scale, seed, matLib, parent, disposables, palmIdx) {
  const rand = seededRand(seed);
  const g = new THREE.Group();
  const baseY = groundHeightAt(x, z);
  g.position.set(x, baseY, z);

  const segments = 5;
  const totalH = 5.8 * scale;
  let curX = 0;
  let curY = 0;
  let curZ = 0;
  const leanX = (rand() - 0.5) * 0.9;
  const leanZ = (rand() - 0.5) * 0.9;

  for (let s = 0; s < segments; s++) {
    const t0 = s / segments;
    const t1 = (s + 1) / segments;
    const segH = totalH / segments;
    const rBot = (0.24 - t0 * 0.08) * scale;
    const rTop = (0.24 - t1 * 0.08) * scale;
    const trunkGeo = new THREE.CylinderGeometry(rTop, rBot, segH + 0.08, 7);
    const trunk = new THREE.Mesh(trunkGeo, matLib.woodMat);
    const nx = leanX * t1 * t1;
    const nz = leanZ * t1 * t1;
    trunk.position.set((curX + nx) * 0.5, curY + segH * 0.5, (curZ + nz) * 0.5);
    trunk.rotation.z = -(nx - curX) * 0.6;
    trunk.rotation.x = (nz - curZ) * 0.6;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    g.add(trunk);
    disposables.push(trunkGeo);

    const ringGeo = new THREE.TorusGeometry(rTop * 1.05, 0.03 * scale, 4, 7);
    ringGeo.rotateX(Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, matLib.woodMat);
    ring.position.set(nx, curY + segH, nz);
    g.add(ring);
    disposables.push(ringGeo);

    curX = nx;
    curY += segH;
    curZ = nz;
  }

  const frondGeo = new THREE.BoxGeometry(0.45 * scale, 0.03 * scale, 2.3 * scale);
  frondGeo.translate(0, 0, 1.15 * scale);
  frondGeo.rotateX(0.32);
  const fronds = 11;
  for (let f = 0; f < fronds; f++) {
    const yaw = (f / fronds) * Math.PI * 2 + rand() * 0.25;
    const pitch = (f % 3 === 0 ? -0.18 : 0.12) + rand() * 0.15;
    const frond = new THREE.Mesh(frondGeo, matLib.palmFrondMat);
    frond.position.set(curX, curY, curZ);
    frond.rotation.order = 'YXZ';
    frond.rotation.y = yaw;
    frond.rotation.x = pitch;
    frond.castShadow = true;
    g.add(frond);
  }
  disposables.push(frondGeo);

  const dates = new THREE.Mesh(new THREE.SphereGeometry(0.2 * scale, 6, 5), matLib.rustySteelMat);
  dates.position.set(curX, curY - 0.24 * scale, curZ);
  g.add(dates);
  disposables.push(dates.geometry);

  g.userData.devItem = {
    id: `palm-${palmIdx}`,
    name: `Date Palm #${palmIdx + 1}`,
    category: 'landmark',
    colliderId: null,
    x,
    y: baseY,
    z,
  };
  g.traverse((obj) => {
    if (obj.isMesh) obj.userData.noBatch = true;
  });
  parent.add(g);
}

/**
 * Builds ground terrain, dunes, chamfered sidewalks & curbs, gutters/storm drains, manholes,
 * road markings & potholes, streetlights, traffic signals, utility poles & sagging wires,
 * bus shelter, signs, 4 fence types, date palms, scrub bushes, crack grass tufts, and vines.
 */
export function buildStreetsAndEnvironment(texLib, matLib) {
  const group = new THREE.Group();
  group.name = 'StreetsAndEnvironmentGroup';
  const disposables = [];
  const streetLights = [];
  const rand = seededRand(5150);

  // 1. Subdivided Splat-Blended Terrain with Micro-Relief & Stairwell Cutouts
  const terrainGeo = createSubdividedTerrainGeometry();
  const terrainMesh = new THREE.Mesh(terrainGeo, matLib.roadSplatMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);
  disposables.push(terrainGeo);

  // 2. Sculpted Surrounding Desert Dunes & Triplanar Sandstone Outcrops
  const duneGeo = new THREE.ConeGeometry(44, 12, 9);
  const dunePositions = [
    [-125, -95, 1.3],
    [-20, -118, 1.0],
    [110, -102, 1.4],
    [130, 15, 1.2],
    [115, 108, 1.1],
    [-40, 118, 1.3],
    [-125, 92, 1.2],
  ];
  for (const [dx, dz, sc] of dunePositions) {
    const dune = new THREE.Mesh(duneGeo, matLib.desertRockMat);
    dune.position.set(dx, 3.8, dz);
    dune.scale.set(sc * 1.4, 0.72, sc);
    dune.receiveShadow = true;
    group.add(dune);
  }
  disposables.push(duneGeo);

  // 3. Raised Sidewalks, Chamfered Stone Curb Stones & Terrain-Conforming Drainage Gutters
  const curbGeo = new THREE.BoxGeometry(1, 0.22, 1);
  const curbEdgeGeo = new THREE.BoxGeometry(1.92, 0.24, 0.18);
  const gutterMat = matLib.darkConcreteMat.clone();
  gutterMat.polygonOffset = true;
  gutterMat.polygonOffsetFactor = -1;
  gutterMat.polygonOffsetUnits = -1;
  disposables.push(gutterMat);

  const curbs = [
    [-44, -5.3, 76, 1.25],
    [-44, 5.3, 76, 1.25],
    [-54, -37.55, 70, 1.0],
    [-54, -31.7, 70, 1.05],
    [-44, 29.4, 76, 1.05],
    [-44, 36.1, 76, 1.05],
  ];
  const curbEdgeSpecs = [];
  for (const [xStart, zc, len, width] of curbs) {
    const m = new THREE.Mesh(curbGeo, matLib.sidewalkMat);
    m.scale.set(len, 1, width);
    m.position.set(xStart + len / 2, 0.08, zc);
    m.receiveShadow = true;
    m.castShadow = true;
    group.add(m);

    // Individual granite curb blocks cleanly outside sidewalk edge + terrain-conforming dark gutter strip
    const edgeDir = zc < 0 ? 1 : -1;
    const edgeZ = zc + edgeDir * (width * 0.5 + 0.09);
    const gutterZ = edgeZ + edgeDir * 0.27;
    const gutterSegs = Math.max(8, Math.ceil(len / 2.0));
    const gutterGeo = new THREE.PlaneGeometry(len, 0.34, gutterSegs, 1);
    gutterGeo.rotateX(-Math.PI / 2);
    const gPos = gutterGeo.attributes.position;
    const cxGutter = xStart + len / 2;
    for (let vi = 0; vi < gPos.count; vi++) {
      const wx = cxGutter + gPos.getX(vi);
      const wz = gutterZ + gPos.getZ(vi);
      gPos.setY(vi, groundHeightAt(wx, wz) + 0.014);
    }
    gutterGeo.computeVertexNormals();
    const gutter = new THREE.Mesh(gutterGeo, gutterMat);
    gutter.position.set(cxGutter, 0, gutterZ);
    gutter.receiveShadow = true;
    group.add(gutter);
    disposables.push(gutterGeo);

    for (let cx = xStart + 1.0; cx < xStart + len - 0.5; cx += 2.0) {
      curbEdgeSpecs.push({ x: cx, y: 0.09 + (rand() - 0.5) * 0.012, z: edgeZ, ry: (rand() - 0.5) * 0.018 });
    }
  }
  const curbEdgeInst = new THREE.InstancedMesh(curbEdgeGeo, matLib.concreteMat, curbEdgeSpecs.length);
  const dummy = new THREE.Object3D();
  curbEdgeSpecs.forEach((c, i) => {
    dummy.position.set(c.x, c.y, c.z);
    dummy.rotation.set(0, c.ry, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    curbEdgeInst.setMatrixAt(i, dummy.matrix);
  });
  curbEdgeInst.instanceMatrix.needsUpdate = true;
  curbEdgeInst.computeBoundingSphere();
  curbEdgeInst.receiveShadow = true;
  curbEdgeInst.castShadow = true;
  group.add(curbEdgeInst);
  disposables.push(curbGeo, curbEdgeGeo);

  // Storm drain grates & cast-iron manhole covers flush with street
  const grateGeo = new THREE.BoxGeometry(0.9, 0.04, 0.55);
  const manholeGeo = new THREE.CylinderGeometry(0.42, 0.44, 0.03, 14);
  for (const [gx, gz] of [
    [-34, -4.5],
    [-10, 4.5],
    [18, -4.5],
    [-26, -32.4],
    [-18, 30.2],
  ]) {
    const y = groundHeightAt(gx, gz) + 0.02;
    const grate = new THREE.Mesh(grateGeo, matLib.wroughtIronMat);
    grate.position.set(gx, y, gz);
    group.add(grate);
  }
  for (const [mx, mz] of [
    [-22, 0.2],
    [2, -0.3],
    [-49, -24],
    [52, -2],
    [-2, 32.8],
  ]) {
    const y = groundHeightAt(mx, mz) + 0.015;
    const cover = new THREE.Mesh(manholeGeo, matLib.rustySteelMat);
    cover.position.set(mx, y, mz);
    group.add(cover);
  }
  disposables.push(grateGeo, manholeGeo);

  const sampleMaxGround = (cx, cz, rx, rz) => {
    let maxY = groundHeightAt(cx, cz);
    for (const ox of [-rx, rx]) {
      for (const oz of [-rz, rz]) {
        const y = groundHeightAt(cx + ox, cz + oz);
        if (y > maxY) maxY = y;
      }
    }
    return maxY;
  };

  // 4. Faded Painted Road Centerlines, Crosswalk Stripes & Asphalt Pothole Patches
  const lineMat = new THREE.MeshStandardMaterial({
    color: '#D8C79C',
    roughness: 0.92,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const dashGeo = new THREE.PlaneGeometry(2.4, 0.16);
  dashGeo.rotateX(-Math.PI / 2);
  for (let x = -40; x <= 30; x += 5.5) {
    const dash = new THREE.Mesh(dashGeo, lineMat);
    dash.position.set(x, sampleMaxGround(x, 0, 1.2, 0.08) + 0.022, 0);
    group.add(dash);
  }
  const crossGeo = new THREE.PlaneGeometry(1.7, 0.42);
  crossGeo.rotateX(-Math.PI / 2);
  for (let z = -3.5; z <= 3.5; z += 1.0) {
    const st = new THREE.Mesh(crossGeo, lineMat);
    st.position.set(31.2, sampleMaxGround(31.2, z, 0.85, 0.21) + 0.022, z);
    group.add(st);
  }
  const patchGeo = new THREE.CylinderGeometry(0.95, 1.05, 0.036, 10);
  for (const [px, pz, sx, sz] of [
    [-28, -1.6, 1.2, 0.8],
    [-14, 1.8, 1.4, 0.95],
    [4, -2.1, 1.1, 0.75],
    [22, 1.1, 1.5, 1.0],
  ]) {
    const patch = new THREE.Mesh(patchGeo, matLib.darkConcreteMat);
    patch.position.set(px, sampleMaxGround(px, pz, sx * 0.9, sz * 0.9) + 0.014, pz);
    patch.scale.set(sx, 1, sz);
    patch.receiveShadow = true;
    group.add(patch);
  }
  disposables.push(lineMat, dashGeo, crossGeo, patchGeo);

  // 5. Reflective Water Puddles at Road Low Points & Hydrants
  const puddleGeo = new THREE.CircleGeometry(1.1, 16);
  puddleGeo.rotateX(-Math.PI / 2);
  for (const [px, pz, sx, sz] of [
    [-33.5, -4.1, 1.3, 0.75],
    [-9.5, 4.1, 1.6, 0.85],
    [17.8, -4.1, 1.2, 0.7],
    [-25.5, -32.2, 1.4, 0.7],
  ]) {
    const p = new THREE.Mesh(puddleGeo, matLib.puddleMat);
    p.position.set(px, sampleMaxGround(px, pz, sx * 0.95, sz * 0.95) + 0.042, pz);
    p.scale.set(sx, 1, sz);
    group.add(p);
  }
  disposables.push(puddleGeo);

  // 6. Streetlamps & Traffic Signals along Mid, A Long, B Long, CT Spawn
  const poleGeo = new THREE.CylinderGeometry(0.065, 0.105, 5.4, 8);
  poleGeo.translate(0, 2.7, 0);
  const armGeo = new THREE.BoxGeometry(1.25, 0.08, 0.1);
  const headGeo = new THREE.BoxGeometry(0.48, 0.14, 0.26);
  const lampLensMat = new THREE.MeshStandardMaterial({
    color: '#FFE6B3',
    emissive: '#FFBE6B',
    emissiveIntensity: 0.72,
    roughness: 0.25,
  });
  const lampPositions = [
    [-38, -5.6, 0],
    [-16, -5.6, 0],
    [10, -5.6, 0],
    [-28, 5.6, Math.PI],
    [0, 5.6, Math.PI],
    [-40, -37.8, 0],
    [-10, -37.8, 0],
    [12, -37.8, 0],
    [-30, 35.8, Math.PI],
    [2, 35.8, Math.PI],
    [52, -13.2, 0],
  ];
  lampPositions.forEach(([lx, lz, ry], idx) => {
    const ly = groundHeightAt(lx, lz);
    const lampGroup = new THREE.Group();
    const pole = new THREE.Mesh(poleGeo, matLib.cleanSteelMat);
    pole.position.set(lx, ly, lz);
    pole.castShadow = true;
    pole.userData.noBatch = true;
    const arm = new THREE.Mesh(armGeo, matLib.cleanSteelMat);
    arm.position.set(lx + Math.sin(ry) * 0.52, ly + 5.35, lz + Math.cos(ry) * 0.52);
    arm.rotation.y = ry + Math.PI / 2;
    arm.userData.noBatch = true;
    const head = new THREE.Mesh(headGeo, lampLensMat);
    head.position.set(lx + Math.sin(ry) * 0.94, ly + 5.25, lz + Math.cos(ry) * 0.94);
    head.rotation.y = ry;
    head.userData.noBatch = true;
    lampGroup.add(pole, arm, head);
    lampGroup.userData.devItem = {
      id: `street-lamp-${idx}`,
      name: `Street Lamp #${idx + 1}`,
      category: 'landmark',
      colliderId: null,
      x: lx,
      y: ly,
      z: lz,
    };
    group.add(lampGroup);
    streetLights.push(head);
  });
  disposables.push(poleGeo, armGeo, headGeo, lampLensMat);

  // Traffic Light Mast at Mid-CT intersection (X = 29.8, Z = 5.4)
  const tlPostGeo = new THREE.CylinderGeometry(0.08, 0.11, 4.8, 8);
  const tlArmGeo = new THREE.BoxGeometry(0.09, 0.09, 2.4);
  const tlBoxGeo = new THREE.BoxGeometry(0.32, 0.85, 0.28);
  const tlAmberMat = new THREE.MeshStandardMaterial({
    color: '#FFAA33',
    emissive: '#FF8A18',
    emissiveIntensity: 1.4,
    roughness: 0.25,
  });
  const tlLedGeo = new THREE.CircleGeometry(0.085, 10);
  const tlX = 29.8;
  const tlZ = 5.4;
  const tlY = groundHeightAt(tlX, tlZ);
  const tlGroup = new THREE.Group();
  const tlPost = new THREE.Mesh(tlPostGeo, matLib.wroughtIronMat);
  tlPost.position.set(tlX, tlY + 2.4, tlZ);
  tlPost.castShadow = true;
  const tlArm = new THREE.Mesh(tlArmGeo, matLib.wroughtIronMat);
  tlArm.position.set(tlX, tlY + 4.6, tlZ - 1.1);
  const tlBox = new THREE.Mesh(tlBoxGeo, matLib.wroughtIronMat);
  tlBox.position.set(tlX, tlY + 4.35, tlZ - 2.15);
  const tlLed = new THREE.Mesh(tlLedGeo, tlAmberMat);
  tlLed.position.set(tlX - 0.165, tlY + 4.35, tlZ - 2.15);
  tlLed.rotation.y = -Math.PI / 2;
  tlGroup.add(tlPost, tlArm, tlBox, tlLed);
  tlGroup.userData.devItem = {
    id: 'mid-traffic-light',
    name: 'Traffic Light (Mid-CT)',
    category: 'landmark',
    colliderId: null,
    x: tlX,
    y: tlY,
    z: tlZ,
  };
  tlGroup.traverse((o) => { if (o.isMesh) o.userData.noBatch = true; });
  group.add(tlGroup);
  disposables.push(tlPostGeo, tlArmGeo, tlBoxGeo, tlLedGeo, tlAmberMat);

  // Bus Shelter along Mid North sidewalk (X = -26.5, Z = -5.45)
  const shelterGroup = new THREE.Group();
  const shelterRoof = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.08, 1.35), matLib.rustySteelMat);
  shelterRoof.position.set(-26.5, 2.38, -5.45);
  shelterRoof.castShadow = true;
  const shelterBack = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.1, 0.06), matLib.windowGlassMat);
  shelterBack.position.set(-26.5, 1.25, -6.02);
  const shelterBench = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.08, 0.44), matLib.woodMat);
  shelterBench.position.set(-26.5, 0.52, -5.68);
  shelterGroup.add(shelterRoof, shelterBack, shelterBench);
  disposables.push(shelterRoof.geometry, shelterBack.geometry, shelterBench.geometry);
  for (const sx of [-28.2, -26.5, -24.8]) {
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.35, 6), matLib.cleanSteelMat);
    sp.position.set(sx, 1.18, -6.02);
    sp.castShadow = true;
    shelterGroup.add(sp);
    disposables.push(sp.geometry);
  }
  shelterGroup.userData.devItem = {
    id: 'mid-bus-shelter',
    name: 'Bus Shelter (Mid)',
    category: 'landmark',
    colliderId: null,
    x: -26.5,
    y: 0,
    z: -5.45,
  };
  shelterGroup.traverse((o) => { if (o.isMesh) o.userData.noBatch = true; });
  group.add(shelterGroup);

  // Timber Utility Poles + Cross-arms + Sagging Wires along A Long & B Long
  const utilPoleGeo = new THREE.CylinderGeometry(0.09, 0.13, 6.8, 7);
  const utilCrossGeo = new THREE.BoxGeometry(1.1, 0.08, 0.08);
  const utilPts = [
    [-46, -37.9],
    [-22, -37.9],
    [4, -37.9],
    [-38, 36.2],
    [-10, 36.2],
    [22, 36.2],
  ];
  utilPts.forEach(([ux, uz], idx) => {
    const uy = groundHeightAt(ux, uz);
    const poleGroup = new THREE.Group();
    const up = new THREE.Mesh(utilPoleGeo, matLib.woodMat);
    up.position.set(ux, uy + 3.4, uz);
    up.castShadow = true;
    up.userData.noBatch = true;
    const uc = new THREE.Mesh(utilCrossGeo, matLib.woodMat);
    uc.position.set(ux, uy + 6.45, uz);
    uc.userData.noBatch = true;
    poleGroup.add(up, uc);
    poleGroup.userData.devItem = {
      id: `util-pole-${idx}`,
      name: `Utility Pole #${idx + 1}`,
      category: 'landmark',
      colliderId: null,
      x: ux,
      y: uy,
      z: uz,
    };
    group.add(poleGroup);
  });
  const utilWirePairs = [
    [0, 1],
    [1, 2],
    [3, 4],
    [4, 5],
  ];
  for (const [ia, ib] of utilWirePairs) {
    const a = utilPts[ia];
    const b = utilPts[ib];
    for (const off of [-0.42, 0.42]) {
      const p0 = new THREE.Vector3(a[0], groundHeightAt(a[0], a[1]) + 6.45, a[1] + off);
      const p2 = new THREE.Vector3(b[0], groundHeightAt(b[0], b[1]) + 6.45, b[1] + off);
      const p1 = p0.clone().lerp(p2, 0.5);
      p1.y -= 0.75;
      const curve = new THREE.CatmullRomCurve3([p0, p1, p2]);
      const tubeGeo = new THREE.TubeGeometry(curve, 10, 0.02, 5, false);
      const wireMesh = new THREE.Mesh(tubeGeo, matLib.wroughtIronMat);
      group.add(wireMesh);
      disposables.push(tubeGeo);
    }
  }
  disposables.push(utilPoleGeo, utilCrossGeo);

  // 7. Traffic & Wayfinding Road Signs
  const signPostGeo = new THREE.CylinderGeometry(0.04, 0.04, 2.4, 7);
  signPostGeo.translate(0, 1.2, 0);
  const signPlateGeo = new THREE.BoxGeometry(0.75, 0.75, 0.04);
  const signConfigs = [
    [29.5, -5.6, -Math.PI / 2, '→', '#2B5B78'],
    [-44.5, -5.6, Math.PI / 2, 'A↑', '#B8512A'],
    [41.5, 5.5, -Math.PI / 2, 'P', '#2B5B78'],
    [32.5, 29.2, Math.PI, 'B→', '#2E5B88'],
  ];
  signConfigs.forEach(([sx, sz, ry, sym, bg], idx) => {
    const sy = groundHeightAt(sx, sz);
    const signGroup = new THREE.Group();
    const post = new THREE.Mesh(signPostGeo, matLib.cleanSteelMat);
    post.position.set(sx, sy, sz);
    post.castShadow = true;
    post.userData.noBatch = true;
    const tex = buildRoadSignTexture(sym, bg);
    const smat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65, metalness: 0.15 });
    const plate = new THREE.Mesh(signPlateGeo, smat);
    plate.position.set(sx, sy + 2.15, sz);
    plate.rotation.y = ry;
    plate.castShadow = true;
    plate.userData.noBatch = true;
    signGroup.add(post, plate);
    signGroup.userData.devItem = {
      id: `road-sign-${idx}`,
      name: `Road Sign (${sym})`,
      category: 'landmark',
      colliderId: null,
      x: sx,
      y: sy,
      z: sz,
    };
    group.add(signGroup);
    if (tex) disposables.push(tex);
    disposables.push(smat);
  });
  disposables.push(signPostGeo, signPlateGeo);

  // 8. FOUR DISTINCT FENCE TYPES:
  // (a) Chain-Link Security Fences
  const chainTex = buildChainLinkTexture();
  const chainMat = new THREE.MeshStandardMaterial({
    map: chainTex,
    transparent: true,
    alphaTest: 0.25,
    roughness: 0.6,
    metalness: 0.55,
    side: THREE.DoubleSide,
  });
  const fencePanelGeo = new THREE.PlaneGeometry(8, 2.2);
  const fencePostGeo = new THREE.CylinderGeometry(0.045, 0.05, 2.4, 6);
  for (const [fx, fz, ry] of [
    [49, -13.4, 0],
    [27, -20.5, 0],
    [58, 16.5, 0],
  ]) {
    const fy = groundHeightAt(fx, fz);
    const mesh = new THREE.Mesh(fencePanelGeo, chainMat);
    mesh.position.set(fx, fy + 1.15, fz);
    mesh.rotation.y = ry;
    group.add(mesh);

    const topRail = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.05, 0.05), matLib.cleanSteelMat);
    topRail.position.set(fx, fy + 2.25, fz);
    topRail.rotation.y = ry;
    group.add(topRail);
    disposables.push(topRail.geometry);

    for (const px of [-4, 0, 4]) {
      const p = new THREE.Mesh(fencePostGeo, matLib.cleanSteelMat);
      p.position.set(fx + Math.cos(ry) * px, fy + 1.2, fz - Math.sin(ry) * px);
      group.add(p);
    }
  }
  if (chainTex) disposables.push(chainTex);
  disposables.push(chainMat, fencePanelGeo, fencePostGeo);

  // (b) Corrugated Sheet-Metal Construction Fence (Site A perimeter)
  const corrSheetGeo = new THREE.BoxGeometry(2.2, 2.1, 0.06);
  for (let i = 0; i < 4; i++) {
    const fx = 23 + i * 2.25;
    const fz = -49.2;
    const fy = groundHeightAt(fx, fz);
    const sheet = new THREE.Mesh(corrSheetGeo, i % 2 === 0 ? matLib.rustySteelMat : matLib.tealShutterMat);
    sheet.position.set(fx, fy + 1.08, fz);
    sheet.castShadow = true;
    sheet.receiveShadow = true;
    group.add(sheet);
  }
  disposables.push(corrSheetGeo);

  // (c) Concrete Block Boundary Wall + Coping (B Long compound)
  const blockWallGeo = new THREE.BoxGeometry(7.2, 1.55, 0.34);
  const bw = new THREE.Mesh(blockWallGeo, matLib.concreteMat);
  bw.position.set(22, groundHeightAt(22, 46.5) + 0.78, 46.5);
  bw.castShadow = true;
  bw.receiveShadow = true;
  group.add(bw);
  disposables.push(blockWallGeo);

  // (d) Weathered Wooden Slat Fence (T Spawn courtyard)
  const slatRailGeo = new THREE.BoxGeometry(5.6, 0.06, 0.05);
  const slatPicketGeo = new THREE.BoxGeometry(0.11, 1.45, 0.035);
  for (const ry of [0.45, 1.15]) {
    const r = new THREE.Mesh(slatRailGeo, matLib.woodMat);
    r.position.set(-64.5, groundHeightAt(-64.5, 29.5) + ry, 29.5);
    group.add(r);
  }
  for (let px = -67.1; px <= -61.9; px += 0.24) {
    const p = new THREE.Mesh(slatPicketGeo, matLib.woodMat);
    p.position.set(px, groundHeightAt(px, 29.5) + 0.74, 29.5);
    p.rotation.z = (rand() - 0.5) * 0.05;
    p.castShadow = true;
    group.add(p);
  }
  disposables.push(slatRailGeo, slatPicketGeo);

  // Barbed wire coils on perimeter walls
  const coilGeo = new THREE.TorusGeometry(0.24, 0.025, 6, 12);
  const coilMatrices = [];
  for (let x = 44; x <= 68; x += 0.65) {
    dummy.position.set(x, 4.85, -14.5);
    dummy.rotation.set(0, 0.2, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    coilMatrices.push(dummy.matrix.clone());
  }
  for (let z = -48; z <= -24; z += 0.65) {
    dummy.position.set(54.5, 6.05, z);
    dummy.rotation.set(0, Math.PI / 2 + 0.2, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    coilMatrices.push(dummy.matrix.clone());
  }
  if (coilMatrices.length > 0) {
    const inst = new THREE.InstancedMesh(coilGeo, matLib.cleanSteelMat, coilMatrices.length);
    coilMatrices.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  }
  disposables.push(coilGeo);

  // 9. Procedural Date Palms, Scrub Bushes, Crack Grass Tufts & Climbing Wall Vines
  const palmSpots = [
    [-64, -5.5, 1.05, 71],
    [-46, -39.5, 0.95, 72],
    [16, -24.5, 1.1, 73],
    [66, -10.5, 1.15, 74],
    [62, 46, 1.0, 75],
    [-28, 39.5, 0.92, 76],
  ];
  palmSpots.forEach(([px, pz, sc, sd], idx) => {
    buildDatePalm(px, pz, sc, sd, matLib, group, disposables, idx);
  });

  const bushGeo = new THREE.DodecahedronGeometry(0.46, 1);
  const bushCoords = [
    [-67.5, -9.8, 1.1],
    [-68.2, 34.0, 0.9],
    [-46.5, -36.0, 0.85],
    [19.5, -49.5, 1.0],
    [63.5, 10.0, 0.9],
    [35.5, 48.0, 1.15],
    [-9.0, 52.5, 1.0],
    [-85, -45, 1.6],
    [82, -55, 1.8],
    [85, 50, 1.7],
    [-82, 58, 1.5],
  ];
  const bushInst = new THREE.InstancedMesh(bushGeo, matLib.palmFrondMat, bushCoords.length);
  const bushDevMeta = [];
  bushCoords.forEach(([bx, bz, s], i) => {
    const by = groundHeightAt(bx, bz) + 0.22 * s;
    dummy.position.set(bx, by, bz);
    dummy.rotation.set(0, i * 0.9, 0);
    dummy.scale.set(s * 1.25, s * 0.72, s);
    dummy.updateMatrix();
    bushInst.setMatrixAt(i, dummy.matrix);
    bushInst.setColorAt(i, new THREE.Color(i % 2 === 0 ? '#6E7A48' : '#857C4D'));
    bushDevMeta.push({
      id: `bush-${i}`,
      name: `Desert Bush #${i + 1}`,
      category: 'landmark',
      colliderId: null,
      x: bx,
      y: by,
      z: bz,
      shadowIndex: null,
    });
  });
  bushInst.userData.devInstanceMeta = bushDevMeta;
  bushInst.instanceMatrix.needsUpdate = true;
  if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
  bushInst.computeBoundingSphere();
  bushInst.castShadow = true;
  group.add(bushInst);
  disposables.push(bushGeo);

  // Dry desert grass tufts sprouting along curb/wall cracks
  const grassBladeGeo = new THREE.ConeGeometry(0.05, 0.34, 4);
  const grassSpots = [
    [-41, -4.7], [-30, -4.65], [-17, 4.7], [6, 4.7], [19, -4.7],
    [-45, -32.2], [-18, -32.2], [-34, 30.0], [8, 30.0], [-58, 22],
    [-66, -12], [24, -27], [46, -12], [58, 18], [32, 42],
  ];
  const grassInst = new THREE.InstancedMesh(grassBladeGeo, matLib.palmFrondMat, grassSpots.length * 3);
  let gi = 0;
  for (const [gx, gz] of grassSpots) {
    for (let k = 0; k < 3; k++) {
      const ox = gx + (k - 1) * 0.08;
      const oz = gz + (rand() - 0.5) * 0.08;
      dummy.position.set(ox, groundHeightAt(ox, oz) + 0.14, oz);
      dummy.rotation.set((rand() - 0.5) * 0.35, rand() * Math.PI, (rand() - 0.5) * 0.35);
      dummy.scale.set(0.8 + rand() * 0.5, 0.75 + rand() * 0.65, 0.8 + rand() * 0.5);
      dummy.updateMatrix();
      grassInst.setMatrixAt(gi++, dummy.matrix);
    }
  }
  grassInst.instanceMatrix.needsUpdate = true;
  grassInst.computeBoundingSphere();
  group.add(grassInst);
  disposables.push(grassBladeGeo);

  // Wall vines climbing Apartments & Alley walls
  const vineGeo = new THREE.BoxGeometry(0.14, 0.55, 0.35);
  for (const [vx, vz, count] of [
    [-49.5, -40.8, 6],
    [19.1, 14.5, 5],
    [-34.8, -14.2, 5],
  ]) {
    for (let v = 0; v < count; v++) {
      const m = new THREE.Mesh(vineGeo, matLib.palmFrondMat);
      m.position.set(vx + (v % 2) * 0.18, 0.75 + v * 0.62, vz);
      m.rotation.z = (v % 2 === 0 ? 1 : -1) * 0.18;
      group.add(m);
    }
  }
  disposables.push(vineGeo);

  void texLib;

  return {
    group,
    streetLights,
    disposables,
  };
}
