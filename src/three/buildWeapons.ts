import * as THREE from 'three';
import { AkWeaponId, ModelMetrics, PistolWeaponId, SniperWeaponId, WeaponId } from '../types/weapons';
import { buildPistolModel } from './buildPistols';
import { buildSniperModel } from './buildSnipers';
import { buildUsWeaponModel } from './buildUsWeapons';
import { WeaponMaterialSet } from './materials';
import {
  createBeveledBox,
  createCurvedMagazineGeometry,
  createCylinderX,
  createDustCoverGeometry,
  createLatheX,
  createMuzzleBore,
  createPicatinnyRail,
  createPistolGripGeometry,
  createReceiverPins,
  createSlingSwivel,
  safeMerge,
} from './weaponGeometry';

export interface BuiltWeapon {
  id: WeaponId;
  root: THREE.Group;
  boltGroup: THREE.Group;
  boltBaseX: number;
  cylinderGroup?: THREE.Group;
  triggerMesh: THREE.Mesh;
  muzzleFlash: THREE.Mesh;
  muzzleTipLocal: THREE.Vector3;
  explodeGroups: Array<{
    group: THREE.Object3D;
    basePos: THREE.Vector3;
    offset: THREE.Vector3;
  }>;
  metrics: ModelMetrics;
}

function registerPart(
  parent: THREE.Group,
  group: THREE.Object3D,
  offset: THREE.Vector3,
  explodeGroups: BuiltWeapon['explodeGroups']
) {
  parent.add(group);
  explodeGroups.push({
    group,
    basePos: group.position.clone(),
    offset,
  });
}

function enableShadows(root: THREE.Object3D) {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
}

export function countModelMetrics(root: THREE.Object3D): ModelMetrics {
  let triangles = 0;
  let parts = 0;
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && obj.name !== 'MuzzleFlash') {
      parts += 1;
      const geo = (obj as THREE.Mesh).geometry;
      if (geo.index) {
        triangles += geo.index.count / 3;
      } else if (geo.attributes.position) {
        triangles += geo.attributes.position.count / 3;
      }
    }
  });
  return { triangles: Math.round(triangles), parts };
}

