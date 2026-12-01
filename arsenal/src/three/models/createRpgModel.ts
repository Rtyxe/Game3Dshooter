import * as THREE from 'three';
import type { ArsenalMaterials } from '../materials';

export interface ExplodePart {
  object: THREE.Object3D;
  basePos: THREE.Vector3;
  offset: THREE.Vector3;
}

export interface RpgModelRig {
  root: THREE.Group;
  recoilGroup: THREE.Group;
  warheadGroup: THREE.Group;
  exhaustFlame: THREE.Group;
  backblastGroup: THREE.Group;
  muzzleAnchor: THREE.Object3D;
  rearAnchor: THREE.Object3D;
  explodeParts: ExplodePart[];
}

function addExplode(
  list: ExplodePart[],
  object: THREE.Object3D,
  ox: number,
  oy: number,
  oz: number,
): void {
  list.push({
    object,
    basePos: object.position.clone(),
    offset: new THREE.Vector3(ox, oy, oz),
  });
}

function createChamferedPlinthGeometry(
  length: number,
  width: number,
  chamfer: number,
  height: number,
): THREE.ExtrudeGeometry {
  const hw = length * 0.5;
  const hd = width * 0.5;
  const s = new THREE.Shape();
  s.moveTo(-hw + chamfer, -hd);
  s.lineTo(hw - chamfer, -hd);
  s.lineTo(hw, -hd + chamfer);
  s.lineTo(hw, hd - chamfer);
  s.lineTo(hw - chamfer, hd);
  s.lineTo(-hw + chamfer, hd);
  s.lineTo(-hw, hd - chamfer);
  s.lineTo(-hw, -hd + chamfer);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function createErgonomicGripGeometry(): THREE.ExtrudeGeometry {
  // Anatomical AK/RPG-7 pistol grip profile: angled backstrap + scalloped front finger swells + flared heel
  const s = new THREE.Shape();
  s.moveTo(-0.028, 0.0);
  s.lineTo(0.032, 0.0);
  s.quadraticCurveTo(0.036, -0.024, 0.024, -0.042); // top trigger finger recess
  s.quadraticCurveTo(0.031, -0.068, 0.017, -0.095); // middle finger swell
  s.quadraticCurveTo(0.022, -0.125, 0.008, -0.158); // lower grip taper
  s.lineTo(0.016, -0.172); // flared front heel
  s.lineTo(-0.048, -0.176); // flared rear heel
  s.quadraticCurveTo(-0.056, -0.12, -0.044, -0.065); // curved palm swell backstrap
  s.quadraticCurveTo(-0.034, -0.025, -0.028, 0.0);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.009,
    bevelSize: 0.007,
    bevelSegments: 3,
    curveSegments: 16,
  });
  geo.translate(0, 0, -0.014);
  return geo;
}

function createCurvedTriggerGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.004, 0.0);
  s.lineTo(0.007, 0.0);
  s.quadraticCurveTo(0.0, -0.022, 0.012, -0.04);
  s.lineTo(0.002, -0.044);
  s.quadraticCurveTo(-0.01, -0.022, -0.004, 0.0);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.007,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.0035);
  return geo;
}

function createStabilizerFinGeometry(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.055, 0.0);
  s.lineTo(0.045, 0.0);
  s.lineTo(0.025, 0.048);
  s.lineTo(-0.045, 0.048);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.004,
    bevelEnabled: true,
    bevelThickness: 0.0015,
    bevelSize: 0.0015,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -0.002);
  return geo;
}

