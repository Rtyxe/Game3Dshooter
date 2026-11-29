import * as THREE from 'three';
import { seededRand } from './textures.js';
import { buildWindowShutters, resolveShutterWoodMaterial } from './shutters.js';
import { buildDetailedDoor } from './doors.js';
import { buildAnchoredBalcony } from './balconies.js';

export { buildDetailedDoor, buildAnchoredBalcony };

/**
 * Completely Rebuilt Architectural Windows System (src/map/windows.js)
 * 11 distinct procedural window archetypes:
 * 'rect' | 'arched' | 'round' | 'narrow' | 'double' | 'slit' |
 * 'shopfront' | 'barred' | 'bricked' | 'roll_window' | 'boarded'
 *
 * Every window features:
 * - Deep dark shadowed masonry reveal jambs (0.28-0.42m depth)
 * - Projecting sloped bevel stone sill + drip lip
 * - Stone lintel or radial voussoir arch + raised keystone
 * - Saturated chamfered wood/metal frames + mullions + openable casement sash & handle
 * - Physical glass ('dusty'), radial cracked glass ('cracked'), or jagged broken glass shards ('broken')
 * - Real 3D furnished dark interior room cavity (walls, floor, ceiling, furniture, curtain, warm tungsten lamp)
 *   or crisp GLSL parallax interior-mapped pane for distant upper floors
 * - Volumetric plank shutters (via shutters.js), wrought-iron security grilles with wall pins,
 *   AC split condenser units on brackets, striped mini-awnings, flowerpots & exterior wires.
 */

export const WINDOW_TYPES = [
  'rect',
  'arched',
  'round',
  'narrow',
  'double',
  'slit',
  'shopfront',
  'barred',
  'bricked',
  'roll_window',
  'boarded',
];

function buildRoomInterior(w, h, recessDepth, matLib, rand, use3DRoom, disposables) {
  const roomGroup = new THREE.Group();
  const cavityW = Math.max(0.4, w - 0.14);
  const cavityH = Math.max(0.35, h - 0.14);

  if (!use3DRoom) {
    const paneGeo = new THREE.PlaneGeometry(cavityW, cavityH);
    const pane = new THREE.Mesh(paneGeo, matLib.interiorMappedMat);
    pane.position.set(0, 0, -recessDepth + 0.04);
    roomGroup.add(pane);
    disposables.push(paneGeo);
    return roomGroup;
  }

  const roomDepth = 1.25;
  const backZ = -recessDepth - roomDepth;
  const wallMat = matLib.interiorRoomWallMat;
  const darkMat = matLib.interiorRoomDarkMat;

  const addRoomPlane = (pw, ph, x, y, z, rx, ry, mat) => {
    const g = new THREE.PlaneGeometry(pw, ph);
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    m.receiveShadow = true;
    roomGroup.add(m);
    disposables.push(g);
    return m;
  };

  // Back wall, ceiling, floor, left & right sidewalls
  addRoomPlane(cavityW + 0.45, cavityH + 0.35, 0, 0, backZ, 0, 0, wallMat);
  addRoomPlane(cavityW + 0.45, roomDepth, 0, cavityH * 0.5 + 0.12, -recessDepth - roomDepth * 0.5, Math.PI / 2, 0, darkMat);
  addRoomPlane(cavityW + 0.45, roomDepth, 0, -cavityH * 0.5 - 0.12, -recessDepth - roomDepth * 0.5, -Math.PI / 2, 0, darkMat);
  addRoomPlane(roomDepth, cavityH + 0.35, -cavityW * 0.5 - 0.18, 0, -recessDepth - roomDepth * 0.5, 0, Math.PI / 2, wallMat);
  addRoomPlane(roomDepth, cavityH + 0.35, cavityW * 0.5 + 0.18, 0, -recessDepth - roomDepth * 0.5, 0, -Math.PI / 2, wallMat);

  // Subtle furniture silhouette (shelf/table/crate inside room)
  const deskGeo = new THREE.BoxGeometry(cavityW * 0.62, 0.34, 0.42);
  const desk = new THREE.Mesh(deskGeo, matLib.woodMat);
  desk.position.set((rand() - 0.5) * 0.18, -cavityH * 0.5 + 0.14, -recessDepth - 0.65);
  roomGroup.add(desk);
  disposables.push(deskGeo);

  // Draped fabric curtain on one or both sides
  const curtainGeo = new THREE.PlaneGeometry(cavityW * 0.32, cavityH * 0.94, 4, 4);
  const cPos = curtainGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    cPos.setZ(i, Math.sin(cPos.getX(i) * 14) * 0.028);
  }
  curtainGeo.computeVertexNormals();
  const curtainL = new THREE.Mesh(curtainGeo, matLib.curtainMat);
  curtainL.position.set(-cavityW * 0.34, 0, -recessDepth - 0.12);
  roomGroup.add(curtainL);
  if (w > 1.2) {
    const curtainR = new THREE.Mesh(curtainGeo, matLib.curtainMat);
    curtainR.position.set(cavityW * 0.34, 0, -recessDepth - 0.12);
    roomGroup.add(curtainR);
  }
  disposables.push(curtainGeo);

  // Warm glowing tungsten ceiling bulb inside 55% of furnished rooms for rich dark/warm depth contrast
  if (rand() < 0.6) {
    const cordGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.24, 6);
    const bulbGeo = new THREE.SphereGeometry(0.07, 8, 8);
    const cord = new THREE.Mesh(cordGeo, matLib.wroughtIronMat);
    cord.position.set(0, cavityH * 0.5 - 0.05, -recessDepth - 0.65);
    const bulb = new THREE.Mesh(bulbGeo, matLib.interiorLampMat);
    bulb.position.set(0, cavityH * 0.5 - 0.18, -recessDepth - 0.65);
    roomGroup.add(cord, bulb);
    disposables.push(cordGeo, bulbGeo);
  }

  return roomGroup;
}