function buildReceiverCore(
  id: WeaponId,
  mats: WeaponMaterialSet
): {
  receiverGroup: THREE.Group;
  boltGroup: THREE.Group;
  triggerMesh: THREE.Mesh;
} {
  const receiverGroup = new THREE.Group();
  receiverGroup.name = 'ReceiverGroup';

  const isMilled = id === 'ak47';
  const isModern = id === 'ak12' || id === 'ak15' || id === 'ak200';

  // Main receiver chassis (x: -1.25 to +1.35 => length 2.60)
  const bodyGeos: THREE.BufferGeometry[] = [];
  const mainBox = createBeveledBox(2.6, 0.48, 0.35, 0.015, 2);
  mainBox.translate(0.05, -0.1, 0);
  bodyGeos.push(mainBox);

  // Rear trunnion block & front trunnion reinforcement
  const frontTrunnion = createBeveledBox(0.45, 0.44, 0.37, 0.01, 1);
  frontTrunnion.translate(1.12, -0.09, 0);
  bodyGeos.push(frontTrunnion);

  // Magwell reinforcing dimples / milled pocket rails
  const darkGeos: THREE.BufferGeometry[] = [];
  if (isMilled) {
    // Milled receiver side step rails & lightening pocket recesses
    const topRail = createBeveledBox(2.3, 0.07, 0.375, 0.008, 1);
    topRail.translate(0.05, 0.09, 0);
    bodyGeos.push(topRail);

    for (const side of [-1, 1]) {
      const pocket = createBeveledBox(0.92, 0.14, 0.025, 0.005, 1);
      pocket.translate(0.28, -0.1, side * 0.172);
      darkGeos.push(pocket);
    }
  } else {
    // Stamped receiver magwell lips & oval reinforcing dimples
    const magLip = createBeveledBox(0.78, 0.08, 0.38, 0.008, 1);
    magLip.translate(0.25, -0.32, 0);
    bodyGeos.push(magLip);

    for (const side of [-1, 1]) {
      const dimple = createBeveledBox(0.28, 0.11, 0.024, 0.008, 1);
      dimple.translate(0.26, -0.18, side * 0.172);
      darkGeos.push(dimple);
    }
  }

  // Ejection port recess & selector detent notches on right side (+Z)
  const portRecess = createBeveledBox(0.92, 0.14, 0.05, 0.005, 1);
  portRecess.translate(0.44, 0.14, 0.165);
  darkGeos.push(portRecess);

  for (const ny of [0.06, -0.02]) {
    const notch = createBeveledBox(0.08, 0.022, 0.02, 0.003, 1);
    notch.translate(-0.08, ny, 0.178);
    darkGeos.push(notch);
  }

  // Trigger guard loop
  const guardBottom = createBeveledBox(0.56, 0.035, 0.14, 0.006, 1);
  guardBottom.translate(-0.42, -0.57, 0);
  bodyGeos.push(guardBottom);

  const guardRear = createBeveledBox(0.04, 0.24, 0.14, 0.006, 1);
  guardRear.rotateZ(0.2);
  guardRear.translate(-0.68, -0.45, 0);
  bodyGeos.push(guardRear);

  const guardFront = createBeveledBox(0.04, 0.24, 0.14, 0.006, 1);
  guardFront.rotateZ(-0.15);
  guardFront.translate(-0.16, -0.45, 0);
  bodyGeos.push(guardFront);

  // Mag release latch & pivot pin behind magwell
  const magCatch = createBeveledBox(0.06, 0.18, 0.1, 0.006, 1);
  magCatch.rotateZ(0.18);
  magCatch.translate(-0.11, -0.42, 0);
  bodyGeos.push(magCatch);

  // Trunnion rivets + fire-control axis pins (hammer, trigger, center support)
  const rivetPositions = [-1.14, -1.04, 0.96, 1.08, 1.2, -0.55];
  for (const rx of rivetPositions) {
    for (const side of [-1, 1]) {
      const rivet = new THREE.SphereGeometry(0.022, 8, 6);
      rivet.translate(rx, -0.08, side * 0.18);
      bodyGeos.push(rivet);
    }
  }
  const fcgPins = createReceiverPins(
    [
      [-0.45, -0.18],
      [-0.64, -0.18],
      [-0.22, -0.22],
    ],
    0.38,
    0.022
  );
  bodyGeos.push(...fcgPins);

  // Side optics dovetail rail on AK-200 & AKR (left side -Z)
  if (id === 'ak200' || id === 'akr') {
    const sideMount = createBeveledBox(1.05, 0.16, 0.055, 0.008, 1);
    sideMount.translate(-0.42, -0.04, -0.2);
    bodyGeos.push(sideMount);

    for (const rx of [-0.8, -0.42, -0.04]) {
      const rvt = new THREE.SphereGeometry(0.02, 8, 6);
      rvt.translate(rx, -0.04, -0.23);
      bodyGeos.push(rvt);
    }
  }

  // Hinged rear sight block / front trunnion bridge
  const rearSightBase = createBeveledBox(0.46, 0.22, 0.31, 0.01, 1);
  rearSightBase.translate(1.18, 0.2, 0);
  bodyGeos.push(rearSightBase);

  const receiverMesh = new THREE.Mesh(safeMerge(bodyGeos), mats.receiverMetal);
  receiverMesh.name = 'Receiver';
  receiverGroup.add(receiverMesh);
  receiverGroup.add(new THREE.Mesh(safeMerge(darkGeos), mats.darkBore));

  // Fire selector lever on right side (+Z)
  const selectorGeos: THREE.BufferGeometry[] = [];
  const lever = createBeveledBox(0.88, 0.075, 0.028, 0.005, 1);
  lever.rotateZ(-0.08);
  lever.translate(-0.45, -0.01, 0.195);
  selectorGeos.push(lever);

  const pivotKnob = createBeveledBox(0.11, 0.11, 0.04, 0.008, 1);
  pivotKnob.translate(-0.88, 0.02, 0.195);
  selectorGeos.push(pivotKnob);

  // Selector detent stop lug
  const selDetent = new THREE.SphereGeometry(0.018, 8, 6);
  selDetent.translate(-0.06, -0.04, 0.205);
  selectorGeos.push(selDetent);

  if (isModern) {
    // Extended tactical index-finger shelf
    const shelf = createBeveledBox(0.18, 0.06, 0.08, 0.006, 1);
    shelf.translate(-0.18, -0.07, 0.22);
    selectorGeos.push(shelf);
  }
  const selectorMesh = new THREE.Mesh(safeMerge(selectorGeos), mats.barrelMetal);
  selectorMesh.name = 'SelectorLever';
  receiverGroup.add(selectorMesh);

  // Curved Trigger
  const triggerShape = new THREE.Shape();
  triggerShape.moveTo(0, 0);
  triggerShape.lineTo(0.055, 0);
  triggerShape.quadraticCurveTo(0.01, -0.14, 0.07, -0.22);
  triggerShape.lineTo(0.02, -0.23);
  triggerShape.quadraticCurveTo(-0.04, -0.12, 0, 0);
  const triggerGeo = new THREE.ExtrudeGeometry(triggerShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1,
  });
  triggerGeo.translate(0, 0, -0.0275);
  const triggerMesh = new THREE.Mesh(triggerGeo, mats.barrelMetal);
  triggerMesh.name = 'Trigger';
  triggerMesh.position.set(-0.44, -0.34, 0);
  receiverGroup.add(triggerMesh);

  // Bolt Carrier, Gas Piston Rod & Charging Handle
  const boltGroup = new THREE.Group();
  boltGroup.name = 'BoltCarrier';

  const boltGeos: THREE.BufferGeometry[] = [];
  const carrierBody = createBeveledBox(0.95, 0.15, 0.14, 0.01, 2);
  carrierBody.translate(0.45, 0.15, 0.105);
  boltGeos.push(carrierBody);

  // Forward piston extension & ribbed gas piston head (visible when exploded!)
  const pistonStem = createCylinderX(0.036, 0.036, 1.45, 10);
  pistonStem.translate(1.6, 0.2, 0.0);
  boltGeos.push(pistonStem);
  const pistonHead = createCylinderX(0.056, 0.052, 0.22, 12);
  pistonHead.translate(2.38, 0.2, 0.0);
  boltGeos.push(pistonHead);

  // Swept charging handle on right side (+Z)
  const handleArm = createBeveledBox(0.14, 0.07, 0.22, 0.01, 2);
  handleArm.rotateY(-0.18);
  handleArm.translate(0.15, 0.13, 0.25);
  boltGeos.push(handleArm);

  const handleKnob = createBeveledBox(0.09, 0.095, 0.12, 0.015, 2);
  handleKnob.translate(0.12, 0.15, 0.34);
  boltGeos.push(handleKnob);

  const boltMat = id === 'ak12' || id === 'ak15' || id === 'ak200' ? mats.barrelMetal : mats.boltChrome;
  const boltMesh = new THREE.Mesh(safeMerge(boltGeos), boltMat);
  boltGroup.add(boltMesh);

  // Subtle brass round visible in chamber beneath bolt
  const roundGeo = createCylinderX(0.042, 0.042, 0.35, 10);
  roundGeo.translate(0.6, 0.03, 0.03);
  const roundMesh = new THREE.Mesh(roundGeo, mats.brassAccent);
  boltGroup.add(roundMesh);

  return { receiverGroup, boltGroup, triggerMesh };
}

