import * as THREE from 'three';
import { seededRand } from './textures.js';
import { groundHeightAt } from './streets.js';

/**
 * Procedural Surface Decals (bullet holes, soot, oil, cracks, drips, posters, rust),
 * Sand Drifts & Micro-Rubble Scatter (src/map/decals.js)
 * Renders via polygonOffset + InstancedMesh with explicit computeBoundingSphere.
 */
export function buildDecalsAndRubble(texLib, matLib) {
  const group = new THREE.Group();
  group.name = 'DecalsAndRubbleGroup';
  const disposables = [];
  const rand = seededRand(8801);

  const makeDecalMat = (entry, opts = {}) => {
    if (!entry) return null;
    const polyFactor = opts.polygonOffsetFactor ?? -3;
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: entry.map,
      normalMap: entry.normalMap || null,
      transparent: true,
      alphaTest: 0.06,
      depthWrite: false,
      roughness: opts.roughness ?? 0.85,
      metalness: opts.metalness ?? 0.04,
      polygonOffset: true,
      polygonOffsetFactor: polyFactor,
      polygonOffsetUnits: polyFactor,
    });
    disposables.push(mat);
    return mat;
  };

  const bulletMat = makeDecalMat(texLib.decals?.bullet, { roughness: 0.9, polygonOffsetFactor: -4 });
  const sootMat = makeDecalMat(texLib.decals?.soot, { roughness: 0.96, polygonOffsetFactor: -5 });
  const oilMat = makeDecalMat(texLib.decals?.oil, { roughness: 0.22, metalness: 0.1, polygonOffsetFactor: -4 });
  const crackMat = makeDecalMat(texLib.decals?.crack, { roughness: 0.92, polygonOffsetFactor: -2 });
  const dripMat = makeDecalMat(texLib.decals?.drip, { roughness: 0.9, polygonOffsetFactor: -3 });
  const posterMat = makeDecalMat(texLib.decals?.poster, { roughness: 0.88, polygonOffsetFactor: -4 });
  const rustMat = makeDecalMat(texLib.decals?.rust, { roughness: 0.9, metalness: 0.18, polygonOffsetFactor: -3 });

  const planeGeo = new THREE.PlaneGeometry(1, 1);
  disposables.push(planeGeo);

  const addDecalInstances = (mat, specs) => {
    if (!mat || specs.length === 0) return;
    const inst = new THREE.InstancedMesh(planeGeo, mat, specs.length);
    const dummy = new THREE.Object3D();
    specs.forEach((s, i) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(s.rx ?? 0, s.ry ?? 0, s.rz ?? 0);
      dummy.scale.set(s.sx ?? 1, s.sy ?? 1, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.receiveShadow = true;
    group.add(inst);
  };

  const sampleMaxGround = (cx, cz, half) => {
    let maxY = groundHeightAt(cx, cz);
    for (const ox of [-half, 0, half]) {
      for (const oz of [-half, 0, half]) {
        const y = groundHeightAt(cx + ox, cz + oz);
        if (y > maxY) maxY = y;
      }
    }
    return maxY;
  };

  // 1. Bullet Impact Clusters on combat cover walls & corners (strictly proud of wall faces & clear of pilasters)
  const bulletSpecs = [];
  const bulletHotspots = [
    [-27, 1.55, -7.94, 0],
    [-7, 1.65, -6.18, 0],
    [32.92, 1.85, -6.8, -Math.PI / 2],
    [-42.0, 1.45, -6.22, 0],
    [-33.5, 1.6, 5.93, Math.PI],
    [11.8, 1.5, 5.93, Math.PI],
    [53.43, 1.8, -33.2, -Math.PI / 2],
    [-62.0, 1.6, 8.32, 0],
  ];
  for (const [hx, hy, hz, rotY] of bulletHotspots) {
    for (let k = 0; k < 5; k++) {
      const spreadX = (rand() - 0.5) * 1.4;
      const spreadY = (rand() - 0.5) * 0.85;
      bulletSpecs.push({
        x: hx + Math.cos(rotY) * spreadX,
        y: hy + spreadY,
        z: hz - Math.sin(rotY) * spreadX,
        ry: rotY,
        rz: rand() * Math.PI * 2,
        sx: 0.24 + rand() * 0.14,
        sy: 0.24 + rand() * 0.14,
      });
    }
  }
  addDecalInstances(bulletMat, bulletSpecs);

  // 2. Ground Blast Soot Scorch Marks
  const sootGround = [
    [-32, 2.8, 4.2],
    [-53.5, 32.5, 4.4],
    [6.5, 2.3, 6.2],
    [35, -35, 3.6],
    [-62.5, 21.5, 3.8],
    [43, 30.5, 3.2],
  ];
  addDecalInstances(
    sootMat,
    sootGround.map(([x, z, sc]) => ({
      x,
      y: sampleMaxGround(x, z, sc * 0.45) + 0.034,
      z,
      rx: -Math.PI / 2,
      rz: rand() * Math.PI * 2,
      sx: sc,
      sy: sc * 0.85,
    })),
  );

  // 3. Oil Spills under CT parked vehicles, tanker & Mid wrecks
  const oilSpots = [
    [-29, -2.9, 2.2],
    [-13.5, 2.9, 2.4],
    [50, -9.5, 1.8],
    [61, 22.5, 3.1],
    [23, -24.5, 1.7],
    [57, 4.5, 1.9],
  ];
  addDecalInstances(
    oilMat,
    oilSpots.map(([x, z, sc]) => ({
      x,
      y: sampleMaxGround(x, z, sc * 0.42) + 0.026,
      z,
      rx: -Math.PI / 2,
      rz: rand() * Math.PI * 2,
      sx: sc,
      sy: sc * 0.72,
    })),
  );

  // 4. Water Drip Streaks & Rust Stains under window sills & AC units + Cracks + Posters
  const dripSpecs = [
    { x: -24, y: 2.3, z: -7.94, ry: 0, sx: 0.9, sy: 1.4 },
    { x: -12, y: 2.4, z: -6.18, ry: 0, sx: 0.95, sy: 1.35 },
    { x: -30, y: 2.3, z: 5.93, ry: Math.PI, sx: 0.9, sy: 1.4 },
    { x: -42, y: 2.5, z: -40.94, ry: 0, sx: 1.0, sy: 1.5 },
    { x: 11, y: 2.2, z: 14.46, ry: 0, sx: 0.85, sy: 1.3 },
  ];
  addDecalInstances(dripMat, dripSpecs);

  const rustSpecs = [
    { x: -21.8, y: 1.4, z: -7.94, ry: 0, sx: 0.75, sy: 0.9 },
    { x: 52.0, y: 1.6, z: 17.46, ry: 0, sx: 0.85, sy: 1.1 },
    { x: 53.43, y: 1.3, z: -31.0, ry: -Math.PI / 2, sx: 1.1, sy: 0.9 },
  ];
  addDecalInstances(rustMat, rustSpecs);

  const crackSpecs = [];
  for (let i = 0; i < 16; i++) {
    const cx = -42 + rand() * 72;
    const cz = -4 + rand() * 8;
    const sz = 2.2 + rand() * 1.6;
    crackSpecs.push({
      x: cx,
      y: sampleMaxGround(cx, cz, sz * 0.45) + 0.018,
      z: cz,
      rx: -Math.PI / 2,
      rz: rand() * Math.PI * 2,
      sx: sz,
      sy: sz,
    });
  }
  addDecalInstances(crackMat, crackSpecs);

  const posterSpecs = [
    { x: -21.2, y: 1.85, z: -7.94, ry: 0, sx: 0.72, sy: 0.94 },
    { x: -11.0, y: 1.75, z: -6.18, ry: 0, sx: 0.76, sy: 0.98 },
    { x: -31.5, y: 1.9, z: 5.93, ry: Math.PI, sx: 0.72, sy: 0.92 },
    { x: -45.5, y: 1.8, z: -40.94, ry: 0, sx: 0.82, sy: 1.05 },
    { x: 10.5, y: 1.75, z: 14.46, ry: 0, sx: 0.72, sy: 0.95 },
  ];
  addDecalInstances(posterMat, posterSpecs);

  // 5. Wind-Blown Sand Drift Wedges banked at building plinths & curbs
  const sandDriftGeo = new THREE.ConeGeometry(1.1, 0.24, 6);
  const sandDriftMat = matLib.desertRockMat;
  const driftSpots = [
    [-44, -40.6],
    [-27, -7.8],
    [-7, -6.0],
    [-33.5, 5.8],
    [-69.8, 12.0],
    [19.2, -31.0],
    [53.4, -28.0],
    [38.0, 29.0],
  ];
  const driftInst = new THREE.InstancedMesh(sandDriftGeo, sandDriftMat, driftSpots.length);
  const dummy = new THREE.Object3D();
  driftSpots.forEach(([dx, dz], i) => {
    dummy.position.set(dx, groundHeightAt(dx, dz) + 0.08, dz);
    dummy.rotation.set(0, rand() * Math.PI, 0);
    dummy.scale.set(1.8 + rand() * 1.2, 0.8 + rand() * 0.5, 0.9 + rand() * 0.5);
    dummy.updateMatrix();
    driftInst.setMatrixAt(i, dummy.matrix);
  });
  driftInst.instanceMatrix.needsUpdate = true;
  driftInst.computeBoundingSphere();
  driftInst.receiveShadow = true;
  group.add(driftInst);
  disposables.push(sandDriftGeo);

  // 6. Micro-Rubble & Broken Brick Chips scattered along curbs & damaged walls
  const chipGeo = new THREE.DodecahedronGeometry(0.11, 0);
  const chipCount = 105;
  const chipInst = new THREE.InstancedMesh(chipGeo, matLib.exposedBrickMat, chipCount);
  for (let i = 0; i < chipCount; i++) {
    const rx = -66 + rand() * 124;
    const rz = -42 + rand() * 86;
    const ry = groundHeightAt(rx, rz) + 0.04;
    dummy.position.set(rx, ry, rz);
    dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    dummy.scale.set(0.6 + rand() * 1.1, 0.4 + rand() * 0.6, 0.6 + rand() * 1.1);
    dummy.updateMatrix();
    chipInst.setMatrixAt(i, dummy.matrix);
  }
  chipInst.instanceMatrix.needsUpdate = true;
  chipInst.computeBoundingSphere();
  chipInst.receiveShadow = true;
  group.add(chipInst);
  disposables.push(chipGeo);

  return {
    group,
    disposables,
  };
}
