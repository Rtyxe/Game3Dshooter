import * as THREE from 'three';
import { PALETTE } from './layout';
import { groundHeightAt } from './streets.js';

function makeWarningTriangleTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#2A241E';
  ctx.fillRect(0, 0, 256, 256);

  ctx.beginPath();
  ctx.moveTo(128, 22);
  ctx.lineTo(234, 218);
  ctx.lineTo(22, 218);
  ctx.closePath();
  ctx.fillStyle = '#D9482B';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#F2DDB0';
  ctx.stroke();

  ctx.fillStyle = '#1E1A15';
  ctx.font = 'bold 124px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', 128, 152);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTacticalMapTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#1E2A26';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#6FA68F';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, 228, 228);
  ctx.strokeStyle = 'rgba(111, 166, 143, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 32; i < 224; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 14);
    ctx.lineTo(i, 242);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(14, i);
    ctx.lineTo(242, i);
    ctx.stroke();
  }
  ctx.fillStyle = '#D9482B';
  ctx.fillRect(160, 42, 46, 36);
  ctx.fillStyle = '#3E6FB5';
  ctx.fillRect(164, 166, 48, 38);
  ctx.fillStyle = '#F2DDB0';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('SECTOR MAP', 32, 36);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeZoneBorderStrip(minX, maxX, minZ, maxZ, colorHex, parent, disposables) {
  const w = maxX - minX;
  const d = maxZ - minZ;
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const t = 0.24;

  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.85,
    metalness: 0.05,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const makeConformedStrip = (len, width, segX, segZ, worldX, worldZ) => {
    const geo = new THREE.PlaneGeometry(len, width, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = worldX + pos.getX(i);
      const vz = worldZ + pos.getZ(i);
      pos.setY(i, groundHeightAt(vx, vz) + 0.032);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(worldX, 0, worldZ);
    disposables.push(geo);
    return mesh;
  };

  const hSegs = Math.max(6, Math.ceil(w / 2.0));
  const vSegs = Math.max(6, Math.ceil(d / 2.0));
  const top = makeConformedStrip(w, t, hSegs, 1, cx, minZ);
  const bot = makeConformedStrip(w, t, hSegs, 1, cx, maxZ);
  const left = makeConformedStrip(t, d, 1, vSegs, minX, cz);
  const right = makeConformedStrip(t, d, 1, vSegs, maxX, cz);

  parent.add(top, bot, left, right);
  disposables.push(mat);
}

function addIndustrialTank(x, z, radius, length, horizontal, rotY, parent, matLib, tankMat, disposables, id = '') {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  if (id) {
    g.userData.devItem = { id, name: id, category: 'landmark', colliderId: id, x, y: 0, z };
  }

  const cylGeo = new THREE.CylinderGeometry(radius, radius, length, 22);
  const capGeo = new THREE.SphereGeometry(radius, 18, 12);
  const bandGeo = new THREE.TorusGeometry(radius + 0.03, 0.04, 6, 22);
  disposables.push(cylGeo, capGeo, bandGeo);

  if (horizontal) {
    cylGeo.rotateZ(Math.PI / 2);
    bandGeo.rotateY(Math.PI / 2);
    const body = new THREE.Mesh(cylGeo, tankMat);
    body.position.y = radius + 0.65;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    for (const sx of [-length / 2, length / 2]) {
      const cap = new THREE.Mesh(capGeo, tankMat);
      cap.scale.set(0.45, 1, 1);
      cap.position.set(sx, radius + 0.65, 0);
      cap.castShadow = true;
      g.add(cap);
    }

    // Welded structural rib rings & top inspection manhole
    for (const bx of [-length * 0.25, 0, length * 0.25]) {
      const ring = new THREE.Mesh(bandGeo, matLib.rustySteelMat);
      ring.position.set(bx, radius + 0.65, 0);
      g.add(ring);
    }
    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 10), matLib.cleanSteelMat);
    hatch.position.set(0, radius * 2 + 0.72, 0);
    g.add(hatch);
    disposables.push(hatch.geometry);

    const cradleGeo = new THREE.BoxGeometry(0.68, radius * 0.9, radius * 1.72);
    for (const cx of [-length * 0.32, length * 0.32]) {
      const cr = new THREE.Mesh(cradleGeo, matLib.concreteMat);
      cr.position.set(cx, (radius * 0.9) / 2, 0);
      cr.castShadow = true;
      cr.receiveShadow = true;
      g.add(cr);
    }
    disposables.push(cradleGeo);
  } else {
    const body = new THREE.Mesh(cylGeo, tankMat);
    body.position.y = length / 2 + 0.35;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const dome = new THREE.Mesh(capGeo, tankMat);
    dome.scale.set(1, 0.35, 1);
    dome.position.y = length + 0.35;
    g.add(dome);

    // Side maintenance ladder
    const ladderMat = matLib.rustySteelMat;
    for (const lx of [-0.22, 0.22]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, length, 6), ladderMat);
      rail.position.set(lx, length * 0.5 + 0.35, radius + 0.14);
      g.add(rail);
      disposables.push(rail.geometry);
    }
    const rungGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.44, 6);
    rungGeo.rotateZ(Math.PI / 2);
    for (let ry = 0.7; ry < length + 0.2; ry += 0.45) {
      const rung = new THREE.Mesh(rungGeo, ladderMat);
      rung.position.set(0, ry, radius + 0.14);
      g.add(rung);
    }
    disposables.push(rungGeo);

    const baseGeo = new THREE.CylinderGeometry(radius * 1.12, radius * 1.18, 0.38, 18);
    const base = new THREE.Mesh(baseGeo, matLib.concreteMat);
    base.position.y = 0.19;
    g.add(base);
    disposables.push(baseGeo);
  }

  if (id) {
    g.traverse((obj) => {
      if (obj.isMesh) obj.userData.noBatch = true;
    });
  }
  parent.add(g);
}