function buildDustCover(id: WeaponId, mats: WeaponMaterialSet): THREE.Group {
  const group = new THREE.Group();
  group.name = 'DustCover';

  const isRailed = id === 'ak12' || id === 'ak15' || id === 'ak200';
  const length = id === 'akr' ? 2.25 : 2.52;

  const coverGeo = createDustCoverGeometry(length, 0.335, 0.21, isRailed);
  // Shift slightly toward -X so front meets rear sight hinge
  coverGeo.translate(-0.04, 0.13, 0);

  // Add stamped structural ribs on classic AK-47 / AKR
  const geos: THREE.BufferGeometry[] = [coverGeo];
  if (!isRailed) {
    for (let i = 0; i < 3; i++) {
      const rib = createBeveledBox(0.06, 0.035, 0.26, 0.005, 1);
      rib.translate(-0.85 + i * 0.24, 0.32, 0);
      geos.push(rib);
    }
  }
  // Rear recoil-spring guide latch button protruding at tail of dust cover
  const latchBtn = createBeveledBox(0.1, 0.11, 0.12, 0.01, 1);
  latchBtn.translate(-0.04 - length / 2 - 0.02, 0.18, 0);
  geos.push(latchBtn);

  // Front dust-cover hinge pin on modern / AKR models
  if (isRailed || id === 'akr') {
    const hingePin = new THREE.CylinderGeometry(0.028, 0.028, 0.36, 10);
    hingePin.rotateX(Math.PI / 2);
    hingePin.translate(-0.04 + length / 2, 0.26, 0);
    geos.push(hingePin);
  }

  const coverMesh = new THREE.Mesh(safeMerge(geos), mats.receiverMetal);
  group.add(coverMesh);

  if (isRailed) {
    const railGeo = createPicatinnyRail(length - 0.12, 0.21, 0.065);
    railGeo.translate(-0.04, 0.325, 0);
    const railMesh = new THREE.Mesh(railGeo, mats.railAnodized);
    group.add(railMesh);
  }

  return group;
}

function buildSights(id: WeaponId, mats: WeaponMaterialSet): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Sights';

  const metalGeos: THREE.BufferGeometry[] = [];
  const tritiumGeos: THREE.BufferGeometry[] = [];

  if (id === 'ak12' || id === 'ak15') {
    // Ratnik rear rotary diopter peep sight at rear of dust cover rail
    const rearBase = createBeveledBox(0.28, 0.12, 0.24, 0.008, 1);
    rearBase.translate(-1.05, 0.43, 0);
    metalGeos.push(rearBase);

    const drum = new THREE.CylinderGeometry(0.09, 0.09, 0.14, 14);
    drum.rotateX(Math.PI / 2);
    drum.translate(-1.08, 0.5, 0);
    metalGeos.push(drum);

    // Front sight tower on gas block at x = +3.72
    const frontTower = createBeveledBox(0.2, 0.24, 0.15, 0.008, 1);
    frontTower.translate(3.72, 0.38, 0);
    metalGeos.push(frontTower);

    for (const side of [-1, 1]) {
      const ear = createBeveledBox(0.14, 0.16, 0.03, 0.004, 1);
      ear.translate(3.72, 0.52, side * 0.075);
      metalGeos.push(ear);
    }
    const post = createBeveledBox(0.03, 0.12, 0.03, 0.004, 1);
    post.translate(3.72, 0.51, 0);
    metalGeos.push(post);

    const windDrum = new THREE.CylinderGeometry(0.038, 0.038, 0.19, 10);
    windDrum.rotateX(Math.PI / 2);
    windDrum.translate(3.72, 0.45, 0);
    metalGeos.push(windDrum);

    const dot = new THREE.SphereGeometry(0.018, 8, 6);
    dot.translate(3.7, 0.54, 0);
    tritiumGeos.push(dot);
  } else if (id === 'akr') {
    // Compact flip rear sight on top cover hinge
    const rearFlip = createBeveledBox(0.22, 0.14, 0.2, 0.008, 1);
    rearFlip.translate(1.16, 0.39, 0);
    metalGeos.push(rearFlip);

    // Tall hooded front sight integrated with gas block at x = +2.65
    const base = createBeveledBox(0.24, 0.3, 0.18, 0.01, 1);
    base.translate(2.65, 0.34, 0);
    metalGeos.push(base);

    for (const side of [-1, 1]) {
      const hood = createBeveledBox(0.16, 0.17, 0.03, 0.004, 1);
      hood.translate(2.65, 0.51, side * 0.075);
      metalGeos.push(hood);
    }
    const post = createBeveledBox(0.03, 0.13, 0.03, 0.004, 1);
    post.translate(2.65, 0.5, 0);
    metalGeos.push(post);

    const windDrum = new THREE.CylinderGeometry(0.038, 0.038, 0.2, 10);
    windDrum.rotateX(Math.PI / 2);
    windDrum.translate(2.65, 0.42, 0);
    metalGeos.push(windDrum);
  } else {
    // AK-47 & AK-200 tangent leaf rear sight with slider + muzzle front sight tower
    const tangentLeaf = createBeveledBox(0.42, 0.065, 0.16, 0.006, 1);
    tangentLeaf.rotateZ(0.08);
    tangentLeaf.translate(1.22, 0.34, 0);
    metalGeos.push(tangentLeaf);

    const leafSlider = createBeveledBox(0.11, 0.085, 0.21, 0.006, 1);
    leafSlider.translate(1.18, 0.36, 0);
    metalGeos.push(leafSlider);

    const fx = 5.08;
    const tower = createBeveledBox(0.22, 0.34, 0.15, 0.008, 1);
    tower.translate(fx, 0.24, 0);
    metalGeos.push(tower);

    const windDrum = new THREE.CylinderGeometry(0.042, 0.042, 0.2, 10);
    windDrum.rotateX(Math.PI / 2);
    windDrum.translate(fx, 0.36, 0);
    metalGeos.push(windDrum);

    const hood = new THREE.CylinderGeometry(0.095, 0.095, 0.16, 14, 1, true, -Math.PI * 0.65, Math.PI * 1.3);
    hood.rotateZ(-Math.PI / 2);
    hood.rotateX(Math.PI / 2);
    hood.translate(fx, 0.45, 0);
    metalGeos.push(hood);

    const post = createBeveledBox(0.03, 0.13, 0.03, 0.004, 1);
    post.translate(fx, 0.43, 0);
    metalGeos.push(post);
  }

  group.add(new THREE.Mesh(safeMerge(metalGeos), mats.barrelMetal));
  if (tritiumGeos.length > 0) {
    group.add(new THREE.Mesh(safeMerge(tritiumGeos), mats.tritiumSight));
  }
  return group;
}

