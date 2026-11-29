import * as THREE from 'three';
import {
  createPaintMaterial,
  createVehicleLightMaterials,
  getSharedVehicleMaterials,
} from './materials.js';
import {
  contourVehicleVertices,
  createCarInteriorGroup,
  createSideFlankGeometry,
  createSuspensionStrut,
  createUndercarriageGroup,
  createWheel,
  getCinderBlockGeometry,
  getWheelArchLinerGeometry,
  mergeNormalized,
  setVehicleLightsEnabled,
} from './parts.js';
import { buildLayeredGlassGroup } from './glass.js';
import {
  applyBodyDamageDeformation,
  createGlassShatterShards,
  createRustEdgePatches,
  getConditionDents,
} from './damage.js';

/**
 * Vehicle proportion presets (1 unit = 1 meter, front = -Z, rear = +Z).
 * Supports 6+ silhouettes: sedan, hatchback, wagon, pickup, jeep, minivan (plus suv/van aliases).
 */
export const CAR_SPECS = {
  sedan: {
    length: 4.48,
    width: 1.8,
    height: 1.44,
    wheelbase: 2.7,
    wheelR: 0.325,
    wheelW: 0.225,
    clearance: 0.165,
    hoodLen: 1.24,
    trunkLen: 0.94,
    roofLen: 1.56,
    noseY: 0.61,
    hoodY: 0.87,
    beltY: 0.91,
    tailY: 0.87,
    roofTaper: 0.25,
    wheelStyle: 'alloy5',
    hasRearBench: true,
    bodyClass: 'sedan',
  },
  hatchback: {
    length: 3.96,
    width: 1.76,
    height: 1.46,
    wheelbase: 2.5,
    wheelR: 0.315,
    wheelW: 0.215,
    clearance: 0.16,
    hoodLen: 1.02,
    trunkLen: 0.32,
    roofLen: 1.88,
    noseY: 0.6,
    hoodY: 0.86,
    beltY: 0.9,
    tailY: 0.88,
    roofTaper: 0.23,
    wheelStyle: 'alloy6',
    hasRearBench: true,
    bodyClass: 'hatchback',
  },
  wagon: {
    length: 4.68,
    width: 1.8,
    height: 1.49,
    wheelbase: 2.74,
    wheelR: 0.325,
    wheelW: 0.225,
    clearance: 0.17,
    hoodLen: 1.2,
    trunkLen: 0.38,
    roofLen: 2.38,
    noseY: 0.62,
    hoodY: 0.88,
    beltY: 0.92,
    tailY: 0.91,
    roofTaper: 0.23,
    wheelStyle: 'alloy5',
    hasRearBench: true,
    bodyClass: 'wagon',
  },
  pickup: {
    length: 5.06,
    width: 1.92,
    height: 1.76,
    wheelbase: 3.04,
    wheelR: 0.38,
    wheelW: 0.265,
    clearance: 0.24,
    hoodLen: 1.28,
    trunkLen: 1.84,
    roofLen: 1.36,
    noseY: 0.84,
    hoodY: 1.12,
    beltY: 1.12,
    tailY: 1.12,
    roofTaper: 0.19,
    wheelStyle: 'steel',
    hasRearBench: false,
    bodyClass: 'pickup',
  },
  jeep: {
    length: 4.26,
    width: 1.9,
    height: 1.82,
    wheelbase: 2.6,
    wheelR: 0.4,
    wheelW: 0.28,
    clearance: 0.27,
    hoodLen: 1.18,
    trunkLen: 0.28,
    roofLen: 2.1,
    noseY: 0.88,
    hoodY: 1.15,
    beltY: 1.14,
    tailY: 1.13,
    roofTaper: 0.16,
    wheelStyle: 'offroad',
    hasRearBench: true,
    bodyClass: 'jeep',
  },
  suv: {
    length: 4.58,
    width: 1.92,
    height: 1.81,
    wheelbase: 2.76,
    wheelR: 0.39,
    wheelW: 0.275,
    clearance: 0.25,
    hoodLen: 1.18,
    trunkLen: 0.34,
    roofLen: 2.3,
    noseY: 0.86,
    hoodY: 1.14,
    beltY: 1.15,
    tailY: 1.15,
    roofTaper: 0.2,
    wheelStyle: 'offroad',
    hasRearBench: true,
    bodyClass: 'wagon',
  },
  minivan: {
    length: 4.86,
    width: 1.88,
    height: 1.84,
    wheelbase: 2.9,
    wheelR: 0.34,
    wheelW: 0.235,
    clearance: 0.18,
    hoodLen: 0.86,
    trunkLen: 0.24,
    roofLen: 3.06,
    noseY: 0.72,
    hoodY: 1.06,
    beltY: 1.06,
    tailY: 1.04,
    roofTaper: 0.17,
    wheelStyle: 'steel',
    hasRearBench: true,
    bodyClass: 'minivan',
  },
};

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
 * Helper: builds an angled rectangular/tapered slab connecting bottom & top horizontal spans.
 */
