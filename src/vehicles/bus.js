import * as THREE from 'three';
import {
  createPaintMaterial,
  createVehicleLightMaterials,
  getSharedVehicleMaterials,
} from './materials.js';
import {
  contourVehicleVertices,
  createSideFlankGeometry,
  createWheel,
  getWheelArchLinerGeometry,
  mergeNormalized,
  setVehicleLightsEnabled,
} from './parts.js';
import { buildLayeredGlassGroup } from './glass.js';

function countGroupTriangles(obj) {
  let tris = 0;
  obj.traverse((child) => {
    if (child.isMesh && child.geometry) {
      const g = child.geometry;
      const base = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
      tris += child.isInstancedMesh ? base * child.count : base;
    }
  });
  return Math.round(tris);
}

/**
 * Procedural City/Transit Bus Generator (10.8m x 2.52m x 3.02m).
 * Supports conditions: 'intact', 'rusty', 'shot', 'burned', 'overturned', 'open_door'.
 *
 * @param {object} [options]
 * @returns {THREE.Group}
 */
export function createBus(options = {}) {
  const {
    color = '#D69B33',
    stripeColor = '#438477',
    wear = 0.3,
    dust = Math.min(1, 0.18 + wear * 0.65),
    condition = 'intact',
    doorOpen = condition === 'open_door',
    lightsOn = false,
    glassImpacts = null,
    glassSeed = 202,
    seed = 202,
    renderer = null,
    isSoftwareGl = false,
  } = options;

  const length = 10.8;
  const width = 2.52;
  const height = 3.02;
  const halfL = length * 0.5;
  const halfW = width * 0.5;
  const clearance = 0.28;
  const wheelR = 0.5;
  const wheelW = 0.28;
  const archR = wheelR * 1.22;
  const frontAxleZ = -3.35;
  const rearAxleZ = 2.75;
  const beltY = 1.26;
  const roofY = 2.78;

  const materials = getSharedVehicleMaterials(renderer, isSoftwareGl);
  const paintMat = createPaintMaterial(
    { color, stripeColor, wear, dust, condition, isBus: true, seed, dustMaxY: height },
    materials,
  );
  const lightMats = createVehicleLightMaterials(lightsOn, condition);

  const root = new THREE.Group();
  root.name = 'bus_transit';

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'body';
  const wheelsGroup = new THREE.Group();
  wheelsGroup.name = 'wheels';
  const lightsGroup = new THREE.Group();
  lightsGroup.name = 'lights';
  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'interior';
  const undercarriageGroup = new THREE.Group();
  undercarriageGroup.name = 'undercarriage';

  const paintGeos = [];
  const trimGeos = [];
  const chromeGeos = [];
  const linerGeos = [];
  const glassPanes = [];

  const dentStrength = condition === 'shot' || condition === 'overturned' ? 0.65 : 0;

  // ---------------------------------------------------------------------------
  // 1. SCULPTED LOWER SIDE FLANKS WITH WHEEL-ARCH CUTOUTS + ROOF + PILLARS
  // ---------------------------------------------------------------------------
  const flankDepth = 0.14;
  for (const s of [-1, 1]) {
    const flankGeo = createSideFlankGeometry({
      halfL,
      groundClearance: clearance,
      frontAxleZ,
      rearAxleZ,
      archR,
      hoodY: beltY,
      noseY: beltY - 0.04,
      beltY,
      tailY: beltY + 0.02,
      trunkCornerZ: halfL - 0.25,
      hoodCornerZ: -halfL + 0.25,
      flankDepth,
    });
    flankGeo.translate(s * (halfW - flankDepth * 0.52), 0, 0);
    contourVehicleVertices(flankGeo, {
      halfW,
      halfL,
      beltY,
      topTaper: 0.08,
      cornerRound: 0.14,
      sideSign: s,
      dentStrength: s === 1 ? dentStrength : dentStrength * 0.4,
      dentCenterZ: -1.4,
    });
    paintGeos.push(flankGeo);

    // Flared wheel-arch eyebrows + rubber mudflaps + dark inner wheel-well liners
    for (const az of [frontAxleZ, rearAxleZ]) {
      const flare = new THREE.TorusGeometry(archR * 1.02, 0.036, 3, 8, Math.PI);
      flare.rotateY(Math.PI / 2);
      flare.translate(s * (halfW - 0.01), clearance + 0.02, az);
      trimGeos.push(flare);

      const linerDepth = az === rearAxleZ ? wheelW * 2.25 : wheelW + 0.2;
      const liner = getWheelArchLinerGeometry(archR * 0.96, linerDepth).clone();
      if (s < 0) liner.rotateY(Math.PI);
      liner.translate(s * (halfW - linerDepth * 0.5 - 0.04), clearance + 0.02, az);
      linerGeos.push(liner);

      // Mudflap behind wheel
      const flap = new THREE.BoxGeometry(az === rearAxleZ ? 0.56 : 0.34, 0.34, 0.025);
      flap.translate(s * (halfW - (az === rearAxleZ ? 0.34 : 0.22)), clearance + 0.06, az + archR + 0.04);
      trimGeos.push(flap);
    }

    // Side rub-rail molding along lower body
    const rub = new THREE.BoxGeometry(0.035, 0.07, length * 0.88);
    rub.translate(s * (halfW - 0.002), clearance + 0.32, 0);
    trimGeos.push(rub);
  }

  // Front & Rear Fascia Lower Bulkheads (between side flanks)
  const frontFascia = new THREE.BoxGeometry(width - 0.24, beltY - clearance, 0.28);
  frontFascia.translate(0, clearance + (beltY - clearance) * 0.5, -halfL + 0.16);
  paintGeos.push(frontFascia);

  const rearFascia = new THREE.BoxGeometry(width - 0.24, roofY - clearance - 0.1, 0.26);
  rearFascia.translate(0, clearance + (roofY - clearance - 0.1) * 0.5, halfL - 0.15);
  paintGeos.push(rearFascia);

  // Rear Emergency Exit Door outline + window + red handle
  const emDoorFrame = new THREE.BoxGeometry(0.92, 1.92, 0.04);
  emDoorFrame.translate(0, clearance + 1.06, halfL - 0.01);
  trimGeos.push(emDoorFrame);
  const emDoorPanel = new THREE.BoxGeometry(0.84, 1.84, 0.045);
  emDoorPanel.translate(0, clearance + 1.06, halfL - 0.005);
  paintGeos.push(emDoorPanel);
  if (condition !== 'burned') {
    const emGlass = new THREE.BoxGeometry(0.68, 0.68, 0.014);
    emGlass.translate(0, 1.98, halfL + 0.012);
    glassPanes.push({ geo: emGlass, glassType: 'tempered', sideTag: 'rear' });
  }

  // ---------------------------------------------------------------------------
  // 2. UPPER BODY PILLARS, 6 INDIVIDUAL SIDE WINDOWS WITH VENT TRANSOMS & ROOF
  // ---------------------------------------------------------------------------
  const winCount = 6;
  const winStartZ = -halfL + 1.55;
  const winEndZ = halfL - 0.65;
  const winSpan = (winEndZ - winStartZ) / winCount;
  const winTopY = roofY - 0.26;
  const winBotY = beltY + 0.04;
  const winH = winTopY - winBotY;
  const upperHalfW = halfW - 0.07;

  // Front corner A-pillars + upper header brow (angled subtly)
  for (const s of [-1, 1]) {
    const aPillar = new THREE.BoxGeometry(0.11, roofY - beltY, 0.14);
    aPillar.rotateX(0.08);
    aPillar.translate(s * (upperHalfW - 0.04), (roofY + beltY) * 0.5, -halfL + 0.14);
    paintGeos.push(aPillar);

    // Rear corner C-pillar
    const cPillar = new THREE.BoxGeometry(0.14, roofY - beltY, 0.34);
    cPillar.translate(s * (upperHalfW - 0.04), (roofY + beltY) * 0.5, halfL - 0.24);
    paintGeos.push(cPillar);

    // Upper window header beam running full length
    const header = new THREE.BoxGeometry(0.12, 0.26, length - 0.3);
    header.translate(s * (upperHalfW - 0.04), roofY - 0.13, 0.04);
    paintGeos.push(header);
  }

  // Center windshield mullion separating 2-piece front windshield
  const mullion = new THREE.BoxGeometry(0.075, winTopY - beltY + 0.18, 0.08);
  mullion.rotateX(0.08);
  mullion.translate(0, (winTopY + beltY) * 0.5 + 0.06, -halfL + 0.09);
  trimGeos.push(mullion);

  // Two-piece Front Windshield panes + rubber gaskets + pantograph wipers
  for (const s of [-1, 1]) {
    const paneW = (upperHalfW - 0.1) * 0.96;
    if (condition !== 'burned') {
      const wPane = new THREE.BoxGeometry(paneW, winH + 0.12, 0.014);
      wPane.rotateX(0.08);
      wPane.translate(s * (paneW * 0.5 + 0.04), (winTopY + beltY) * 0.5 + 0.02, -halfL + 0.09);
      glassPanes.push({ geo: wPane, glassType: 'laminated', sideTag: 'windshield' });
    }
    const wiperArm = new THREE.BoxGeometry(0.03, 0.62, 0.025);
    wiperArm.rotateZ(s * 0.35);
    wiperArm.translate(s * 0.48, beltY + 0.34, -halfL + 0.03);
    trimGeos.push(wiperArm);
  }

  // Side windows (6 on left, 5 + front bi-fold door on right)
  for (const s of [-1, 1]) {
    for (let i = 0; i < winCount; i++) {
      const wz0 = winStartZ + i * winSpan;
      const wz1 = wz0 + winSpan;
      const wMidZ = (wz0 + wz1) * 0.5;

      // Skip index 0 on right side (+X) for the bi-fold front passenger door!
      if (s === 1 && i === 0) {
        // Door pillar after stairwell
        const dPillar = new THREE.BoxGeometry(0.11, roofY - beltY, 0.12);
        dPillar.translate(upperHalfW - 0.04, (roofY + beltY) * 0.5, wz1);
        paintGeos.push(dPillar);
        continue;
      }

      // Vertical window pillar
      const pillar = new THREE.BoxGeometry(0.1, winH + 0.08, 0.11);
      pillar.translate(s * (upperHalfW - 0.04), (winTopY + winBotY) * 0.5, wz0);
      paintGeos.push(pillar);

      // Rubber window gasket frame + horizontal transom bar for sliding upper vent (форточка)
      const gTop = new THREE.BoxGeometry(0.05, 0.04, winSpan - 0.09);
      gTop.translate(s * (upperHalfW - 0.02), winTopY - 0.01, wMidZ);
      const gBot = new THREE.BoxGeometry(0.05, 0.04, winSpan - 0.09);
      gBot.translate(s * (upperHalfW - 0.02), winBotY + 0.01, wMidZ);
      const transom = new THREE.BoxGeometry(0.045, 0.035, winSpan - 0.09);
      transom.translate(s * (upperHalfW - 0.02), winTopY - 0.3, wMidZ);
      const vSlide = new THREE.BoxGeometry(0.04, 0.28, 0.03);
      vSlide.translate(s * (upperHalfW - 0.02), winTopY - 0.15, wMidZ);
      trimGeos.push(gTop, gBot, transom, vSlide);

      if (condition !== 'burned') {
        const sGlass = new THREE.BoxGeometry(0.012, winH - 0.04, winSpan - 0.11);
        sGlass.translate(s * (upperHalfW - 0.025), (winTopY + winBotY) * 0.5, wMidZ);
        glassPanes.push({ geo: sGlass, glassType: 'tempered', sideTag: s < 0 ? 'left' : 'right' });
      }
    }
  }

  // Front Bi-Fold Folding Passenger Door (+X front) + 3 Entry Steps + Handrail
  const doorCenterZ = -halfL + 1.1;
  const doorWidth = 1.04;
  // Recessed interior stairwell
  for (let st = 0; st < 3; st++) {
    const stepMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.06, doorWidth - 0.06),
      materials.busStepMat,
    );
    stepMesh.position.set(halfW - 0.26 - st * 0.12, clearance + 0.08 + st * 0.16, doorCenterZ);
    bodyGroup.add(stepMesh);
  }
  const entryRail = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 1.35, 8),
    materials.busHandrailMat,
  );
  entryRail.position.set(halfW - 0.18, clearance + 0.85, doorCenterZ + doorWidth * 0.44);
  interiorGroup.add(entryRail);

  const doorLeavesGroup = new THREE.Group();
  const doorBaseY = clearance + 0.1;
  const doorH = roofY - clearance - 0.34;
  const doorBeltLocalY = beltY - doorBaseY;
  doorLeavesGroup.position.set(halfW - 0.05, doorBaseY, doorCenterZ - doorWidth * 0.5);
  for (let leaf = 0; leaf < 2; leaf++) {
    const leafPivot = new THREE.Group();
    const leafW = doorWidth * 0.48;
    const zSign = leaf === 0 ? 1 : -1;
    const leafMidZ = zSign * leafW * 0.5;
    leafPivot.position.set(0, 0, leaf === 0 ? 0.02 : doorWidth - 0.04);

    // Hollow perimeter window frame (top, belt transom, bottom kickplate, left/right vertical stiles)
    const leafParts = [];
    const topRail = new THREE.BoxGeometry(0.045, 0.08, leafW);
    topRail.translate(0, doorH - 0.04, leafMidZ);
    const midRail = new THREE.BoxGeometry(0.048, 0.065, leafW);
    midRail.translate(0, doorBeltLocalY, leafMidZ);
    const botKick = new THREE.BoxGeometry(0.048, 0.22, leafW);
    botKick.translate(0, 0.11, leafMidZ);
    const stileOuter = new THREE.BoxGeometry(0.048, doorH, 0.055);
    stileOuter.translate(0, doorH * 0.5, zSign * 0.0275);
    const stileInner = new THREE.BoxGeometry(0.048, doorH, 0.055);
    stileInner.translate(0, doorH * 0.5, zSign * (leafW - 0.0275));
    leafParts.push(topRail, midRail, botKick, stileOuter, stileInner);

    const frameMerged = mergeNormalized(leafParts);
    for (const g of leafParts) g.dispose();
    const leafMesh = new THREE.Mesh(frameMerged, materials.trimPlasticMat);
    leafMesh.castShadow = true;
    leafPivot.add(leafMesh);

    if (condition !== 'burned') {
      const paneW = leafW - 0.11;
      const gMat = condition === 'shot' ? materials.glassShotMat : materials.glassIntactMat;
      const upperH = Math.max(0.3, doorH - doorBeltLocalY - 0.11);
      const upperGlass = new THREE.Mesh(new THREE.BoxGeometry(0.016, upperH, paneW), gMat);
      upperGlass.position.set(0, doorBeltLocalY + 0.0325 + upperH * 0.5, leafMidZ);
      upperGlass.renderOrder = 2;

      const lowerH = Math.max(0.25, doorBeltLocalY - 0.25);
      const lowerGlass = new THREE.Mesh(new THREE.BoxGeometry(0.016, lowerH, paneW), gMat);
      lowerGlass.position.set(0, 0.22 + lowerH * 0.5, leafMidZ);
      lowerGlass.renderOrder = 2;
      leafPivot.add(upperGlass, lowerGlass);
    }

    if (doorOpen) {
      leafPivot.rotation.y = leaf === 0 ? 1.25 : -1.25;
    }
    doorLeavesGroup.add(leafPivot);
  }
  bodyGroup.add(doorLeavesGroup);

  // Rounded Roof Crown + 2 HVAC AC Units + 2 Escape Hatches + Roof Grab Rails
  const roofShape = new THREE.Shape();
  const rw = upperHalfW;
  const rl = halfL - 0.08;
  roofShape.moveTo(-rw + 0.14, -rl);
  roofShape.lineTo(rw - 0.14, -rl);
  roofShape.quadraticCurveTo(rw, -rl, rw, -rl + 0.14);
  roofShape.lineTo(rw, rl - 0.14);
  roofShape.quadraticCurveTo(rw, rl, rw - 0.14, rl);
  roofShape.lineTo(-rw + 0.14, rl);
  roofShape.quadraticCurveTo(-rw, rl, -rw, rl - 0.14);
  roofShape.lineTo(-rw, -rl + 0.14);
  roofShape.quadraticCurveTo(-rw, -rl, -rw + 0.14, -rl);

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 0.14,
    bevelEnabled: false,
    curveSegments: 4,
  });
  roofGeo.rotateX(Math.PI / 2);
  roofGeo.translate(0, roofY + 0.14, 0);
  paintGeos.push(roofGeo);

  // Roof AC Pods + Escape Hatches + Rails
  for (const acZ of [-1.75, 1.95]) {
    const ac = new THREE.BoxGeometry(1.52, 0.24, 1.95);
    ac.translate(0, height - 0.02, acZ);
    trimGeos.push(ac);
    const fanGrill = new THREE.CylinderGeometry(0.42, 0.42, 0.04, 10);
    fanGrill.translate(0, height + 0.11, acZ);
    chromeGeos.push(fanGrill);
  }
  for (const hZ of [-3.6, 3.7]) {
    const hatch = new THREE.BoxGeometry(0.86, 0.09, 0.86);
    hatch.translate(0, roofY + 0.19, hZ);
    paintGeos.push(hatch);
  }
  for (const s of [-1, 1]) {
    const rRail = new THREE.CylinderGeometry(0.018, 0.018, length * 0.78, 6);
    rRail.rotateX(Math.PI / 2);
    rRail.translate(s * (upperHalfW - 0.16), roofY + 0.22, 0.2);
    chromeGeos.push(rRail);
  }

  // ---------------------------------------------------------------------------
  // 3. FRONT & REAR DETAILS (ROUTE SIGN, BUMPERS, GRILLE, MIRRORS, LIGHTS, PLATES)
  // ---------------------------------------------------------------------------
  // Destination Route Board above windshield
  const routeSign = new THREE.Mesh(
    new THREE.BoxGeometry(1.62, 0.26, 0.06),
    materials.busRouteMat,
  );
  routeSign.position.set(0, roofY - 0.12, -halfL + 0.05);
  bodyGroup.add(routeSign);

  // Heavy Front & Rear Bumpers
  const fBump = new THREE.BoxGeometry(width + 0.04, 0.26, 0.18);
  fBump.translate(0, clearance + 0.15, -halfL - 0.02);
  const rBump = new THREE.BoxGeometry(width + 0.04, 0.28, 0.18);
  rBump.translate(0, clearance + 0.16, halfL + 0.02);
  trimGeos.push(fBump, rBump);

  // Front Radiator Grille + Slats
  const fGrille = new THREE.BoxGeometry(1.24, 0.36, 0.05);
  fGrille.translate(0, clearance + 0.56, -halfL + 0.02);
  trimGeos.push(fGrille);
  for (let g = -2; g <= 2; g++) {
    const slat = new THREE.BoxGeometry(1.18, 0.02, 0.065);
    slat.translate(0, clearance + 0.56 + g * 0.06, -halfL + 0.01);
    chromeGeos.push(slat);
  }

  // Oversized Bus Side Mirrors on Tubular Brackets (+ curb mirror on right front!)
  for (const s of [-1, 1]) {
    const armTop = new THREE.CylinderGeometry(0.015, 0.015, 0.32, 6);
    armTop.rotateZ(Math.PI / 2);
    armTop.translate(s * (halfW + 0.12), beltY + 0.66, -halfL + 0.22);
    const armBot = new THREE.CylinderGeometry(0.015, 0.015, 0.3, 6);
    armBot.rotateZ(Math.PI / 2);
    armBot.translate(s * (halfW + 0.11), beltY + 0.24, -halfL + 0.22);
    const mirror = new THREE.BoxGeometry(0.08, 0.44, 0.18);
    mirror.translate(s * (halfW + 0.26), beltY + 0.46, -halfL + 0.2);
    trimGeos.push(armTop, armBot, mirror);
  }
  // Small convex curb mirror on right front A-pillar
  const curbArm = new THREE.CylinderGeometry(0.012, 0.012, 0.24, 6);
  curbArm.rotateX(0.45);
  curbArm.translate(halfW + 0.08, roofY - 0.35, -halfL - 0.08);
  const curbHead = new THREE.CylinderGeometry(0.08, 0.08, 0.05, 8);
  curbHead.rotateX(Math.PI / 3);
  curbHead.translate(halfW + 0.1, roofY - 0.42, -halfL - 0.16);
  trimGeos.push(curbArm, curbHead);

  // License Plates (Front & Rear)
  const plateGeo = new THREE.BoxGeometry(0.5, 0.13, 0.02);
  const fPlate = new THREE.Mesh(plateGeo, materials.busPlateMat);
  fPlate.position.set(0, clearance + 0.16, -halfL - 0.12);
  const rPlate = new THREE.Mesh(plateGeo, materials.busPlateMat);
  rPlate.position.set(-0.62, clearance + 0.46, halfL + 0.03);
  bodyGroup.add(fPlate, rPlate);

  // Headlights, Taillights & Marker Lights
  const headGeos = [];
  const tailGeos = [];
  const indGeos = [];
  for (const s of [-1, 1]) {
    const hl = new THREE.BoxGeometry(0.32, 0.16, 0.04);
    hl.translate(s * (halfW - 0.34), clearance + 0.56, -halfL + 0.01);
    headGeos.push(hl);

    const fInd = new THREE.BoxGeometry(0.11, 0.16, 0.045);
    fInd.translate(s * (halfW - 0.16), clearance + 0.56, -halfL + 0.01);
    indGeos.push(fInd);

    const tl = new THREE.BoxGeometry(0.24, 0.28, 0.04);
    tl.translate(s * (halfW - 0.26), clearance + 0.58, halfL - 0.005);
    tailGeos.push(tl);

    const highBrake = new THREE.BoxGeometry(0.22, 0.08, 0.04);
    highBrake.translate(s * (halfW - 0.3), roofY - 0.12, halfL - 0.01);
    tailGeos.push(highBrake);
  }

  const headMesh = new THREE.Mesh(mergeNormalized(headGeos), lightMats.headlightMat);
  const tailMesh = new THREE.Mesh(mergeNormalized(tailGeos), lightMats.taillightMat);
  const indMesh = new THREE.Mesh(mergeNormalized(indGeos), lightMats.indicatorMat);
  for (const g of [...headGeos, ...tailGeos, ...indGeos]) g.dispose();

  const spotLights = [];
  const busBeam = new THREE.SpotLight('#FFF2CC', 10, 32, Math.PI / 4.5, 0.6, 1.5);
  busBeam.position.set(0, clearance + 0.56, -halfL - 0.1);
  busBeam.target.position.set(0, 0.1, -halfL - 14);
  busBeam.visible = Boolean(lightsOn && condition !== 'burned');
  lightsGroup.add(headMesh, tailMesh, indMesh, busBeam, busBeam.target);
  spotLights.push(busBeam);

  // ---------------------------------------------------------------------------
  // 4. INTERIOR (ROWS OF PASSENGER SEATS, DRIVER COCKPIT, STANCHIONS, LIGHTS)
  // ---------------------------------------------------------------------------
  const intFloorY = clearance + 0.42;
  const intFloor = new THREE.BoxGeometry(width - 0.36, 0.06, length - 0.5);
  intFloor.translate(0, intFloorY, 0);
  const intDarkGeos = [intFloor];
  const intSeatGeos = [];
  const intRailGeos = [];

  // Driver dashboard + cockpit seat + large steering wheel
  const dash = new THREE.BoxGeometry(0.95, 0.42, 0.45);
  dash.translate(-0.58, intFloorY + 0.42, -halfL + 0.55);
  intDarkGeos.push(dash);
  const busWheel = new THREE.TorusGeometry(0.22, 0.024, 5, 10);
  busWheel.rotateX(0.55);
  busWheel.translate(-0.58, intFloorY + 0.72, -halfL + 0.85);
  intDarkGeos.push(busWheel);
  const dSeatCush = new THREE.BoxGeometry(0.48, 0.12, 0.46);
  dSeatCush.translate(-0.58, intFloorY + 0.42, -halfL + 1.32);
  const dSeatBack = new THREE.BoxGeometry(0.46, 0.56, 0.1);
  dSeatBack.translate(-0.58, intFloorY + 0.72, -halfL + 1.55);
  intSeatGeos.push(dSeatCush, dSeatBack);

  // 6 rows of twin passenger seats on both sides + vertical stanchion poles + overhead rails
  for (let row = 0; row < 6; row++) {
    const rz = -2.2 + row * 1.15;
    for (const s of [-1, 1]) {
      const sx = s * 0.68;
      const leg = new THREE.BoxGeometry(0.06, 0.34, 0.34);
      leg.translate(sx, intFloorY + 0.17, rz);
      intDarkGeos.push(leg);

      const cush = new THREE.BoxGeometry(0.76, 0.1, 0.42);
      cush.translate(sx, intFloorY + 0.36, rz);
      const back = new THREE.BoxGeometry(0.76, 0.52, 0.09);
      back.rotateX(0.12);
      back.translate(sx, intFloorY + 0.64, rz + 0.18);
      intSeatGeos.push(cush, back);

      // Top grab rail on seatback
      const sGrab = new THREE.CylinderGeometry(0.014, 0.014, 0.68, 6);
      sGrab.rotateZ(Math.PI / 2);
      sGrab.translate(sx, intFloorY + 0.93, rz + 0.21);
      intRailGeos.push(sGrab);

      if (row % 2 === 0) {
        const stanchion = new THREE.CylinderGeometry(0.018, 0.018, roofY - intFloorY - 0.1, 6);
        stanchion.translate(s * 0.3, (roofY + intFloorY) * 0.5, rz - 0.2);
        intRailGeos.push(stanchion);
      }
    }
  }

  // Two longitudinal overhead aisle grab rails + ceiling light panels
  for (const s of [-1, 1]) {
    const ohRail = new THREE.CylinderGeometry(0.016, 0.016, 7.2, 6);
    ohRail.rotateX(Math.PI / 2);
    ohRail.translate(s * 0.3, roofY - 0.32, 0.5);
    intRailGeos.push(ohRail);
  }
  const intDarkMesh = new THREE.Mesh(mergeNormalized(intDarkGeos), materials.interiorDarkMat);
  const intSeatMesh = new THREE.Mesh(mergeNormalized(intSeatGeos), materials.busSeatMat);
  const intRailMesh = new THREE.Mesh(mergeNormalized(intRailGeos), materials.busHandrailMat);
  for (const g of [...intDarkGeos, ...intSeatGeos, ...intRailGeos]) g.dispose();
  interiorGroup.add(intDarkMesh, intSeatMesh, intRailMesh);

  // ---------------------------------------------------------------------------
  // 5. UNDERCARRIAGE (HEAVY LADDER CHASSIS, AXLES, DRIVESHAFT, MUFFLER, FUEL TANK)
  // ---------------------------------------------------------------------------
  const ucGeos = [];
  const exGeos = [];
  const railY = clearance + 0.14;
  for (const rx of [-0.52, 0.52]) {
    const rail = new THREE.BoxGeometry(0.14, 0.16, length * 0.92);
    rail.translate(rx, railY, 0);
    ucGeos.push(rail);
  }
  for (let cz = -4.2; cz <= 4.2; cz += 1.4) {
    const cross = new THREE.BoxGeometry(1.16, 0.12, 0.1);
    cross.translate(0, railY, cz);
    ucGeos.push(cross);
  }
  const fAxle = new THREE.CylinderGeometry(0.06, 0.06, width * 0.86, 8);
  fAxle.rotateZ(Math.PI / 2);
  fAxle.translate(0, wheelR, frontAxleZ);
  const rAxle = new THREE.CylinderGeometry(0.075, 0.075, width * 0.86, 8);
  rAxle.rotateZ(Math.PI / 2);
  rAxle.translate(0, wheelR, rearAxleZ);
  const rDiff = new THREE.SphereGeometry(0.22, 8, 6);
  rDiff.translate(0, wheelR, rearAxleZ);
  const dShaft = new THREE.CylinderGeometry(0.05, 0.05, Math.abs(rearAxleZ - frontAxleZ) * 0.86, 6);
  dShaft.rotateX(Math.PI / 2);
  dShaft.translate(0, wheelR - 0.04, (frontAxleZ + rearAxleZ) * 0.5);
  const fuelTank = new THREE.CylinderGeometry(0.24, 0.24, 1.45, 8);
  fuelTank.rotateX(Math.PI / 2);
  fuelTank.translate(-0.78, railY + 0.02, -0.4);
  ucGeos.push(fAxle, rAxle, rDiff, dShaft, fuelTank);

  const muffler = new THREE.CylinderGeometry(0.14, 0.14, 0.95, 8);
  muffler.rotateX(Math.PI / 2);
  muffler.translate(0.65, railY - 0.02, rearAxleZ + 1.1);
  const tailPipe = new THREE.CylinderGeometry(0.05, 0.05, 1.35, 6);
  tailPipe.rotateX(Math.PI / 2);
  tailPipe.translate(0.65, railY - 0.04, halfL - 0.55);
  exGeos.push(muffler, tailPipe);

  const ucMesh = new THREE.Mesh(mergeNormalized(ucGeos), materials.undercarriageMat);
  const exMesh = new THREE.Mesh(mergeNormalized(exGeos), materials.exhaustMat);
  for (const g of [...ucGeos, ...exGeos]) g.dispose();
  ucMesh.castShadow = true;
  undercarriageGroup.add(ucMesh, exMesh);

  // ---------------------------------------------------------------------------
  // 6. WHEELS: 2 SINGLE FRONT + 2x2 DUALLY REAR!
  // ---------------------------------------------------------------------------
  const rimOnly = condition === 'burned';
  // Front single wheels
  for (const s of [-1, 1]) {
    const isFlat = condition === 'shot' && s === -1;
    const fw = createWheel(wheelR, wheelW, 'bus', {
      side: s,
      flat: isFlat,
      rimOnly,
      materials,
    });
    fw.position.set(s * (halfW - wheelW * 0.45), wheelR + (isFlat ? -wheelR * 0.14 : 0), frontAxleZ);
    wheelsGroup.add(fw);
  }
  // Rear dual wheels (inner + outer on each side = 4 rear wheels!)
  for (const s of [-1, 1]) {
    const isFlatOuter = condition === 'shot' && s === 1;
    const outerRear = createWheel(wheelR, wheelW, 'bus', {
      side: s,
      flat: isFlatOuter,
      rimOnly,
      materials,
    });
    outerRear.position.set(s * (halfW - wheelW * 0.45), wheelR + (isFlatOuter ? -wheelR * 0.14 : 0), rearAxleZ);

    const innerRear = createWheel(wheelR, wheelW, 'bus', {
      side: s,
      flat: false,
      rimOnly,
      materials,
      includeBrake: false,
      includeTreadBlocks: false,
      detail: 'lod1',
    });
    innerRear.position.set(s * (halfW - wheelW * 1.48), wheelR, rearAxleZ);
    wheelsGroup.add(outerRear, innerRear);
  }

  // Merge static body batches
  const paintMesh = new THREE.Mesh(mergeNormalized(paintGeos), paintMat);
  paintMesh.castShadow = true;
  paintMesh.receiveShadow = true;
  const trimMesh = new THREE.Mesh(mergeNormalized(trimGeos), materials.trimPlasticMat);
  trimMesh.castShadow = true;
  trimMesh.receiveShadow = true;
  const chromeMesh = new THREE.Mesh(mergeNormalized(chromeGeos), materials.chromeMat);
  chromeMesh.castShadow = true;
  const linerMesh = new THREE.Mesh(mergeNormalized(linerGeos), materials.wheelWellMat);
  for (const g of [...paintGeos, ...trimGeos, ...chromeGeos, ...linerGeos]) g.dispose();
  bodyGroup.add(paintMesh, trimMesh, chromeMesh, linerMesh);

  const effectiveGlassImpacts =
    typeof glassImpacts === 'number'
      ? glassImpacts
      : condition === 'shot'
        ? 3
        : condition === 'overturned'
          ? 2
          : 0;

  const glassGroup = buildLayeredGlassGroup(glassPanes, materials, {
    condition,
    globalImpacts: effectiveGlassImpacts,
    globalSeed: glassSeed,
  });

  // ---------------------------------------------------------------------------
  // 7. LOD ASSEMBLY & CONDITION POSTURE (INCLUDING OVERTURNED ON ITS SIDE!)
  // ---------------------------------------------------------------------------
  const lod0 = new THREE.Group();
  lod0.name = 'lod0_bus';
  lod0.add(bodyGroup, wheelsGroup, glassGroup, lightsGroup, interiorGroup, undercarriageGroup);

  const applyBusPosture = (target) => {
    if (condition === 'burned') {
      target.position.y = -wheelR * 0.4;
    } else if (condition === 'overturned') {
      target.rotation.z = Math.PI / 2 - 0.05;
      target.position.set(0, halfW - 0.04, 0);
    }
  };
  applyBusPosture(lod0);

  // LOD1: medium distance (exterior + wheels, no interior/undercarriage unless overturned)
  const lod1 = new THREE.Group();
  lod1.name = 'lod1_bus_med';
  lod1.add(paintMesh.clone(), trimMesh.clone());
  if (condition === 'overturned') {
    lod1.add(ucMesh.clone());
  }
  for (const s of [-1, 1]) {
    const fw = createWheel(wheelR, wheelW, 'bus', { side: s, rimOnly, materials, includeBrake: false, includeTreadBlocks: false, detail: 'lod1' });
    fw.position.set(s * (halfW - wheelW * 0.45), wheelR, frontAxleZ);
    const rw = createWheel(wheelR, wheelW, 'bus', { side: s, rimOnly, materials, includeBrake: false, includeTreadBlocks: false, detail: 'lod1' });
    rw.position.set(s * (halfW - wheelW * 0.45), wheelR, rearAxleZ);
    lod1.add(fw, rw);
  }
  applyBusPosture(lod1);

  // LOD2: far silhouette
  const lod2 = new THREE.Group();
  lod2.name = 'lod2_bus_far';
  const hull2 = new THREE.Mesh(new THREE.BoxGeometry(width * 0.96, height - clearance, length * 0.96), paintMat);
  hull2.position.y = clearance + (height - clearance) * 0.5;
  lod2.add(hull2);
  applyBusPosture(lod2);

  const lod = new THREE.LOD();
  lod.addLevel(lod0, 0);
  lod.addLevel(lod1, 36);
  lod.addLevel(lod2, 82);
  root.add(lod);

  // Soft radial contact shadow
  const shadowW = condition === 'overturned' ? height * 1.15 : width * 1.25;
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(shadowW, length * 1.1),
    materials.contactShadowMat,
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.038;
  shadowPlane.renderOrder = 1;
  root.add(shadowPlane);

  const triCount = countGroupTriangles(lod0);

  root.userData = {
    vehicleType: 'bus',
    condition,
    wear,
    dust,
    glassImpacts: effectiveGlassImpacts,
    glassSeed,
    triangleCount: triCount,
    dimensions: { width, height, length },
    collider:
      condition === 'overturned'
        ? { halfW: height * 0.5, height: width, halfL }
        : { halfW, height, halfL },
    lightRefs: {
      headlightMat: lightMats.headlightMat,
      taillightMat: lightMats.taillightMat,
      indicatorMat: lightMats.indicatorMat,
      spotLights,
      isBurned: condition === 'burned',
    },
    setLights: (enabled) => setVehicleLightsEnabled(root, enabled),
  };

  return root;
}