function buildBarrelAndGas(id: WeaponId, mats: WeaponMaterialSet): {
  barrelGroup: THREE.Group;
  muzzleGroup: THREE.Group;
  muzzleTipX: number;
} {
  const barrelGroup = new THREE.Group();
  barrelGroup.name = 'BarrelAssembly';

  const isShort = id === 'akr';
  const isHeavy = id === 'ak15';
  const isModernGas = id === 'ak12' || id === 'ak15';
  const barrelLen = isShort ? 1.85 : 4.12; // past front trunnion x=1.35
  const barrelRadius = isHeavy ? 0.088 : 0.074;

  const geos: THREE.BufferGeometry[] = [];
  const barrelDarkGeos: THREE.BufferGeometry[] = [];

  // Main barrel profile
  const chamber = createCylinderX(barrelRadius + 0.032, barrelRadius + 0.015, 0.42, 16);
  chamber.translate(1.55, 0.02, 0);
  geos.push(chamber);

  const barrelShaft = createCylinderX(barrelRadius, barrelRadius * 0.94, barrelLen - 0.35, 16);
  barrelShaft.translate(1.35 + barrelLen / 2 + 0.15, 0.02, 0);
  geos.push(barrelShaft);

  // Gas tube above barrel
  const gasTubeLen = isShort ? 1.25 : 2.32;
  const gasTube = createCylinderX(0.068, 0.068, gasTubeLen, 14);
  gasTube.translate(1.35 + gasTubeLen / 2, 0.21, 0);
  geos.push(gasTube);

  // Gas tube relief holes / locking lever
  if (id === 'ak47' || id === 'akr') {
    for (let i = 0; i < 2; i++) {
      for (const side of [-1, 1]) {
        const hole = new THREE.CylinderGeometry(0.02, 0.02, 0.02, 8);
        hole.rotateX(Math.PI / 2);
        hole.translate(2.58 + i * 0.18 - (id === 'akr' ? 0.4 : 0), 0.21, side * 0.065);
        barrelDarkGeos.push(hole);
      }
    }
  } else {
    const lockLever = createBeveledBox(0.18, 0.04, 0.035, 0.004, 1);
    lockLever.rotateZ(-0.25);
    lockLever.translate(1.55, 0.25, 0.085);
    geos.push(lockLever);
  }

  // Gas block + bayonet lug
  const gx = isShort ? 2.65 : isModernGas ? 3.72 : 3.65;
  const gbShape = new THREE.Shape();
  if (id === 'ak47') {
    // Classic 45-degree slanted AK-47 gas block
    gbShape.moveTo(-0.16, -0.08);
    gbShape.lineTo(0.14, -0.08);
    gbShape.lineTo(0.02, 0.26);
    gbShape.lineTo(-0.18, 0.26);
  } else {
    // 90-degree modern gas block
    gbShape.moveTo(-0.14, -0.08);
    gbShape.lineTo(0.14, -0.08);
    gbShape.lineTo(0.12, 0.26);
    gbShape.lineTo(-0.14, 0.26);
  }
  gbShape.closePath();
  const gbGeo = new THREE.ExtrudeGeometry(gbShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  gbGeo.translate(gx, 0.02, -0.08);
  geos.push(gbGeo);

  if (!isShort) {
    const bayoLug = createBeveledBox(0.18, 0.09, 0.08, 0.006, 1);
    bayoLug.translate(gx + 0.05, -0.09, 0);
    geos.push(bayoLug);
  }

  // Cleaning rod under barrel on AK-47 and AK-200
  if (id === 'ak47' || id === 'ak200') {
    const rod = createCylinderX(0.024, 0.024, 3.6, 10);
    rod.translate(3.25, -0.095, 0);
    geos.push(rod);
  }

  barrelGroup.add(new THREE.Mesh(safeMerge(geos), mats.barrelMetal));
  if (barrelDarkGeos.length > 0) {
    barrelGroup.add(new THREE.Mesh(safeMerge(barrelDarkGeos), mats.darkBore));
  }

  // Muzzle Device (separate group for Exploded View!)
  const muzzleGroup = new THREE.Group();
  muzzleGroup.name = 'MuzzleDevice';
  const muzzleStartX = 1.35 + barrelLen;
  const muzzleGeos: THREE.BufferGeometry[] = [];
  const muzzleDarkGeos: THREE.BufferGeometry[] = [];
  let muzzleLen = 0.45;

  if (id === 'ak47') {
    // Classic slant-cut compensator
    muzzleLen = 0.36;
    const comp = createCylinderX(0.095, 0.095, muzzleLen, 16);
    comp.translate(muzzleStartX + muzzleLen / 2, 0.02, 0);
    muzzleGeos.push(comp);
    const slantTip = new THREE.CylinderGeometry(0.095, 0.055, 0.12, 16);
    slantTip.rotateZ(-Math.PI / 2.6);
    slantTip.translate(muzzleStartX + muzzleLen + 0.03, 0.02, 0);
    muzzleGeos.push(slantTip);
    muzzleDarkGeos.push(createMuzzleBore(muzzleStartX + muzzleLen + 0.05, 0.02, 0.048, 0.08));
  } else if (id === 'ak12') {
    // AK-12 3-baffle tactical brake with crown & recessed baffle ports
    muzzleLen = 0.62;
    const lathePts = [
      new THREE.Vector2(0.075, 0),
      new THREE.Vector2(0.115, 0.05),
      new THREE.Vector2(0.115, 0.18),
      new THREE.Vector2(0.092, 0.2),
      new THREE.Vector2(0.118, 0.24),
      new THREE.Vector2(0.118, 0.38),
      new THREE.Vector2(0.092, 0.4),
      new THREE.Vector2(0.118, 0.44),
      new THREE.Vector2(0.115, 0.62),
      new THREE.Vector2(0.078, 0.62),
    ];
    const brake = createLatheX(lathePts, 20);
    brake.translate(muzzleStartX, 0.02, 0);
    muzzleGeos.push(brake);

    for (const bx of [0.22, 0.42]) {
      const port = createBeveledBox(0.09, 0.08, 0.24, 0.004, 1);
      port.translate(muzzleStartX + bx, 0.02, 0);
      muzzleDarkGeos.push(port);
    }
    muzzleDarkGeos.push(createMuzzleBore(muzzleStartX + muzzleLen, 0.02, 0.052, 0.08));
  } else if (id === 'ak15') {
    // Heavy-bore 7.62 dual-chamber rectangular/slotted muzzle brake with dark side ports
    muzzleLen = 0.68;
    const collar = createCylinderX(0.125, 0.125, 0.16, 16);
    collar.translate(muzzleStartX + 0.08, 0.02, 0);
    muzzleGeos.push(collar);

    const block1 = createBeveledBox(0.24, 0.24, 0.28, 0.015, 2);
    block1.translate(muzzleStartX + 0.28, 0.02, 0);
    muzzleGeos.push(block1);

    const block2 = createBeveledBox(0.22, 0.24, 0.27, 0.015, 2);
    block2.translate(muzzleStartX + 0.54, 0.02, 0);
    muzzleGeos.push(block2);

    for (const px of [0.28, 0.54]) {
      const sidePort = createBeveledBox(0.11, 0.13, 0.295, 0.004, 1);
      sidePort.translate(muzzleStartX + px, 0.02, 0);
      muzzleDarkGeos.push(sidePort);
    }
    muzzleDarkGeos.push(createMuzzleBore(muzzleStartX + muzzleLen - 0.02, 0.02, 0.06, 0.09));
  } else if (id === 'ak200') {
    // Elongated AK-200 slotted flash suppressor
    muzzleLen = 0.78;
    const base = createCylinderX(0.11, 0.11, 0.24, 16);
    base.translate(muzzleStartX + 0.12, 0.02, 0);
    muzzleGeos.push(base);

    const cage = createCylinderX(0.118, 0.118, 0.52, 16);
    cage.translate(muzzleStartX + 0.5, 0.02, 0);
    muzzleGeos.push(cage);

    // 4 raised longitudinal ribs + dark slot recesses between them
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const prong = createBeveledBox(0.46, 0.045, 0.045, 0.005, 1);
      prong.translate(muzzleStartX + 0.52, 0.02 + Math.sin(ang) * 0.1, Math.cos(ang) * 0.1);
      muzzleGeos.push(prong);

      const sAng = (i * Math.PI) / 2;
      const slot = createBeveledBox(0.36, 0.048, 0.048, 0.004, 1);
      slot.translate(muzzleStartX + 0.5, 0.02 + Math.sin(sAng) * 0.102, Math.cos(sAng) * 0.102);
      muzzleDarkGeos.push(slot);
    }
    muzzleDarkGeos.push(createMuzzleBore(muzzleStartX + muzzleLen, 0.02, 0.056, 0.08));
  } else {
    // AKR iconic Krinkov flared conical booster
    muzzleLen = 0.88;
    const krinkPts = [
      new THREE.Vector2(0.08, 0),
      new THREE.Vector2(0.145, 0.06),
      new THREE.Vector2(0.145, 0.52),
      new THREE.Vector2(0.115, 0.56),
      new THREE.Vector2(0.185, 0.88),
      new THREE.Vector2(0.16, 0.88),
      new THREE.Vector2(0.08, 0.58),
    ];
    const krink = createLatheX(krinkPts, 24);
    krink.translate(muzzleStartX, 0.02, 0);
    muzzleGeos.push(krink);
    muzzleDarkGeos.push(createMuzzleBore(muzzleStartX + muzzleLen, 0.02, 0.125, 0.18));
  }

  muzzleGroup.add(new THREE.Mesh(safeMerge(muzzleGeos), mats.barrelMetal));
  muzzleGroup.add(new THREE.Mesh(safeMerge(muzzleDarkGeos), mats.darkBore));

  return {
    barrelGroup,
    muzzleGroup,
    muzzleTipX: muzzleStartX + muzzleLen + 0.06,
  };
}