function buildSecurityGrille(w, h, matLib, disposables) {
  const grilleGroup = new THREE.Group();
  const ironMat = matLib.wroughtIronMat;
  const gZ = -0.045;
  const innerW = Math.max(0.32, w - 0.12);
  const innerH = Math.max(0.3, h - 0.12);

  // Horizontal mounting bars + wall-embedded anchor pins
  const hBarGeo = new THREE.BoxGeometry(w + 0.04, 0.026, 0.026);
  const pinGeo = new THREE.BoxGeometry(0.06, 0.026, 0.08);
  disposables.push(hBarGeo, pinGeo);

  for (const hy of [-innerH * 0.38, 0, innerH * 0.38]) {
    const bar = new THREE.Mesh(hBarGeo, ironMat);
    bar.position.set(0, hy, gZ);
    bar.castShadow = true;
    grilleGroup.add(bar);
    for (const sx of [-1, 1]) {
      const pin = new THREE.Mesh(pinGeo, ironMat);
      pin.position.set(sx * (w * 0.5 - 0.01), hy, gZ - 0.03);
      grilleGroup.add(pin);
    }
  }

  // Vertical forged iron pickets + decorative C-scroll rings
  const cols = Math.max(3, Math.round(innerW / 0.16));
  const vBarGeo = new THREE.CylinderGeometry(0.011, 0.011, innerH, 6);
  const scrollGeo = new THREE.TorusGeometry(0.045, 0.009, 5, 10);
  disposables.push(vBarGeo, scrollGeo);

  for (let c = 0; c < cols; c++) {
    const bx = -innerW * 0.44 + (cols > 1 ? (c / (cols - 1)) * innerW * 0.88 : innerW * 0.44);
    const picket = new THREE.Mesh(vBarGeo, ironMat);
    picket.position.set(bx, 0, gZ);
    picket.castShadow = true;
    grilleGroup.add(picket);

    if (c < cols - 1) {
      const nextX = -innerW * 0.44 + ((c + 1) / (cols - 1)) * innerW * 0.88;
      const scroll = new THREE.Mesh(scrollGeo, ironMat);
      scroll.position.set((bx + nextX) * 0.5, innerH * 0.2, gZ);
      grilleGroup.add(scroll);
    }
  }

  return grilleGroup;
}

