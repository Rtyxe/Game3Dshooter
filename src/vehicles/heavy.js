import * as THREE from 'three';
import {
  createPaintMaterial,
  createVehicleLightMaterials,
  getSharedVehicleMaterials,
} from './materials.js';
import {
  createHeavyWheel,
  getWheelArchLinerGeometry,
  mergeNormalized,
  setVehicleLightsEnabled,
} from './parts.js';
import { buildLayeredGlassGroup } from './glass.js';
import { applyBodyDamageDeformation, getConditionDents } from './damage.js';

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
 * Creates a rounded heavy-duty truck fender profile or I-beam extrusion.
 */
function createIBeamRailGeometry(length, height = 0.24, flangeW = 0.085, webT = 0.022) {
  const hw = flangeW * 0.5;
  const hh = height * 0.5;
  const wt = webT * 0.5;
  const ft = 0.024;

  const s = new THREE.Shape();
  s.moveTo(-hw, -hh);
  s.lineTo(hw, -hh);
  s.lineTo(hw, -hh + ft);
  s.lineTo(wt, -hh + ft);
  s.lineTo(wt, hh - ft);
  s.lineTo(hw, hh - ft);
  s.lineTo(hw, hh);
  s.lineTo(-hw, hh);
  s.lineTo(-hw, hh - ft);
  s.lineTo(-wt, hh - ft);
  s.lineTo(-wt, -hh + ft);
  s.lineTo(-hw, -hh + ft);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: length,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -length * 0.5);
  return geo;
}

/**
 * Generates an elliptical domed cylinder (for fuel tanker vessels with dished end caps).
 */
function createEllipticalTankGeometry(radiusY, radiusX, length, segs = 28) {
  const halfBody = length * 0.41;
  const capDepth = length * 0.09;
  const pts = [];

  // Rear dished cap
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    const ang = t * (Math.PI * 0.5);
    pts.push(new THREE.Vector2(Math.sin(ang) * radiusY, -halfBody - Math.cos(ang) * capDepth));
  }
  // Cylindrical waist with intermediate rings for smooth shading
  for (let i = 0; i <= 5; i++) {
    pts.push(new THREE.Vector2(radiusY, THREE.MathUtils.lerp(-halfBody, halfBody, i / 5)));
  }
  // Front dished cap
  for (let i = 1; i <= 5; i++) {
    const t = i / 5;
    const ang = (1 - t) * (Math.PI * 0.5);
    pts.push(new THREE.Vector2(Math.sin(ang) * radiusY, halfBody + Math.cos(ang) * capDepth));
  }

  const geo = new THREE.LatheGeometry(pts, segs);
  geo.rotateX(Math.PI / 2);
  geo.scale(radiusX / radiusY, 1, 1);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a realistic multi-axle heavy truck ladder chassis (`createHeavyChassis`):
 * - Twin extruded I-beam longitudinal frame rails & crossmembers
 * - Heavy front steer axle + rear drive axles with differential pumpkins & driveshaft
 * - Multi-leaf stacked parabolic leaf springs + U-bolts + telescopic shock absorbers
 * - Air brake booster chambers, dual saddle fuel tanks with mounting straps, air reservoirs, battery box
 * - Under-chassis spare tire carrier, wheel chocks, side toolbox, rear tow hitch
 * - 10-hole heavy wheels with real 3D chevron tread blocks (dual rear wheels per rear axle!)
 *
 * @param {number} [axles=3] 2 or 3 axles
 * @param {number} [wheelbase=4.6] Distance from front steer axle to rear bogie midpoint
 * @param {object} [options]
 */
export function createHeavyChassis(axles = 3, wheelbase = 4.6, options = {}) {
  const {
    length = 8.2,
    width = 2.48,
    wheelR = 0.52,
    wheelW = 0.28,
    condition = 'intact',
    materials: passedMats = null,
    renderer = null,
    isSoftwareGl = false,
    includeTreadBlocks = true,
    isMilitary = false,
  } = options;

  const materials = passedMats || getSharedVehicleMaterials(renderer, isSoftwareGl);
  const group = new THREE.Group();
  group.name = 'heavy_chassis_root';

  const undercarriageGroup = new THREE.Group();
  undercarriageGroup.name = 'undercarriage';
  const wheelsGroup = new THREE.Group();
  wheelsGroup.name = 'wheels';

  const halfL = length * 0.5;
  const frameHalfW = 0.44;
  const railH = 0.24;
  const railCenterY = wheelR + 0.34;
  const railTopY = railCenterY + railH * 0.5;

  const frontAxleZ = -halfL + 1.38;
  const rearMidZ = frontAxleZ + wheelbase;
  const axleSpacing = 1.34;
  const rearAxleZs =
    axles >= 3
      ? [rearMidZ - axleSpacing * 0.5, rearMidZ + axleSpacing * 0.5]
      : [rearMidZ];
  const allAxleZs = [frontAxleZ, ...rearAxleZs];

  const chassisGeos = [];
  const steelGeos = [];
  const springGeos = [];
  const brassGeos = [];
  const trimGeos = [];

  // 1. Twin Extruded I-beam Longitudinal Frame Rails
  for (const s of [-1, 1]) {
    const rail = createIBeamRailGeometry(length * 0.92, railH, 0.085, 0.022);
    rail.translate(s * frameHalfW, railCenterY, 0.06);
    chassisGeos.push(rail);
  }

  // Crossmembers & gusset brackets
  const crossCount = Math.max(5, Math.round(length / 1.05));
  for (let i = 0; i < crossCount; i++) {
    const cz = THREE.MathUtils.lerp(-halfL + 0.46, halfL - 0.35, i / (crossCount - 1));
    const cross = new THREE.BoxGeometry(frameHalfW * 2 - 0.04, 0.16, 0.1);
    cross.translate(0, railCenterY, cz);
    chassisGeos.push(cross);
  }

  // Rear heavy cross-beam bumper & pintle tow hitch
  const rearCross = new THREE.BoxGeometry(width * 0.88, 0.18, 0.12);
  rearCross.translate(0, wheelR * 0.92, halfL - 0.12);
  chassisGeos.push(rearCross);
  const pintle = new THREE.TorusGeometry(0.065, 0.022, 6, 12);
  pintle.rotateY(Math.PI / 2);
  pintle.translate(0, railCenterY - 0.04, halfL - 0.02);
  chassisGeos.push(pintle);

  // 2. Axles, Differentials, Multi-Leaf Springs, Shock Absorbers & Air Brake Chambers
  for (let aIdx = 0; aIdx < allAxleZs.length; aIdx++) {
    const az = allAxleZs[aIdx];
    const isFront = aIdx === 0;
    const axleY = wheelR;

    const beam = new THREE.CylinderGeometry(isFront ? 0.055 : 0.075, isFront ? 0.055 : 0.075, width * 0.78, 10);
    beam.rotateZ(Math.PI / 2);
    beam.translate(0, axleY, az);
    chassisGeos.push(beam);

    if (!isFront) {
      const diff = new THREE.SphereGeometry(0.21, 10, 8);
      diff.scale(1.0, 0.95, 1.25);
      diff.translate(0, axleY, az);
      chassisGeos.push(diff);

      // Air brake booster chambers on rear axles
      for (const s of [-1, 1]) {
        const chamber = new THREE.CylinderGeometry(0.085, 0.085, 0.15, 10);
        chamber.rotateX(Math.PI / 2);
        chamber.translate(s * (frameHalfW + 0.18), axleY + 0.14, az - 0.14);
        steelGeos.push(chamber);
      }
    }

    // Multi-leaf parabolic leaf spring packs on left & right frame rails
    for (const s of [-1, 1]) {
      const sx = s * frameHalfW;
      const leafCount = isFront ? 5 : 7;
      for (let l = 0; l < leafCount; l++) {
        const leafLen = (isFront ? 1.15 : 1.28) - l * 0.12;
        const leaf = new THREE.BoxGeometry(0.085, 0.014, leafLen);
        leaf.translate(sx, axleY + 0.11 + l * 0.017, az);
        springGeos.push(leaf);
      }
      // Two vertical U-bolts + spring hanger brackets
      for (const uz of [-0.08, 0.08]) {
        const uBolt = new THREE.BoxGeometry(0.11, 0.14, 0.02);
        uBolt.translate(sx, axleY + 0.14, az + uz);
        steelGeos.push(uBolt);
      }
      for (const hz of [-0.55, 0.55]) {
        const hanger = new THREE.BoxGeometry(0.095, 0.18, 0.09);
        hanger.translate(sx, railCenterY - 0.12, az + hz);
        chassisGeos.push(hanger);
      }
      // Telescopic shock absorber
      const shock = new THREE.CylinderGeometry(0.026, 0.032, 0.34, 8);
      shock.rotateX(0.22);
      shock.translate(sx - s * 0.11, axleY + 0.22, az + 0.16);
      brassGeos.push(shock);
    }
  }

  // Longitudinal driveshaft + universal joints + transfer case
  const lastRearZ = rearAxleZs[rearAxleZs.length - 1];
  const shaftStartZ = frontAxleZ + 0.85;
  const mainShaft = new THREE.CylinderGeometry(0.052, 0.052, Math.max(1.2, lastRearZ - shaftStartZ), 8);
  mainShaft.rotateX(Math.PI / 2);
  mainShaft.translate(0, wheelR + 0.08, (shaftStartZ + lastRearZ) * 0.5);
  steelGeos.push(mainShaft);

  // Engine oil sump & transmission bellhousing under cab
  const sump = new THREE.BoxGeometry(0.56, 0.36, 1.15);
  sump.translate(0, wheelR + 0.18, frontAxleZ + 0.2);
  chassisGeos.push(sump);

  // 3. Saddle Fuel Tanks with Straps, Air Reservoirs, Battery Box, Toolbox, Wheel Chocks & Spare Wheel
  const midChasZ = (frontAxleZ + rearAxleZs[0]) * 0.5 + 0.15;
  // Left cylinder diesel tank + brushed aluminum mounting bands
  const fuelTankL = new THREE.CylinderGeometry(0.27, 0.27, 1.38, 14);
  fuelTankL.rotateX(Math.PI / 2);
  fuelTankL.translate(-(frameHalfW + 0.35), railCenterY - 0.08, midChasZ);
  steelGeos.push(fuelTankL);
  for (const sz of [-0.42, 0.42]) {
    const strap = new THREE.TorusGeometry(0.28, 0.014, 6, 16);
    strap.translate(-(frameHalfW + 0.35), railCenterY - 0.08, midChasZ + sz);
    chassisGeos.push(strap);
  }
  const fillerCap = new THREE.CylinderGeometry(0.055, 0.055, 0.04, 10);
  fillerCap.translate(-(frameHalfW + 0.35), railCenterY + 0.2, midChasZ - 0.38);
  steelGeos.push(fillerCap);

  // Right side battery box, compressed air tanks, and steel toolbox
  const batBox = new THREE.BoxGeometry(0.46, 0.34, 0.58);
  batBox.translate(frameHalfW + 0.28, railCenterY - 0.08, midChasZ - 0.38);
  chassisGeos.push(batBox);

  const airTank1 = new THREE.CylinderGeometry(0.11, 0.11, 0.68, 10);
  airTank1.rotateX(Math.PI / 2);
  airTank1.translate(frameHalfW + 0.26, railCenterY - 0.14, midChasZ + 0.32);
  const airTank2 = new THREE.CylinderGeometry(0.11, 0.11, 0.68, 10);
  airTank2.rotateX(Math.PI / 2);
  airTank2.translate(frameHalfW + 0.26, railCenterY + 0.08, midChasZ + 0.32);
  steelGeos.push(airTank1, airTank2);

  // Under-rail toolbox + bright yellow wheel chocks in carrier rack
  const toolBox = new THREE.BoxGeometry(0.42, 0.34, 0.64);
  toolBox.translate(-(frameHalfW + 0.32), railCenterY - 0.08, midChasZ - 1.05);
  trimGeos.push(toolBox);

  // Spare tire stowed on right side behind cab / under bed
  const spareWheel = createHeavyWheel(wheelR * 0.94, wheelW * 0.94, {
    side: 1,
    rimOnly: condition === 'burned',
    materials,
    includeBrake: false,
    includeTreadBlocks: false,
  });
  spareWheel.rotation.z = Math.PI / 2;
  spareWheel.position.set(0, railCenterY - 0.15, midChasZ + 0.1);
  wheelsGroup.add(spareWheel);

  // 4. Heavy 10-hole Wheels with real 3D tread lugs (2 front single + dual rear wheels per rear axle!)
  const rimOnly = condition === 'burned';
  // Front steer axle wheels
  for (const s of [-1, 1]) {
    const isFlat = condition === 'shot' && s === -1;
    const fw = createHeavyWheel(wheelR, wheelW, {
      side: s,
      flat: isFlat,
      rimOnly,
      materials,
      includeBrake: true,
      includeTreadBlocks,
    });
    fw.position.set(s * (width * 0.5 - wheelW * 0.48), wheelR + (isFlat ? -wheelR * 0.14 : 0), frontAxleZ);
    if (condition === 'wrecked' || condition === 'shot') fw.rotation.y = 0.14;
    wheelsGroup.add(fw);
  }

  // Rear dual tandem wheels (4 wheels per rear axle = 8 rear wheels on 3-axle trucks!)
  for (let rIdx = 0; rIdx < rearAxleZs.length; rIdx++) {
    const rz = rearAxleZs[rIdx];
    for (const s of [-1, 1]) {
      const isFlatOuter = condition === 'shot' && rIdx === 0 && s === 1;
      const outer = createHeavyWheel(wheelR, wheelW, {
        side: s,
        flat: isFlatOuter,
        rimOnly,
        materials,
        includeBrake: true,
        includeTreadBlocks,
        isDualInner: false,
      });
      outer.position.set(s * (width * 0.5 - wheelW * 0.44), wheelR + (isFlatOuter ? -wheelR * 0.14 : 0), rz);

      const inner = createHeavyWheel(wheelR, wheelW, {
        side: s,
        flat: false,
        rimOnly,
        materials,
        includeBrake: false,
        includeTreadBlocks: isMilitary ? includeTreadBlocks : false,
        isDualInner: true,
      });
      inner.position.set(s * (width * 0.5 - wheelW * 1.48), wheelR, rz);

      wheelsGroup.add(outer, inner);
    }
  }

  // Merge static undercarriage geometry cleanly
  const chassisMesh = new THREE.Mesh(mergeNormalized(chassisGeos), materials.undercarriageMat);
  chassisMesh.castShadow = true;
  chassisMesh.receiveShadow = true;
  const steelMesh = new THREE.Mesh(mergeNormalized(steelGeos), materials.brushedSteelMat);
  steelMesh.castShadow = true;
  const springMesh = new THREE.Mesh(mergeNormalized(springGeos), materials.rustySteelMat);
  const brassMesh = new THREE.Mesh(mergeNormalized(brassGeos), materials.suspensionSpringMat);
  const trimMesh = new THREE.Mesh(mergeNormalized(trimGeos), materials.trimPlasticMat);
  for (const g of [...chassisGeos, ...steelGeos, ...springGeos, ...brassGeos, ...trimGeos]) g.dispose();

  undercarriageGroup.add(chassisMesh, steelMesh, springMesh, brassMesh, trimMesh);
  group.add(undercarriageGroup, wheelsGroup);

  return {
    group,
    undercarriageGroup,
    wheelsGroup,
    frontAxleZ,
    rearAxleZs,
    allAxleZs,
    railTopY,
    railCenterY,
    frameHalfW,
    halfL,
    length,
    width,
    wheelR,
    wheelW,
  };
}