function buildHandguard(id: WeaponId, mats: WeaponMaterialSet): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Handguard';

  const isWood = id === 'ak47' || id === 'akr';
  const mat = isWood ? mats.woodFurniture : mats.polymerFurniture;

  const hgGeos: THREE.BufferGeometry[] = [];
  const railGeos: THREE.BufferGeometry[] = [];
  const gripGeos: THREE.BufferGeometry[] = [];
  const slotDarkGeos: THREE.BufferGeometry[] = [];

  if (id === 'ak47') {
    // Classic wood lower & upper handguard (x: 1.35 to 3.05) with finger swells & vents
    const lower = createBeveledBox(1.68, 0.28, 0.36, 0.04, 2);
    lower.translate(2.2, -0.06, 0);
    hgGeos.push(lower);

    const upper = createBeveledBox(1.56, 0.18, 0.3, 0.035, 2);
    upper.translate(2.15, 0.19, 0);
    hgGeos.push(upper);

    // Side finger grooves / cooling vents
    for (let i = 0; i < 2; i++) {
      for (const side of [-1, 1]) {
        const vent = createBeveledBox(0.42, 0.055, 0.024, 0.005, 1);
        vent.translate(1.88 + i * 0.56, -0.04, side * 0.178);
        slotDarkGeos.push(vent);
      }
    }

    // Steel handguard retainer cap + left sling swivel
    const cap = createBeveledBox(0.12, 0.32, 0.34, 0.01, 1);
    cap.translate(3.08, -0.02, 0);
    railGeos.push(cap);
    railGeos.push(createSlingSwivel(3.04, -0.16, -0.17, Math.PI / 2));
  } else if (id === 'akr') {
    // Short compact laminated wood handguard (x: 1.35 to 2.40) with cooling slots
    const lower = createBeveledBox(1.02, 0.3, 0.37, 0.045, 2);
    lower.translate(1.87, -0.05, 0);
    hgGeos.push(lower);

    const upper = createBeveledBox(0.95, 0.2, 0.31, 0.035, 2);
    upper.translate(1.85, 0.19, 0);
    hgGeos.push(upper);

    for (const side of [-1, 1]) {
      const vent = createBeveledBox(0.48, 0.055, 0.024, 0.005, 1);
      vent.translate(1.87, -0.03, side * 0.182);
      slotDarkGeos.push(vent);
    }

    const cap = createBeveledBox(0.1, 0.32, 0.35, 0.01, 1);
    cap.translate(2.42, -0.01, 0);
    railGeos.push(cap);
    railGeos.push(createSlingSwivel(2.4, -0.15, -0.18, Math.PI / 2));
  } else if (id === 'ak12' || id === 'ak15') {
    // Long free-float ventilated Ratnik polymer handguard (x: 1.35 to 3.45)
    const main = createBeveledBox(2.08, 0.44, 0.37, 0.035, 2);
    main.translate(2.4, 0.04, 0);
    hgGeos.push(main);

    // Side cooling vent louvers + recessed dark slots
    for (let i = 0; i < 4; i++) {
      for (const side of [-1, 1]) {
        const louver = createBeveledBox(0.24, 0.1, 0.03, 0.005, 1);
        louver.translate(1.85 + i * 0.36, 0.06, side * 0.185);
        railGeos.push(louver);

        const slot = createBeveledBox(0.18, 0.055, 0.018, 0.003, 1);
        slot.translate(1.85 + i * 0.36, 0.06, side * 0.196);
        slotDarkGeos.push(slot);
      }
    }

    // QD sling cup & cross-pin
    railGeos.push(createSlingSwivel(3.25, -0.1, -0.19, Math.PI / 2));

    // Top & bottom Picatinny rails
    const topRail = createPicatinnyRail(2.02, 0.21, 0.065);
    topRail.translate(2.4, 0.26, 0);
    railGeos.push(topRail);

    const botRail = createPicatinnyRail(1.5, 0.2, 0.055);
    botRail.rotateX(Math.PI);
    botRail.translate(2.45, -0.18, 0);
    railGeos.push(botRail);

    // AK-15 distinctive angled tactical foregrip on bottom rail
    if (id === 'ak15') {
      const afgBase = createBeveledBox(0.75, 0.11, 0.23, 0.015, 2);
      afgBase.translate(2.65, -0.27, 0);
      gripGeos.push(afgBase);

      const afgStub = createBeveledBox(0.26, 0.42, 0.23, 0.025, 2);
      afgStub.rotateZ(-0.22);
      afgStub.translate(2.58, -0.48, 0);
      gripGeos.push(afgStub);

      const afgCollar = createCylinderX(0.135, 0.135, 0.06, 12);
      afgCollar.rotateZ(Math.PI / 2);
      afgCollar.translate(2.59, -0.35, 0);
      railGeos.push(afgCollar);
    }
  } else {
    // AK-200 quad-rail handguard (x: 1.35 to 3.12) + ribbed rubber rail covers
    const core = createBeveledBox(1.75, 0.44, 0.38, 0.025, 2);
    core.translate(2.24, 0.04, 0);
    hgGeos.push(core);

    const topRail = createPicatinnyRail(1.7, 0.21, 0.065);
    topRail.translate(2.24, 0.26, 0);
    railGeos.push(topRail);

    const botRail = createPicatinnyRail(1.6, 0.21, 0.06);
    botRail.rotateX(Math.PI);
    botRail.translate(2.24, -0.18, 0);
    railGeos.push(botRail);

    for (const side of [-1, 1]) {
      const sideRail = createPicatinnyRail(1.45, 0.18, 0.055);
      sideRail.rotateX((side * Math.PI) / 2);
      sideRail.translate(2.24, 0.04, side * 0.19);
      railGeos.push(sideRail);

      const cover = createBeveledBox(0.88, 0.16, 0.045, 0.01, 1);
      cover.translate(2.24, 0.04, side * 0.235);
      gripGeos.push(cover);
    }
    railGeos.push(createSlingSwivel(3.0, -0.12, -0.2, Math.PI / 2));
  }

  group.add(new THREE.Mesh(safeMerge(hgGeos), mat));
  if (railGeos.length > 0) {
    group.add(new THREE.Mesh(safeMerge(railGeos), mats.railAnodized));
  }
  if (gripGeos.length > 0) {
    group.add(new THREE.Mesh(safeMerge(gripGeos), mats.polymerGrip));
  }
  if (slotDarkGeos.length > 0) {
    group.add(new THREE.Mesh(safeMerge(slotDarkGeos), mats.darkBore));
  }

  return group;
}

