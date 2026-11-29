import * as THREE from 'three';

/**
 * Detailed Underground Sewers Tunnel Builder (src/map/sewers.js)
 * Coordinates match layout.ts:
 * - Tunnel: X = -17.5..+8.5, Z = 38.5..43.5, floorY = -3.2, ceilingY = -0.35
 * - West Stairwell: X = -24..-17, Z = 38.5..43.5
 * - East Stairwell: X = +8..+15, Z = 38.5..43.5
 */
export function buildSewers(matLib) {
  const group = new THREE.Group();
  group.name = 'SewersGroup';
  const disposables = [];
  const sewerLights = [];
  const dripDrops = [];

  // 1. Tunnel Floor with recessed drainage channel & grated strips
  const floorMat = matLib.sewerFloorMat;
  const wallMat = matLib.sewerWallMat;
  const concreteMat = matLib.darkConcreteMat;

  const sideWalkW = 1.72;
  const leftWalk = new THREE.Mesh(new THREE.BoxGeometry(25.4, 0.2, sideWalkW), floorMat);
  leftWalk.position.set(-4.5, -3.26, 38.52 + sideWalkW * 0.5);
  leftWalk.receiveShadow = true;
  const rightWalk = new THREE.Mesh(new THREE.BoxGeometry(25.4, 0.2, sideWalkW), floorMat);
  rightWalk.position.set(-4.5, -3.26, 43.48 - sideWalkW * 0.5);
  rightWalk.receiveShadow = true;

  // Recessed central drainage trough & grate bridge plates
  const troughFloor = new THREE.Mesh(new THREE.BoxGeometry(25.4, 0.16, 1.44), matLib.puddleMat);
  troughFloor.position.set(-4.5, -3.32, 41);
  group.add(leftWalk, rightWalk, troughFloor);
  disposables.push(leftWalk.geometry, rightWalk.geometry, troughFloor.geometry);

  const gratePlateGeo = new THREE.BoxGeometry(1.6, 0.04, 1.44);
  for (let gx = -16; gx <= 7; gx += 4.6) {
    const gr = new THREE.Mesh(gratePlateGeo, matLib.rustySteelMat);
    gr.position.set(gx, -3.19, 41);
    gr.receiveShadow = true;
    group.add(gr);
  }
  disposables.push(gratePlateGeo);

  // 2. Tunnel Masonry Side Walls (kept strictly below Y=0 ground & curbs) & Buried Roof Slab
  const sWallGeo = new THREE.BoxGeometry(40, 3.14, 0.42);
  const sUv = sWallGeo.attributes.uv;
  const sPos = sWallGeo.attributes.position;
  const sNorm = sWallGeo.attributes.normal;
  for (let i = 0; i < sUv.count; i++) {
    const nz = Math.abs(sNorm.getZ(i));
    if (nz > 0.5) {
      sUv.setXY(i, (sPos.getX(i) + 20) * 0.28, (sPos.getY(i) + 1.57) * 0.32);
    } else {
      sUv.setXY(i, sPos.getZ(i) * 0.28, (sPos.getY(i) + 1.57) * 0.32);
    }
  }
  const sWallN = new THREE.Mesh(sWallGeo, wallMat);
  sWallN.position.set(-4.5, -1.64, 38.28);
  sWallN.receiveShadow = true;
  const sWallS = new THREE.Mesh(sWallGeo, wallMat);
  sWallS.position.set(-4.5, -1.64, 43.72);
  sWallS.receiveShadow = true;

  const ceilGeo = new THREE.BoxGeometry(26.2, 0.26, 5.4);
  const ceil = new THREE.Mesh(ceilGeo, concreteMat);
  ceil.position.set(-4.5, -0.20, 41);
  ceil.receiveShadow = true;
  group.add(sWallN, sWallS, ceil);
  disposables.push(sWallGeo, ceilGeo);

  // Concrete Ceiling Arch Ribs + Side Pilaster Columns + Capitals every 3.9m
  const colGeo = new THREE.BoxGeometry(0.46, 2.85, 0.44);
  const capGeo = new THREE.BoxGeometry(0.56, 0.22, 0.56);
  const archShape = new THREE.Shape();
  archShape.moveTo(-2.32, -0.82);
  archShape.lineTo(-2.32, -0.34);
  archShape.lineTo(2.32, -0.34);
  archShape.lineTo(2.32, -0.82);
  archShape.quadraticCurveTo(0, -0.16, -2.32, -0.82);
  const archRibGeo = new THREE.ExtrudeGeometry(archShape, {
    depth: 0.4,
    bevelEnabled: false,
    curveSegments: 12,
  });
  archRibGeo.translate(0, 0, -0.2);
  archRibGeo.rotateY(Math.PI / 2);

  for (let rx = -16.5; rx <= 7.5; rx += 3.9) {
    const colL = new THREE.Mesh(colGeo, concreteMat);
    colL.position.set(rx, -1.78, 38.68);
    const colR = new THREE.Mesh(colGeo, concreteMat);
    colR.position.set(rx, -1.78, 43.32);

    const capL = new THREE.Mesh(capGeo, concreteMat);
    capL.position.set(rx, -0.45, 38.72);
    const capR = new THREE.Mesh(capGeo, concreteMat);
    capR.position.set(rx, -0.45, 43.28);

    const arch = new THREE.Mesh(archRibGeo, concreteMat);
    arch.position.set(rx, 0, 41);

    group.add(colL, colR, capL, capR, arch);
  }
  disposables.push(colGeo, capGeo, archRibGeo);

  // 3. West (-24 -> -17) & East (+8 -> +15) Stair Flights + Above-Ground Curb Parapets & Handrails
  const stepsCount = 14;
  const wStepGeo = new THREE.BoxGeometry(7 / stepsCount + 0.05, 0.28, 4.95);
  for (let s = 0; s < stepsCount; s++) {
    const t = (s + 0.5) / stepsCount;
    const wStep = new THREE.Mesh(wStepGeo, concreteMat);
    wStep.position.set(-24 + t * 7, -3.2 * t - 0.14, 41);
    wStep.receiveShadow = true;

    const eStep = new THREE.Mesh(wStepGeo, concreteMat);
    eStep.position.set(8 + t * 7, -3.2 * (1 - t) - 0.14, 41);
    eStep.receiveShadow = true;
    group.add(wStep, eStep);
  }
  disposables.push(wStepGeo);

  // Above-ground safety curb walls + tubular handrails around both stairwell openings
  const curbGeo = new THREE.BoxGeometry(7.2, 0.9, 0.38);
  const railGeo = new THREE.CylinderGeometry(0.03, 0.03, 7.2, 6);
  railGeo.rotateZ(Math.PI / 2);
  for (const [cx, cz] of [
    [-20.5, 38.2],
    [-20.5, 43.8],
    [11.5, 38.2],
    [11.5, 43.8],
  ]) {
    const curb = new THREE.Mesh(curbGeo, matLib.plinthMat);
    curb.position.set(cx, 0.45, cz);
    curb.castShadow = true;
    curb.receiveShadow = true;
    const rail = new THREE.Mesh(railGeo, matLib.rustySteelMat);
    rail.position.set(cx, 1.05, cz);
    group.add(curb, rail);
  }
  disposables.push(curbGeo, railGeo);

  // 4. Multi-Tier Rusty & Galvanized Pipes + Flanges + Red Valve Wheels + Pressure Gauges
  const pipeGeo = new THREE.CylinderGeometry(0.15, 0.15, 26.5, 10);
  pipeGeo.rotateZ(Math.PI / 2);
  const p1 = new THREE.Mesh(pipeGeo, matLib.rustySteelMat);
  p1.position.set(-4.5, -1.05, 38.68);
  const p2 = new THREE.Mesh(pipeGeo, matLib.pipeSteelMat);
  p2.position.set(-4.5, -1.52, 38.68);
  const p3 = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 26.5, 8), matLib.cleanSteelMat);
  p3.rotation.z = Math.PI / 2;
  p3.position.set(-4.5, -1.25, 43.32);
  group.add(p1, p2, p3);

  const flangeGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.09, 10);
  flangeGeo.rotateZ(Math.PI / 2);
  for (let fx = -15; fx <= 6; fx += 5.2) {
    const fl = new THREE.Mesh(flangeGeo, matLib.wroughtIronMat);
    fl.position.set(fx, -1.52, 38.68);
    group.add(fl);
  }

  const valveMat = new THREE.MeshStandardMaterial({ color: '#C83E2B', roughness: 0.48, metalness: 0.32 });
  const valveGeo = new THREE.TorusGeometry(0.22, 0.04, 6, 12);
  const gaugeGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.05, 12);
  gaugeGeo.rotateX(Math.PI / 2);
  for (const vx of [-11.5, -3.5, 4.5]) {
    const valve = new THREE.Mesh(valveGeo, valveMat);
    valve.position.set(vx, -1.52, 38.92);
    const gauge = new THREE.Mesh(gaugeGeo, matLib.chromeMat);
    gauge.position.set(vx + 0.6, -1.05, 38.9);
    group.add(valve, gauge);
  }
  disposables.push(pipeGeo, p3.geometry, flangeGeo, valveMat, valveGeo, gaugeGeo);

  // 5. Wet Reflective Puddles on Sidewalks
  const puddleGeo = new THREE.CircleGeometry(1.1, 14);
  puddleGeo.rotateX(-Math.PI / 2);
  for (const [px, pz, sx, sz] of [
    [-11, 39.6, 1.4, 0.7],
    [-2, 42.4, 1.6, 0.75],
    [4.2, 39.5, 1.2, 0.68],
  ]) {
    const pud = new THREE.Mesh(puddleGeo, matLib.puddleMat);
    pud.position.set(px, -3.132, pz);
    pud.scale.set(sx, 1, sz);
    group.add(pud);
  }
  disposables.push(puddleGeo);

  // 6. Caged Ceiling Lights (single central PointLight for shader perf + 3 glowing caged fixtures)
  const lampBulbMat = new THREE.MeshBasicMaterial({ color: '#CBE9BD' });
  const lampGeo = new THREE.SphereGeometry(0.12, 8, 8);
  const cageGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.18, 8, 1, true);
  const centralLight = new THREE.PointLight('#9BD69C', 5.8, 24.0, 1.35);
  centralLight.position.set(-4.5, -0.78, 41);
  group.add(centralLight);
  sewerLights.push(centralLight);

  for (const lx of [-13, -4.5, 4]) {
    const cage = new THREE.Mesh(cageGeo, matLib.wroughtIronMat);
    cage.position.set(lx, -0.42, 41);
    const bulb = new THREE.Mesh(lampGeo, lampBulbMat);
    bulb.position.set(lx, -0.46, 41);
    group.add(cage, bulb);
  }

  const dropGeo = new THREE.SphereGeometry(0.032, 6, 5);
  const dropMat = new THREE.MeshBasicMaterial({ color: '#A5D5DC', transparent: true, opacity: 0.8 });
  for (const [dx, dz, phase] of [
    [-11.5, 38.9, 0.2],
    [-3.5, 38.9, 1.1],
    [4.5, 43.1, 2.0],
  ]) {
    const drop = new THREE.Mesh(dropGeo, dropMat);
    drop.position.set(dx, -1.5, dz);
    group.add(drop);
    dripDrops.push({ mesh: drop, x: dx, z: dz, phase });
  }

  const sewerSpot = new THREE.SpotLight('#FFD28A', 12, 18, Math.PI / 3.5, 0.6, 1.5);
  sewerSpot.position.set(-18, -0.5, 41);
  sewerSpot.target.position.set(-10, -3.2, 41);
  group.add(sewerSpot, sewerSpot.target);

  disposables.push(lampBulbMat, lampGeo, cageGeo, dropGeo, dropMat);

  const update = (elapsed) => {
    // Flicker sewer lamp subtly
    if (sewerLights.length > 0) {
      const f = 0.88 + 0.12 * Math.sin(elapsed * 19.0) * Math.sin(elapsed * 7.3);
      sewerLights[0].intensity = 5.8 * (Math.sin(elapsed * 3.1) > 0.92 ? 0.62 : f);
    }
    // Animate dripping water droplets down to floor puddle (-3.15)
    for (const d of dripDrops) {
      const cycle = (elapsed * 0.85 + d.phase) % 1.0;
      const fallY = -1.52 - cycle * cycle * 1.65;
      d.mesh.position.set(d.x, fallY, d.z);
    }
  };

  return {
    group,
    sewerLights,
    sewerSpotLight: sewerSpot,
    update,
    disposables,
  };
}