/**
 * Shared heavy cab builder (conventional rounded hood, cabover flatnose, or angular military hood):
 * - Multi-part sculpted hood, wheel fenders, inner liners, rubber mudflaps
 * - Perforated radiator grille, heavy C-channel steel bumper with tow shackles & headlights
 * - Two-piece split windshield, side door windows, rear glass via buildLayeredGlassGroup
 * - Twin vertical chrome exhaust stacks with perforated heat shields, snorkel, roof horns, dual mirrors
 * - Cab interior: 4-spoke truck wheel, dashboard, shifter/handbrake levers, twin air-ride seats, sleeper bunk
 */
function buildHeavyCab({
  style = 'conventional', // 'conventional' | 'cabover' | 'military'
  chassis,
  paintMat,
  lightMats,
  materials,
  condition,
  glassImpacts,
  glassSeed,
  dents,
  plateText = 'TRK 904',
}) {
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'body';
  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'interior';
  const lightsGroup = new THREE.Group();
  lightsGroup.name = 'lights';

  const paintGeos = [];
  const trimGeos = [];
  const chromeGeos = [];
  const steelGeos = [];
  const rubberGeos = [];
  const mirrorGeos = [];
  const linerGeos = [];
  const glassPanes = [];
  const headGeos = [];
  const tailGeos = [];
  const indGeos = [];

  const halfL = chassis.halfL;
  const cabW = chassis.width * 0.9;
  const cabHalfW = cabW * 0.5;
  const floorY = chassis.railTopY + 0.08;
  const beltY = floorY + 0.88;
  const cabTopY = floorY + (style === 'cabover' ? 1.88 : 1.72);
  const cabFrontZ = -halfL + 0.08;
  const isCabover = style === 'cabover';
  const isMilitary = style === 'military';

  const hoodLen = isCabover ? 0.14 : isMilitary ? 1.12 : 1.04;
  const windBotZ = cabFrontZ + hoodLen;
  const windTopZ = windBotZ + (isCabover ? 0.14 : 0.24);
  const cabBackZ = windBotZ + (isCabover ? 1.48 : 1.42);
  const cabCoreLen = cabBackZ - windBotZ;

  // 1. Heavy Front C-Channel Bumper + Tow Shackles + Radiator Bullbar (for military)
  const bumperY = chassis.railCenterY - 0.04;
  const bumper = new THREE.BoxGeometry(chassis.width * 0.96, 0.26, 0.18);
  bumper.translate(0, bumperY, cabFrontZ - 0.06);
  if (isMilitary) trimGeos.push(bumper);
  else steelGeos.push(bumper);

  for (const s of [-1, 1]) {
    const shackle = new THREE.TorusGeometry(0.055, 0.018, 6, 10);
    shackle.rotateY(Math.PI / 2);
    shackle.translate(s * 0.42, bumperY - 0.02, cabFrontZ - 0.16);
    steelGeos.push(shackle);

    // Entry steps + vertical grab handles behind front wheel arch
    const stepZ = isCabover ? cabFrontZ + 0.44 : windBotZ + 0.42;
    for (let st = 0; st < 2; st++) {
      const step = new THREE.BoxGeometry(0.18, 0.032, 0.44);
      step.translate(s * (cabHalfW - 0.04), chassis.wheelR - 0.06 + st * 0.26, stepZ);
      steelGeos.push(step);
    }
    const grab = new THREE.CylinderGeometry(0.015, 0.015, 0.88, 6);
    grab.translate(s * (cabHalfW + 0.03), beltY + 0.08, cabBackZ - 0.14);
    if (isMilitary) trimGeos.push(grab);
    else chromeGeos.push(grab);
  }

  // 2. Front Nose / Hood / Fenders + Wheel Arch Liners + Mudflaps
  if (!isCabover) {
    const noseW = cabW * 0.62;
    const noseH = beltY - floorY + 0.04;
    const hoodGeo = new THREE.BoxGeometry(noseW, noseH, hoodLen, 4, 2, 4);
    const hPos = hoodGeo.attributes.position;
    for (let i = 0; i < hPos.count; i++) {
      let x = hPos.getX(i);
      let y = hPos.getY(i);
      const z = hPos.getZ(i);
      const tFront = 0.5 - z / hoodLen; // 0 rear -> 1 front
      if (y > 0) {
        // Gentle crowned slope forward
        y -= tFront * (isMilitary ? 0.03 : 0.09);
        const cx = Math.abs(x) / (noseW * 0.5);
        y += (1 - cx * cx) * (isMilitary ? 0.01 : 0.045);
      }
      x *= 1 - tFront * (isMilitary ? 0.04 : 0.08);
      hPos.setXYZ(i, x, y, z);
    }
    hPos.needsUpdate = true;
    hoodGeo.computeVertexNormals();
    hoodGeo.translate(0, floorY + noseH * 0.5 - 0.04, cabFrontZ + hoodLen * 0.5);
    applyBodyDamageDeformation(hoodGeo, { dents });
    paintGeos.push(hoodGeo);

    // Sculpted side fenders over front wheels (sloped lower than hood crown, clean semicircular arch)
    const fDepth = 0.28;
    const archR = chassis.wheelR * 1.2;
    const fz0 = Math.min(cabFrontZ + 0.04, chassis.frontAxleZ - archR - 0.12);
    const fz1 = Math.max(windBotZ + 0.08, chassis.frontAxleZ + archR + 0.12);
    const fenderBaseY = chassis.wheelR + 0.02;
    const fenderTopY = beltY - (isMilitary ? 0.18 : 0.24);

    for (const s of [-1, 1]) {
      const fShape = new THREE.Shape();
      fShape.moveTo(fz0, fenderBaseY);
      fShape.lineTo(fz0, fenderTopY - 0.12);
      fShape.quadraticCurveTo(fz0 + 0.1, fenderTopY, fz0 + 0.32, fenderTopY);
      fShape.lineTo(fz1, fenderTopY);
      fShape.lineTo(fz1, fenderBaseY);
      fShape.lineTo(chassis.frontAxleZ + archR, fenderBaseY);
      fShape.absarc(chassis.frontAxleZ, chassis.wheelR, archR, 0, Math.PI, false);
      fShape.lineTo(fz0, fenderBaseY);

      const fGeo = new THREE.ExtrudeGeometry(fShape, {
        depth: fDepth,
        bevelEnabled: true,
        bevelSegments: 2,
        bevelSize: 0.02,
        bevelThickness: 0.02,
        curveSegments: 14,
      });
      fGeo.rotateY(-Math.PI / 2);
      fGeo.translate(fDepth * 0.5, 0, 0);

      // Normalize UVs cleanly so paint micro-grain matches cab
      const fPos = fGeo.attributes.position;
      const fUv = fGeo.attributes.uv;
      for (let i = 0; i < fPos.count; i++) {
        fUv.setXY(
          i,
          THREE.MathUtils.clamp((fPos.getZ(i) - fz0) / Math.max(0.5, fz1 - fz0), 0, 1),
          THREE.MathUtils.clamp(fPos.getY(i) / 2.2, 0, 1),
        );
      }
      fUv.needsUpdate = true;

      fGeo.translate(s * (cabHalfW - fDepth * 0.5), 0, 0);
      paintGeos.push(fGeo);

      const liner = getWheelArchLinerGeometry(archR * 0.96, chassis.wheelW + 0.18).clone();
      if (s < 0) liner.rotateY(Math.PI);
      liner.translate(s * (cabHalfW - 0.16), chassis.wheelR, chassis.frontAxleZ);
      linerGeos.push(liner);
    }
  } else {
    // Cabover lower fascia below windshield
    const fascia = new THREE.BoxGeometry(cabW - 0.04, beltY - floorY + 0.12, 0.32);
    fascia.translate(0, (beltY + floorY) * 0.5 - 0.02, cabFrontZ + 0.16);
    applyBodyDamageDeformation(fascia, { dents });
    paintGeos.push(fascia);
  }

  // Radiator Grille + Chrome/Dark Frame + Horizontal Slats + Emblem
  const grilleW = isCabover ? cabW * 0.72 : cabW * 0.52;
  const grilleH = isCabover ? 0.44 : 0.62;
  const grilleY = isCabover ? floorY + 0.34 : floorY + 0.44;
  const grilleZ = cabFrontZ + 0.02;

  const gSurround = new THREE.BoxGeometry(grilleW + 0.06, grilleH + 0.05, 0.06);
  gSurround.translate(0, grilleY, grilleZ);
  if (isMilitary) trimGeos.push(gSurround);
  else chromeGeos.push(gSurround);

  const gBack = new THREE.BoxGeometry(grilleW, grilleH, 0.07);
  gBack.translate(0, grilleY, grilleZ - 0.005);
  rubberGeos.push(gBack);

  const slatCount = 5;
  for (let i = 0; i < slatCount; i++) {
    const sy = grilleY - grilleH * 0.36 + (i / (slatCount - 1)) * grilleH * 0.72;
    const slat = new THREE.BoxGeometry(grilleW - 0.02, 0.022, 0.08);
    slat.translate(0, sy, grilleZ - 0.01);
    if (isMilitary) trimGeos.push(slat);
    else chromeGeos.push(slat);
  }

  // Military brush guard
  if (isMilitary) {
    for (const bx of [-0.55, 0, 0.55]) {
      const post = new THREE.CylinderGeometry(0.022, 0.022, 0.75, 6);
      post.translate(bx, grilleY, cabFrontZ - 0.12);
      trimGeos.push(post);
    }
    for (const by of [grilleY - 0.22, grilleY + 0.05, grilleY + 0.3]) {
      const bar = new THREE.CylinderGeometry(0.018, 0.018, cabW * 0.85, 6);
      bar.rotateZ(Math.PI / 2);
      bar.translate(0, by, cabFrontZ - 0.12);
      trimGeos.push(bar);
    }
  }

  // 3. Cab Enclosure (Lower Door/Wall Panels, Cab Back, Cambered Roof + Sun Visor + Pillars)
  const lowerCab = new THREE.BoxGeometry(cabW, beltY - floorY + 0.06, cabCoreLen);
  lowerCab.translate(0, (beltY + floorY) * 0.5 - 0.02, windBotZ + cabCoreLen * 0.5);
  applyBodyDamageDeformation(lowerCab, { dents });
  paintGeos.push(lowerCab);

  const cabRearWall = new THREE.BoxGeometry(cabW - 0.06, cabTopY - beltY + 0.04, 0.12);
  cabRearWall.translate(0, (cabTopY + beltY) * 0.5, cabBackZ - 0.06);
  paintGeos.push(cabRearWall);

  // Rounded Cab Roof + External Sun Visor + Amber Clearance Lights
  const roofW = cabW - 0.14;
  const roofLen = cabBackZ - windTopZ + 0.08;
  const cabRoof = new THREE.BoxGeometry(roofW, 0.1, roofLen, 4, 1, 2);
  const rPos = cabRoof.attributes.position;
  for (let i = 0; i < rPos.count; i++) {
    const rx = rPos.getX(i);
    const nx = Math.min(1, Math.abs(rx) / (roofW * 0.5));
    rPos.setY(i, rPos.getY(i) + (1 - nx * nx) * 0.045);
  }
  rPos.needsUpdate = true;
  cabRoof.computeVertexNormals();
  cabRoof.translate(0, cabTopY, (windTopZ + cabBackZ) * 0.5);
  paintGeos.push(cabRoof);

  // Sun visor brow above windshield
  const visor = new THREE.BoxGeometry(roofW + 0.02, 0.024, 0.24);
  visor.rotateX(0.32);
  visor.translate(0, cabTopY - 0.01, windTopZ - 0.12);
  if (isMilitary) paintGeos.push(visor);
  else trimGeos.push(visor);

  // Pillars + Door seams + Chrome Door Handles
  for (const s of [-1, 1]) {
    const xBot = s * (cabHalfW - 0.05);
    const xTop = s * (roofW * 0.5 - 0.04);

    // Angled A-pillar
    const aDir = new THREE.Vector3(xTop - xBot, cabTopY - beltY, windTopZ - windBotZ);
    const aLen = aDir.length();
    const aPillar = new THREE.CylinderGeometry(0.032, 0.036, aLen, 8);
    const aMid = new THREE.Vector3((xBot + xTop) * 0.5, (beltY + cabTopY) * 0.5, (windBotZ + windTopZ) * 0.5);
    const aQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), aDir.normalize());
    aPillar.applyMatrix4(new THREE.Matrix4().compose(aMid, aQuat, new THREE.Vector3(1, 1, 1)));
    paintGeos.push(aPillar);

    // B-pillar
    const bPillar = new THREE.BoxGeometry(0.08, cabTopY - beltY, 0.16);
    bPillar.translate(s * (roofW * 0.5 - 0.02), (cabTopY + beltY) * 0.5, windBotZ + cabCoreLen * 0.72);
    paintGeos.push(bPillar);

    // Door seam frame + rubber belt seal + pull handle
    const doorPanel = new THREE.BoxGeometry(0.025, beltY - floorY - 0.1, cabCoreLen * 0.68);
    doorPanel.translate(s * (cabHalfW + 0.002), (beltY + floorY) * 0.5 + 0.02, windBotZ + cabCoreLen * 0.38);
    paintGeos.push(doorPanel);

    const handle = new THREE.BoxGeometry(0.032, 0.032, 0.14);
    handle.translate(s * (cabHalfW + 0.018), beltY - 0.14, windBotZ + cabCoreLen * 0.62);
    if (isMilitary) trimGeos.push(handle);
    else chromeGeos.push(handle);

    const doorSeal = new THREE.BoxGeometry(0.03, 0.03, cabCoreLen * 0.68);
    doorSeal.translate(s * (cabHalfW - 0.015), beltY + 0.015, windBotZ + cabCoreLen * 0.38);
    rubberGeos.push(doorSeal);

    // Dual West-Coast Truck Mirrors (main rectangular + round convex lower spotter) on tubular C-brackets
    const mArmTop = new THREE.CylinderGeometry(0.012, 0.012, 0.28, 6);
    mArmTop.rotateZ(Math.PI / 2);
    mArmTop.translate(s * (cabHalfW + 0.12), cabTopY - 0.14, windBotZ + 0.12);
    const mArmBot = new THREE.CylinderGeometry(0.012, 0.012, 0.28, 6);
    mArmBot.rotateZ(Math.PI / 2);
    mArmBot.translate(s * (cabHalfW + 0.12), beltY + 0.08, windBotZ + 0.12);
    const mMain = new THREE.BoxGeometry(0.045, 0.34, 0.15);
    mMain.translate(s * (cabHalfW + 0.24), beltY + 0.34, windBotZ + 0.12);
    const mSpot = new THREE.CylinderGeometry(0.07, 0.07, 0.035, 10);
    mSpot.rotateX(Math.PI / 2);
    mSpot.translate(s * (cabHalfW + 0.24), beltY + 0.12, windBotZ + 0.12);
    if (isMilitary) trimGeos.push(mArmTop, mArmBot, mMain, mSpot);
    else chromeGeos.push(mArmTop, mArmBot, mMain, mSpot);

    const mGlass = new THREE.PlaneGeometry(0.12, 0.3);
    mGlass.rotateY(Math.PI);
    mGlass.translate(s * (cabHalfW + 0.24), beltY + 0.34, windBotZ + 0.2);
    mirrorGeos.push(mGlass);
  }

  // Center windshield mullion separating 2-piece flat/angled truck windshield
  const mullion = new THREE.BoxGeometry(0.055, cabTopY - beltY + 0.04, 0.055);
  mullion.rotateX(Math.atan2(windTopZ - windBotZ, cabTopY - beltY));
  mullion.translate(0, (cabTopY + beltY) * 0.5, (windBotZ + windTopZ) * 0.5);
  rubberGeos.push(mullion);

  // Two-piece Laminated Windshield + Tempered Side Door Windows + Rear Sleeper Window
  const winW = (roofW * 0.5 - 0.08);
  const winH = cabTopY - beltY - 0.04;
  const tilt = Math.atan2(windTopZ - windBotZ, cabTopY - beltY);
  for (const s of [-1, 1]) {
    const wp = new THREE.BoxGeometry(winW, winH, 0.012);
    wp.rotateX(tilt);
    wp.translate(s * (winW * 0.5 + 0.03), (cabTopY + beltY) * 0.5, (windBotZ + windTopZ) * 0.5);
    glassPanes.push({ geo: wp, glassType: 'laminated', sideTag: 'windshield' });

    // Wipers
    const wiper = new THREE.BoxGeometry(0.42, 0.018, 0.02);
    wiper.rotateZ(s * 0.12);
    wiper.translate(s * 0.42, beltY + 0.06, windBotZ - 0.02);
    rubberGeos.push(wiper);

    // Door tempered glass
    const doorWin = new THREE.BoxGeometry(0.012, winH - 0.04, cabCoreLen * 0.6);
    doorWin.translate(s * (cabHalfW - 0.04), (cabTopY + beltY) * 0.5, windBotZ + cabCoreLen * 0.38);
    glassPanes.push({ geo: doorWin, glassType: 'tempered', sideTag: s < 0 ? 'front_left' : 'front_right' });
  }

  const rearWin = new THREE.BoxGeometry(cabW * 0.42, winH * 0.52, 0.014);
  rearWin.translate(0, beltY + winH * 0.48, cabBackZ + 0.005);
  glassPanes.push({ geo: rearWin, glassType: 'laminated', sideTag: 'rear' });

  // 4. Twin Vertical Exhaust Stacks with Perforated Heat Shields + Air Cleaner Snorkel + Air Horns
  for (const s of [-1, 1]) {
    if (s === -1 || !isMilitary) {
      const stack = new THREE.CylinderGeometry(0.052, 0.052, cabTopY - floorY + 0.65, 10);
      stack.translate(s * (cabHalfW + 0.05), (cabTopY + floorY) * 0.5 + 0.25, cabBackZ - 0.08);
      // Curved top flap/tip
      const tip = new THREE.CylinderGeometry(0.056, 0.052, 0.22, 10);
      tip.rotateX(-0.28);
      tip.translate(s * (cabHalfW + 0.05), cabTopY + 0.62, cabBackZ - 0.04);
      // Heat shield sleeve
      const shield = new THREE.CylinderGeometry(0.072, 0.072, 1.05, 10, 1, true, -Math.PI * 0.6, Math.PI * 1.2);
      shield.translate(s * (cabHalfW + 0.05), beltY + 0.18, cabBackZ - 0.08);
      if (isMilitary) trimGeos.push(stack, tip, shield);
      else chromeGeos.push(stack, tip, shield);
    }

    // Roof twin air horns
    const horn = new THREE.CylinderGeometry(0.042, 0.018, 0.44, 10);
    horn.rotateX(Math.PI / 2);
    horn.translate(s * 0.42, cabTopY + 0.09, windTopZ + 0.28);
    if (isMilitary) trimGeos.push(horn);
    else chromeGeos.push(horn);
  }

  // Right-side cylindrical air cleaner canister + snorkel pipe
  const airCan = new THREE.CylinderGeometry(0.14, 0.14, 0.48, 12);
  airCan.translate(cabHalfW - 0.04, beltY - 0.16, windBotZ - 0.16);
  const snorkel = new THREE.CylinderGeometry(0.044, 0.044, cabTopY - beltY + 0.35, 8);
  snorkel.translate(cabHalfW + 0.03, beltY + 0.42, windBotZ - 0.12);
  trimGeos.push(airCan, snorkel);

  // Whip antenna
  const antenna = new THREE.CylinderGeometry(0.004, 0.008, 1.05, 6);
  antenna.translate(-cabHalfW + 0.05, cabTopY + 0.52, cabBackZ - 0.16);
  trimGeos.push(antenna);

  // 5. Rear Wheel Fenders + Rubber Mudflaps on Drive Axles
  for (const rz of chassis.rearAxleZs) {
    for (const s of [-1, 1]) {
      const fArch = new THREE.CylinderGeometry(
        chassis.wheelR * 1.18,
        chassis.wheelR * 1.18,
        chassis.wheelW * 2.15,
        14,
        1,
        true,
        0,
        Math.PI,
      );
      fArch.rotateZ(Math.PI / 2);
      fArch.translate(s * (chassis.width * 0.5 - chassis.wheelW * 0.96), chassis.wheelR, rz);
      trimGeos.push(fArch);
    }
  }
  const lastRz = chassis.rearAxleZs[chassis.rearAxleZs.length - 1];
  for (const s of [-1, 1]) {
    const flap = new THREE.BoxGeometry(chassis.wheelW * 2.05, 0.42, 0.025);
    flap.translate(s * (chassis.width * 0.5 - chassis.wheelW * 0.96), chassis.wheelR * 0.52, lastRz + chassis.wheelR + 0.16);
    rubberGeos.push(flap);
  }

  // 6. Headlights, Clearance Roof Markers, Rear Taillights, License Plate
  for (const s of [-1, 1]) {
    const lx = s * (cabHalfW - 0.28);
    const hlY = isCabover ? floorY + 0.18 : floorY + 0.24;
    const hBowl = new THREE.BoxGeometry(0.28, 0.16, 0.06);
    hBowl.translate(lx, hlY, cabFrontZ - 0.01);
    chromeGeos.push(hBowl);

    const hLens = new THREE.BoxGeometry(0.22, 0.12, 0.03);
    hLens.translate(lx - s * 0.02, hlY, cabFrontZ - 0.03);
    headGeos.push(hLens);

    const fInd = new THREE.BoxGeometry(0.06, 0.12, 0.035);
    fInd.translate(lx + s * 0.11, hlY, cabFrontZ - 0.02);
    indGeos.push(fInd);

    // Rear taillight housing on chassis crossmember
    const tLens = new THREE.BoxGeometry(0.32, 0.12, 0.04);
    tLens.translate(s * (chassis.width * 0.35), chassis.wheelR * 0.92, halfL - 0.04);
    tailGeos.push(tLens);
  }

  // 5 amber roof clearance lights
  for (let c = -2; c <= 2; c++) {
    const marker = new THREE.BoxGeometry(0.08, 0.045, 0.06);
    marker.translate(c * 0.26, cabTopY + 0.055, windTopZ + 0.03);
    indGeos.push(marker);
  }

  // Front & rear license plates
  const plateGeo = new THREE.BoxGeometry(0.46, 0.12, 0.02);
  const fPlate = new THREE.Mesh(plateGeo, materials.heavyPlateMat || materials.plateMat);
  fPlate.position.set(0, bumperY, cabFrontZ - 0.16);
  const rPlate = new THREE.Mesh(plateGeo, materials.heavyPlateMat || materials.plateMat);
  rPlate.position.set(-0.48, chassis.wheelR * 0.92, halfL - 0.05);
  bodyGroup.add(fPlate, rPlate);

  // 7. Heavy Cab Interior (Dashboard, 4-Spoke Truck Wheel, Air-Brake Levers, Twin Seats)
  const intDark = [];
  const intSeat = [];
  const dash = new THREE.BoxGeometry(cabW * 0.86, 0.34, 0.42);
  dash.translate(0, floorY + 0.66, windBotZ + 0.22);
  intDark.push(dash);

  const swCol = new THREE.CylinderGeometry(0.03, 0.03, 0.36, 8);
  swCol.rotateX(0.42);
  swCol.translate(-cabHalfW * 0.46, floorY + 0.72, windBotZ + 0.38);
  const swRing = new THREE.TorusGeometry(0.21, 0.022, 8, 18);
  swRing.rotateX(0.42);
  swRing.translate(-cabHalfW * 0.46, floorY + 0.88, windBotZ + 0.46);
  const shiftStick = new THREE.CylinderGeometry(0.014, 0.018, 0.45, 6);
  shiftStick.rotateX(0.15);
  shiftStick.translate(-0.08, floorY + 0.42, windBotZ + 0.56);
  intDark.push(swCol, swRing, shiftStick);

  for (const s of [-1, 1]) {
    const sx = s * cabHalfW * 0.46;
    const cushion = new THREE.BoxGeometry(0.46, 0.14, 0.48);
    cushion.translate(sx, floorY + 0.34, windBotZ + 0.82);
    const back = new THREE.BoxGeometry(0.44, 0.68, 0.12);
    back.rotateX(0.14);
    back.translate(sx, floorY + 0.68, windBotZ + 1.05);
    intSeat.push(cushion, back);
  }

  const intDarkMesh = new THREE.Mesh(mergeNormalized(intDark), materials.interiorDarkMat);
  const intSeatMesh = new THREE.Mesh(mergeNormalized(intSeat), materials.interiorSeatMat);
  for (const g of [...intDark, ...intSeat]) g.dispose();
  interiorGroup.add(intDarkMesh, intSeatMesh);

  // Merge static cab batches
  const paintMesh = new THREE.Mesh(mergeNormalized(paintGeos), paintMat);
  paintMesh.castShadow = true;
  paintMesh.receiveShadow = true;
  const trimMesh = new THREE.Mesh(mergeNormalized(trimGeos), materials.trimPlasticMat);
  trimMesh.castShadow = true;
  const steelMesh = new THREE.Mesh(mergeNormalized(steelGeos), materials.brushedSteelMat);
  steelMesh.castShadow = true;
  const rubberMesh = new THREE.Mesh(mergeNormalized(rubberGeos), materials.rubberGasketMat);
  bodyGroup.add(paintMesh, trimMesh, steelMesh, rubberMesh);

  let chromeMesh = null;
  if (chromeGeos.length > 0) {
    chromeMesh = new THREE.Mesh(mergeNormalized(chromeGeos), materials.chromeMat);
    chromeMesh.castShadow = true;
    bodyGroup.add(chromeMesh);
  }
  if (mirrorGeos.length > 0) {
    bodyGroup.add(new THREE.Mesh(mergeNormalized(mirrorGeos), materials.mirrorGlassMat));
  }
  if (linerGeos.length > 0) {
    bodyGroup.add(new THREE.Mesh(mergeNormalized(linerGeos), materials.wheelWellMat));
  }
  for (const g of [...paintGeos, ...trimGeos, ...chromeGeos, ...steelGeos, ...rubberGeos, ...mirrorGeos, ...linerGeos]) {
    g.dispose();
  }

  // Multi-layer glass
  const glassGroup = buildLayeredGlassGroup(glassPanes, materials, {
    condition,
    globalImpacts: glassImpacts,
    globalSeed: glassSeed,
  });

  // Lightweight opaque-tinted fallback glass for LOD1
  const lod1GlassGeos = glassPanes.map((p) => p.geo.clone());
  const lod1GlassMesh =
    lod1GlassGeos.length > 0
      ? new THREE.Mesh(mergeNormalized(lod1GlassGeos), materials.glassBaseMat || materials.trimPlasticMat)
      : null;
  for (const g of lod1GlassGeos) g.dispose();

  // Lights
  const headMesh = new THREE.Mesh(mergeNormalized(headGeos), lightMats.headlightMat);
  const tailMesh = new THREE.Mesh(mergeNormalized(tailGeos), lightMats.taillightMat);
  const indMesh = new THREE.Mesh(mergeNormalized(indGeos), lightMats.indicatorMat);
  for (const g of [...headGeos, ...tailGeos, ...indGeos]) g.dispose();

  const beam = new THREE.SpotLight('#FFF2CC', 11, 34, Math.PI / 4.5, 0.58, 1.5);
  beam.position.set(0, floorY + 0.35, cabFrontZ - 0.14);
  beam.target.position.set(0, 0.1, cabFrontZ - 14);
  beam.visible = false;
  lightsGroup.add(headMesh, tailMesh, indMesh, beam, beam.target);

  return {
    bodyGroup,
    interiorGroup,
    lightsGroup,
    glassGroup,
    paintMesh,
    trimMesh,
    steelMesh,
    rubberMesh,
    chromeMesh,
    lod1GlassMesh,
    headMesh,
    tailMesh,
    cabBackZ,
    cabTopY,
    spotLights: [beam],
  };
}