function buildStock(id: WeaponId, mats: WeaponMaterialSet): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Stock';

  if (id === 'ak47') {
    // Classic angled laminated wood AK-47 stock (x: -1.25 to -3.65)
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.12);
    shape.lineTo(-0.32, 0.1);
    shape.lineTo(-2.35, -0.16);
    shape.lineTo(-2.35, -1.04);
    shape.lineTo(-1.1, -0.58);
    shape.lineTo(-0.35, -0.34);
    shape.lineTo(0, -0.32);
    shape.closePath();

    const stockGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.29,
      bevelEnabled: true,
      bevelThickness: 0.032,
      bevelSize: 0.025,
      bevelSegments: 2,
    });
    stockGeo.translate(-1.25, 0, -0.145);
    group.add(new THREE.Mesh(stockGeo, mats.woodFurniture));

    // Steel buttplate + cleaning-kit trapdoor + rear sling swivel
    const metalGeos: THREE.BufferGeometry[] = [];
    const butt = createBeveledBox(0.08, 0.94, 0.34, 0.01, 1);
    butt.translate(-3.61, -0.6, 0);
    metalGeos.push(butt);

    const trapdoor = new THREE.CylinderGeometry(0.065, 0.065, 0.03, 12);
    trapdoor.rotateZ(Math.PI / 2);
    trapdoor.translate(-3.65, -0.54, 0);
    metalGeos.push(trapdoor);

    metalGeos.push(createSlingSwivel(-3.15, -0.82, 0, 0));
    group.add(new THREE.Mesh(safeMerge(metalGeos), mats.receiverMetal));
  } else if (id === 'akr') {
    // Iconic AKS-74U triangular side-folding stamped steel skeleton stock
    const geos: THREE.BufferGeometry[] = [];

    // Folding hinge block + pin
    const hinge = createBeveledBox(0.18, 0.42, 0.36, 0.012, 1);
    hinge.translate(-1.32, -0.1, 0);
    geos.push(hinge);

    const hingePin = new THREE.CylinderGeometry(0.036, 0.036, 0.44, 10);
    hingePin.translate(-1.32, -0.1, -0.18);
    geos.push(hingePin);

    // Top strut
    const topStrut = createBeveledBox(2.2, 0.095, 0.12, 0.008, 1);
    topStrut.rotateZ(0.03);
    topStrut.translate(-2.45, 0.04, 0);
    geos.push(topStrut);

    // Bottom angled strut
    const botStrut = createBeveledBox(2.28, 0.09, 0.12, 0.008, 1);
    botStrut.rotateZ(-0.28);
    botStrut.translate(-2.43, -0.45, 0);
    geos.push(botStrut);

    // Buttplate + sling loop
    const butt = createBeveledBox(0.11, 0.92, 0.22, 0.01, 1);
    butt.translate(-3.54, -0.36, 0);
    geos.push(butt);
    geos.push(createSlingSwivel(-3.3, -0.68, -0.09, Math.PI / 2));

    group.add(new THREE.Mesh(safeMerge(geos), mats.receiverMetal));
  } else if (id === 'ak12' || id === 'ak15') {
    // Modern Ratnik L-shaped telescoping folding stock
    const polyGeos: THREE.BufferGeometry[] = [];
    const padGeos: THREE.BufferGeometry[] = [];
    const metalGeos: THREE.BufferGeometry[] = [];

    // Hinge & buffer tube
    const hinge = createBeveledBox(0.22, 0.42, 0.35, 0.012, 1);
    hinge.translate(-1.34, -0.1, 0);
    polyGeos.push(hinge);

    const hingePin = new THREE.CylinderGeometry(0.038, 0.038, 0.45, 10);
    hingePin.translate(-1.34, -0.1, -0.18);
    metalGeos.push(hingePin);

    const tube = createCylinderX(0.12, 0.12, 1.95, 16);
    tube.translate(-2.4, 0.02, 0);
    polyGeos.push(tube);

    // Slanted lower L-arm & cheek riser body + release lever
    const upperBody = createBeveledBox(1.42, 0.28, 0.32, 0.025, 2);
    upperBody.translate(-2.95, 0.04, 0);
    polyGeos.push(upperBody);

    const lowerStrut = createBeveledBox(1.48, 0.11, 0.2, 0.015, 2);
    lowerStrut.rotateZ(-0.42);
    lowerStrut.translate(-2.9, -0.44, 0);
    polyGeos.push(lowerStrut);

    const latchPaddle = createBeveledBox(0.36, 0.09, 0.18, 0.008, 1);
    latchPaddle.translate(-2.6, -0.16, 0);
    metalGeos.push(latchPaddle);

    const rearSpine = createBeveledBox(0.26, 0.98, 0.32, 0.02, 2);
    rearSpine.translate(-3.62, -0.36, 0);
    polyGeos.push(rearSpine);

    metalGeos.push(createSlingSwivel(-3.45, -0.78, -0.15, Math.PI / 2));

    // Ribbed rubber recoil buttpad
    const pad = createBeveledBox(0.15, 1.02, 0.34, 0.02, 2);
    pad.translate(-3.79, -0.36, 0);
    padGeos.push(pad);

    group.add(new THREE.Mesh(safeMerge(polyGeos), mats.polymerFurniture));
    group.add(new THREE.Mesh(safeMerge(metalGeos), mats.railAnodized));
    group.add(new THREE.Mesh(safeMerge(padGeos), mats.rubberPad));
  } else {
    // AK-200 / EVO trapezoidal slotted telescoping stock
    const polyGeos: THREE.BufferGeometry[] = [];
    const padGeos: THREE.BufferGeometry[] = [];
    const metalGeos: THREE.BufferGeometry[] = [];

    const hinge = createBeveledBox(0.22, 0.42, 0.35, 0.012, 1);
    hinge.translate(-1.34, -0.1, 0);
    polyGeos.push(hinge);

    const hingePin = new THREE.CylinderGeometry(0.036, 0.036, 0.44, 10);
    hingePin.translate(-1.34, -0.1, -0.18);
    metalGeos.push(hingePin);

    const tube = createCylinderX(0.12, 0.12, 1.85, 16);
    tube.translate(-2.35, 0.01, 0);
    polyGeos.push(tube);

    const topSpine = createBeveledBox(1.45, 0.24, 0.32, 0.02, 2);
    topSpine.translate(-2.96, 0.03, 0);
    polyGeos.push(topSpine);

    const botArm = createBeveledBox(1.42, 0.16, 0.26, 0.015, 2);
    botArm.rotateZ(-0.34);
    botArm.translate(-2.95, -0.38, 0);
    polyGeos.push(botArm);

    const rearFrame = createBeveledBox(0.32, 0.88, 0.32, 0.02, 2);
    rearFrame.translate(-3.58, -0.3, 0);
    polyGeos.push(rearFrame);

    metalGeos.push(createSlingSwivel(-3.4, -0.68, -0.15, Math.PI / 2));

    const pad = createBeveledBox(0.14, 0.92, 0.34, 0.018, 2);
    pad.translate(-3.78, -0.3, 0);
    padGeos.push(pad);

    group.add(new THREE.Mesh(safeMerge(polyGeos), mats.polymerFurniture));
    group.add(new THREE.Mesh(safeMerge(metalGeos), mats.railAnodized));
    group.add(new THREE.Mesh(safeMerge(padGeos), mats.rubberPad));
  }

  return group;
}