function buildSplitAcUnit(w, h, matLib, disposables) {
  const ac = new THREE.Group();
  const acX = w * 0.5 + 0.58;
  const acY = -h * 0.28;

  // Steel L-brackets bolted into facade wall
  const vBrkGeo = new THREE.BoxGeometry(0.04, 0.42, 0.04);
  const hBrkGeo = new THREE.BoxGeometry(0.04, 0.04, 0.36);
  const braceGeo = new THREE.BoxGeometry(0.03, 0.03, 0.42);
  disposables.push(vBrkGeo, hBrkGeo, braceGeo);

  for (const bx of [-0.26, 0.26]) {
    const vb = new THREE.Mesh(vBrkGeo, matLib.rustySteelMat);
    vb.position.set(acX + bx, acY - 0.22, 0.02);
    const hb = new THREE.Mesh(hBrkGeo, matLib.rustySteelMat);
    hb.position.set(acX + bx, acY - 0.24, 0.18);
    const br = new THREE.Mesh(braceGeo, matLib.rustySteelMat);
    br.position.set(acX + bx, acY - 0.34, 0.16);
    br.rotation.x = -0.58;
    ac.add(vb, hb, br);
  }

  // Condenser chassis + circular fan shroud + front louver grille + insulated coolant conduit
  const boxGeo = new THREE.BoxGeometry(0.76, 0.5, 0.32);
  const box = new THREE.Mesh(boxGeo, matLib.acUnitMat);
  box.position.set(acX, acY + 0.03, 0.19);
  box.castShadow = true;
  box.receiveShadow = true;

  const fanRingGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.03, 14);
  fanRingGeo.rotateX(Math.PI / 2);
  const fan = new THREE.Mesh(fanRingGeo, matLib.acGrilleMat);
  fan.position.set(acX - 0.1, acY + 0.03, 0.355);

  const fanBarHGeo = new THREE.BoxGeometry(0.32, 0.022, 0.018);
  const fanBarH = new THREE.Mesh(fanBarHGeo, matLib.acUnitMat);
  fanBarH.position.set(acX - 0.1, acY + 0.03, 0.368);
  const fanBarVGeo = new THREE.BoxGeometry(0.022, 0.32, 0.018);
  const fanBarV = new THREE.Mesh(fanBarVGeo, matLib.acUnitMat);
  fanBarV.position.set(acX - 0.1, acY + 0.03, 0.368);

  const louverGeo = new THREE.BoxGeometry(0.2, 0.34, 0.025);
  const louver = new THREE.Mesh(louverGeo, matLib.acGrilleMat);
  louver.position.set(acX + 0.22, acY + 0.03, 0.35);

  const pipeGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.45, 6);
  pipeGeo.rotateZ(Math.PI / 2);
  const pipe = new THREE.Mesh(pipeGeo, matLib.pipeSteelMat);
  pipe.position.set(acX - 0.48, acY + 0.12, 0.06);

  ac.add(box, fan, fanBarH, fanBarV, louver, pipe);
  disposables.push(boxGeo, fanRingGeo, fanBarHGeo, fanBarVGeo, louverGeo, pipeGeo);
  return ac;
}

