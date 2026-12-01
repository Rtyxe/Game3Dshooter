import * as THREE from 'three';
import type { ArsenalMaterials } from '../materials';
import type { ExplodePart } from './createRpgModel';

export interface MinigunModelRig {
  root: THREE.Group;
  weaponBodyGroup: THREE.Group;
  barrelCluster: THREE.Group;
  muzzleFlashGroup: THREE.Group;
  muzzleAnchor: THREE.Object3D;
  ejectionAnchor: THREE.Object3D;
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

function createPerforatedClampGeometry(
  outerRadius: number,
  barrelRingRadius: number,
  barrelHoleRadius: number,
  shaftHoleRadius: number,
  thickness: number,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerRadius, 0, Math.PI * 2, false);

  // Central rotor drive shaft bore
  const shaftHole = new THREE.Path();
  shaftHole.absarc(0, 0, shaftHoleRadius, 0, Math.PI * 2, true);
  shape.holes.push(shaftHole);

  // 6 barrel pass-through bores + 6 mid-ring weight-reduction vents
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    const bHole = new THREE.Path();
    bHole.absarc(
      Math.cos(a) * barrelRingRadius,
      Math.sin(a) * barrelRingRadius,
      barrelHoleRadius,
      0,
      Math.PI * 2,
      true,
    );
    shape.holes.push(bHole);

    const va = a + Math.PI / 6;
    const vHole = new THREE.Path();
    vHole.absarc(
      Math.cos(va) * (barrelRingRadius * 0.6),
      Math.sin(va) * (barrelRingRadius * 0.6),
      0.0115,
      0,
      Math.PI * 2,
      true,
    );
    shape.holes.push(vHole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.0035,
    bevelSegments: 2,
    curveSegments: 28,
  });
  geo.translate(0, 0, -thickness * 0.5);
  // Rotate so shape X -> +Z and shape Y -> +Y, matching barrel (by, bz)
  geo.rotateY(-Math.PI / 2);
  return geo;
}