/**
 * Finalizes LOD0, LOD1, LOD2, contact shadow, and standardized userData on any heavy truck.
 */
function assembleHeavyTruck({
  name,
  vehicleType,
  chassis,
  cab,
  cargoGroup,
  lod1CargoClone = null,
  paintMat,
  lightMats,
  materials,
  condition,
  wear,
  dust,
  glassImpacts,
  glassSeed,
  height,
  lightsOn,
}) {
  const root = new THREE.Group();
  root.name = name;

  const lod0 = new THREE.Group();
  lod0.name = 'lod0_heavy';
  lod0.add(
    cab.bodyGroup,
    cab.interiorGroup,
    cab.lightsGroup,
    cab.glassGroup,
    chassis.undercarriageGroup,
    chassis.wheelsGroup,
  );
  if (cargoGroup) lod0.add(cargoGroup);

  const applyPosture = (target) => {
    if (condition === 'burned') {
      target.position.y = -chassis.wheelR * 0.38;
    } else if (condition === 'overturned') {
      target.rotation.z = Math.PI / 2 - 0.06;
      target.position.set(0, chassis.width * 0.5 - 0.04, 0);
    }
  };
  applyPosture(lod0);

  // Enable lights if requested
  for (const sp of cab.spotLights) {
    sp.visible = Boolean(lightsOn && condition !== 'burned');
  }

  // LOD1: medium detail (cab body + bumper/grille/chrome/glass/lights + cargo + simplified wheels)
  const lod1 = new THREE.Group();
  lod1.name = 'lod1_heavy_med';
  lod1.add(
    cab.paintMesh.clone(),
    cab.trimMesh.clone(),
    cab.steelMesh.clone(),
    cab.rubberMesh.clone(),
    cab.headMesh.clone(),
    cab.tailMesh.clone(),
  );
  if (cab.chromeMesh) lod1.add(cab.chromeMesh.clone());
  if (cab.lod1GlassMesh) lod1.add(cab.lod1GlassMesh.clone());
  if (lod1CargoClone) lod1.add(lod1CargoClone);
  else if (cargoGroup) lod1.add(cargoGroup.clone());
  for (let aIdx = 0; aIdx < chassis.allAxleZs.length; aIdx++) {
    const az = chassis.allAxleZs[aIdx];
    for (const s of [-1, 1]) {
      const lw = createHeavyWheel(chassis.wheelR, chassis.wheelW, {
        side: s,
        rimOnly: condition === 'burned',
        materials,
        includeBrake: false,
        includeTreadBlocks: false,
      });
      lw.position.set(s * (chassis.width * 0.5 - chassis.wheelW * 0.44), chassis.wheelR, az);
      lod1.add(lw);
    }
  }
  applyPosture(lod1);

  // LOD2: far silhouette
  const lod2 = new THREE.Group();
  lod2.name = 'lod2_heavy_far';
  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(chassis.width * 0.94, height - chassis.wheelR * 0.5, chassis.length * 0.96),
    paintMat,
  );
  hull.position.y = chassis.wheelR * 0.5 + (height - chassis.wheelR * 0.5) * 0.5;
  lod2.add(hull);
  applyPosture(lod2);

  const lod = new THREE.LOD();
  lod.addLevel(lod0, 0);
  lod.addLevel(lod1, 48);
  lod.addLevel(lod2, 96);
  root.add(lod);

  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(chassis.width * 1.25, chassis.length * 1.12),
    materials.contactShadowMat,
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.038;
  shadowPlane.renderOrder = 1;
  root.add(shadowPlane);

  const triCount = countGroupTriangles(lod0);

  root.userData = {
    vehicleType,
    condition,
    wear,
    dust,
    glassImpacts,
    glassSeed,
    triangleCount: triCount,
    dimensions: { width: chassis.width, height, length: chassis.length },
    collider:
      condition === 'overturned'
        ? { halfW: height * 0.5, height: chassis.width, halfL: chassis.halfL }
        : { halfW: chassis.width * 0.5, height, halfL: chassis.halfL },
    lightRefs: {
      headlightMat: lightMats.headlightMat,
      taillightMat: lightMats.taillightMat,
      indicatorMat: lightMats.indicatorMat,
      spotLights: cab.spotLights,
      isBurned: condition === 'burned',
    },
    setLights: (enabled) => setVehicleLightsEnabled(root, enabled),
  };

  return root;
}