export function createRpgModel(materials: ArsenalMaterials): RpgModelRig {
  const root = new THREE.Group();
  root.name = 'model_rpg';
  const explodeParts: ExplodePart[] = [];

  // 1. Machined Gunsmith Display Stand (grounded cleanly at y = 0)
  const standGroup = new THREE.Group();
  const basePlate = new THREE.Mesh(
    createChamferedPlinthGeometry(1.18, 0.46, 0.055, 0.026),
    materials.standSteel,
  );
  basePlate.position.set(-0.06, 0.014, 0);
  basePlate.castShadow = true;
  basePlate.receiveShadow = true;
  standGroup.add(basePlate);

  // 4 rubber isolation feet + 4 top corner hex anchor bolts
  const footGeo = new THREE.CylinderGeometry(0.036, 0.042, 0.016, 16);
  const plinthBoltGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.014, 6);
  for (const fx of [-0.55, 0.43]) {
    for (const fz of [-0.17, 0.17]) {
      const foot = new THREE.Mesh(footGeo, materials.rubberMatte);
      foot.position.set(fx, 0.008, fz);
      standGroup.add(foot);

      const bolt = new THREE.Mesh(plinthBoltGeo, materials.chromeSteel);
      bolt.position.set(fx, 0.046, fz);
      standGroup.add(bolt);
    }
  }

  // Two stepped telescopic cradle columns positioned to clear front grip & sights cleanly
  const tubePitch = 0.11;
  const cradleSpecs = [
    { px: -0.48, tubeRadius: 0.056 },
    { px: 0.36, tubeRadius: 0.045 },
  ];

  for (const spec of cradleSpecs) {
    const tubeCenterY = 0.71 + Math.sin(tubePitch) * spec.px;
    const saddleBottomY = tubeCenterY - spec.tubeRadius;
    const baseTopY = 0.046;
    const columnHeight = saddleBottomY - baseTopY;

    // Circular bolted base flange collar
    const flange = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.066, 0.022, 24),
      materials.gunmetalDark,
    );
    flange.position.set(spec.px, baseTopY + 0.011, 0);
    flange.castShadow = true;
    standGroup.add(flange);

    // Lower outer column sleeve
    const lowerColH = columnHeight * 0.56;
    const lowerCol = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.032, lowerColH, 20),
      materials.standSteel,
    );
    lowerCol.position.set(spec.px, baseTopY + lowerColH * 0.5, 0);
    lowerCol.castShadow = true;
    standGroup.add(lowerCol);

    // Brass height-locking collar ring
    const lockCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.033, 0.033, 0.028, 20),
      materials.brass,
    );
    lockCollar.position.set(spec.px, baseTopY + lowerColH, 0);
    standGroup.add(lockCollar);

    // Upper chrome inner post
    const upperColH = columnHeight * 0.44;
    const upperCol = new THREE.Mesh(
      new THREE.CylinderGeometry(0.019, 0.021, upperColH, 20),
      materials.gunmetalSteel,
    );
    upperCol.position.set(spec.px, baseTopY + lowerColH + upperColH * 0.5, 0);
    upperCol.castShadow = true;
    standGroup.add(upperCol);

    // Sculpted cushioned Y-cradle hugging exact tube radius
    const r = spec.tubeRadius + 0.01;
    const saddleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(spec.px, saddleBottomY + r * 1.15, -r * 1.05),
      new THREE.Vector3(spec.px, saddleBottomY + r * 0.25, -r * 0.68),
      new THREE.Vector3(spec.px, saddleBottomY - 0.003, 0),
      new THREE.Vector3(spec.px, saddleBottomY + r * 0.25, r * 0.68),
      new THREE.Vector3(spec.px, saddleBottomY + r * 1.15, r * 1.05),
    ]);
    const saddle = new THREE.Mesh(
      new THREE.TubeGeometry(saddleCurve, 18, 0.013, 10, false),
      materials.rubberMatte,
    );
    saddle.castShadow = true;
    standGroup.add(saddle);
  }

  root.add(standGroup);

  // 2. Recoil Group (launcher body centered at y = 0.71, angled +0.11 rad upward)
  const recoilGroup = new THREE.Group();
  recoilGroup.position.set(0, 0.71, 0);
  recoilGroup.rotation.z = tubePitch;
  root.add(recoilGroup);

  // Detailed Launch Tube + Stepped Expansion Chamber + Venturi Bell (36-segment LatheGeometry)
  const tubeProfile = [
    new THREE.Vector2(0.072, -0.985), // rear flare outer lip
    new THREE.Vector2(0.082, -0.965),
    new THREE.Vector2(0.078, -0.935),
    new THREE.Vector2(0.044, -0.785), // venturi throat
    new THREE.Vector2(0.049, -0.76),  // throat collar step
    new THREE.Vector2(0.045, -0.735),
    new THREE.Vector2(0.056, -0.62),  // rear expansion chamber
    new THREE.Vector2(0.056, -0.42),
    new THREE.Vector2(0.045, -0.34),  // transition to main barrel
    new THREE.Vector2(0.045, 0.535),  // main barrel
    new THREE.Vector2(0.055, 0.555),  // muzzle reinforcement collar
    new THREE.Vector2(0.055, 0.605),
    new THREE.Vector2(0.058, 0.618),  // flared muzzle crown lip
    new THREE.Vector2(0.038, 0.618),  // inner bore rim
    new THREE.Vector2(0.038, -0.78),  // hollow inner bore
    new THREE.Vector2(0.068, -0.985),
  ];
  const tubeGeo = new THREE.LatheGeometry(tubeProfile, 36);
  tubeGeo.rotateZ(-Math.PI / 2); // +Y becomes +X
  const launchTube = new THREE.Mesh(tubeGeo, materials.gunmetalDark);
  launchTube.castShadow = true;
  launchTube.receiveShadow = true;
  recoilGroup.add(launchTube);

  // Rear Rubberized Blast Rim + Machined Venturi Throat & Expansion Stiffener Collars
  const rearBumper = new THREE.Mesh(
    new THREE.TorusGeometry(0.077, 0.008, 12, 36),
    materials.rubberMatte,
  );
  rearBumper.rotation.y = Math.PI / 2;
  rearBumper.position.set(-0.975, 0, 0);
  recoilGroup.add(rearBumper);

  const throatRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.051, 0.051, 0.032, 32),
    materials.standSteel,
  );
  throatRing.rotation.z = Math.PI / 2;
  throatRing.position.set(-0.775, 0, 0);
  recoilGroup.add(throatRing);

  for (const cx of [-0.605, -0.435]) {
    const stiffener = new THREE.Mesh(
      new THREE.CylinderGeometry(0.059, 0.059, 0.018, 32),
      materials.standSteel,
    );
    stiffener.rotation.z = Math.PI / 2;
    stiffener.position.set(cx, 0, 0);
    recoilGroup.add(stiffener);
  }

  // Muzzle Indexing Notch Lug (top of muzzle collar at x = 0.58)
  const muzzleNotchLug = new THREE.Mesh(
    new THREE.BoxGeometry(0.035, 0.016, 0.022),
    materials.gunmetalSteel,
  );
  muzzleNotchLug.position.set(0.585, 0.056, 0);
  recoilGroup.add(muzzleNotchLug);

  // Underside Hinged Steel Sling Swivel Rings (front & rear)
  for (const sx of [-0.65, 0.43]) {
    const lug = new THREE.Mesh(
      new THREE.BoxGeometry(0.028, 0.022, 0.018),
      materials.gunmetalSteel,
    );
    lug.position.set(sx, -0.052, 0);
    recoilGroup.add(lug);

    const slingRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.018, 0.0038, 8, 20),
      materials.chromeSteel,
    );
    slingRing.position.set(sx, -0.072, 0);
    slingRing.rotation.y = Math.PI / 2;
    recoilGroup.add(slingRing);
  }

  // 3. Sculpted Contoured Wooden Laminate Heat Shield + Bolted Clamping Straps
  const heatShieldGroup = new THREE.Group();
  const woodProfile: THREE.Vector2[] = [new THREE.Vector2(0.046, -0.315)];
  const shieldSteps = 24;
  for (let i = 0; i <= shieldSteps; i++) {
    const t = i / shieldSteps;
    const x = -0.3 + t * 0.44;
    // Smooth tapered shoulders + 5 ergonomic grip swells
    const taper = Math.sin(Math.min(1, t * 7) * (Math.PI / 2)) *
      Math.sin(Math.min(1, (1 - t) * 7) * (Math.PI / 2));
    const groove = Math.sin(t * Math.PI * 10) * 0.0028;
    const r = 0.047 + taper * (0.009 + groove);
    woodProfile.push(new THREE.Vector2(r, x));
  }
  woodProfile.push(new THREE.Vector2(0.046, 0.155));

  const woodGeo = new THREE.LatheGeometry(woodProfile, 30);
  woodGeo.rotateZ(-Math.PI / 2);
  const heatShield = new THREE.Mesh(woodGeo, materials.woodLaminate);
  heatShield.castShadow = true;
  heatShieldGroup.add(heatShield);

  // Machined Steel End-Ferrule Cups
  for (const fx of [-0.305, 0.145]) {
    const ferrule = new THREE.Mesh(
      new THREE.CylinderGeometry(0.053, 0.048, 0.024, 28),
      materials.gunmetalSteel,
    );
    ferrule.rotation.z = Math.PI / 2;
    ferrule.position.set(fx, 0, 0);
    if (fx > 0) ferrule.rotation.y = Math.PI;
    heatShieldGroup.add(ferrule);
  }

  // 3 Bolted Tension Clamping Bands with Side Screw Lugs
  const bandGeo = new THREE.CylinderGeometry(0.0585, 0.0585, 0.018, 28);
  bandGeo.rotateZ(Math.PI / 2);
  const clampLugGeo = new THREE.BoxGeometry(0.018, 0.016, 0.018);
  const clampBoltGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.022, 6);
  for (const bx of [-0.255, -0.08, 0.095]) {
    const band = new THREE.Mesh(bandGeo, materials.gunmetalSteel);
    band.position.set(bx, 0, 0);
    band.castShadow = true;
    heatShieldGroup.add(band);

    const lug = new THREE.Mesh(clampLugGeo, materials.gunmetalDark);
    lug.position.set(bx, -0.058, 0);
    heatShieldGroup.add(lug);

    const screw = new THREE.Mesh(clampBoltGeo, materials.brass);
    screw.rotation.x = Math.PI / 2;
    screw.position.set(bx, -0.06, 0);
    heatShieldGroup.add(screw);
  }

  recoilGroup.add(heatShieldGroup);
  addExplode(explodeParts, heatShieldGroup, 0, 0.16, 0);

  // 4. Anatomical Front Pistol Grip, Receiver Tang, Trigger & Safety Selector
  const frontGripGroup = new THREE.Group();
  frontGripGroup.position.set(0.22, -0.042, 0);

  // Forged Trigger Housing Tang bolted under barrel
  const triggerTang = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.036, 0.038),
    materials.gunmetalDark,
  );
  triggerTang.position.set(0.01, -0.004, 0);
  triggerTang.castShadow = true;
  frontGripGroup.add(triggerTang);

  // Receiver Housing Pivot Pins
  const pinGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.042, 10);
  pinGeo.rotateX(Math.PI / 2);
  for (const px of [-0.025, 0.03]) {
    const pin = new THREE.Mesh(pinGeo, materials.chromeSteel);
    pin.position.set(px, -0.006, 0);
    frontGripGroup.add(pin);
  }

  // Rotating Side Safety Selector Lever (+Z side)
  const safetyKnob = new THREE.Mesh(
    new THREE.CylinderGeometry(0.009, 0.009, 0.01, 12),
    materials.gunmetalSteel,
  );
  safetyKnob.rotation.x = Math.PI / 2;
  safetyKnob.position.set(0.005, -0.006, 0.022);
  frontGripGroup.add(safetyKnob);

  const safetyArm = new THREE.Mesh(
    new THREE.BoxGeometry(0.026, 0.008, 0.006),
    materials.gunmetalSteel,
  );
  safetyArm.position.set(-0.006, -0.004, 0.024);
  safetyArm.rotation.z = -0.25;
  frontGripGroup.add(safetyArm);

  // Sculpted Anatomical Wood Laminate Grip + Checkered Rubber Side Inlays
  const gripGeo = createErgonomicGripGeometry();
  const frontGrip = new THREE.Mesh(gripGeo, materials.woodLaminate);
  frontGrip.position.set(-0.01, -0.015, 0);
  frontGrip.castShadow = true;
  frontGripGroup.add(frontGrip);

  const inlayPanel = new THREE.Mesh(
    new THREE.BoxGeometry(0.034, 0.11, 0.048),
    materials.rubberMatte,
  );
  inlayPanel.position.set(-0.022, -0.1, 0);
  inlayPanel.rotation.z = 0.12;
  frontGripGroup.add(inlayPanel);

  // Steel Pommel Cap
  const gripCap = new THREE.Mesh(
    new THREE.BoxGeometry(0.056, 0.014, 0.038),
    materials.gunmetalDark,
  );
  gripCap.position.set(-0.026, -0.194, 0);
  frontGripGroup.add(gripCap);

  // Curved Steel Trigger Guard Bow + Contoured Crescent Trigger
  const guardCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.005, -0.016, 0),
    new THREE.Vector3(0.056, -0.025, 0),
    new THREE.Vector3(0.06, -0.062, 0),
    new THREE.Vector3(0.034, -0.086, 0),
    new THREE.Vector3(0.002, -0.08, 0),
  ]);
  const triggerGuard = new THREE.Mesh(
    new THREE.TubeGeometry(guardCurve, 18, 0.0055, 8, false),
    materials.gunmetalSteel,
  );
  frontGripGroup.add(triggerGuard);

  const trigger = new THREE.Mesh(
    createCurvedTriggerGeometry(),
    materials.chromeSteel,
  );
  trigger.position.set(0.032, -0.02, 0);
  frontGripGroup.add(trigger);

  recoilGroup.add(frontGripGroup);
  addExplode(explodeParts, frontGripGroup, 0.08, -0.22, 0);

  // 5. Rear Support Handle & Clamping Bracket
  const rearGripGroup = new THREE.Group();
  rearGripGroup.position.set(-0.22, -0.044, 0);

  const rearClampBand = new THREE.Mesh(
    new THREE.BoxGeometry(0.072, 0.028, 0.04),
    materials.gunmetalDark,
  );
  rearClampBand.position.set(0, 0.002, 0);
  rearGripGroup.add(rearClampBand);

  const rearGrip = new THREE.Mesh(gripGeo, materials.rubberMatte);
  rearGrip.scale.set(0.9, 0.84, 0.92);
  rearGrip.position.set(0, -0.008, 0);
  rearGrip.castShadow = true;
  rearGripGroup.add(rearGrip);

  recoilGroup.add(rearGripGroup);
  addExplode(explodeParts, rearGripGroup, -0.1, -0.22, 0);

  // 6. Authentic Multi-Part PGO-7V Optical Scope (+Z side facing viewer)
  const opticGroup = new THREE.Group();
  opticGroup.position.set(-0.08, 0.048, 0.045);

  // Side Dovetail Mounting Plate + Quick-Release Clamping Bracket + Locking Lever
  const dovetailPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 0.036, 0.016),
    materials.gunmetalDark,
  );
  dovetailPlate.position.set(0, -0.01, 0.002);
  opticGroup.add(dovetailPlate);

  const clampBlock = new THREE.Mesh(
    new THREE.BoxGeometry(0.115, 0.044, 0.028),
    materials.gunmetalSteel,
  );
  clampBlock.position.set(0, 0.008, 0.014);
  clampBlock.castShadow = true;
  opticGroup.add(clampBlock);

  // Quick-Release Throw Lever
  const throwLever = new THREE.Mesh(
    new THREE.BoxGeometry(0.052, 0.012, 0.012),
    materials.chromeSteel,
  );
  throwLever.position.set(-0.02, -0.006, 0.032);
  throwLever.rotation.z = -0.18;
  opticGroup.add(throwLever);

  // Angled Lightened Riser Arm connecting clamp to scope prism housing
  const riserShape = new THREE.Shape();
  riserShape.moveTo(-0.048, 0.0);
  riserShape.lineTo(0.048, 0.0);
  riserShape.lineTo(0.036, 0.056);
  riserShape.lineTo(-0.036, 0.056);
  riserShape.closePath();

  const riserHole = new THREE.Path();
  riserHole.moveTo(-0.022, 0.014);
  riserHole.lineTo(0.022, 0.014);
  riserHole.lineTo(0.016, 0.042);
  riserHole.lineTo(-0.016, 0.042);
  riserHole.closePath();
  riserShape.holes.push(riserHole);

  const riserGeo = new THREE.ExtrudeGeometry(riserShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  riserGeo.translate(0, 0, -0.011);
  const riserArm = new THREE.Mesh(riserGeo, materials.oliveTube);
  riserArm.position.set(0.004, 0.024, 0.024);
  riserArm.rotation.x = 0.14;
  riserArm.castShadow = true;
  opticGroup.add(riserArm);

  // Main Stepped Olive Optical Housing (LatheGeometry + Prism Box + Turrets)
  const scopeCenterY = 0.088;
  const scopeCenterZ = 0.032;

  const scopeBodyGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.02, -0.13),
      new THREE.Vector2(0.024, -0.105),
      new THREE.Vector2(0.019, -0.055),
      new THREE.Vector2(0.021, 0.045),
      new THREE.Vector2(0.03, 0.088),
      new THREE.Vector2(0.031, 0.155),
      new THREE.Vector2(0.025, 0.155),
      new THREE.Vector2(0.025, 0.125),
    ],
    28,
  );
  scopeBodyGeo.rotateZ(-Math.PI / 2);
  const scopeBody = new THREE.Mesh(scopeBodyGeo, materials.oliveTube);
  scopeBody.position.set(0.01, scopeCenterY, scopeCenterZ);
  scopeBody.castShadow = true;
  opticGroup.add(scopeBody);

  // Central Die-Cast Prism Housing Block
  const prismBlock = new THREE.Mesh(
    new THREE.BoxGeometry(0.072, 0.046, 0.044),
    materials.oliveTube,
  );
  prismBlock.position.set(0.005, scopeCenterY - 0.004, scopeCenterZ);
  opticGroup.add(prismBlock);

  // Elevation Turret (top) + Windage Turret (side) + Battery Cap
  const elevTurret = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013, 0.015, 0.022, 18),
    materials.gunmetalDark,
  );
  elevTurret.position.set(0.005, scopeCenterY + 0.028, scopeCenterZ);
  opticGroup.add(elevTurret);

  const elevRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.005, 18),
    materials.brass,
  );
  elevRing.position.set(0.005, scopeCenterY + 0.035, scopeCenterZ);
  opticGroup.add(elevRing);

  const windTurret = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.013, 0.018, 18),
    materials.gunmetalDark,
  );
  windTurret.rotation.x = Math.PI / 2;
  windTurret.position.set(0.005, scopeCenterY, scopeCenterZ + 0.028);
  opticGroup.add(windTurret);

  const batteryCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.01, 0.01, 0.018, 14),
    materials.gunmetalSteel,
  );
  batteryCap.rotation.x = Math.PI / 2;
  batteryCap.position.set(0.035, scopeCenterY - 0.015, scopeCenterZ + 0.025);
  opticGroup.add(batteryCap);

  // Objective Hood Rim + Coated Optical Lens
  const objHood = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.026, 28, 1, true),
    materials.gunmetalDark,
  );
  objHood.rotation.z = Math.PI / 2;
  objHood.position.set(0.158, scopeCenterY, scopeCenterZ);
  opticGroup.add(objHood);

  const scopeLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.008, 24),
    materials.medBlueFluid,
  );
  scopeLens.rotation.z = Math.PI / 2;
  scopeLens.position.set(0.152, scopeCenterY, scopeCenterZ);
  opticGroup.add(scopeLens);

  // Corrugated Accordion Rubber Eyecup (4 bellows folds via LatheGeometry)
  const eyeCupGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.019, 0.0),
      new THREE.Vector2(0.025, 0.008),
      new THREE.Vector2(0.02, 0.016),
      new THREE.Vector2(0.026, 0.024),
      new THREE.Vector2(0.021, 0.032),
      new THREE.Vector2(0.027, 0.04),
      new THREE.Vector2(0.023, 0.048),
      new THREE.Vector2(0.03, 0.056),
      new THREE.Vector2(0.024, 0.058),
      new THREE.Vector2(0.018, 0.015),
    ],
    24,
  );
  eyeCupGeo.rotateZ(Math.PI / 2); // extends backward -X
  const eyeCup = new THREE.Mesh(eyeCupGeo, materials.rubberMatte);
  eyeCup.position.set(-0.118, scopeCenterY, scopeCenterZ);
  opticGroup.add(eyeCup);

  recoilGroup.add(opticGroup);
  addExplode(explodeParts, opticGroup, 0, 0.24, 0.2);

  // 7. Hooded Front Sight & Eared Tangent Rear Leaf Sight
  const frontSightGroup = new THREE.Group();
  frontSightGroup.position.set(0.505, 0.045, 0);

  const frontSightBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.038, 0.032, 0.024),
    materials.gunmetalDark,
  );
  frontSightBase.position.set(0, 0.014, 0);
  frontSightGroup.add(frontSightBase);

  const sightHood = new THREE.Mesh(
    new THREE.TorusGeometry(0.018, 0.004, 10, 24, Math.PI * 1.45),
    materials.gunmetalSteel,
  );
  sightHood.rotation.y = Math.PI / 2;
  sightHood.rotation.z = -Math.PI * 0.225;
  sightHood.position.set(0, 0.042, 0);
  frontSightGroup.add(sightHood);

  const frontPost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0022, 0.003, 0.022, 8),
    materials.chromeSteel,
  );
  frontPost.position.set(0, 0.038, 0);
  frontSightGroup.add(frontPost);

  recoilGroup.add(frontSightGroup);
  addExplode(explodeParts, frontSightGroup, 0.12, 0.18, 0);

  const rearSightGroup = new THREE.Group();
  rearSightGroup.position.set(0.18, 0.045, 0);

  const rearSightBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.056, 0.026, 0.028),
    materials.gunmetalDark,
  );
  rearSightBase.position.set(0, 0.012, 0);
  rearSightGroup.add(rearSightBase);

  // Protective side ears + graduated tangent leaf
  for (const ez of [-0.012, 0.012]) {
    const ear = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 0.028, 0.005),
      materials.gunmetalSteel,
    );
    ear.position.set(0, 0.03, ez);
    rearSightGroup.add(ear);
  }
  const sightLeaf = new THREE.Mesh(
    new THREE.BoxGeometry(0.042, 0.02, 0.012),
    materials.gunmetalSteel,
  );
  sightLeaf.position.set(-0.005, 0.028, 0);
  sightLeaf.rotation.z = 0.22;
  rearSightGroup.add(sightLeaf);

  recoilGroup.add(rearSightGroup);
  addExplode(explodeParts, rearSightGroup, 0, 0.18, 0);

  // 8. Detailed PG-7V Rocket Warhead Group (sits inside/protruding from muzzle +X)
  const warheadGroup = new THREE.Group();
  warheadGroup.position.set(0.56, 0, 0);
  recoilGroup.add(warheadGroup);

  const warheadProfile = [
    new THREE.Vector2(0.021, -0.225), // booster tail stem
    new THREE.Vector2(0.024, -0.175), // nozzle shoulder
    new THREE.Vector2(0.022, 0.015),
    new THREE.Vector2(0.034, 0.048),  // coupling flange
    new THREE.Vector2(0.034, 0.068),
    new THREE.Vector2(0.088, 0.215),  // rear taper to max caliber
    new THREE.Vector2(0.09, 0.23),    // subtle structural ridge
    new THREE.Vector2(0.088, 0.242),
    new THREE.Vector2(0.088, 0.335),
    new THREE.Vector2(0.09, 0.345),   // forward crimp ridge
    new THREE.Vector2(0.086, 0.355),
    new THREE.Vector2(0.04, 0.56),    // smooth ogive nose taper
    new THREE.Vector2(0.024, 0.625),  // fuse collar step
    new THREE.Vector2(0.024, 0.648),
  ];
  const warheadGeo = new THREE.LatheGeometry(warheadProfile, 32);
  warheadGeo.rotateZ(-Math.PI / 2);
  const warheadBody = new THREE.Mesh(warheadGeo, materials.oliveTube);
  warheadBody.castShadow = true;
  warheadGroup.add(warheadBody);

  // Machined Booster Motor Tube & Coupling Collar
  const boosterSleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 0.16, 24),
    materials.gunmetalDark,
  );
  boosterSleeve.rotation.z = Math.PI / 2;
  boosterSleeve.position.set(-0.08, 0, 0);
  warheadGroup.add(boosterSleeve);

  // 6 Angled Gas Nozzle Vent Ports on Booster Collar
  const nozzleGeo = new THREE.CylinderGeometry(0.0055, 0.007, 0.014, 10);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    const nozzle = new THREE.Mesh(nozzleGeo, materials.gunmetalSteel);
    nozzle.position.set(-0.18, Math.sin(a) * 0.023, Math.cos(a) * 0.023);
    nozzle.rotation.x = -a;
    nozzle.rotation.z = 0.65;
    warheadGroup.add(nozzle);
  }

  // Chamfered Copper Shaped-Charge Driving Band
  const bandProfile = [
    new THREE.Vector2(0.088, -0.018),
    new THREE.Vector2(0.091, -0.014),
    new THREE.Vector2(0.091, 0.014),
    new THREE.Vector2(0.088, 0.018),
  ];
  const bandMatGeo = new THREE.LatheGeometry(bandProfile, 32);
  bandMatGeo.rotateZ(-Math.PI / 2);
  const warheadBand = new THREE.Mesh(bandMatGeo, materials.copperBand);
  warheadBand.position.set(0.285, 0, 0);
  warheadGroup.add(warheadBand);

  // Stepped Piezoelectric Nose Fuse (gunmetal steel + brass contact ring + chrome striker tip)
  const fuseProfile = [
    new THREE.Vector2(0.024, 0.648),
    new THREE.Vector2(0.024, 0.665),
    new THREE.Vector2(0.016, 0.68),
    new THREE.Vector2(0.016, 0.72),
    new THREE.Vector2(0.02, 0.726),
    new THREE.Vector2(0.014, 0.752),
    new THREE.Vector2(0.0, 0.758),
  ];
  const fuseGeo = new THREE.LatheGeometry(fuseProfile, 24);
  fuseGeo.rotateZ(-Math.PI / 2);
  const noseTip = new THREE.Mesh(fuseGeo, materials.gunmetalSteel);
  noseTip.castShadow = true;
  warheadGroup.add(noseTip);

  const fuseBrassCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0175, 0.0175, 0.014, 20),
    materials.brass,
  );
  fuseBrassCollar.rotation.z = Math.PI / 2;
  fuseBrassCollar.position.set(0.695, 0, 0);
  warheadGroup.add(fuseBrassCollar);

  // 4 Beveled Trapezoidal Stabilizing Tail Fins
  const finGeo = createStabilizerFinGeometry();
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(finGeo, materials.gunmetalSteel);
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    fin.position.set(-0.145, Math.sin(angle) * 0.021, Math.cos(angle) * 0.021);
    // Rotate around X so fin extends radially outward along angle
    fin.rotation.x = Math.PI / 2 - angle;
    fin.castShadow = true;
    warheadGroup.add(fin);
  }
  addExplode(explodeParts, warheadGroup, 0.45, 0, 0);

  // 9. Rocket Exhaust Flame (attached to rear of warheadGroup)
  const exhaustFlame = new THREE.Group();
  exhaustFlame.position.set(-0.24, 0, 0);
  const flameConeGeo = new THREE.ConeGeometry(0.075, 0.58, 16);
  flameConeGeo.rotateZ(Math.PI / 2); // tip pointing -X (backward exhaust)
  const outerFlame = new THREE.Mesh(flameConeGeo, materials.rocketFlame);
  outerFlame.position.set(-0.29, 0, 0);
  exhaustFlame.add(outerFlame);

  const innerCoreGeo = new THREE.ConeGeometry(0.04, 0.34, 14);
  innerCoreGeo.rotateZ(Math.PI / 2);
  const innerCore = new THREE.Mesh(
    innerCoreGeo,
    new THREE.MeshBasicMaterial({
      color: 0xfff3c4,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  innerCore.position.set(-0.17, 0, 0);
  exhaustFlame.add(innerCore);
  exhaustFlame.visible = false;
  warheadGroup.add(exhaustFlame);

  // 10. Rear Venturi Backblast Cone (attached to rear of recoilGroup)
  const backblastGroup = new THREE.Group();
  backblastGroup.position.set(-1.0, 0, 0);
  const backblastGeo = new THREE.ConeGeometry(0.22, 0.95, 18, 1, true);
  backblastGeo.rotateZ(Math.PI / 2);
  const backblastMesh = new THREE.Mesh(backblastGeo, materials.muzzleFlash);
  backblastMesh.position.set(-0.46, 0, 0);
  backblastGroup.add(backblastMesh);
  backblastGroup.visible = false;
  recoilGroup.add(backblastGroup);

  // Anchors for world-space smoke/spark particle emitters
  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.position.set(0.62, 0, 0);
  recoilGroup.add(muzzleAnchor);

  const rearAnchor = new THREE.Object3D();
  rearAnchor.position.set(-1.02, 0, 0);
  recoilGroup.add(rearAnchor);

  return {
    root,
    recoilGroup,
    warheadGroup,
    exhaustFlame,
    backblastGroup,
    muzzleAnchor,
    rearAnchor,
    explodeParts,
  };
}