function createSlantedPanelGeometry(wBot, wTop, thick, yBot, yTop, zBot, zTop) {
  const geo = new THREE.BoxGeometry(1, 1, 1, 4, 2, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i) + 0.5;
    const uz = pos.getZ(i);
    const w = THREE.MathUtils.lerp(wBot, wTop, uy);
    const y = THREE.MathUtils.lerp(yBot, yTop, uy);
    const z = THREE.MathUtils.lerp(zBot, zTop, uy) + uz * thick;
    pos.setXYZ(i, ux * w, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper: creates a sleek rounded cylindrical pillar connecting (x0, y0, z0) -> (x1, y1, z1)
 * with slim automotive cross-section (4-7 cm thick, NOT a thick wooden plank).
 */
function createSlimPillarGeometry(p0, p1, radiusX = 0.028, radiusZ = 0.036) {
  const dir = new THREE.Vector3().subVectors(p1, p0);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(radiusX * 0.92, radiusX, len, 10, 1);
  geo.scale(1, 1, radiusZ / radiusX);

  const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  const mat = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(mat);
  return geo;
}

/**
 * Helper: sculpted teardrop aerodynamic side-view mirror on angled stalk + inset mirror glass.
 */
function buildSideMirrorGeometries(sideSign, attachX, attachY, attachZ) {
  const stalk = new THREE.BoxGeometry(0.09, 0.026, 0.038);
  stalk.rotateZ(sideSign * 0.25);
  stalk.translate(attachX + sideSign * 0.04, attachY + 0.02, attachZ);

  const housing = new THREE.SphereGeometry(0.068, 12, 10);
  housing.scale(1.18, 0.72, 0.68);
  housing.translate(attachX + sideSign * 0.115, attachY + 0.045, attachZ + 0.015);

  const mirrorFace = new THREE.CircleGeometry(0.044, 12);
  mirrorFace.scale(1.35, 0.85, 1);
  mirrorFace.translate(attachX + sideSign * 0.115, attachY + 0.045, attachZ + 0.056);

  return { stalk, housing, mirrorFace };
}

/**
 * Builds slim rounded A/B/C/(D) pillars, cambered beveled roof, rubber seals, chrome trim, and multi-layer glass panes.
 */
function buildGreenhouse({
  type,
  spec,
  halfW,
  halfL,
  roofY,
  beltY,
  hoodCornerZ,
  trunkCornerZ,
}) {
  const paintGeos = [];
  const trimGeos = [];
  const rubberGeos = [];
  const chromeGeos = [];
  const glassPanes = []; // { geo, glassType: 'laminated' | 'tempered', sideTag }

  const roofHalfW = halfW - spec.roofTaper;
  const bodySideW = halfW - 0.065;

  const isPickup = spec.bodyClass === 'pickup';
  const isHatch = spec.bodyClass === 'hatchback';
  const isMinivan = spec.bodyClass === 'minivan';
  const isWagon = spec.bodyClass === 'wagon' || spec.bodyClass === 'jeep' || isMinivan;

  const windBotZ = hoodCornerZ + 0.03;
  const windTopZ = windBotZ + (isPickup || type === 'jeep' ? 0.36 : isMinivan ? 0.68 : 0.56);

  const rearTopZ = isPickup
    ? windTopZ + spec.roofLen * 0.85
    : isWagon
      ? halfL - 0.34
      : isHatch
        ? halfL - 0.42
        : windTopZ + spec.roofLen;

  const rearBotZ = isPickup
    ? rearTopZ + 0.08
    : isWagon
      ? halfL - 0.13
      : isHatch
        ? halfL - 0.09
        : trunkCornerZ;

  // 1. Sculpted Cambered Roof Shell (rounded crown & subtle curve, tucked tightly to A-pillar tops)
  const roofLen = Math.max(0.95, rearTopZ - windTopZ + 0.04);
  const roofCenterZ = (windTopZ + rearTopZ) * 0.5 - 0.015;
  const roofShape = new THREE.Shape();
  const rw = roofHalfW - 0.006;
  const rl = roofLen * 0.5;
  roofShape.moveTo(-rw + 0.08, -rl);
  roofShape.lineTo(rw - 0.08, -rl);
  roofShape.quadraticCurveTo(rw, -rl, rw, -rl + 0.08);
  roofShape.lineTo(rw, rl - 0.08);
  roofShape.quadraticCurveTo(rw, rl, rw - 0.08, rl);
  roofShape.lineTo(-rw + 0.08, rl);
  roofShape.quadraticCurveTo(-rw, rl, -rw, rl - 0.08);
  roofShape.lineTo(-rw, -rl + 0.08);
  roofShape.quadraticCurveTo(-rw, -rl, -rw + 0.08, -rl);

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 0.042,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: 0.022,
    bevelThickness: 0.022,
    curveSegments: 10,
  });
  roofGeo.rotateX(Math.PI / 2);
  const rPos = roofGeo.attributes.position;
  for (let i = 0; i < rPos.count; i++) {
    const rx = rPos.getX(i);
    const rz = rPos.getZ(i);
    const normX = Math.min(1, Math.abs(rx) / (rw + 0.02));
    const normZ = Math.min(1, Math.abs(rz) / (rl + 0.02));
    const crown = (1 - normX * normX) * 0.036 + (1 - normZ * normZ) * 0.014;
    rPos.setY(i, rPos.getY(i) + roofY + crown);
    rPos.setZ(i, rz + roofCenterZ);
  }
  rPos.needsUpdate = true;
  roofGeo.computeVertexNormals();
  paintGeos.push(roofGeo);

  // 2. Slim Rounded Pillars (4-6cm diameter tubes instead of thick plank boxes!)
  for (const s of [-1, 1]) {
    const xBot = s * (bodySideW - 0.028);
    const xTop = s * (roofHalfW - 0.026);

    // Slim A-pillar (painted outer shell tucked cleanly into roof corner)
    paintGeos.push(
      createSlimPillarGeometry(
        new THREE.Vector3(xBot, beltY - 0.01, windBotZ),
        new THREE.Vector3(xTop, roofY - 0.012, windTopZ + 0.015),
        0.025,
        0.036,
      ),
    );
    // Thin black B-pillar (door frame separator)
    if (!isPickup) {
      const bZ = THREE.MathUtils.lerp(windTopZ, rearTopZ, 0.45);
      trimGeos.push(
        createSlimPillarGeometry(
          new THREE.Vector3(xBot, beltY - 0.005, bZ),
          new THREE.Vector3(xTop, roofY - 0.01, bZ),
          0.02,
          0.038,
        ),
      );
    }
    // Slim C-pillar
    paintGeos.push(
      createSlimPillarGeometry(
        new THREE.Vector3(xBot, beltY - 0.01, rearBotZ),
        new THREE.Vector3(xTop, roofY - 0.005, rearTopZ),
        0.026,
        0.048,
      ),
    );
    // D-pillar on Wagon / SUV / Minivan
    if (isWagon) {
      const dBotZ = THREE.MathUtils.lerp(windBotZ, rearBotZ, 0.66);
      const dTopZ = THREE.MathUtils.lerp(windTopZ, rearTopZ, 0.64);
      trimGeos.push(
        createSlimPillarGeometry(
          new THREE.Vector3(xBot, beltY, dBotZ),
          new THREE.Vector3(xTop, roofY - 0.01, dTopZ),
          0.022,
          0.034,
        ),
      );
    }

    // Upper roof rail gutter strip (matte rubber) + chrome beltline window trim
    const railLen = rearTopZ - windTopZ + 0.06;
    const rainStrip = new THREE.BoxGeometry(0.024, 0.018, railLen);
    rainStrip.translate(xTop - s * 0.015, roofY + 0.015, roofCenterZ);
    rubberGeos.push(rainStrip);

    const sideHeader = createSlimPillarGeometry(
      new THREE.Vector3(xTop, roofY - 0.025, windTopZ),
      new THREE.Vector3(xTop, roofY - 0.025, rearTopZ),
      0.018,
      0.022,
    );
    rubberGeos.push(sideHeader);

    const chromeBelt = new THREE.BoxGeometry(0.022, 0.022, rearBotZ - windBotZ - 0.04);
    chromeBelt.translate(s * (bodySideW + 0.004), beltY + 0.012, (windBotZ + rearBotZ) * 0.5);
    chromeGeos.push(chromeBelt);

    const rubberSeal = new THREE.BoxGeometry(0.026, 0.026, rearBotZ - windBotZ - 0.04);
    rubberSeal.translate(s * (bodySideW - 0.01), beltY + 0.016, (windBotZ + rearBotZ) * 0.5);
    rubberGeos.push(rubberSeal);
  }

  // 3. Multi-Layer Windows + Rubber Gaskets (Windshield + Rear = laminated, Side = tempered)
  const addWindowWithGasket = (wBot, wTop, yB, yT, zB, zT, glassType, sideTag) => {
    const gasketBot = createSlantedPanelGeometry(wBot + 0.04, wBot + 0.04, 0.022, yB - 0.008, yB + 0.022, zB, zB);
    const gasketTop = createSlantedPanelGeometry(wTop + 0.04, wTop + 0.04, 0.022, yT - 0.022, yT + 0.008, zT, zT);
    rubberGeos.push(gasketBot, gasketTop);

    const pane = createSlantedPanelGeometry(wBot, wTop, 0.008, yB + 0.012, yT - 0.012, zB, zT);
    glassPanes.push({ geo: pane, glassType, sideTag });
  };

  addWindowWithGasket(
    (bodySideW - 0.055) * 2,
    (roofHalfW - 0.05) * 2,
    beltY,
    roofY - 0.008,
    windBotZ + 0.02,
    windTopZ + 0.01,
    'laminated',
    'windshield',
  );

  addWindowWithGasket(
    (bodySideW - 0.065) * 2,
    (roofHalfW - 0.06) * 2,
    beltY + (isPickup ? 0.08 : 0.02),
    roofY - 0.015,
    rearBotZ - 0.02,
    rearTopZ - 0.01,
    'laminated',
    'rear',
  );

  const midBotZ = isPickup ? rearBotZ - 0.06 : THREE.MathUtils.lerp(windBotZ, rearBotZ, 0.48);
  const midTopZ = isPickup ? rearTopZ - 0.06 : THREE.MathUtils.lerp(windTopZ, rearTopZ, 0.45);

  for (const s of [-1, 1]) {
    const makeSideWindow = (zStartB, zEndB, zStartT, zEndT) => {
      const g = new THREE.BoxGeometry(0.01, 1, 1, 1, 2, 1);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const ux = pos.getX(i);
        const uy = pos.getY(i) + 0.5;
        const uz = pos.getZ(i) + 0.5;
        const x = s * THREE.MathUtils.lerp(bodySideW - 0.03, roofHalfW - 0.03, uy) + ux;
        const y = THREE.MathUtils.lerp(beltY + 0.02, roofY - 0.035, uy);
        const zA = THREE.MathUtils.lerp(zStartB, zStartT, uy);
        const zB = THREE.MathUtils.lerp(zEndB, zEndT, uy);
        const z = THREE.MathUtils.lerp(zA, zB, uz);
        pos.setXYZ(i, x, y, z);
      }
      pos.needsUpdate = true;
      g.computeVertexNormals();
      return g;
    };

    glassPanes.push({
      geo: makeSideWindow(windBotZ + 0.07, midBotZ - 0.04, windTopZ + 0.05, midTopZ - 0.04),
      glassType: 'tempered',
      sideTag: s < 0 ? 'front_left' : 'front_right',
    });

    if (!isPickup) {
      glassPanes.push({
        geo: makeSideWindow(midBotZ + 0.05, rearBotZ - 0.07, midTopZ + 0.05, rearTopZ - 0.06),
        glassType: 'tempered',
        sideTag: s < 0 ? 'rear_left' : 'rear_right',
      });
    }
  }

  // Roof Rails / Roof Rack on Wagon & SUV
  if (type === 'wagon' || type === 'suv') {
    for (const s of [-1, 1]) {
      const rail = new THREE.BoxGeometry(0.034, 0.036, roofLen * 0.78);
      rail.translate(s * (roofHalfW - 0.09), roofY + 0.058, roofCenterZ);
      trimGeos.push(rail);
    }
    if (type === 'suv') {
      for (const cz of [roofCenterZ - roofLen * 0.24, roofCenterZ + roofLen * 0.24]) {
        const cross = new THREE.BoxGeometry((roofHalfW - 0.09) * 2, 0.024, 0.042);
        cross.translate(0, roofY + 0.064, cz);
        trimGeos.push(cross);
      }
    }
  }

  return {
    paintGeos,
    trimGeos,
    rubberGeos,
    chromeGeos,
    glassPanes,
    windBotZ,
    windTopZ,
    rearTopZ,
    rearBotZ,
    roofHalfW,
    bodySideW,
  };
}