/**
 * 1. Heavy Fuel Tanker Truck (Бензовоз, 3 axles, 8.4m x 2.5m x 3.25m):
 * - Elliptical 3-compartment tank with domed ends, stiffening ribs & weld seams
 * - Top perforated catwalk + safety railings + 3 domed manway hatches & relief valves
 * - Side steel access ladder + bottom discharge manifold, valves, hose reel, grounding strap & fire extinguisher
 * - ADR orange hazard plate (30/1203) & red "ОГНЕОПАСНО 3" placards
 */
export function createTankerTruck(options = {}) {
  const {
    color = '#A6542E',
    tankColor = '#C94D2B',
    wear = 0.4,
    dust = Math.min(1, 0.2 + wear * 0.65),
    condition = 'rusty',
    lightsOn = false,
    glassImpacts = condition === 'shot' ? 3 : condition === 'wrecked' ? 2 : 0,
    glassSeed = 404,
    seed = 404,
    renderer = null,
    isSoftwareGl = false,
  } = options;

  const length = 8.4;
  const width = 2.5;
  const height = 3.28;
  const materials = getSharedVehicleMaterials(renderer, isSoftwareGl);
  const paintMat = createPaintMaterial(
    { color, wear, dust, condition, isTanker: false, seed, dustMaxY: height },
    materials,
  );
  const tankMat = createPaintMaterial(
    { color: tankColor, wear, dust, condition, isTanker: true, seed: seed + 19, dustMaxY: height },
    materials,
  );
  const lightMats = createVehicleLightMaterials(lightsOn, condition);

  const chassis = createHeavyChassis(3, 4.75, {
    length,
    width,
    wheelR: 0.52,
    wheelW: 0.28,
    condition,
    materials,
    includeTreadBlocks: true,
  });

  const dents = getConditionDents(condition, {
    halfW: width * 0.5,
    halfL: length * 0.5,
    beltY: 1.85,
    height,
    seed,
  });

  const cab = buildHeavyCab({
    style: 'conventional',
    chassis,
    paintMat,
    lightMats,
    materials,
    condition,
    glassImpacts,
    glassSeed,
    dents,
  });

  // Elliptical 3-compartment Fuel Tank mounted on saddle cradles above chassis rails
  const cargoGroup = new THREE.Group();
  cargoGroup.name = 'tanker_vessel';
  const tankStartZ = cab.cabBackZ + 0.16;
  const tankEndZ = chassis.halfL - 0.18;
  const tankLen = tankEndZ - tankStartZ;
  const tankCenterZ = (tankStartZ + tankEndZ) * 0.5;
  const tankRadY = 0.88;
  const tankRadX = 1.15;
  const tankCenterY = chassis.railTopY + tankRadY + 0.12;

  const tankGeo = createEllipticalTankGeometry(tankRadY, tankRadX, tankLen, 32);
  tankGeo.translate(0, tankCenterY, tankCenterZ);
  const tankMesh = new THREE.Mesh(tankGeo, tankMat);
  tankMesh.castShadow = true;
  tankMesh.receiveShadow = true;
  cargoGroup.add(tankMesh);

  const steelGeos = [];
  const trimGeos = [];
  const chromeGeos = [];
  const redGeos = [];

  // 4 mounting cradles + circumferential tension straps + compartment stiffening ribs
  for (let i = 0; i < 4; i++) {
    const cz = THREE.MathUtils.lerp(tankStartZ + 0.55, tankEndZ - 0.55, i / 3);
    const cradle = new THREE.BoxGeometry(chassis.frameHalfW * 2 + 0.22, 0.22, 0.16);
    cradle.translate(0, chassis.railTopY + 0.11, cz);
    steelGeos.push(cradle);

    const band = new THREE.TorusGeometry(tankRadY + 0.018, 0.022, 6, 26);
    band.scale(tankRadX / tankRadY, 1, 1);
    band.translate(0, tankCenterY, cz);
    steelGeos.push(band);
  }

  // Top perforated catwalk + safety railings + 3 domed manway hatches & relief valves
  const catwalkY = tankCenterY + tankRadY + 0.04;
  const catwalkLen = tankLen * 0.78;
  const catwalk = new THREE.BoxGeometry(0.68, 0.035, catwalkLen);
  catwalk.translate(0, catwalkY, tankCenterZ);
  steelGeos.push(catwalk);

  for (const s of [-1, 1]) {
    const topRail = new THREE.CylinderGeometry(0.014, 0.014, catwalkLen, 6);
    topRail.rotateX(Math.PI / 2);
    topRail.translate(s * 0.36, catwalkY + 0.36, tankCenterZ);
    steelGeos.push(topRail);

    for (let p = 0; p < 5; p++) {
      const pz = THREE.MathUtils.lerp(tankCenterZ - catwalkLen * 0.48, tankCenterZ + catwalkLen * 0.48, p / 4);
      const post = new THREE.CylinderGeometry(0.014, 0.014, 0.36, 6);
      post.translate(s * 0.36, catwalkY + 0.18, pz);
      steelGeos.push(post);
    }
  }

  for (let h = -1; h <= 1; h++) {
    const hz = tankCenterZ + h * (tankLen * 0.26);
    const coaming = new THREE.CylinderGeometry(0.24, 0.26, 0.14, 14);
    coaming.translate(0, catwalkY + 0.06, hz);
    const domeLid = new THREE.CylinderGeometry(0.21, 0.24, 0.05, 14);
    domeLid.translate(0, catwalkY + 0.14, hz);
    const valve = new THREE.CylinderGeometry(0.036, 0.044, 0.11, 8);
    valve.translate(0.14, catwalkY + 0.15, hz);
    chromeGeos.push(coaming, domeLid, valve);
  }

  // Right-side steel access ladder up to top catwalk
  const ladderX = tankRadX + 0.04;
  const ladderZ = tankStartZ + 0.72;
  const ladderH = catwalkY - chassis.railTopY + 0.24;
  for (const lz of [-0.18, 0.18]) {
    const rail = new THREE.CylinderGeometry(0.016, 0.016, ladderH, 6);
    rail.translate(ladderX, chassis.railTopY + ladderH * 0.5 - 0.12, ladderZ + lz);
    steelGeos.push(rail);
  }
  const rungCount = 6;
  for (let r = 0; r < rungCount; r++) {
    const ry = chassis.railTopY + (r / (rungCount - 1)) * (ladderH - 0.22);
    const rung = new THREE.CylinderGeometry(0.011, 0.011, 0.36, 6);
    rung.rotateX(Math.PI / 2);
    rung.translate(ladderX, ry, ladderZ);
    steelGeos.push(rung);
  }

  // Bottom discharge manifold box, 3 valves, hose reel, grounding strap & fire extinguisher
  const manBox = new THREE.BoxGeometry(0.32, 0.42, 1.15);
  manBox.translate(-(chassis.frameHalfW + 0.36), chassis.railCenterY - 0.04, tankCenterZ + 0.65);
  steelGeos.push(manBox);
  for (let v = 0; v < 3; v++) {
    const pipe = new THREE.CylinderGeometry(0.04, 0.04, 0.38, 8);
    pipe.rotateZ(Math.PI / 2);
    pipe.translate(-(chassis.frameHalfW + 0.48), chassis.railCenterY - 0.06, tankCenterZ + 0.3 + v * 0.34);
    chromeGeos.push(pipe);

    const wheelValve = new THREE.TorusGeometry(0.055, 0.012, 6, 12);
    wheelValve.rotateY(Math.PI / 2);
    wheelValve.translate(-(chassis.frameHalfW + 0.56), chassis.railCenterY + 0.06, tankCenterZ + 0.3 + v * 0.34);
    redGeos.push(wheelValve);
  }

  // Fire extinguisher in bracket on left rear frame + static grounding strap
  const extBody = new THREE.CylinderGeometry(0.075, 0.075, 0.42, 10);
  extBody.translate(-(chassis.frameHalfW + 0.38), chassis.railTopY + 0.2, tankEndZ - 0.3);
  redGeos.push(extBody);

  const groundStrap = new THREE.BoxGeometry(0.025, 0.42, 0.04);
  groundStrap.translate(0, 0.21, tankEndZ - 0.15);
  trimGeos.push(groundStrap);

  // Side & Rear ADR Orange Plate (30/1203) + Red Flammable Diamond ("ОГНЕОПАСНО 3")
  const adrRear = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, 0.02), materials.adrPlateMat);
  adrRear.position.set(0.42, chassis.railTopY + 0.45, tankEndZ + 0.02);
  cargoGroup.add(adrRear);

  const diamondGeo = new THREE.BoxGeometry(0.34, 0.34, 0.02);
  const diaRear = new THREE.Mesh(diamondGeo, materials.flammableDiamondMat);
  diaRear.rotation.z = Math.PI / 4;
  diaRear.position.set(0, tankCenterY, tankEndZ + 0.04);
  cargoGroup.add(diaRear);

  for (const s of [-1, 1]) {
    const diaSide = new THREE.Mesh(diamondGeo, materials.flammableDiamondMat);
    diaSide.rotation.y = s * Math.PI / 2;
    diaSide.rotation.z = Math.PI / 4;
    diaSide.position.set(s * (tankRadX + 0.015), tankCenterY, tankCenterZ + 0.4);
    cargoGroup.add(diaSide);
  }

  const steelMesh = new THREE.Mesh(mergeNormalized(steelGeos), materials.brushedSteelMat);
  steelMesh.castShadow = true;
  const chromeMesh = new THREE.Mesh(mergeNormalized(chromeGeos), materials.chromeMat);
  const trimMesh = new THREE.Mesh(mergeNormalized(trimGeos), materials.trimPlasticMat);
  const redMat = new THREE.MeshStandardMaterial({ color: '#C62B1F', roughness: 0.42, metalness: 0.2 });
  const redMesh = new THREE.Mesh(mergeNormalized(redGeos), redMat);
  for (const g of [...steelGeos, ...chromeGeos, ...trimGeos, ...redGeos]) g.dispose();
  cargoGroup.add(steelMesh, chromeMesh, trimMesh, redMesh);

  return assembleHeavyTruck({
    name: 'heavy_tanker',
    vehicleType: 'tanker',
    chassis,
    cab,
    cargoGroup,
    lod1CargoClone: tankMesh.clone(),
    paintMat,
    lightMats,
    materials,
    condition,
    wear,
    dust,
    glassImpacts,
    glassSeed,
    height,
    lightsOn,
  });
}