function buildMagazine(id: WeaponId, mats: WeaponMaterialSet): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Magazine';

  const is762 = id === 'ak47' || id === 'ak15';
  const sweepDeg = is762 ? 32 : 20;
  const length = is762 ? 1.88 : 1.78;
  const width = is762 ? 0.56 : 0.5;
  const thickness = is762 ? 0.26 : 0.235;

  const magGeo = createCurvedMagazineGeometry({
    sweepDeg,
    length,
    width,
    thickness,
    ribCount: id === 'akr' ? 0 : id === 'ak15' ? 6 : id === 'ak47' ? 4 : 5,
    wafflePattern: id === 'ak15',
  });

  const magMat =
    id === 'ak47' ? mats.steelMag : id === 'akr' ? mats.bakeliteMag : mats.polymerMag;

  const magMesh = new THREE.Mesh(magGeo, magMat);
  magMesh.position.set(0.28, -0.3, 0);
  group.add(magMesh);

  // Locking lugs (front hook + rear catch)
  const lugGeos: THREE.BufferGeometry[] = [];
  const frontLug = createBeveledBox(0.08, 0.07, 0.14, 0.005, 1);
  frontLug.translate(0.58, -0.32, 0);
  lugGeos.push(frontLug);
  const rearLug = createBeveledBox(0.09, 0.06, 0.14, 0.005, 1);
  rearLug.translate(-0.02, -0.35, 0);
  lugGeos.push(rearLug);
  group.add(new THREE.Mesh(safeMerge(lugGeos), mats.barrelMetal));

  // Brass top cartridge visible in feed lips (and witness strip on AK-12/AK-15)
  const brassGeos: THREE.BufferGeometry[] = [];
  const topRound = createCylinderX(0.042, 0.028, 0.44, 10);
  topRound.rotateZ(0.06);
  topRound.translate(0.32, -0.26, 0);
  brassGeos.push(topRound);

  if (id === 'ak12' || id === 'ak15') {
    for (let i = 0; i < 4; i++) {
      const round = createCylinderX(0.032, 0.032, 0.26, 8);
      round.rotateZ(-0.18 - i * 0.05);
      round.translate(0.32 + i * 0.04, -0.78 - i * 0.16, 0);
      brassGeos.push(round);
    }
  }
  const brassMesh = new THREE.Mesh(safeMerge(brassGeos), mats.brassAccent);
  if (id === 'ak12' || id === 'ak15') {
    brassMesh.scale.set(1, 1, 1.05);
  }
  group.add(brassMesh);

  return group;
}