/**
 * Procedural Car Generator (`sedan`, `hatchback`, `wagon`, `pickup`, `jeep`, `minivan`, `suv`).
 * Returns a THREE.Group with named child groups (`body`, `wheels`, `glass`, `lights`, `interior`, `undercarriage`),
 * 3 LOD levels, custom collider metadata, dust control, and `userData.setLights(enabled)`.
 *
 * @param {object} [options]
 * @returns {THREE.Group}
 */
export function createCar(options = {}) {
  const {
    type = 'sedan',
    color = '#3A6588',
    wear = 0.25,
    dust = Math.min(1, 0.18 + wear * 0.65),
    condition = 'intact',
    lightsOn = false,
    glassImpacts = null,
    glassSeed = 101,
    seed = 101,
    plateText = 'DXB 748',
    renderer = null,
    isSoftwareGl = false,
  } = options;

  const normType = CAR_SPECS[type] ? type : type === 'van' ? 'minivan' : 'sedan';
  const spec = CAR_SPECS[normType];
  const materials = getSharedVehicleMaterials(renderer, isSoftwareGl);
  const paintMat = createPaintMaterial(
    { color, wear, dust, condition, isBus: false, seed, dustMaxY: spec.height },
    materials,
  );
  const lightMats = createVehicleLightMaterials(lightsOn, condition);

  const root = new THREE.Group();
  root.name = `car_${normType}`;

  const halfL = spec.length * 0.5;
  const halfW = spec.width * 0.5;
  const frontAxleZ = -spec.wheelbase * 0.5;
  const rearAxleZ = spec.wheelbase * 0.5;
  const archR = spec.wheelR * 1.22;

  const isPickup = spec.bodyClass === 'pickup';
  const isSedan = spec.bodyClass === 'sedan';
  const isJeep = normType === 'jeep' || normType === 'suv';

  const hoodCornerZ = -halfL + spec.hoodLen;
  const trunkCornerZ = halfL - spec.trunkLen;
  const roofY = spec.height - 0.05;

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'body';
  const wheelsGroup = new THREE.Group();
  wheelsGroup.name = 'wheels';
  const lightsGroup = new THREE.Group();
  lightsGroup.name = 'lights';

  const paintGeos = [];
  const trimGeos = [];
  const rubberGeos = [];
  const chromeGeos = [];
  const mirrorGeos = [];
  const linerGeos = [];

  const dents = getConditionDents(condition, {
    halfW,
    halfL,
    beltY: spec.beltY,
    height: spec.height,
    seed,
  });

  // ---------------------------------------------------------------------------
  // 1. GREENHOUSE FIRST (gives exact pillar/windshield anchor coordinates)
  // ---------------------------------------------------------------------------
  const gh = buildGreenhouse({
    type: normType,
    spec,
    halfW,
    halfL,
    roofY,
    beltY: spec.beltY,
    hoodCornerZ,
    trunkCornerZ,
  });
  paintGeos.push(...gh.paintGeos);
  trimGeos.push(...gh.trimGeos);
  rubberGeos.push(...gh.rubberGeos);
  chromeGeos.push(...gh.chromeGeos);

  // ---------------------------------------------------------------------------
  // 2. SCULPTED FENDERS & SIDE BODY FLANKS WITH WHEEL-ARCH CUTOUTS
  // ---------------------------------------------------------------------------
  const flankDepth = 0.16;
  for (const s of [-1, 1]) {
    const flankGeo = createSideFlankGeometry({
      halfL,
      groundClearance: spec.clearance,
      frontAxleZ,
      rearAxleZ,
      archR,
      hoodY: spec.hoodY,
      noseY: spec.noseY,
      beltY: spec.beltY,
      tailY: spec.tailY,
      trunkCornerZ,
      hoodCornerZ,
      flankDepth,
    });
    flankGeo.translate(s * (halfW - flankDepth * 0.55), 0, 0);
    contourVehicleVertices(flankGeo, {
      halfW,
      halfL,
      beltY: spec.beltY,
      topTaper: spec.roofTaper,
      cornerRound: 0.075,
      sideSign: s,
    });
    applyBodyDamageDeformation(flankGeo, { dents });
    paintGeos.push(flankGeo);

    // Flared wheel-arch eyebrows + inner dark wheel-well liners + coil struts
    for (const az of [frontAxleZ, rearAxleZ]) {
      const flare = new THREE.TorusGeometry(archR * 1.01, 0.026, 6, 16, Math.PI);
      flare.rotateY(Math.PI / 2);
      flare.translate(s * (halfW - 0.015), spec.clearance + 0.02, az);
      if (isJeep || isPickup) trimGeos.push(flare);
      else paintGeos.push(flare);

      const linerDepth = spec.wheelW + 0.14;
      const liner = getWheelArchLinerGeometry(archR * 0.96, linerDepth).clone();
      if (s < 0) liner.rotateY(Math.PI);
      liner.translate(s * (halfW - linerDepth * 0.5 - 0.03), spec.clearance + 0.02, az);
      linerGeos.push(liner);

      const strut = createSuspensionStrut(spec.wheelR * 0.95, materials);
      strut.position.set(s * (halfW - spec.wheelW * 0.72), spec.wheelR + 0.14, az);
      bodyGroup.add(strut);
    }

    // Separate Stamped Doors with 1.5cm seam gaps, character crease, handle pocket, window frame & mirror
    const doorStart = frontAxleZ + archR + 0.06;
    const doorEnd = rearAxleZ - archR - 0.06;
    const doorMid = (doorStart + doorEnd) * 0.5;
    const doorH = spec.beltY - spec.clearance - 0.14;
    const doorY = spec.clearance + 0.1 + doorH * 0.5;

    const frontDoorLen = (isPickup ? doorEnd - doorStart : doorMid - doorStart) - 0.018;
    const rearDoorLen = isPickup ? 0 : doorEnd - doorMid - 0.018;

    const driverDoorOpen = (condition === 'wrecked' || condition === 'open_door') && s === -1;

    if (driverDoorOpen) {
      // Hinged open driver door with stamped crease, recessed handle, slim window frame, interior card & armrest, mirror!
      const openDoor = new THREE.Group();
      openDoor.name = 'open_driver_door';
      openDoor.position.set(s * (halfW - 0.035), doorY, doorStart);
      openDoor.rotation.y = -0.62;

      const dPanelGeo = new THREE.BoxGeometry(0.055, doorH, frontDoorLen);
      dPanelGeo.translate(0, 0, frontDoorLen * 0.5);
      const dCrease = new THREE.BoxGeometry(0.065, 0.04, frontDoorLen * 0.94);
      dCrease.translate(0, doorH * 0.12, frontDoorLen * 0.5);
      const dMesh = new THREE.Mesh(mergeNormalized([dPanelGeo, dCrease]), paintMat);
      dPanelGeo.dispose();
      dCrease.dispose();
      dMesh.castShadow = true;
      openDoor.add(dMesh);

      // Interior upholstery card & armrest on inner side (+X in local door space for s=-1)
      const card = new THREE.Mesh(
        new THREE.BoxGeometry(0.025, doorH * 0.88, frontDoorLen * 0.92),
        materials.interiorDarkMat,
      );
      card.position.set(0.03, 0, frontDoorLen * 0.5);
      const armrest = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.06, frontDoorLen * 0.42),
        materials.interiorSeatMat,
      );
      armrest.position.set(0.055, doorH * 0.06, frontDoorLen * 0.48);
      openDoor.add(card, armrest);

      // Slim upper window frame around open door
      const winH = roofY - spec.beltY - 0.03;
      const frameUp = new THREE.Mesh(
        new THREE.BoxGeometry(0.026, 0.032, frontDoorLen * 0.72),
        materials.rubberGasketMat,
      );
      frameUp.position.set(0.09, doorH * 0.5 + winH, frontDoorLen * 0.56);
      const frameRear = new THREE.Mesh(
        new THREE.BoxGeometry(0.026, winH, 0.035),
        materials.rubberGasketMat,
      );
      frameRear.position.set(0.045, doorH * 0.5 + winH * 0.5, frontDoorLen - 0.02);
      const frameFront = createSlimPillarGeometry(
        new THREE.Vector3(0, doorH * 0.5, 0.04),
        new THREE.Vector3(0.09, doorH * 0.5 + winH, frontDoorLen * 0.24),
        0.016,
        0.022,
      );
      openDoor.add(frameUp, frameRear, new THREE.Mesh(frameFront, materials.rubberGasketMat));

      // Door handle + lock + lower rub strip + mirror attached to open door
      const dPocket = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.045, 0.14), materials.trimPlasticMat);
      dPocket.position.set(-0.025, doorH * 0.34, frontDoorLen - 0.16);
      const dHandle = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.022, 0.11), materials.chromeMat);
      dHandle.position.set(-0.036, doorH * 0.34, frontDoorLen - 0.16);
      const dRub = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.045, frontDoorLen * 0.96), materials.rubberGasketMat);
      dRub.position.set(-0.026, -doorH * 0.16, frontDoorLen * 0.5);

      const mParts = buildSideMirrorGeometries(-1, -0.02, doorH * 0.5 + 0.03, 0.15);
      openDoor.add(
        dPocket,
        dHandle,
        dRub,
        new THREE.Mesh(mParts.stalk, materials.trimPlasticMat),
        new THREE.Mesh(mParts.housing, paintMat),
        new THREE.Mesh(mParts.mirrorFace, materials.mirrorGlassMat),
      );
      bodyGroup.add(openDoor);
    } else {
      // Closed front door skin with embossed belt/crease ridge, recessed pocket, pull handle & lock cylinder
      const fPanel = new THREE.BoxGeometry(0.028, doorH, frontDoorLen);
      fPanel.translate(s * (halfW - 0.011), doorY, doorStart + frontDoorLen * 0.5);
      const fCrease = new THREE.BoxGeometry(0.022, 0.038, frontDoorLen * 0.96);
      fCrease.translate(s * (halfW - 0.004), spec.beltY - 0.18, doorStart + frontDoorLen * 0.5);
      paintGeos.push(fPanel, fCrease);

      const handleZ = doorStart + frontDoorLen - 0.16;
      const pocket = new THREE.BoxGeometry(0.018, 0.05, 0.15);
      pocket.translate(s * (halfW + 0.002), spec.beltY - 0.12, handleZ);
      trimGeos.push(pocket);

      const handle = new THREE.BoxGeometry(0.028, 0.02, 0.11);
      handle.translate(s * (halfW + 0.012), spec.beltY - 0.12, handleZ);
      chromeGeos.push(handle);

      const lock = new THREE.CylinderGeometry(0.009, 0.009, 0.02, 8);
      lock.rotateZ(Math.PI / 2);
      lock.translate(s * (halfW + 0.006), spec.beltY - 0.145, handleZ + 0.075);
      chromeGeos.push(lock);

      // Sculpted aerodynamic mirror on A-pillar base
      const mParts = buildSideMirrorGeometries(s, s * (halfW - 0.025), spec.beltY + 0.02, hoodCornerZ + 0.14);
      trimGeos.push(mParts.stalk);
      if (isSedan || normType === 'wagon' || normType === 'hatchback' || normType === 'minivan') {
        paintGeos.push(mParts.housing);
      } else {
        trimGeos.push(mParts.housing);
      }
      mirrorGeos.push(mParts.mirrorFace);
    }

    if (rearDoorLen > 0.25) {
      const rPanel = new THREE.BoxGeometry(0.028, doorH, rearDoorLen);
      rPanel.translate(s * (halfW - 0.011), doorY, doorMid + 0.018 + rearDoorLen * 0.5);
      const rCrease = new THREE.BoxGeometry(0.022, 0.038, rearDoorLen * 0.96);
      rCrease.translate(s * (halfW - 0.004), spec.beltY - 0.18, doorMid + 0.018 + rearDoorLen * 0.5);
      paintGeos.push(rPanel, rCrease);

      const rPocket = new THREE.BoxGeometry(0.018, 0.05, 0.15);
      rPocket.translate(s * (halfW + 0.002), spec.beltY - 0.12, doorEnd - 0.16);
      trimGeos.push(rPocket);

      const rHandle = new THREE.BoxGeometry(0.028, 0.02, 0.11);
      rHandle.translate(s * (halfW + 0.012), spec.beltY - 0.12, doorEnd - 0.16);
      chromeGeos.push(rHandle);
    }

    // Side protective rub strip molding along lower doors (rubber)
    const molding = new THREE.BoxGeometry(0.026, 0.048, doorEnd - doorStart);
    molding.translate(s * (halfW - 0.002), spec.clearance + 0.27, (doorStart + doorEnd) * 0.5);
    rubberGeos.push(molding);
  }

  // Fuel filler door on right rear quarter
  const fuelFlap = new THREE.CylinderGeometry(0.075, 0.075, 0.018, 12);
  fuelFlap.rotateZ(Math.PI / 2);
  fuelFlap.translate(halfW - 0.008, spec.beltY - 0.16, rearAxleZ + 0.28);
  paintGeos.push(fuelFlap);

  // ---------------------------------------------------------------------------
  // 3. ENGINE BAY, SCULPTED RIBBED HOOD, WINDSHIELD COWL & TRUNK / PICKUP BED
  // ---------------------------------------------------------------------------
  const innerW = spec.width - flankDepth * 1.38;

  const engineCore = new THREE.BoxGeometry(innerW, spec.noseY - spec.clearance, spec.hoodLen - 0.08);
  engineCore.translate(0, spec.clearance + (spec.noseY - spec.clearance) * 0.5, -halfL + spec.hoodLen * 0.5);
  paintGeos.push(engineCore);

  // Black plastic windshield cowl intake grill
  const cowlVent = new THREE.BoxGeometry(innerW - 0.08, 0.032, 0.12);
  cowlVent.translate(0, spec.hoodY + 0.005, hoodCornerZ - 0.03);
  trimGeos.push(cowlVent);

  // Hood with sculpted center power bulge + twin styling ribs
  const hoodPanel = createSlantedPanelGeometry(
    innerW - 0.03,
    innerW - 0.03,
    0.048,
    spec.noseY + 0.01,
    spec.hoodY,
    -halfL + 0.06,
    hoodCornerZ - 0.02,
  );
  const hPos = hoodPanel.attributes.position;
  for (let i = 0; i < hPos.count; i++) {
    const hx = hPos.getX(i);
    const absX = Math.abs(hx);
    if (absX < innerW * 0.3) {
      const bulge = 0.026 * (1 - absX / (innerW * 0.3));
      const rib = Math.abs(absX - innerW * 0.18) < 0.04 ? 0.01 : 0;
      hPos.setY(i, hPos.getY(i) + bulge + rib);
    }
  }
  hPos.needsUpdate = true;
  hoodPanel.computeVertexNormals();

  if (condition === 'wrecked') {
    const hoodGroup = new THREE.Group();
    hoodGroup.position.set(0, spec.hoodY, hoodCornerZ - 0.02);
    hoodPanel.translate(0, -spec.hoodY, -(hoodCornerZ - 0.02));
    const hoodMesh = new THREE.Mesh(hoodPanel, paintMat);
    hoodMesh.castShadow = true;
    hoodMesh.receiveShadow = true;
    hoodGroup.add(hoodMesh);
    hoodGroup.rotation.x = 0.22;
    hoodGroup.rotation.z = -0.04;
    bodyGroup.add(hoodGroup);
  } else {
    paintGeos.push(hoodPanel);
  }

  // Rear Section: Sedan Trunk / Hatchback / Wagon / Pickup Open Bed
  if (isPickup) {
    const bedFloorY = spec.clearance + 0.34;
    const bedLen = spec.trunkLen - 0.08;
    const bedCenterZ = trunkCornerZ + bedLen * 0.5;

    const bedFloor = new THREE.BoxGeometry(innerW, 0.08, bedLen);
    bedFloor.translate(0, bedFloorY, bedCenterZ);
    trimGeos.push(bedFloor);

    const bulkhead = new THREE.BoxGeometry(innerW, spec.beltY - bedFloorY, 0.08);
    bulkhead.translate(0, (spec.beltY + bedFloorY) * 0.5, trunkCornerZ + 0.04);
    paintGeos.push(bulkhead);

    for (const s of [-1, 1]) {
      const hump = new THREE.BoxGeometry(0.24, 0.28, archR * 1.6);
      hump.translate(s * (innerW * 0.5 - 0.12), bedFloorY + 0.14, rearAxleZ);
      trimGeos.push(hump);
    }

    const tailgate = new THREE.BoxGeometry(innerW - 0.03, spec.tailY - bedFloorY + 0.04, 0.08);
    tailgate.translate(0, (spec.tailY + bedFloorY) * 0.5, halfL - 0.06);
    paintGeos.push(tailgate);

    const tgHandle = new THREE.BoxGeometry(0.24, 0.045, 0.036);
    tgHandle.translate(0, spec.tailY - 0.12, halfL - 0.01);
    chromeGeos.push(tgHandle);
  } else {
    const rearCoreLen = Math.max(0.26, halfL - trunkCornerZ);
    const rearCore = new THREE.BoxGeometry(innerW, spec.tailY - spec.clearance - 0.05, rearCoreLen);
    rearCore.translate(0, spec.clearance + (spec.tailY - spec.clearance) * 0.48, halfL - rearCoreLen * 0.5);
    paintGeos.push(rearCore);

    if (isSedan) {
      const deckLid = createSlantedPanelGeometry(
        innerW - 0.03,
        innerW - 0.03,
        0.045,
        spec.tailY - 0.01,
        spec.beltY,
        halfL - 0.06,
        trunkCornerZ + 0.018,
      );
      paintGeos.push(deckLid);
    }
  }

  // Windshield wipers + Roof mast antenna
  for (const wx of [-0.36, 0.16]) {
    const wiper = new THREE.BoxGeometry(0.46, 0.018, 0.022);
    wiper.rotateY(0.18);
    wiper.translate(wx, spec.hoodY + 0.026, gh.windBotZ - 0.01);
    rubberGeos.push(wiper);
  }
  const antBase = new THREE.CylinderGeometry(0.022, 0.032, 0.026, 8);
  antBase.translate(0, spec.height + 0.005, gh.rearTopZ - 0.18);
  rubberGeos.push(antBase);
  const antMast = new THREE.CylinderGeometry(0.003, 0.006, 0.32, 6);
  antMast.rotateX(0.32);
  antMast.translate(0, spec.height + 0.16, gh.rearTopZ - 0.12);
  trimGeos.push(antMast);

  // ---------------------------------------------------------------------------
  // 4. BUMPERS (with fog lights/inserts), GRILLE + MESH + BADGE, MULTI-PART LIGHTS, EXHAUST
  // ---------------------------------------------------------------------------
  const makeBumper = (zPos, zDir) => {
    const bCore = new THREE.BoxGeometry(spec.width - 0.1, 0.21, 0.15);
    bCore.translate(0, spec.clearance + 0.125, zPos + zDir * 0.04);
    trimGeos.push(bCore);
    for (const s of [-1, 1]) {
      const corner = new THREE.BoxGeometry(0.15, 0.19, 0.22);
      corner.rotateY(s * zDir * -0.24);
      corner.translate(s * (halfW - 0.075), spec.clearance + 0.125, zPos - zDir * 0.04);
      trimGeos.push(corner);
    }
  };
  makeBumper(-halfL, -1);
  makeBumper(halfL, 1);

  // Lower bumper air intake + fog lights + tow hook cap
  const lowerIntake = new THREE.BoxGeometry(spec.width * 0.44, 0.085, 0.04);
  lowerIntake.translate(0, spec.clearance + 0.11, -halfL - 0.105);
  rubberGeos.push(lowerIntake);

  if (normType === 'jeep') {
    const bTop = new THREE.CylinderGeometry(0.026, 0.026, spec.width * 0.65, 8);
    bTop.rotateZ(Math.PI / 2);
    bTop.translate(0, spec.noseY + 0.06, -halfL - 0.12);
    trimGeos.push(bTop);
    for (const bx of [-0.36, 0.36]) {
      const upright = new THREE.CylinderGeometry(0.026, 0.026, 0.42, 8);
      upright.translate(bx, spec.clearance + 0.34, -halfL - 0.12);
      trimGeos.push(upright);
    }
  }

  // Radiator grille (chrome surround, dark honeycomb backing, horizontal + vertical grid ribs, metallic badge)
  const grilleW = spec.width * 0.45;
  const grilleH = 0.2;
  const grilleY = spec.noseY - 0.11;
  const grilleZ = -halfL + 0.012;

  const gFrame = new THREE.BoxGeometry(grilleW + 0.04, grilleH + 0.03, 0.048);
  gFrame.translate(0, grilleY, grilleZ);
  chromeGeos.push(gFrame);

  const gBack = new THREE.BoxGeometry(grilleW - 0.02, grilleH - 0.02, 0.054);
  gBack.translate(0, grilleY, grilleZ - 0.005);
  rubberGeos.push(gBack);

  for (let s = -1; s <= 1; s++) {
    const slat = new THREE.BoxGeometry(grilleW - 0.02, 0.016, 0.064);
    slat.translate(0, grilleY + s * 0.052, grilleZ - 0.01);
    chromeGeos.push(slat);
  }
  for (let vx = -3; vx <= 3; vx++) {
    const vBar = new THREE.BoxGeometry(0.014, grilleH - 0.025, 0.06);
    vBar.translate(vx * (grilleW * 0.11), grilleY, grilleZ - 0.008);
    trimGeos.push(vBar);
  }

  const badge = new THREE.CylinderGeometry(0.042, 0.042, 0.02, 14);
  badge.rotateX(Math.PI / 2);
  badge.translate(0, grilleY, grilleZ - 0.036);
  const badgeMesh = new THREE.Mesh(badge, materials.badgeMat);
  bodyGroup.add(badgeMesh);

  // License plates
  const plateGeo = new THREE.BoxGeometry(0.48, 0.12, 0.018);
  const fPlate = new THREE.Mesh(plateGeo, materials.plateMat);
  fPlate.position.set(0, spec.clearance + 0.14, -halfL - 0.125);
  const rPlate = new THREE.Mesh(plateGeo, materials.plateMat);
  rPlate.position.set(0, isSedan ? spec.tailY - 0.28 : spec.clearance + 0.15, halfL + (isSedan ? 0.01 : 0.125));
  bodyGroup.add(fPlate, rPlate);

  // Rear chrome exhaust tip
  const exhaustTip = new THREE.CylinderGeometry(0.036, 0.034, 0.14, 12);
  exhaustTip.rotateX(Math.PI / 2);
  exhaustTip.translate(spec.width * 0.24, spec.clearance + 0.05, halfL + 0.06);
  chromeGeos.push(exhaustTip);

  // Multi-part Headlights (chrome reflector housing + round projector lens + amber corner turn signal + bumper fog light)
  const headGeos = [];
  const tailGeos = [];
  const indGeos = [];
  const spotLights = [];

  for (const s of [-1, 1]) {
    const lx = s * (halfW - 0.29);
    const bowl = new THREE.BoxGeometry(0.32, 0.145, 0.055);
    bowl.translate(lx, spec.noseY - 0.1, -halfL + 0.015);
    chromeGeos.push(bowl);

    // Sculpted round projector bulb inset + rectangular lens
    const proj = new THREE.CylinderGeometry(0.045, 0.045, 0.035, 12);
    proj.rotateX(Math.PI / 2);
    proj.translate(lx - s * 0.04, spec.noseY - 0.1, -halfL - 0.01);
    headGeos.push(proj);

    const hLens = new THREE.BoxGeometry(0.22, 0.115, 0.025);
    hLens.translate(lx - s * 0.03, spec.noseY - 0.1, -halfL - 0.008);
    headGeos.push(hLens);

    // Lower bumper fog light
    const fog = new THREE.CylinderGeometry(0.04, 0.04, 0.025, 10);
    fog.rotateX(Math.PI / 2);
    fog.translate(s * (halfW - 0.28), spec.clearance + 0.12, -halfL - 0.115);
    headGeos.push(fog);

    const ind = new THREE.BoxGeometry(0.075, 0.115, 0.04);
    ind.translate(lx + s * 0.125, spec.noseY - 0.1, -halfL + 0.008);
    indGeos.push(ind);

    // Multi-element taillight cluster
    const tLens = new THREE.BoxGeometry(0.32, 0.125, 0.04);
    tLens.translate(lx, spec.tailY - 0.2, halfL - 0.005);
    tailGeos.push(tLens);

    const rInd = new THREE.BoxGeometry(0.11, 0.055, 0.045);
    rInd.translate(lx + s * 0.06, spec.tailY - 0.16, halfL + 0.002);
    indGeos.push(rInd);
  }

  const beam = new THREE.SpotLight('#FFF2CC', 9.0, 28, Math.PI / 5, 0.6, 1.5);
  beam.position.set(0, spec.noseY - 0.08, -halfL - 0.1);
  beam.target.position.set(0, 0.1, -halfL - 12);
  beam.visible = Boolean(lightsOn && condition !== 'burned');
  lightsGroup.add(beam, beam.target);
  spotLights.push(beam);

  // Merge static geometry batches by distinct material
  const paintMerged = mergeNormalized(paintGeos);
  for (const g of paintGeos) g.dispose();
  const paintMesh = new THREE.Mesh(paintMerged, paintMat);
  paintMesh.castShadow = true;
  paintMesh.receiveShadow = true;
  bodyGroup.add(paintMesh);

  const trimMerged = mergeNormalized(trimGeos);
  for (const g of trimGeos) g.dispose();
  const trimMesh = new THREE.Mesh(trimMerged, materials.trimPlasticMat);
  trimMesh.castShadow = true;
  trimMesh.receiveShadow = true;
  bodyGroup.add(trimMesh);

  const rubberMerged = mergeNormalized(rubberGeos);
  for (const g of rubberGeos) g.dispose();
  const rubberMesh = new THREE.Mesh(rubberMerged, materials.rubberGasketMat);
  rubberMesh.castShadow = true;
  bodyGroup.add(rubberMesh);

  const chromeMerged = mergeNormalized(chromeGeos);
  for (const g of chromeGeos) g.dispose();
  const chromeMesh = new THREE.Mesh(chromeMerged, materials.chromeMat);
  chromeMesh.castShadow = true;
  bodyGroup.add(chromeMesh);

  if (mirrorGeos.length > 0) {
    const mirrorMerged = mergeNormalized(mirrorGeos);
    for (const g of mirrorGeos) g.dispose();
    bodyGroup.add(new THREE.Mesh(mirrorMerged, materials.mirrorGlassMat));
  }

  const linerMerged = mergeNormalized(linerGeos);
  for (const g of linerGeos) g.dispose();
  bodyGroup.add(new THREE.Mesh(linerMerged, materials.wheelWellMat));

  // Optional 3D physical rust corrosion strips on wheel arches & sills for rusty/wrecked cars
  if (condition === 'rusty' || condition === 'wrecked' || wear >= 0.65) {
    bodyGroup.add(
      createRustEdgePatches({
        halfW,
        frontAxleZ,
        rearAxleZ,
        archR,
        clearance: spec.clearance,
        rustySteelMat: materials.rustySteelMat,
      }),
    );
  }

  // ---------------------------------------------------------------------------
  // 5. MULTI-LAYER PROCEDURAL GLASS + SHATTER SHARDS
  // ---------------------------------------------------------------------------
  const effectiveGlassImpacts =
    typeof glassImpacts === 'number'
      ? glassImpacts
      : condition === 'shot'
        ? 4
        : condition === 'wrecked'
          ? 2
          : 0;

  const preparedPanes = gh.glassPanes.map((p) => {
    if (condition === 'wrecked' && p.sideTag === 'front_left') {
      return { ...p, mode: 'missing', impacts: Math.max(2, effectiveGlassImpacts) };
    }
    return p;
  });

  const glassGroup = buildLayeredGlassGroup(preparedPanes, materials, {
    condition,
    globalImpacts: effectiveGlassImpacts,
    globalSeed: glassSeed,
  });

  // Scattered triangular glass shards inside cabin on shattered/wrecked cars
  const interiorGroup = createCarInteriorGroup({
    width: spec.width,
    floorY: spec.clearance + 0.1,
    cabinCenterZ: (gh.windBotZ + gh.rearBotZ) * 0.5,
    cabinLen: Math.max(1.2, gh.rearBotZ - gh.windBotZ),
    materials,
    hasRearBench: spec.hasRearBench,
  });

  if (condition !== 'burned' && (condition === 'wrecked' || condition === 'shot' || effectiveGlassImpacts >= 3)) {
    const shards = createGlassShatterShards(
      [
        { x: -spec.width * 0.25, y: spec.clearance + 0.34, z: (gh.windBotZ + gh.rearBotZ) * 0.5 - 0.1, rx: 0.18, rz: 0.28 },
        { x: -spec.width * 0.34, y: spec.clearance + 0.14, z: (gh.windBotZ + gh.rearBotZ) * 0.5, rx: 0.12, rz: 0.35 },
      ],
      materials,
      glassSeed + 19,
      28,
    );
    if (shards) interiorGroup.add(shards);
  }

  // Lights meshes
  const headMesh = new THREE.Mesh(mergeNormalized(headGeos), lightMats.headlightMat);
  const tailMesh = new THREE.Mesh(mergeNormalized(tailGeos), lightMats.taillightMat);
  const indMesh = new THREE.Mesh(mergeNormalized(indGeos), lightMats.indicatorMat);
  for (const g of [...headGeos, ...tailGeos, ...indGeos]) g.dispose();
  lightsGroup.add(headMesh, tailMesh, indMesh);

  // ---------------------------------------------------------------------------
  // 6. WHEELS (with real 3D InstancedMesh tread blocks!) OR CINDER BLOCKS
  // ---------------------------------------------------------------------------
  const wheelPositions = [
    { x: -(halfW - spec.wheelW * 0.44), z: frontAxleZ, side: -1 },
    { x: halfW - spec.wheelW * 0.44, z: frontAxleZ, side: 1 },
    { x: -(halfW - spec.wheelW * 0.44), z: rearAxleZ, side: -1 },
    { x: halfW - spec.wheelW * 0.44, z: rearAxleZ, side: 1 },
  ];

  const cinderGeo = getCinderBlockGeometry();

  if (condition === 'on_blocks') {
    for (const wp of wheelPositions) {
      const block = new THREE.Mesh(cinderGeo, materials.cinderBlockMat);
      block.position.set(wp.x * 0.82, 0, wp.z * 0.72);
      block.castShadow = true;
      block.receiveShadow = true;
      bodyGroup.add(block);
    }
  } else {
    wheelPositions.forEach((wp, idx) => {
      if (condition === 'wrecked' && idx === 1) {
        const b1 = new THREE.Mesh(cinderGeo, materials.cinderBlockMat);
        b1.position.set(wp.x * 0.82, 0, wp.z);
        b1.castShadow = true;
        bodyGroup.add(b1);
      } else {
        const isFlat = (condition === 'wrecked' && idx === 0) || (condition === 'shot' && (idx === 0 || idx === 3));
        const w = createWheel(spec.wheelR, spec.wheelW, spec.wheelStyle, {
          side: wp.side,
          flat: isFlat,
          rimOnly: condition === 'burned',
          materials,
          includeTreadBlocks: true,
        });
        w.position.set(wp.x, spec.wheelR + (isFlat ? -spec.wheelR * 0.14 : 0), wp.z);
        if (idx < 2 && condition !== 'intact') {
          w.rotation.y = 0.16;
        }
        wheelsGroup.add(w);
      }
    });
  }

  if (isJeep) {
    const spare = createWheel(spec.wheelR * 0.92, spec.wheelW * 0.92, spec.wheelStyle, {
      side: 1,
      rimOnly: condition === 'burned',
      materials,
      includeBrake: false,
      includeTreadBlocks: true,
    });
    spare.rotation.y = Math.PI / 2;
    spare.position.set(0.14, spec.tailY - 0.14, halfL + 0.11);
    wheelsGroup.add(spare);
  }

  const undercarriageGroup = createUndercarriageGroup({
    width: spec.width,
    length: spec.length,
    groundClearance: spec.clearance,
    frontAxleZ,
    rearAxleZ,
    materials,
  });

  // ---------------------------------------------------------------------------
  // 7. LOD0 + LOD1 + LOD2 ASSEMBLY
  // ---------------------------------------------------------------------------
  const lod0 = new THREE.Group();
  lod0.name = 'lod0_chassis';
  lod0.add(bodyGroup, wheelsGroup, glassGroup, lightsGroup, interiorGroup, undercarriageGroup);

  const applyPosture = (target) => {
    if (condition === 'wrecked') {
      target.rotation.z = 0.055;
      target.position.y = -0.02;
    } else if (condition === 'on_blocks') {
      target.position.y = 0.2 - spec.clearance;
    } else if (condition === 'burned') {
      target.position.y = -(spec.wheelR * 0.42);
    } else if (condition === 'overturned') {
      target.rotation.z = Math.PI - 0.08;
      target.position.y = spec.height - 0.04;
    }
  };
  applyPosture(lod0);

  // LOD1: medium distance (exterior + simplified wheels without 3D tread blocks, interior, or crack layers)
  const lod1 = new THREE.Group();
  lod1.name = 'lod1_medium';
  lod1.add(paintMesh.clone(), trimMesh.clone(), rubberMesh.clone());
  for (const wp of wheelPositions) {
    if (condition === 'on_blocks') break;
    if (condition === 'wrecked' && wp.side > 0 && wp.z < 0) continue;
    const lw = createWheel(spec.wheelR, spec.wheelW, spec.wheelStyle, {
      side: wp.side,
      rimOnly: condition === 'burned',
      materials,
      includeBrake: false,
      includeTreadBlocks: false,
    });
    lw.position.set(wp.x, spec.wheelR, wp.z);
    lod1.add(lw);
  }
  applyPosture(lod1);

  // LOD2: far silhouette
  const lod2 = new THREE.Group();
  lod2.name = 'lod2_far';
  const hull2 = new THREE.Mesh(
    new THREE.BoxGeometry(spec.width * 0.96, spec.beltY - spec.clearance, spec.length * 0.96),
    paintMat,
  );
  hull2.position.y = spec.clearance + (spec.beltY - spec.clearance) * 0.5;
  const cab2 = new THREE.Mesh(
    new THREE.BoxGeometry(spec.width * 0.78, spec.height - spec.beltY, gh.rearBotZ - gh.windBotZ),
    paintMat,
  );
  cab2.position.set(0, spec.beltY + (spec.height - spec.beltY) * 0.5, (gh.windBotZ + gh.rearBotZ) * 0.5);
  lod2.add(hull2, cab2);
  applyPosture(lod2);

  const lod = new THREE.LOD();
  lod.addLevel(lod0, 0);
  lod.addLevel(lod1, 32);
  lod.addLevel(lod2, 74);
  root.add(lod);

  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(spec.width * 1.32, spec.length * 1.16),
    materials.contactShadowMat,
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.038;
  shadowPlane.renderOrder = 1;
  root.add(shadowPlane);

  const triCount = countGroupTriangles(lod0);

  root.userData = {
    vehicleType: normType,
    condition,
    wear,
    dust,
    glassImpacts: effectiveGlassImpacts,
    glassSeed,
    triangleCount: triCount,
    dimensions: { width: spec.width, height: spec.height, length: spec.length },
    collider: {
      halfW: spec.width * 0.5,
      height: spec.height,
      halfL: spec.length * 0.5,
    },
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