/**
 * 2. Heavy Cargo Box/Tarp Truck (3 axles, 7.8m x 2.48m x 3.2m)
 */
export function createCargoTruck(options = {}) {
  const {
    color = '#4F695B',
    boxColor = '#6B7263',
    wear = 0.28,
    dust = Math.min(1, 0.18 + wear * 0.65),
    condition = 'intact',
    lightsOn = false,
    glassImpacts = condition === 'shot' ? 3 : condition === 'wrecked' ? 2 : 0,
    glassSeed = 505,
    seed = 505,
    renderer = null,
    isSoftwareGl = false,
  } = options;

  const length = 7.8;
  const width = 2.48;
  const height = 3.22;
  const materials = getSharedVehicleMaterials(renderer, isSoftwareGl);
  const paintMat = createPaintMaterial({ color, wear, dust, condition, seed, dustMaxY: height }, materials);
  const boxMat = createPaintMaterial({ color: boxColor, wear, dust, condition, seed: seed + 11, dustMaxY: height }, materials);
  const lightMats = createVehicleLightMaterials(lightsOn, condition);

  const chassis = createHeavyChassis(3, 4.45, { length, width, condition, materials });
  const dents = getConditionDents(condition, { halfW: width * 0.5, halfL: length * 0.5, beltY: 1.8, height, seed });
  const cab = buildHeavyCab({ style: 'conventional', chassis, paintMat, lightMats, materials, condition, glassImpacts, glassSeed, dents });

  const cargoGroup = new THREE.Group();
  cargoGroup.name = 'cargo_box';
  const boxStartZ = cab.cabBackZ + 0.14;
  const boxLen = chassis.halfL - boxStartZ - 0.06;
  const boxCenterZ = boxStartZ + boxLen * 0.5;
  const boxH = 2.08;
  const boxY = chassis.railTopY + 0.08 + boxH * 0.5;

  const boxGeos = [];
  const trimGeos = [];
  const steelGeos = [];

  const hull = new THREE.BoxGeometry(width - 0.06, boxH, boxLen);
  hull.translate(0, boxY, boxCenterZ);
  boxGeos.push(hull);

  // Corrugated vertical side ribs + rear twin doors with vertical locking bars + side cyclist underrun rails
  const ribCount = 9;
  for (let i = 0; i < ribCount; i++) {
    const rz = THREE.MathUtils.lerp(boxStartZ + 0.25, chassis.halfL - 0.25, i / (ribCount - 1));
    for (const s of [-1, 1]) {
      const rib = new THREE.BoxGeometry(0.04, boxH - 0.12, 0.07);
      rib.translate(s * (width * 0.5 - 0.02), boxY, rz);
      boxGeos.push(rib);
    }
  }

  for (const s of [-1, 1]) {
    const underrun = new THREE.BoxGeometry(0.05, 0.16, 1.75);
    underrun.translate(s * (width * 0.48), chassis.railCenterY - 0.14, (chassis.frontAxleZ + chassis.rearAxleZs[0]) * 0.5 + 0.2);
    steelGeos.push(underrun);

    const lockRod = new THREE.CylinderGeometry(0.016, 0.016, boxH - 0.16, 6);
    lockRod.translate(s * 0.24, boxY, chassis.halfL - 0.04);
    steelGeos.push(lockRod);
  }

  // Rear access bumper step
  const stepBar = new THREE.BoxGeometry(width * 0.84, 0.08, 0.14);
  stepBar.translate(0, chassis.wheelR * 0.8, chassis.halfL + 0.04);
  trimGeos.push(stepBar);

  const boxMesh = new THREE.Mesh(mergeNormalized(boxGeos), boxMat);
  boxMesh.castShadow = true;
  boxMesh.receiveShadow = true;
  const steelMesh = new THREE.Mesh(mergeNormalized(steelGeos), materials.brushedSteelMat);
  const trimMesh = new THREE.Mesh(mergeNormalized(trimGeos), materials.trimPlasticMat);
  for (const g of [...boxGeos, ...steelGeos, ...trimGeos]) g.dispose();
  cargoGroup.add(boxMesh, steelMesh, trimMesh);

  return assembleHeavyTruck({
    name: 'heavy_cargo',
    vehicleType: 'cargo',
    chassis,
    cab,
    cargoGroup,
    lod1CargoClone: boxMesh.clone(),
    paintMat,
    lightMats,
    materials,
    condition,
    wear,
    dust,
    glassImpacts,
    glassSeed,
    height,
    lightsOn,
  });
}