function buildGlassPaneAndShards(paneW, paneH, glassZ, glassState, matLib, rand, disposables) {
  const gGroup = new THREE.Group();
  if (glassState === 'broken') {
    // Jagged perimeter glass shard triangles + fallen shards resting on sill
    const shardMat = matLib.crackedGlassMat;
    const shardGeo = new THREE.ConeGeometry(0.08, 0.22, 3);
    disposables.push(shardGeo);

    for (let i = 0; i < 6; i++) {
      const shard = new THREE.Mesh(shardGeo, shardMat);
      const onBottom = i < 3;
      shard.position.set(
        (rand() - 0.5) * (paneW * 0.7),
        onBottom ? -paneH * 0.44 : paneH * 0.44,
        glassZ,
      );
      shard.rotation.z = onBottom ? (rand() - 0.5) * 0.4 : Math.PI + (rand() - 0.5) * 0.4;
      shard.scale.set(0.6 + rand() * 0.7, 0.5 + rand() * 0.7, 0.08);
      gGroup.add(shard);
    }
    // Broken shards lying flat on sill
    for (let s = 0; s < 4; s++) {
      const flatShard = new THREE.Mesh(shardGeo, shardMat);
      flatShard.position.set((rand() - 0.5) * paneW * 0.65, -paneH * 0.49, glassZ + 0.08 + rand() * 0.08);
      flatShard.rotation.set(Math.PI / 2, rand() * Math.PI, 0);
      flatShard.scale.set(0.5, 0.45, 0.05);
      gGroup.add(flatShard);
    }
    return gGroup;
  }

  const glassGeo = new THREE.PlaneGeometry(paneW, paneH);
  const baseGlass = new THREE.Mesh(glassGeo, matLib.windowGlassMat);
  baseGlass.position.set(0, 0, glassZ);
  gGroup.add(baseGlass);

  if (glassState === 'cracked') {
    const crackMesh = new THREE.Mesh(glassGeo, matLib.crackedGlassMat);
    crackMesh.position.set(0, 0, glassZ + 0.014);
    gGroup.add(crackMesh);
  }
  disposables.push(glassGeo);
  return gGroup;
}