/**
 * Builds Zone landmarks & storytelling features for T Spawn, CT Spawn, A Site, and B Site.
 */
export function buildSites(texLib, matLib) {
  const group = new THREE.Group();
  group.name = 'SitesGroup';
  const disposables = [];

  // 1. Tactical Zone Perimeter Border Markings
  makeZoneBorderStrip(18, 52, -51, -21, PALETTE.siteARed, group, disposables);
  makeZoneBorderStrip(34, 65, 17, 49, PALETTE.siteBBlue, group, disposables);
  makeZoneBorderStrip(-70, -45, -11, 36, PALETTE.tSpawnOrange, group, disposables);
  makeZoneBorderStrip(42.5, 69.8, -13.0, 11.48, PALETTE.ctSpawnCyan, group, disposables);

  // 2. A SITE Raised Podium + Hazard Decal + Ramps + Warning Triangle Sign
  const aPodiumGeo = new THREE.BoxGeometry(8, 0.7, 8);
  const aPodium = new THREE.Mesh(aPodiumGeo, matLib.concreteMat);
  aPodium.position.set(35, 0.35, -35);
  aPodium.castShadow = true;
  aPodium.receiveShadow = true;
  group.add(aPodium);

  const aDecalGeo = new THREE.PlaneGeometry(8, 8);
  aDecalGeo.rotateX(-Math.PI / 2);
  const aDecal = new THREE.Mesh(aDecalGeo, matLib.aHazardMat);
  aDecal.position.set(35, 0.718, -35);
  aDecal.receiveShadow = true;
  group.add(aDecal);

  const aApronGeo = new THREE.PlaneGeometry(15, 15);
  aApronGeo.rotateX(-Math.PI / 2);
  const aApron = new THREE.Mesh(aApronGeo, matLib.aHazardMat);
  aApron.position.set(35, 0.016, -35);
  aApron.receiveShadow = true;
  group.add(aApron);

  const rampGeo = new THREE.BoxGeometry(2.1, 0.25, 4.0);
  const aRampW = new THREE.Mesh(rampGeo, matLib.concreteMat);
  aRampW.position.set(30.1, 0.3, -35);
  aRampW.rotation.z = 0.35;
  aRampW.receiveShadow = true;
  const aRampE = new THREE.Mesh(rampGeo, matLib.concreteMat);
  aRampE.position.set(39.9, 0.3, -35);
  aRampE.rotation.z = -0.35;
  aRampE.receiveShadow = true;
  group.add(aRampW, aRampE);

  const warnTex = makeWarningTriangleTexture();
  const warnMat = new THREE.MeshStandardMaterial({ map: warnTex, roughness: 0.7 });
  const warnBoardGeo = new THREE.BoxGeometry(1.3, 1.3, 0.08);
  const warnBoard = new THREE.Mesh(warnBoardGeo, warnMat);
  warnBoard.position.set(0, 1.75, 0);
  warnBoard.userData.noBatch = true;
  const warnPostGeo = new THREE.CylinderGeometry(0.05, 0.05, 1.8, 8);
  const warnPost = new THREE.Mesh(warnPostGeo, matLib.cleanSteelMat);
  warnPost.position.set(0, 0.9, 0);
  warnPost.userData.noBatch = true;
  const warnGroup = new THREE.Group();
  warnGroup.position.set(41, 0, -26.5);
  warnGroup.userData.devItem = { id: 'a-warning-sign', name: 'A-Site Warning Sign', category: 'landmark', colliderId: null, x: 41, y: 0, z: -26.5 };
  warnGroup.add(warnBoard, warnPost);
  group.add(warnGroup);
  if (warnTex) disposables.push(warnTex);
  disposables.push(aPodiumGeo, aDecalGeo, aApronGeo, rampGeo, warnMat, warnBoardGeo, warnPostGeo);

  // 3. B SITE Raised Podium + Industrial Tanks + Elevated Pipe Rack + Valve Wheels + Steel Catwalk
  const bPodiumGeo = new THREE.BoxGeometry(10, 0.75, 10);
  const bPodium = new THREE.Mesh(bPodiumGeo, matLib.concreteMat);
  bPodium.position.set(44, 0.375, 32);
  bPodium.castShadow = true;
  bPodium.receiveShadow = true;
  group.add(bPodium);

  const bDecalGeo = new THREE.PlaneGeometry(10, 10);
  bDecalGeo.rotateX(-Math.PI / 2);
  const bDecal = new THREE.Mesh(bDecalGeo, matLib.bZoneMat);
  bDecal.position.set(44, 0.765, 32);
  bDecal.receiveShadow = true;
  group.add(bDecal);

  const bRampW = new THREE.Mesh(rampGeo, matLib.concreteMat);
  bRampW.position.set(38.0, 0.32, 32);
  bRampW.rotation.z = 0.36;
  const bRampN = new THREE.Mesh(rampGeo, matLib.concreteMat);
  bRampN.position.set(44, 0.32, 26.0);
  bRampN.rotation.y = Math.PI / 2;
  bRampN.rotation.x = 0.36;
  group.add(bRampW, bRampN);

  const tankMat = new THREE.MeshStandardMaterial({ color: '#67747D', roughness: 0.5, metalness: 0.48 });
  const blueTankMat = new THREE.MeshStandardMaterial({ color: '#3D5D7A', roughness: 0.54, metalness: 0.4 });
  disposables.push(bPodiumGeo, bDecalGeo, tankMat, blueTankMat);

  addIndustrialTank(45, 20.5, 1.55, 7.6, true, 0, group, matLib, tankMat, disposables, 'b-tank-north');
  addIndustrialTank(58.5, 32, 2.2, 8.8, true, Math.PI / 2, group, matLib, blueTankMat, disposables, 'b-tank-east');
  addIndustrialTank(45, 44.5, 1.45, 7.6, true, 0, group, matLib, tankMat, disposables, 'b-tank-south');
  addIndustrialTank(36.5, 42, 1.35, 5.6, false, 0, group, matLib, blueTankMat, disposables, 'b-silo-sw1');
  addIndustrialTank(36.5, 46, 1.35, 5.6, false, 0, group, matLib, tankMat, disposables, 'b-silo-sw2');

  // Overhead pipe network & valve wheels
  const pipeGeo = new THREE.CylinderGeometry(0.18, 0.18, 18, 10);
  pipeGeo.rotateZ(Math.PI / 2);
  const pipe1 = new THREE.Mesh(pipeGeo, matLib.pipeSteelMat);
  pipe1.position.set(47, 4.4, 20.5);
  const pipe2 = new THREE.Mesh(pipeGeo, matLib.pipeSteelMat);
  pipe2.rotation.y = Math.PI / 2;
  pipe2.position.set(58.5, 4.9, 32);
  const valveGeo = new THREE.TorusGeometry(0.28, 0.05, 8, 16);
  const valveMat = new THREE.MeshStandardMaterial({ color: '#C83E2B', roughness: 0.5, metalness: 0.3 });
  const valve1 = new THREE.Mesh(valveGeo, valveMat);
  valve1.position.set(40.8, 2.2, 21.8);
  const valve2 = new THREE.Mesh(valveGeo, valveMat);
  valve2.position.set(56.2, 2.2, 32);
  valve2.rotation.y = Math.PI / 2;
  group.add(pipe1, pipe2, valve1, valve2);
  disposables.push(pipeGeo, valveGeo, valveMat);

  // 4. CT SPAWN: Guard Booth (with interior desk + glowing monitor), Boom Barrier Gate, Tactical Table, Parking Pad & Stairs
  const parkPadGeo = new THREE.PlaneGeometry(24, 20);
  parkPadGeo.rotateX(-Math.PI / 2);
  const parkPad = new THREE.Mesh(parkPadGeo, matLib.parkingGroundMat);
  parkPad.position.set(57, 0.015, -1);
  parkPad.receiveShadow = true;
  group.add(parkPad);

  const boothGroup = new THREE.Group();
  boothGroup.position.set(44.7, 0, -6.7);
  const boothBase = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.12, 2.6), matLib.wallMaterials[1]);
  boothBase.position.y = 0.56;
  boothBase.castShadow = true;
  // Corner steel mullions around booth glass (instead of bare glass cube)
  for (const cx of [-1.2, 1.2]) {
    for (const cz of [-1.2, 1.2]) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.2, 0.14), matLib.wroughtIronMat);
      mullion.position.set(cx, 1.72, cz);
      boothGroup.add(mullion);
      disposables.push(mullion.geometry);
    }
  }
  const boothGlass = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.15, 2.35), matLib.windowGlassMat);
  boothGlass.position.y = 1.72;
  const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.24, 3.05), matLib.tealShutterMat);
  boothRoof.position.y = 2.42;
  boothRoof.castShadow = true;
  // Security desk & illuminated monitor inside guard booth
  const desk = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.65), matLib.woodMat);
  desk.position.set(0, 1.05, 0.65);
  const mon = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.34, 0.06),
    new THREE.MeshBasicMaterial({ color: '#6BB8A8' }),
  );
  mon.position.set(-0.2, 1.32, 0.72);
  boothGroup.add(boothBase, boothGlass, boothRoof, desk, mon);
  boothGroup.userData.devItem = { id: 'ct-guard-booth', name: 'CT Guard Booth', category: 'landmark', colliderId: 'ct-guard-booth', x: 44.7, y: 0, z: -6.7 };
  boothGroup.traverse((obj) => {
    if (obj.isMesh) obj.userData.noBatch = true;
  });
  group.add(boothGroup);
  disposables.push(desk.geometry, mon.geometry, mon.material);

  // Striped red/white security barrier arm (шлагбаум)
  const gatePost = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.05, 0.32), matLib.rustySteelMat);
  gatePost.position.set(46.2, 0.525, -4.6);
  const gateArmPivot = new THREE.Group();
  gateArmPivot.position.set(46.2, 0.96, -4.6);
  gateArmPivot.rotation.x = 0.32;
  const gateArm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 3.0), valveMat);
  gateArm.position.set(0, 0, 1.5);
  const gateStripe = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.12, 0.8), matLib.concreteMat);
  gateStripe.position.set(0, 0, 1.5);
  gateArmPivot.add(gateArm, gateStripe);
  group.add(gatePost, gateArmPivot);

  // CT South raised platform & concrete steps + handrail + tactical briefing table on CT platform
  const ctPlatGeo = new THREE.BoxGeometry(12, 1.1, 3.8);
  const ctPlat = new THREE.Mesh(ctPlatGeo, matLib.concreteMat);
  ctPlat.position.set(61, 0.55, 9.4);
  ctPlat.castShadow = true;
  ctPlat.receiveShadow = true;
  group.add(ctPlat);

  const tacTex = makeTacticalMapTexture();
  const tacMat = new THREE.MeshStandardMaterial({ map: tacTex, roughness: 0.7 });
  const tacTable = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 1.25), matLib.crateMetalMat);
  tacTable.position.set(0, 1.52, 0);
  tacTable.castShadow = true;
  tacTable.userData.noBatch = true;
  const tacMapMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.05), tacMat);
  tacMapMesh.rotation.x = -Math.PI / 2;
  tacMapMesh.position.set(0, 1.96, 0);
  tacMapMesh.userData.noBatch = true;
  const tacGroup = new THREE.Group();
  tacGroup.position.set(61, 0, 9.5);
  tacGroup.userData.devItem = { id: 'ct-tactical-table', name: 'CT Tactical Table', category: 'landmark', colliderId: null, x: 61, y: 1.5, z: 9.5 };
  tacGroup.add(tacTable, tacMapMesh);
  group.add(tacGroup);
  if (tacTex) disposables.push(tacTex);
  disposables.push(tacMat, tacTable.geometry, tacMapMesh.geometry);

  for (let s = 0; s < 5; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(0.5, (s + 1) * 0.22, 3.0), matLib.concreteMat);
    step.position.set(52.75 + s * 0.5, ((s + 1) * 0.22) / 2, 9.5);
    step.receiveShadow = true;
    group.add(step);
    disposables.push(step.geometry);
  }
  disposables.push(
    parkPadGeo,
    boothBase.geometry,
    boothGlass.geometry,
    boothRoof.geometry,
    gatePost.geometry,
    gateArm.geometry,
    gateStripe.geometry,
    ctPlatGeo,
  );

  // 5. T SPAWN Wall Graffiti Mural
  const grafGeo = new THREE.PlaneGeometry(8.5, 4.2);
  const grafMesh = new THREE.Mesh(grafGeo, matLib.graffitiMat);
  grafMesh.position.set(-70.92, 2.4, 15.0);
  grafMesh.rotation.y = Math.PI / 2;
  group.add(grafMesh);
  disposables.push(grafGeo);

  void texLib;

  return {
    group,
    disposables,
  };
}