/**
 * 3. Heavy Quarry Dump Truck (Самосвал, 3 axles, 7.4m x 2.52m x 3.15m)
 */
export function createDumpTruck(options = {}) {
  const {
    color = '#D18E28',
    bedColor = '#5E584F',
    wear = 0.45,
    dust = Math.min(1, 0.25 + wear * 0.65),
    condition = 'rusty',
    lightsOn = false,
    glassImpacts = condition === 'shot' ? 3 : condition === 'wrecked' ? 2 : 0,
    glassSeed = 606,
    seed = 606,
    renderer = null,
    isSoftwareGl = false,
  } = options;

  const length = 7.4;
  const width = 2.52;
  const height = 3.18;
  const materials = getSharedVehicleMaterials(renderer, isSoftwareGl);
  const paintMat = createPaintMaterial({ color, wear, dust, condition, seed, dustMaxY: height }, materials);
  const bedMat = createPaintMaterial({ color: bedColor, wear, dust, condition, seed: seed + 7, dustMaxY: height }, materials);
  const lightMats = createVehicleLightMaterials(lightsOn, condition);

  const chassis = createHeavyChassis(3, 4.15, { length, width, condition, materials });
  const dents = getConditionDents(condition, { halfW: width * 0.5, halfL: length * 0.5, beltY: 1.8, height, seed });
  const cab = buildHeavyCab({ style: 'conventional', chassis, paintMat, lightMats, materials, condition, glassImpacts, glassSeed, dents });

  const cargoGroup = new THREE.Group();
  cargoGroup.name = 'dump_bed';
  const bedStartZ = cab.cabBackZ + 0.14;
  const bedLen = chassis.halfL - bedStartZ - 0.08;
  const bedCenterZ = bedStartZ + bedLen * 0.5;
  const bedH = 1.25;
  const bedBaseY = chassis.railTopY + 0.14;

  const bedGeos = [];
  const steelGeos = [];

  // Bed floor + tapered side walls + front bulkhead + protective cab canopy overhang
  const floor = new THREE.BoxGeometry(width - 0.1, 0.12, bedLen);
  floor.translate(0, bedBaseY, bedCenterZ);
  bedGeos.push(floor);

  for (const s of [-1, 1]) {
    const side = new THREE.BoxGeometry(0.1, bedH, bedLen);
    side.translate(s * (width * 0.5 - 0.08), bedBaseY + bedH * 0.5, bedCenterZ);
    bedGeos.push(side);

    for (let r = 0; r < 5; r++) {
      const rz = THREE.MathUtils.lerp(bedStartZ + 0.35, chassis.halfL - 0.35, r / 4);
      const rib = new THREE.BoxGeometry(0.08, bedH + 0.06, 0.11);
      rib.translate(s * (width * 0.5 - 0.01), bedBaseY + bedH * 0.5, rz);
      bedGeos.push(rib);
    }
  }

  const frontWall = new THREE.BoxGeometry(width - 0.1, bedH + 0.2, 0.12);
  frontWall.translate(0, bedBaseY + (bedH + 0.2) * 0.5, bedStartZ + 0.06);
  const canopy = new THREE.BoxGeometry(width - 0.06, 0.1, 0.95);
  canopy.rotateX(0.08);
  canopy.translate(0, cab.cabTopY + 0.14, bedStartZ - 0.36);
  const tailgate = new THREE.BoxGeometry(width - 0.22, bedH - 0.05, 0.1);
  tailgate.translate(0, bedBaseY + bedH * 0.5, chassis.halfL - 0.14);
  bedGeos.push(frontWall, canopy, tailgate);

  // Telescopic hydraulic lift ram beneath dump bed
  const hydRam = new THREE.CylinderGeometry(0.09, 0.11, 1.35, 10);
  hydRam.rotateX(0.45);
  hydRam.translate(0, chassis.railTopY + 0.28, bedStartZ + 0.45);
  steelGeos.push(hydRam);

  const bedMesh = new THREE.Mesh(mergeNormalized(bedGeos), bedMat);
  bedMesh.castShadow = true;
  bedMesh.receiveShadow = true;
  const steelMesh = new THREE.Mesh(mergeNormalized(steelGeos), materials.chromeMat);
  for (const g of [...bedGeos, ...steelGeos]) g.dispose();
  cargoGroup.add(bedMesh, steelMesh);

  return assembleHeavyTruck({
    name: 'heavy_dump',
    vehicleType: 'dump',
    chassis,
    cab,
    cargoGroup,
    lod1CargoClone: bedMesh.clone(),
    paintMat,
    lightMats,
    materials,
    condition,
    wear,
    dust,
    glassImpacts,
    glassSeed,
    height,
    lightsOn,
  });
}