export function buildDetailedWindow(spec = {}, matLib, disposables = []) {
  const {
    type = 'rect',
    w = 1.15,
    h = 1.48,
    recessDepth = 0.36,
    frameColor = 'teal',
    shutterColor = frameColor,
    shutterLeftState = 'ajar',
    shutterRightState = 'wide_open',
    hasShutters = true,
    hasGrille = false,
    hasAC = false,
    hasAwning = false,
    hasPots = false,
    glassState = 'dusty', // 'dusty' | 'cracked' | 'broken'
    use3DRoom = false,
    openSash = false,
    seed = 101,
  } = spec;

  const group = new THREE.Group();
  group.name = `Window_${type}`;
  const rand = seededRand(seed);

  const jambMat = matLib.darkJambMat || matLib.corniceMat;
  const sillMat = matLib.sillStoneMat || matLib.plinthMat;
  const frameMat = resolveShutterWoodMaterial(frameColor, matLib);
  const ironMat = matLib.wroughtIronMat;

  const addBox = (bw, bh, bd, x, y, z, mat, rx = 0, ry = 0, rz = 0) => {
    const geo = new THREE.BoxGeometry(bw, bh, bd);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    if (rx) mesh.rotation.x = rx;
    if (ry) mesh.rotation.y = ry;
    if (rz) mesh.rotation.z = rz;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    disposables.push(geo);
    return mesh;
  };

  // 1. Deep Dark Recessed Masonry Reveal Box (jambs + head + sloped stone sill)
  const jThick = 0.065;
  if (type === 'round') {
    // Circular oculus stone surround + radial frame
    const outerR = Math.min(w, h) * 0.5;
    const ringGeo = new THREE.TorusGeometry(outerR - 0.04, 0.075, 10, 22);
    const ring = new THREE.Mesh(ringGeo, sillMat);
    ring.position.set(0, 0, -0.02);
    ring.castShadow = true;
    ring.receiveShadow = true;
    group.add(ring);
    disposables.push(ringGeo);

    const woodRingGeo = new THREE.TorusGeometry(outerR - 0.1, 0.042, 8, 20);
    const woodRing = new THREE.Mesh(woodRingGeo, frameMat);
    woodRing.position.set(0, 0, -recessDepth * 0.52);
    group.add(woodRing);
    disposables.push(woodRingGeo);

    // Cross mullions + round dark backing + round glass
    addBox(outerR * 1.85, 0.045, 0.045, 0, 0, -recessDepth * 0.52, frameMat);
    addBox(0.045, outerR * 1.85, 0.045, 0, 0, -recessDepth * 0.52, frameMat);

    const backDiscGeo = new THREE.CircleGeometry(outerR - 0.08, 18);
    const backDisc = new THREE.Mesh(backDiscGeo, matLib.interiorRoomDarkMat);
    backDisc.position.set(0, 0, -recessDepth + 0.05);
    const glassDisc = new THREE.Mesh(
      backDiscGeo,
      glassState === 'cracked' ? matLib.crackedGlassMat : matLib.windowGlassMat,
    );
    glassDisc.position.set(0, 0, -recessDepth * 0.52);
    group.add(backDisc, glassDisc);
    disposables.push(backDiscGeo);
    return group;
  }

  // Jamb liners recessed slightly inside wall reveal to avoid coplanar overlap with revealBucket
  const innerJambDepth = Math.max(0.12, recessDepth - 0.04);
  const innerJambZ = -recessDepth * 0.5 - 0.02;
  addBox(jThick, h - 0.02, innerJambDepth, -w * 0.5 + jThick * 0.5 + 0.01, 0, innerJambZ, jambMat);
  addBox(jThick, h - 0.02, innerJambDepth, w * 0.5 - jThick * 0.5 - 0.01, 0, innerJambZ, jambMat);
  addBox(w - 0.02, jThick, innerJambDepth, 0, h * 0.5 - jThick * 0.5 - 0.01, innerJambZ, jambMat);

  // Projecting sloped bevelled stone sill (+9cm proud, 8cm thick) + drip undercut
  if (type !== 'shopfront') {
    addBox(w + 0.22, 0.085, recessDepth + 0.13, 0, -h * 0.5 + 0.02, -recessDepth * 0.5 + 0.055, sillMat, 0.045);
    addBox(w + 0.16, 0.035, 0.06, 0, -h * 0.5 - 0.03, 0.075, jambMat);
  } else {
    // Shopfront timber stallriser & brass sill
    addBox(w + 0.16, 0.11, recessDepth + 0.1, 0, -h * 0.5 + 0.04, -recessDepth * 0.5 + 0.04, frameMat);
  }

  // Lintel or radial Stone Voussoir Arch + Keystone
  if (type === 'arched') {
    const voussoirs = 9;
    const archR = w * 0.44;
    const archBaseY = h * 0.5 - w * 0.38;
    for (let i = 0; i < voussoirs; i++) {
      const a = Math.PI * (0.06 + (i / (voussoirs - 1)) * 0.88);
      const isKey = i === Math.floor(voussoirs / 2);
      addBox(
        isKey ? 0.14 : 0.12,
        isKey ? 0.19 : 0.155,
        recessDepth + 0.03,
        Math.cos(a) * archR,
        archBaseY + Math.sin(a) * (w * 0.31),
        -recessDepth * 0.5 + 0.008,
        isKey ? matLib.corniceMat || sillMat : sillMat,
        0,
        0,
        a - Math.PI * 0.5,
      );
    }
  } else if (type !== 'slit') {
    addBox(w + 0.24, 0.15, recessDepth + 0.1, 0, h * 0.5 + 0.055, -recessDepth * 0.5 + 0.04, sillMat);
  }

  // 2. Bricked-Up Old Window Niche
  if (type === 'bricked') {
    addBox(w - 0.12, h - 0.12, 0.14, 0, 0, -recessDepth * 0.52, matLib.exposedBrickMat);
    // Partial mortar patch & exposed bricks jutting slightly
    for (let b = 0; b < 4; b++) {
      addBox(
        0.22,
        0.1,
        0.04,
        (rand() - 0.5) * (w * 0.55),
        (rand() - 0.5) * (h * 0.55),
        -recessDepth * 0.44,
        matLib.exposedBrickMat,
      );
    }
    return group;
  }

  // 3. Interior Room Cavity / Interior Mapping
  const room = buildRoomInterior(w, h, recessDepth, matLib, rand, use3DRoom, disposables);
  group.add(room);

  // 4. Outer Chamfered Frame & Mullions
  const frameZ = -recessDepth * 0.58;
  const fw = 0.065;
  const innerW = Math.max(0.28, w - jThick * 2);
  const innerH = Math.max(0.28, h - jThick * 2);

  addBox(fw, innerH, 0.075, -innerW * 0.5 + fw * 0.5, 0, frameZ, frameMat);
  addBox(fw, innerH, 0.075, innerW * 0.5 - fw * 0.5, 0, frameZ, frameMat);
  addBox(innerW, fw, 0.075, 0, innerH * 0.5 - fw * 0.5, frameZ, frameMat);
  addBox(innerW, fw, 0.075, 0, -innerH * 0.5 + fw * 0.5, frameZ, frameMat);

  // Double window central stone pier / mullion
  if (type === 'double' || type === 'shopfront') {
    addBox(0.11, innerH, 0.11, 0, 0, frameZ + 0.01, type === 'double' ? jambMat : frameMat);
  }

  // 5. Openable Hinged Casement Sash + Glass + Latch Handle
  if (type === 'slit') {
    addBox(innerW * 0.35, innerH - 0.08, 0.04, 0, 0, frameZ, ironMat);
    group.add(buildGlassPaneAndShards(innerW - 0.08, innerH - 0.08, frameZ, glassState, matLib, rand, disposables));
  } else {
    const bays = type === 'double' || type === 'shopfront' ? 2 : 1;
    const bayW = (innerW - (bays === 2 ? 0.14 : fw * 2)) / bays;

    for (let b = 0; b < bays; b++) {
      const bayCenterX = bays === 1 ? 0 : (b === 0 ? -1 : 1) * (bayW * 0.5 + 0.065);
      const sashPivot = new THREE.Group();
      sashPivot.position.set(bayCenterX - bayW * 0.5, 0, frameZ + 0.02);
      if (openSash && b === 0 && type !== 'shopfront') {
        sashPivot.rotation.y = 0.28 + rand() * 0.22; // casement tilted open
      }
      group.add(sashPivot);

      const sLocal = new THREE.Group();
      sLocal.position.set(bayW * 0.5, 0, 0);
      sashPivot.add(sLocal);

      const sw = 0.042;
      const sh = innerH - fw * 1.8;
      const addSashBar = (bw, bh, bd, x, y, z, mat) => {
        const geo = new THREE.BoxGeometry(bw, bh, bd);
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        sLocal.add(m);
        disposables.push(geo);
      };

      addSashBar(sw, sh, 0.045, -bayW * 0.5 + sw * 0.5, 0, 0, frameMat);
      addSashBar(sw, sh, 0.045, bayW * 0.5 - sw * 0.5, 0, 0, frameMat);
      addSashBar(bayW, sw, 0.045, 0, sh * 0.5 - sw * 0.5, 0, frameMat);
      addSashBar(bayW, sw, 0.045, 0, -sh * 0.5 + sw * 0.5, 0, frameMat);

      // Horizontal & vertical glazing cross-muntins (2-6 panes)
      if (type !== 'narrow') {
        addSashBar(0.028, sh - sw, 0.036, 0, 0, 0, frameMat);
      }
      if (sh > 0.95) {
        addSashBar(bayW - sw, 0.028, 0.036, 0, 0.08, 0, frameMat);
      }

      // Brass/iron sash latch handle
      addSashBar(0.022, 0.085, 0.035, bayW * 0.5 - 0.035, -0.06, 0.032, matLib.brassMat || ironMat);

      // Glass layer inside sash
      sLocal.add(buildGlassPaneAndShards(bayW - sw * 1.5, sh - sw * 1.5, 0, glassState, matLib, rand, disposables));
    }
  }

  // 6. Special Overlay Types: Barred / Roll Window / Boarded
  if (hasGrille || type === 'barred') {
    group.add(buildSecurityGrille(w, h, matLib, disposables));
  }

  if (type === 'roll_window') {
    addBox(w + 0.06, 0.22, 0.22, 0, h * 0.5 - 0.08, -0.06, matLib.pipeSteelMat);
    const dropH = h * (0.45 + rand() * 0.35);
    const slats = Math.max(4, Math.floor(dropH / 0.1));
    for (let s = 0; s < slats; s++) {
      addBox(w - 0.1, dropH / slats - 0.01, 0.028, 0, h * 0.5 - 0.2 - (s + 0.5) * (dropH / slats), -0.08, matLib.rustySteelMat);
    }
  }

  if (type === 'boarded') {
    const boardMat = matLib.woodMat;
    const count = 4;
    for (let b = 0; b < count; b++) {
      const by = -h * 0.34 + (b / (count - 1)) * h * 0.68;
      addBox(w + 0.1, 0.13, 0.035, (rand() - 0.5) * 0.04, by, -0.02 + (b % 2) * 0.025, boardMat, 0, 0, (rand() - 0.5) * 0.14);
    }
    // Diagonal brace plank
    addBox(w * 1.05, 0.12, 0.035, 0, 0, 0.025, boardMat, 0, 0, 0.55);
  }

  // 7. Volumetric Hinged Plank Shutters (via shutters.js)
  const canShutters =
    hasShutters &&
    type !== 'boarded' &&
    type !== 'bricked' &&
    type !== 'shopfront' &&
    type !== 'slit' &&
    type !== 'roll_window';
  if (canShutters) {
    group.add(
      buildWindowShutters(
        {
          w,
          h,
          shutterColor,
          shutterLeftState,
          shutterRightState,
          seed,
        },
        matLib,
        disposables,
      ),
    );
  }

  // 8. Exterior Facade Attachments: AC Split Condenser, Mini Awning, Flowerpot on Sill
  if (hasAC) {
    group.add(buildSplitAcUnit(w, h, matLib, disposables));
  }

  if (hasAwning) {
    const awnMat = matLib.awningMaterials[Math.floor(rand() * matLib.awningMaterials.length)];
    addBox(w + 0.24, 0.035, 0.62, 0, h * 0.5 + 0.16, 0.28, awnMat, 0.42);
    for (const sx of [-w * 0.48, w * 0.48]) {
      addBox(0.025, 0.025, 0.54, sx, h * 0.5 + 0.04, 0.24, ironMat, 0.38);
    }
  }

  if (hasPots) {
    const potGeo = new THREE.CylinderGeometry(0.1, 0.07, 0.16, 8);
    const bushGeo = new THREE.DodecahedronGeometry(0.13, 0);
    const pot = new THREE.Mesh(potGeo, matLib.terracottaMat);
    pot.position.set(w * 0.22, -h * 0.5 + 0.14, 0.05);
    pot.castShadow = true;
    const bush = new THREE.Mesh(bushGeo, matLib.foliageMat);
    bush.position.set(w * 0.22, -h * 0.5 + 0.27, 0.05);
    bush.castShadow = true;
    group.add(pot, bush);
    disposables.push(potGeo, bushGeo);
  }

  return group;
}