export function createMinigunModel(materials: ArsenalMaterials): MinigunModelRig {
  const root = new THREE.Group();
  root.name = 'model_minigun';
  const explodeParts: ExplodePart[] = [];

  // 1. Handheld Weapon Body Group (grounded cleanly on ammo drum skid pads at world y = 0, pointing +X)
  const weaponBodyGroup = new THREE.Group();
  weaponBodyGroup.position.set(0, 0.36, 0);
  root.add(weaponBodyGroup);

  // Stepped Machined Rotary Receiver Housing (smooth 32-segment LatheGeometry along X)
  const receiverProfile = [
    new THREE.Vector2(0.118, -0.37), // rear buffer shoulder
    new THREE.Vector2(0.145, -0.34),
    new THREE.Vector2(0.162, -0.28), // rear drum housing
    new THREE.Vector2(0.162, -0.14),
    new THREE.Vector2(0.152, -0.12), // recessed cooling waist
    new THREE.Vector2(0.152, 0.05),
    new THREE.Vector2(0.164, 0.07), // heavy front delinker shroud
    new THREE.Vector2(0.164, 0.185),
    new THREE.Vector2(0.154, 0.205), // chamfered front collar
    new THREE.Vector2(0.128, 0.205),
    new THREE.Vector2(0.122, 0.215), // forward rotor bearing boss
    new THREE.Vector2(0.032, 0.215),
  ];
  const receiverGeo = new THREE.LatheGeometry(receiverProfile, 32);
  receiverGeo.rotateZ(-Math.PI / 2); // +Y -> +X
  const receiver = new THREE.Mesh(receiverGeo, materials.gunmetalDark);
  receiver.castShadow = true;
  receiver.receiveShadow = true;
  weaponBodyGroup.add(receiver);

  // Machined Front Bearing Flange Ring + 12 Hex Bolts
  const frontFlange = new THREE.Mesh(
    new THREE.CylinderGeometry(0.156, 0.162, 0.022, 32),
    materials.gunmetalSteel,
  );
  frontFlange.rotation.z = Math.PI / 2;
  frontFlange.position.set(0.195, 0, 0);
  frontFlange.castShadow = true;
  weaponBodyGroup.add(frontFlange);

  const hexBoltGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.014, 6);
  hexBoltGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI * 2) / 12;
    const bolt = new THREE.Mesh(hexBoltGeo, materials.chromeSteel);
    bolt.position.set(0.209, Math.sin(a) * 0.136, Math.cos(a) * 0.136);
    weaponBodyGroup.add(bolt);
  }

  // Receiver Mid-Body Cooling Ribs
  const ribGeo = new THREE.CylinderGeometry(0.161, 0.161, 0.012, 32);
  ribGeo.rotateZ(Math.PI / 2);
  for (const rx of [-0.09, -0.055, -0.02, 0.015]) {
    const rib = new THREE.Mesh(ribGeo, materials.gunmetalSteel);
    rib.position.set(rx, 0, 0);
    weaponBodyGroup.add(rib);
  }

  // Side Delinker / Feeder Armor Plates with Recessed Mounting Screws & Tactical Rails
  const plateShape = new THREE.Shape();
  plateShape.moveTo(-0.23, -0.078);
  plateShape.lineTo(0.21, -0.078);
  plateShape.lineTo(0.245, -0.042);
  plateShape.lineTo(0.245, 0.055);
  plateShape.lineTo(0.21, 0.078);
  plateShape.lineTo(-0.2, 0.078);
  plateShape.lineTo(-0.235, 0.042);
  plateShape.closePath();

  const plateGeo = new THREE.ExtrudeGeometry(plateShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
  });

  const sideScrewGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 0.01, 6);
  sideScrewGeo.rotateX(Math.PI / 2);

  for (const side of [-1, 1]) {
    const sideGroup = new THREE.Group();
    const plate = new THREE.Mesh(plateGeo, materials.gunmetalSteel);
    plate.position.set(-0.07, -0.01, side > 0 ? 0.146 : -0.164);
    plate.castShadow = true;
    sideGroup.add(plate);

    // 4 Corner Armor Bolts per Side Plate
    for (const [bx, by] of [
      [-0.25, -0.06],
      [0.11, -0.06],
      [-0.25, 0.035],
      [0.11, 0.035],
    ]) {
      const screw = new THREE.Mesh(sideScrewGeo, materials.brass);
      screw.position.set(bx, by, side * 0.17);
      sideGroup.add(screw);
    }

    // Side Picatinny Tactical Rail Bar (8 notches)
    const railBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.018, 0.014),
      materials.gunmetalDark,
    );
    railBase.position.set(-0.06, 0.04, side * 0.172);
    sideGroup.add(railBase);
    for (let r = 0; r < 7; r++) {
      const tooth = new THREE.Mesh(
        new THREE.BoxGeometry(0.022, 0.026, 0.018),
        materials.gunmetalDark,
      );
      tooth.position.set(-0.17 + r * 0.036, 0.04, side * 0.175);
      sideGroup.add(tooth);
    }

    weaponBodyGroup.add(sideGroup);
  }

  // Side Shell Ejection Chute (-Z side) with Deflector Lip & Inner Dark Throat
  const ejectGroup = new THREE.Group();
  ejectGroup.position.set(-0.06, -0.055, -0.175);
  const ejectShroud = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.074, 0.055),
    materials.gunmetalDark,
  );
  ejectShroud.castShadow = true;
  ejectGroup.add(ejectShroud);

  const ejectThroat = new THREE.Mesh(
    new THREE.BoxGeometry(0.105, 0.048, 0.02),
    materials.rubberMatte,
  );
  ejectThroat.position.set(0, -0.004, -0.022);
  ejectGroup.add(ejectThroat);

  const deflectorLip = new THREE.Mesh(
    new THREE.BoxGeometry(0.145, 0.014, 0.038),
    materials.gunmetalSteel,
  );
  deflectorLip.position.set(0, 0.035, -0.03);
  deflectorLip.rotation.x = 0.35;
  ejectGroup.add(deflectorLip);
  weaponBodyGroup.add(ejectGroup);

  // 2. Top Electric Drive Motor, Terminal Box & Braided Power Conduit
  const motorGroup = new THREE.Group();
  motorGroup.position.set(-0.14, 0.222, 0);

  // Mounting Saddle Cradle
  const motorSaddle = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.055, 0.095),
    materials.gunmetalDark,
  );
  motorSaddle.position.set(0, -0.055, 0);
  motorGroup.add(motorSaddle);

  // Stepped Motor Housing via LatheGeometry (dark anodized end-bells + steel core)
  const motorProfile = [
    new THREE.Vector2(0.036, -0.185),
    new THREE.Vector2(0.058, -0.175),
    new THREE.Vector2(0.066, -0.135),
    new THREE.Vector2(0.066, 0.135),
    new THREE.Vector2(0.058, 0.175),
    new THREE.Vector2(0.032, 0.185),
    new THREE.Vector2(0.0, 0.185),
  ];
  const motorGeo = new THREE.LatheGeometry(motorProfile, 28);
  motorGeo.rotateZ(-Math.PI / 2);
  const motorBody = new THREE.Mesh(motorGeo, materials.gunmetalDark);
  motorBody.castShadow = true;
  motorGroup.add(motorBody);

  // Brushed Steel Stator Jacket & 7 Cooling Fins
  const statorJacket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.068, 0.22, 28),
    materials.gunmetalSteel,
  );
  statorJacket.rotation.z = Math.PI / 2;
  motorGroup.add(statorJacket);

  for (let i = -3; i <= 3; i++) {
    const fin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.077, 0.077, 0.011, 28),
      materials.gunmetalDark,
    );
    fin.rotation.z = Math.PI / 2;
    fin.position.set(i * 0.03, 0, 0);
    motorGroup.add(fin);
  }

  // Brass Brush Inspection Caps on Motor Sides
  const brushCapGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.142, 12);
  brushCapGeo.rotateX(Math.PI / 2);
  const brushCaps = new THREE.Mesh(brushCapGeo, materials.brass);
  brushCaps.position.set(-0.145, 0, 0);
  motorGroup.add(brushCaps);

  // Rear Terminal Box & Curved Armored Power Cable to Receiver Junction Box
  const termBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.065, 0.048, 0.062),
    materials.gunmetalSteel,
  );
  termBox.position.set(-0.12, 0.055, -0.025);
  motorGroup.add(termBox);

  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.12, 0.05, -0.056),
    new THREE.Vector3(-0.15, 0.02, -0.115),
    new THREE.Vector3(-0.14, -0.08, -0.155),
    new THREE.Vector3(-0.08, -0.13, -0.165),
  ]);
  const powerCable = new THREE.Mesh(
    new THREE.TubeGeometry(cableCurve, 18, 0.012, 10, false),
    materials.rubberMatte,
  );
  powerCable.castShadow = true;
  motorGroup.add(powerCable);

  weaponBodyGroup.add(motorGroup);
  addExplode(explodeParts, motorGroup, 0, 0.25, 0);

  // 3. Ergonomic Chainsaw Carry Handle (bolted yoke + ribbed rubber top grip)
  const carryGroup = new THREE.Group();
  const carryCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.04, 0.11, -0.155),
    new THREE.Vector3(0.07, 0.27, -0.135),
    new THREE.Vector3(0.085, 0.365, -0.085),
    new THREE.Vector3(0.085, 0.375, 0),
    new THREE.Vector3(0.085, 0.365, 0.085),
    new THREE.Vector3(0.07, 0.27, 0.135),
    new THREE.Vector3(0.04, 0.11, 0.155),
  ]);
  const carryFrame = new THREE.Mesh(
    new THREE.TubeGeometry(carryCurve, 32, 0.015, 12, false),
    materials.gunmetalDark,
  );
  carryFrame.castShadow = true;
  carryGroup.add(carryFrame);

  // Ribbed Rubber Grip Sleeve along top horizontal span
  const gripSleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.18, 18),
    materials.rubberMatte,
  );
  gripSleeve.rotation.x = Math.PI / 2;
  gripSleeve.position.set(0.085, 0.372, 0);
  gripSleeve.castShadow = true;
  carryGroup.add(gripSleeve);

  for (let i = -3; i <= 3; i++) {
    const gRib = new THREE.Mesh(
      new THREE.CylinderGeometry(0.027, 0.027, 0.008, 18),
      materials.gunmetalDark,
    );
    gRib.rotation.x = Math.PI / 2;
    gRib.position.set(0.085, 0.372, i * 0.022);
    carryGroup.add(gRib);
  }

  // Handle Side Mounting Brackets
  for (const side of [-1, 1]) {
    const bracket = new THREE.Mesh(
      new THREE.BoxGeometry(0.048, 0.05, 0.028),
      materials.gunmetalSteel,
    );
    bracket.position.set(0.04, 0.115, side * 0.155);
    carryGroup.add(bracket);
  }
  weaponBodyGroup.add(carryGroup);
  addExplode(explodeParts, carryGroup, 0.06, 0.26, 0);

  // 4. Rear Hydraulic Buffer, Butterfly Spade Grips & Safety Shroud
  const spadeGroup = new THREE.Group();
  spadeGroup.position.set(-0.37, 0, 0);

  // Machined Backplate & Hydraulic Recoil Buffer
  const backCapProfile = [
    new THREE.Vector2(0.028, -0.11),
    new THREE.Vector2(0.045, -0.095),
    new THREE.Vector2(0.045, -0.055),
    new THREE.Vector2(0.118, -0.045),
    new THREE.Vector2(0.135, 0.0),
  ];
  const backCapGeo = new THREE.LatheGeometry(backCapProfile, 28);
  backCapGeo.rotateZ(-Math.PI / 2);
  const backCap = new THREE.Mesh(backCapGeo, materials.gunmetalSteel);
  backCap.castShadow = true;
  spadeGroup.add(backCap);

  // Forged Crossbar Yoke & Twin Ergonomic Spade Grips
  const yokeBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.036, 0.04, 0.24),
    materials.gunmetalDark,
  );
  yokeBar.position.set(-0.085, 0.01, 0);
  spadeGroup.add(yokeBar);

  for (const sz of [-0.105, 0.105]) {
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.021, 0.024, 0.17, 16),
      materials.rubberMatte,
    );
    grip.position.set(-0.11, 0.01, sz);
    grip.rotation.z = 0.12;
    grip.castShadow = true;
    spadeGroup.add(grip);

    // Ergonomic grip ribs + pommel cap
    for (let r = -2; r <= 2; r++) {
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 0.008, 16),
        materials.gunmetalDark,
      );
      ring.position.set(-0.11 - Math.sin(0.12) * r * 0.025, 0.01 + r * 0.025, sz);
      ring.rotation.z = 0.12;
      spadeGroup.add(ring);
    }

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.027, 0.027, 0.016, 16),
      materials.gunmetalSteel,
    );
    cap.position.set(-0.11, -0.075, sz);
    spadeGroup.add(cap);
  }

  // Twin Red Butterfly Trigger Paddles + Curved Safety Thumb Guard
  for (const tz of [-0.042, 0.042]) {
    const paddle = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.068, 0.068),
      materials.medRedAccent,
    );
    paddle.position.set(-0.115, 0.045, tz);
    paddle.rotation.z = -0.22;
    spadeGroup.add(paddle);
  }

  const guardCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.095, 0.095, -0.105),
    new THREE.Vector3(-0.13, 0.125, -0.05),
    new THREE.Vector3(-0.13, 0.125, 0.05),
    new THREE.Vector3(-0.095, 0.095, 0.105),
  ]);
  const thumbGuard = new THREE.Mesh(
    new THREE.TubeGeometry(guardCurve, 18, 0.009, 8, false),
    materials.gunmetalSteel,
  );
  spadeGroup.add(thumbGuard);

  weaponBodyGroup.add(spadeGroup);
  addExplode(explodeParts, spadeGroup, -0.32, 0, 0);

  // 5. Armored Side Ammo Drum & Articulated Metallic Feed Chute (grounded cleanly at world y = 0)
  const ammoGroup = new THREE.Group();
  ammoGroup.position.set(-0.14, -0.17, 0.24);

  // Contoured Drum Canister via LatheGeometry (stepped end flanges + ribbed barrel)
  const drumProfile = [
    new THREE.Vector2(0.0, -0.175),
    new THREE.Vector2(0.155, -0.175),
    new THREE.Vector2(0.184, -0.158),
    new THREE.Vector2(0.188, -0.138),
    new THREE.Vector2(0.18, -0.128),
    new THREE.Vector2(0.18, -0.025),
    new THREE.Vector2(0.192, -0.015), // central reinforcement rib
    new THREE.Vector2(0.192, 0.015),
    new THREE.Vector2(0.18, 0.025),
    new THREE.Vector2(0.18, 0.128),
    new THREE.Vector2(0.188, 0.138),
    new THREE.Vector2(0.184, 0.158),
    new THREE.Vector2(0.155, 0.175),
    new THREE.Vector2(0.0, 0.175),
  ];
  const drumGeo = new THREE.LatheGeometry(drumProfile, 32);
  drumGeo.rotateZ(-Math.PI / 2);
  const ammoDrum = new THREE.Mesh(drumGeo, materials.oliveTube);
  ammoDrum.castShadow = true;
  ammoDrum.receiveShadow = true;
  ammoGroup.add(ammoDrum);

  // Twin Dark Retention Straps + Molded Underside Rubber Skid Rails (flush at y = -0.19 -> world y = 0)
  for (const sx of [-0.085, 0.085]) {
    const strap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.186, 0.186, 0.024, 32),
      materials.gunmetalDark,
    );
    strap.rotation.z = Math.PI / 2;
    strap.position.set(sx, 0, 0);
    ammoGroup.add(strap);

    const skidPad = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.022, 0.12),
      materials.rubberMatte,
    );
    skidPad.position.set(sx, -0.179, 0);
    skidPad.castShadow = true;
    ammoGroup.add(skidPad);
  }

  // Drum Outer Recessed Winding Hub + Brass Spindle Bolt + Carry Latch
  const hubPlate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.082, 0.092, 0.028, 24),
    materials.gunmetalDark,
  );
  hubPlate.rotation.z = Math.PI / 2;
  hubPlate.position.set(0, 0, 0);
  // Actually drum ends are at X = +/-0.175! Place hub on front (+X) & rear (-X) drum caps
  const frontHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.096, 0.018, 24),
    materials.gunmetalDark,
  );
  frontHub.rotation.z = Math.PI / 2;
  frontHub.position.set(0.178, 0, 0);
  ammoGroup.add(frontHub);

  const hubLockBolt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.026, 6),
    materials.brass,
  );
  hubLockBolt.rotation.z = Math.PI / 2;
  hubLockBolt.position.set(0.184, 0, 0);
  ammoGroup.add(hubLockBolt);

  // Side Drum Carrying Handle (+Z outer face)
  const drumHandleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.07, 0.03, 0.178),
    new THREE.Vector3(-0.06, 0.04, 0.22),
    new THREE.Vector3(0.06, 0.04, 0.22),
    new THREE.Vector3(0.07, 0.03, 0.178),
  ]);
  const drumHandle = new THREE.Mesh(
    new THREE.TubeGeometry(drumHandleCurve, 16, 0.01, 8, false),
    materials.gunmetalSteel,
  );
  ammoGroup.add(drumHandle);
  void hubPlate;

  // Drum Feed Throat Adapter & Articulated Segmented Metallic Feed Chute
  const throatBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.075, 0.08),
    materials.gunmetalDark,
  );
  throatBox.position.set(0.04, 0.145, -0.02);
  throatBox.rotation.x = 0.35;
  ammoGroup.add(throatBox);

  const chuteCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.045, 0.145, -0.02),
    new THREE.Vector3(0.065, 0.195, -0.065),
    new THREE.Vector3(0.06, 0.215, -0.12),
    new THREE.Vector3(0.045, 0.195, -0.17),
  ]);

  // Articulated steel chute segments + visible linked 7.62mm brass/copper cartridges
  const segmentCount = 9;
  const chuteLinkGeo = new THREE.BoxGeometry(0.088, 0.036, 0.036);
  const casingGeo = new THREE.CylinderGeometry(0.0075, 0.008, 0.048, 8);
  casingGeo.rotateZ(Math.PI / 2);
  const bulletTipGeo = new THREE.ConeGeometry(0.0072, 0.024, 8);
  bulletTipGeo.rotateZ(-Math.PI / 2);

  for (let i = 0; i < segmentCount; i++) {
    const t = i / (segmentCount - 1);
    const pt = chuteCurve.getPoint(t);
    const tangent = chuteCurve.getTangent(t);

    const link = new THREE.Mesh(chuteLinkGeo, materials.gunmetalSteel);
    link.position.copy(pt);
    // Align link cross-section roughly along curve tangent
    const angleX = Math.atan2(tangent.y, -tangent.z);
    link.rotation.x = angleX;
    link.castShadow = true;
    ammoGroup.add(link);

    // Cartridge peeking out the front edge of each articulated link
    const casing = new THREE.Mesh(casingGeo, materials.brass);
    casing.position.set(pt.x - 0.005, pt.y + 0.015, pt.z - 0.006);
    ammoGroup.add(casing);

    const tip = new THREE.Mesh(bulletTipGeo, materials.copperBand);
    tip.position.set(pt.x + 0.03, pt.y + 0.015, pt.z - 0.006);
    ammoGroup.add(tip);
  }

  weaponBodyGroup.add(ammoGroup);
  addExplode(explodeParts, ammoGroup, 0, -0.08, 0.34);

  // 6. Rotating 6-Barrel Cluster (starts at x = 0.20, barrels length 1.04)
  const barrelCluster = new THREE.Group();
  barrelCluster.position.set(0.2, 0, 0);
  weaponBodyGroup.add(barrelCluster);
  addExplode(explodeParts, barrelCluster, 0.44, 0, 0);

  // Stepped Central Rotor Drive Shaft + Conical Nose Spinner
  const shaftProfile = [
    new THREE.Vector2(0.032, 0.0),
    new THREE.Vector2(0.032, 0.11),
    new THREE.Vector2(0.025, 0.12),
    new THREE.Vector2(0.025, 0.96),
    new THREE.Vector2(0.03, 0.975),
    new THREE.Vector2(0.026, 1.015),
    new THREE.Vector2(0.0, 1.06),
  ];
  const shaftGeo = new THREE.LatheGeometry(shaftProfile, 20);
  shaftGeo.rotateZ(-Math.PI / 2);
  const centerShaft = new THREE.Mesh(shaftGeo, materials.gunmetalSteel);
  centerShaft.castShadow = true;
  barrelCluster.add(centerShaft);

  // 6 Heavy Rifled Steel Barrels + Chamber Collars + Fluted Muzzle Flash-Hiders
  const barrelRadius = 0.078;
  const barrelLen = 1.03;
  const barrelGeo = new THREE.CylinderGeometry(0.0185, 0.0205, barrelLen, 16);
  barrelGeo.rotateZ(Math.PI / 2);

  const chamberCollarGeo = new THREE.CylinderGeometry(0.025, 0.026, 0.12, 16);
  chamberCollarGeo.rotateZ(Math.PI / 2);

  const muzzleCrownProfile = [
    new THREE.Vector2(0.021, 0.0),
    new THREE.Vector2(0.025, 0.01),
    new THREE.Vector2(0.025, 0.042),
    new THREE.Vector2(0.022, 0.048),
    new THREE.Vector2(0.024, 0.078),
    new THREE.Vector2(0.021, 0.086),
    new THREE.Vector2(0.011, 0.086),
    new THREE.Vector2(0.011, 0.055),
  ];
  const muzzleCrownGeo = new THREE.LatheGeometry(muzzleCrownProfile, 16);
  muzzleCrownGeo.rotateZ(-Math.PI / 2);

  const boreCapGeo = new THREE.CircleGeometry(0.011, 12);
  boreCapGeo.rotateY(Math.PI / 2);

  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI * 2) / 6;
    const by = Math.sin(angle) * barrelRadius;
    const bz = Math.cos(angle) * barrelRadius;

    // Chamber reinforcement collar near rotor base
    const chamber = new THREE.Mesh(chamberCollarGeo, materials.gunmetalDark);
    chamber.position.set(0.06, by, bz);
    barrelCluster.add(chamber);

    // Main barrel (heats up during sustained fire)
    const barrel = new THREE.Mesh(barrelGeo, materials.minigunBarrels);
    barrel.position.set(barrelLen * 0.5, by, bz);
    barrel.castShadow = true;
    barrelCluster.add(barrel);

    // Fluted muzzle flash-hider crown
    const crown = new THREE.Mesh(muzzleCrownGeo, materials.gunmetalDark);
    crown.position.set(barrelLen - 0.015, by, bz);
    crown.castShadow = true;
    barrelCluster.add(crown);

    // Dark recessed bore at tip
    const bore = new THREE.Mesh(boreCapGeo, materials.rubberMatte);
    bore.position.set(barrelLen + 0.072, by, bz);
    barrelCluster.add(bore);
  }

  // 3 True Perforated Rotor Clamp Discs (beveled ExtrudeGeometry with real holes + bore sleeves + brass timing lug)
  const clampGeo = createPerforatedClampGeometry(0.118, barrelRadius, 0.0215, 0.027, 0.03);
  const sleeveGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.044, 14);
  sleeveGeo.rotateZ(Math.PI / 2);
  const lugGeo = new THREE.BoxGeometry(0.042, 0.026, 0.024);

  for (const cx of [0.065, 0.49, 0.92]) {
    const clamp = new THREE.Mesh(clampGeo, materials.gunmetalSteel);
    clamp.position.set(cx, 0, 0);
    clamp.castShadow = true;
    barrelCluster.add(clamp);

    // Raised barrel bore sleeves around the 6 holes on the front & mid clamps
    if (cx > 0.2) {
      for (let i = 0; i < 6; i++) {
        const angle = (i * Math.PI * 2) / 6;
        const sleeve = new THREE.Mesh(sleeveGeo, materials.gunmetalDark);
        sleeve.position.set(
          cx,
          Math.sin(angle) * barrelRadius,
          Math.cos(angle) * barrelRadius,
        );
        barrelCluster.add(sleeve);
      }
    }

    // Asymmetric brass indexing lug so rotor rotation reads unmistakably
    const indexLug = new THREE.Mesh(lugGeo, materials.brass);
    indexLug.position.set(cx, 0.117, 0);
    barrelCluster.add(indexLug);
  }

  // 7. Rotary Muzzle Flash Star (at barrel tips x = 1.30)
  const muzzleFlashGroup = new THREE.Group();
  muzzleFlashGroup.position.set(1.29, 0, 0);

  const starPlaneGeo = new THREE.PlaneGeometry(0.46, 0.46);
  const starFront = new THREE.Mesh(starPlaneGeo, materials.muzzleFlash);
  starFront.rotation.y = Math.PI / 2;
  muzzleFlashGroup.add(starFront);

  const axialPlaneGeo = new THREE.PlaneGeometry(0.58, 0.3);
  for (let i = 0; i < 3; i++) {
    const fin = new THREE.Mesh(axialPlaneGeo, materials.muzzleFlash);
    fin.position.set(0.19, 0, 0);
    fin.rotation.x = (i * Math.PI) / 3;
    muzzleFlashGroup.add(fin);
  }

  muzzleFlashGroup.visible = false;
  weaponBodyGroup.add(muzzleFlashGroup);

  // World-space anchors for tracers and ejected brass shells
  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.position.set(1.32, 0, 0);
  weaponBodyGroup.add(muzzleAnchor);

  const ejectionAnchor = new THREE.Object3D();
  ejectionAnchor.position.set(-0.06, -0.07, -0.23);
  weaponBodyGroup.add(ejectionAnchor);

  return {
    root,
    weaponBodyGroup,
    barrelCluster,
    muzzleFlashGroup,
    muzzleAnchor,
    ejectionAnchor,
    explodeParts,
  };
}