/**
 * 4. Heavy Flatbed Utility Truck (Бортовой грузовик, 2 axles, 7.2m x 2.45m x 2.85m)
 */
export function createFlatbedTruck(options = {}) {
  const {
    color = '#3F6E8C',
    bedColor = '#5C4B38',
    wear = 0.25,
    dust = Math.min(1, 0.18 + wear * 0.65),
    condition = 'intact',
    lightsOn = false,
    glassImpacts = condition === 'shot' ? 3 : condition === 'wrecked' ? 2 : 0,
    glassSeed = 707,
    seed = 707,
    renderer = null,
    isSoftwareGl = false,
  } = options;

  const length = 7.2;
  const width = 2.45;
  const height = 2.88;
  const materials = getSharedVehicleMaterials(renderer, isSoftwareGl);
  const paintMat = createPaintMaterial({ color, wear, dust, condition, seed, dustMaxY: height }, materials);
  const woodMat = createPaintMaterial({ color: bedColor, wear: Math.max(0.45, wear), dust, condition, seed: seed + 9, dustMaxY: height }, materials);
  const lightMats = createVehicleLightMaterials(lightsOn, condition);

  const chassis = createHeavyChassis(2, 4.15, { length, width, condition, materials });
  const dents = getConditionDents(condition, { halfW: width * 0.5, halfL: length * 0.5, beltY: 1.75, height, seed });
  const cab = buildHeavyCab({ style: 'cabover', chassis, paintMat, lightMats, materials, condition, glassImpacts, glassSeed, dents });

  const cargoGroup = new THREE.Group();
  cargoGroup.name = 'flatbed_deck';
  const deckStartZ = cab.cabBackZ + 0.14;
  const deckLen = chassis.halfL - deckStartZ - 0.06;
  const deckCenterZ = deckStartZ + deckLen * 0.5;
  const deckY = chassis.railTopY + 0.1;

  const deckGeos = [];
  const steelGeos = [];

  const deck = new THREE.BoxGeometry(width - 0.04, 0.14, deckLen);
  deck.translate(0, deckY, deckCenterZ);
  deckGeos.push(deck);

  // Headache steel rack behind cab + low drop-side boards + stake pockets
  const rackFrame = new THREE.BoxGeometry(width - 0.16, 1.1, 0.08);
  rackFrame.translate(0, deckY + 0.62, deckStartZ + 0.06);
  steelGeos.push(rackFrame);

  for (const s of [-1, 1]) {
    const sideBoard = new THREE.BoxGeometry(0.06, 0.44, deckLen - 0.08);
    sideBoard.translate(s * (width * 0.5 - 0.05), deckY + 0.28, deckCenterZ);
    deckGeos.push(sideBoard);

    for (let st = 0; st < 5; st++) {
      const sz = THREE.MathUtils.lerp(deckStartZ + 0.2, chassis.halfL - 0.2, st / 4);
      const stake = new THREE.BoxGeometry(0.075, 0.5, 0.075);
      stake.translate(s * (width * 0.5 - 0.04), deckY + 0.26, sz);
      steelGeos.push(stake);
    }
  }
  const tailBoard = new THREE.BoxGeometry(width - 0.1, 0.44, 0.06);
  tailBoard.translate(0, deckY + 0.28, chassis.halfL - 0.09);
  deckGeos.push(tailBoard);

  const deckMesh = new THREE.Mesh(mergeNormalized(deckGeos), woodMat);
  deckMesh.castShadow = true;
  deckMesh.receiveShadow = true;
  const steelMesh = new THREE.Mesh(mergeNormalized(steelGeos), materials.undercarriageMat);
  for (const g of [...deckGeos, ...steelGeos]) g.dispose();
  cargoGroup.add(deckMesh, steelMesh);

  return assembleHeavyTruck({
    name: 'heavy_flatbed',
    vehicleType: 'flatbed',
    chassis,
    cab,
    cargoGroup,
    lod1CargoClone: deckMesh.clone(),
    paintMat,
    lightMats,
    materials,
    condition,
    wear,
    dust,
    glassImpacts,
    glassSeed,
    height,
    lightsOn,
  });
}