export function buildWeaponModel(id: WeaponId, mats: WeaponMaterialSet): BuiltWeapon {
  if (
    id === 'glock17' ||
    id === 'deagle' ||
    id === 'usp' ||
    id === 'r8' ||
    id === 'tec9' ||
    id === 'p250'
  ) {
    return buildPistolModel(id as PistolWeaponId, mats);
  }
  if (
    id === 'm1garand' ||
    id === 'm14' ||
    id === 'm16' ||
    id === 'm16a1' ||
    id === 'm4'
  ) {
    return buildUsWeaponModel(id, mats);
  }
  if (
    id === 'm82a1' ||
    id === 'ssg08' ||
    id === 'ssg3000' ||
    id === 'm40a5'
  ) {
    return buildSniperModel(id as SniperWeaponId, mats);
  }
  const akId: AkWeaponId = id;
  const root = new THREE.Group();
  root.name = `Weapon_${akId.toUpperCase()}`;

  const explodeGroups: BuiltWeapon['explodeGroups'] = [];

  // 1. Receiver + Bolt + Trigger
  const { receiverGroup, boltGroup, triggerMesh } = buildReceiverCore(akId, mats);
  root.add(receiverGroup);
  registerPart(root, boltGroup, new THREE.Vector3(0, 0.15, 0.55), explodeGroups);

  // 2. Dust Cover
  const dustCover = buildDustCover(id, mats);
  registerPart(root, dustCover, new THREE.Vector3(0, 0.72, 0), explodeGroups);

  // 3. Sights
  const sights = buildSights(id, mats);
  registerPart(root, sights, new THREE.Vector3(0, 0.42, 0), explodeGroups);

  // 4. Barrel + Muzzle Device
  const { barrelGroup, muzzleGroup, muzzleTipX } = buildBarrelAndGas(id, mats);
  registerPart(root, barrelGroup, new THREE.Vector3(0.55, 0, 0), explodeGroups);
  registerPart(root, muzzleGroup, new THREE.Vector3(1.25, 0, 0), explodeGroups);

  // 5. Handguard
  const handguard = buildHandguard(id, mats);
  registerPart(root, handguard, new THREE.Vector3(0.45, -0.35, 0), explodeGroups);

  // 6. Stock
  const stock = buildStock(id, mats);
  registerPart(root, stock, new THREE.Vector3(-0.95, 0, 0), explodeGroups);

  // 7. Pistol Grip
  const gripGroup = new THREE.Group();
  gripGroup.name = 'PistolGrip';
  const gripGeo = createPistolGripGeometry(id === 'ak12' || id === 'ak15');
  const gripMat = id === 'ak47' || id === 'akr' ? mats.woodFurniture : mats.polymerGrip;
  const gripMesh = new THREE.Mesh(gripGeo, gripMat);
  gripMesh.position.set(-0.82, -0.32, 0);
  gripGroup.add(gripMesh);
  registerPart(root, gripGroup, new THREE.Vector3(-0.1, -0.58, 0), explodeGroups);

  // 8. Magazine
  const magazine = buildMagazine(id, mats);
  registerPart(root, magazine, new THREE.Vector3(0.18, -0.92, 0), explodeGroups);

  // 9. Muzzle Flash (brief additive spark shown only during fire animation)
  const flashGeo = new THREE.ConeGeometry(0.22, 0.75, 8);
  flashGeo.rotateZ(-Math.PI / 2);
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffb84d,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
  muzzleFlash.name = 'MuzzleFlash';
  muzzleFlash.position.set(muzzleTipX + 0.35, 0.02, 0);
  muzzleFlash.visible = false;
  root.add(muzzleFlash);

  enableShadows(root);
  muzzleFlash.castShadow = false;
  muzzleFlash.receiveShadow = false;

  // Center weapon horizontally around X=0 for balanced turntable/orbit framing
  const box = new THREE.Box3().setFromObject(root);
  const centerX = (box.min.x + box.max.x) / 2;
  root.position.set(-centerX, 0, 0);

  return {
    id,
    root,
    boltGroup,
    boltBaseX: boltGroup.position.x,
    triggerMesh,
    muzzleFlash,
    muzzleTipLocal: new THREE.Vector3(muzzleTipX, 0.02, 0),
    explodeGroups,
    metrics: countModelMetrics(root),
  };
}