/**
 * 5. Heavy 6x6 Military Tactical Truck (Армейский грузовик, 3 axles, 7.5m x 2.5m x 3.25m)
 */
export function createMilitaryTruck(options = {}) {
  const {
    color = '#4E5B42',
    tarpColor = '#6B674E',
    wear = 0.35,
    dust = Math.min(1, 0.22 + wear * 0.65),
    condition = 'intact',
    lightsOn = false,
    glassImpacts = condition === 'shot' ? 3 : condition === 'wrecked' ? 2 : 0,
    glassSeed = 808,
    seed = 808,
    renderer = null,
    isSoftwareGl = false,
  } = options;

  const length = 7.5;
  const width = 2.5;
  const height = 3.25;
  const materials = getSharedVehicleMaterials(renderer, isSoftwareGl);
  const paintMat = createPaintMaterial({ color, wear, dust, condition, seed, dustMaxY: height }, materials);
  const tarpMat = createPaintMaterial({ color: tarpColor, wear: Math.max(0.5, wear), dust, condition, seed: seed + 17, dustMaxY: height }, materials);
  const lightMats = createVehicleLightMaterials(lightsOn, condition);

  const chassis = createHeavyChassis(3, 4.35, { length, width, condition, materials, isMilitary: true });
  const dents = getConditionDents(condition, { halfW: width * 0.5, halfL: length * 0.5, beltY: 1.85, height, seed });
  const cab = buildHeavyCab({ style: 'military', chassis, paintMat, lightMats, materials, condition, glassImpacts, glassSeed, dents });

  const cargoGroup = new THREE.Group();
  cargoGroup.name = 'military_troop_bed';
  const bedStartZ = cab.cabBackZ + 0.16;
  const bedLen = chassis.halfL - bedStartZ - 0.08;
  const bedCenterZ = bedStartZ + bedLen * 0.5;
  const bedY = chassis.railTopY + 0.1;

  const bedGeos = [];
  const tarpGeos = [];
  const steelGeos = [];

  // Steel/timber troop bed + drop-sides
  const floor = new THREE.BoxGeometry(width - 0.06, 0.12, bedLen);
  floor.translate(0, bedY, bedCenterZ);
  bedGeos.push(floor);
  for (const s of [-1, 1]) {
    const side = new THREE.BoxGeometry(0.08, 0.62, bedLen);
    side.translate(s * (width * 0.5 - 0.06), bedY + 0.36, bedCenterZ);
    bedGeos.push(side);
  }
  const tailgate = new THREE.BoxGeometry(width - 0.12, 0.62, 0.08);
  tailgate.translate(0, bedY + 0.36, chassis.halfL - 0.1);
  bedGeos.push(tailgate);

  // Jerrycans strapped behind cab
  for (const s of [-1, 1]) {
    const can = new THREE.BoxGeometry(0.18, 0.44, 0.34);
    can.translate(s * (width * 0.42), chassis.railTopY + 0.28, cab.cabBackZ + 0.02);
    steelGeos.push(can);
  }

  // Arched Canvas Canopy Roof + Side Walls over Steel Bows
  const hoopBaseY = bedY + 0.68;
  const hoopH = 1.24;
  const tarpShape = new THREE.Shape();
  const thw = width * 0.5 - 0.04;
  tarpShape.moveTo(-thw, 0);
  tarpShape.lineTo(-thw, hoopH * 0.65);
  tarpShape.quadraticCurveTo(-thw * 0.85, hoopH, 0, hoopH + 0.12);
  tarpShape.quadraticCurveTo(thw * 0.85, hoopH, thw, hoopH * 0.65);
  tarpShape.lineTo(thw, 0);
  tarpShape.lineTo(thw - 0.06, 0);
  tarpShape.lineTo(thw - 0.06, hoopH * 0.63);
  tarpShape.quadraticCurveTo(thw * 0.8, hoopH - 0.06, 0, hoopH + 0.06);
  tarpShape.quadraticCurveTo(-thw * 0.8, hoopH - 0.06, -thw + 0.06, hoopH * 0.63);
  tarpShape.lineTo(-thw + 0.06, 0);
  tarpShape.closePath();

  const tarpGeo = new THREE.ExtrudeGeometry(tarpShape, {
    depth: bedLen - 0.06,
    bevelEnabled: false,
    curveSegments: 10,
  });
  tarpGeo.translate(0, hoopBaseY, bedStartZ + 0.03);
  tarpGeos.push(tarpGeo);

  // Canvas front wall & rolled-up rear flap
  const tarpFront = new THREE.BoxGeometry(width - 0.14, hoopH, 0.05);
  tarpFront.translate(0, hoopBaseY + hoopH * 0.5, bedStartZ + 0.05);
  const rolledFlap = new THREE.CylinderGeometry(0.1, 0.1, width - 0.3, 10);
  rolledFlap.rotateZ(Math.PI / 2);
  rolledFlap.translate(0, hoopBaseY + hoopH - 0.12, chassis.halfL - 0.1);
  tarpGeos.push(tarpFront, rolledFlap);

  const bedMesh = new THREE.Mesh(mergeNormalized(bedGeos), paintMat);
  bedMesh.castShadow = true;
  bedMesh.receiveShadow = true;
  const tarpMesh = new THREE.Mesh(mergeNormalized(tarpGeos), tarpMat);
  tarpMesh.castShadow = true;
  tarpMesh.receiveShadow = true;
  const steelMesh = new THREE.Mesh(mergeNormalized(steelGeos), materials.trimPlasticMat);
  for (const g of [...bedGeos, ...tarpGeos, ...steelGeos]) g.dispose();
  cargoGroup.add(bedMesh, tarpMesh, steelMesh);

  const lod1Clone = new THREE.Group();
  lod1Clone.add(bedMesh.clone(), tarpMesh.clone());

  return assembleHeavyTruck({
    name: 'heavy_military',
    vehicleType: 'military',
    chassis,
    cab,
    cargoGroup,
    lod1CargoClone: lod1Clone,
    paintMat,
    lightMats,
    materials,
    condition,
    wear,
    dust,
    glassImpacts,
    glassSeed,
    height,
    lightsOn,
  });
}
