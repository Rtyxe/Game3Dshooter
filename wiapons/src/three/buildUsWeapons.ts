import * as THREE from 'three';
import { UsWeaponId } from '../types/weapons';
import { BuiltWeapon, countModelMetrics } from './buildWeapons';
import { WeaponMaterialSet } from './materials';
import {
  createBeveledBox,
  createCurvedMagazineGeometry,
  createCylinderX,
  createLatheX,
  createMuzzleBore,
  createPicatinnyRail,
  createReceiverPins,
  createSlingSwivel,
  safeMerge,
} from './weaponGeometry';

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

function createMuzzleFlash(tipX: number, y = 0.04): THREE.Mesh {
  const flashGeo = new THREE.ConeGeometry(0.22, 0.78, 8);
  flashGeo.rotateZ(-Math.PI / 2);
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffb84d,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const flash = new THREE.Mesh(flashGeo, flashMat);
  flash.name = 'MuzzleFlash';
  flash.position.set(tipX + 0.36, y, 0);
  flash.visible = false;
  return flash;
}

// ============================================================================
// 1. M1 GARAND (.30-06) & M14 (7.62x51 NATO)
// ============================================================================
function buildM1OrM14(
  id: 'm1garand' | 'm14',
  mats: WeaponMaterialSet
): BuiltWeapon {
  const isM14 = id === 'm14';
  const root = new THREE.Group();
  root.name = isM14 ? 'Weapon_M14' : 'Weapon_M1_GARAND';
  const explodeGroups: BuiltWeapon['explodeGroups'] = [];

  // 1. Receiver Core (open-top bridge + trigger guard + rear aperture sight)
  const receiverGroup = new THREE.Group();
  receiverGroup.name = 'ReceiverGroup';

  const recGeos: THREE.BufferGeometry[] = [];
  // Lower receiver side walls & bridge
  for (const side of [-1, 1]) {
    const wall = createBeveledBox(2.25, 0.36, 0.08, 0.01, 2);
    wall.translate(0.05, -0.02, side * 0.14);
    recGeos.push(wall);
  }
  const bottomBed = createBeveledBox(2.25, 0.16, 0.34, 0.012, 2);
  bottomBed.translate(0.05, -0.15, 0);
  recGeos.push(bottomBed);

  // Rear receiver bridge (sight mount)
  const rearBridge = createBeveledBox(0.62, 0.24, 0.35, 0.012, 2);
  rearBridge.translate(-0.78, 0.14, 0);
  recGeos.push(rearBridge);

  // Front receiver ring
  const frontRing = createLatheX(
    [
      new THREE.Vector2(0.18, 0),
      new THREE.Vector2(0.18, 0.44),
    ],
    18
  );
  frontRing.translate(0.95, 0.06, 0);
  recGeos.push(frontRing);

  // Trigger guard & Garand/M14 forward trigger-bow safety lever
  const guardBot = createBeveledBox(0.56, 0.038, 0.13, 0.006, 1);
  guardBot.translate(-0.52, -0.49, 0);
  recGeos.push(guardBot);

  const guardRear = createBeveledBox(0.045, 0.22, 0.13, 0.006, 1);
  guardRear.rotateZ(0.2);
  guardRear.translate(-0.78, -0.39, 0);
  recGeos.push(guardRear);

  const guardFront = createBeveledBox(0.045, 0.22, 0.13, 0.006, 1);
  guardFront.rotateZ(-0.18);
  guardFront.translate(-0.26, -0.39, 0);
  recGeos.push(guardFront);

  const safetyTab = createBeveledBox(0.09, 0.12, 0.04, 0.005, 1);
  safetyTab.rotateZ(-0.25);
  safetyTab.translate(-0.34, -0.34, 0);
  recGeos.push(safetyTab);

  // Trigger group & receiver cross-pins
  recGeos.push(
    ...createReceiverPins(
      [
        [-0.54, -0.18],
        [-0.74, -0.14],
        [0.42, -0.14],
      ],
      0.36,
      0.02
    )
  );

  if (isM14) {
    // M14 selector lock lug & roller bolt catch on right/left rear
    const sel = createBeveledBox(0.16, 0.1, 0.07, 0.008, 1);
    sel.translate(-0.78, 0.08, 0.21);
    recGeos.push(sel);

    const boltLock = createBeveledBox(0.1, 0.16, 0.045, 0.005, 1);
    boltLock.translate(-0.42, 0.04, -0.19);
    recGeos.push(boltLock);
  }

  receiverGroup.add(new THREE.Mesh(safeMerge(recGeos), mats.receiverMetal));

  // Open receiver interior recess
  const recRecess = createBeveledBox(0.88, 0.16, 0.2, 0.006, 1);
  recRecess.translate(0.24, 0.06, 0);
  receiverGroup.add(new THREE.Mesh(recRecess, mats.darkBore));

  // Trigger
  const triggerShape = new THREE.Shape();
  triggerShape.moveTo(0, 0);
  triggerShape.lineTo(0.05, 0);
  triggerShape.quadraticCurveTo(0.01, -0.12, 0.065, -0.2);
  triggerShape.lineTo(0.02, -0.21);
  triggerShape.quadraticCurveTo(-0.04, -0.1, 0, 0);
  const triggerGeo = new THREE.ExtrudeGeometry(triggerShape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1,
  });
  triggerGeo.translate(0, 0, -0.025);
  const triggerMesh = new THREE.Mesh(triggerGeo, mats.barrelMetal);
  triggerMesh.position.set(-0.54, -0.25, 0);
  receiverGroup.add(triggerMesh);
  root.add(receiverGroup);

  // 2. Bolt + Right-Side Operating Rod (cycles backward on fire!)
  const boltGroup = new THREE.Group();
  boltGroup.name = 'BoltAndOpRod';

  const boltGeos: THREE.BufferGeometry[] = [];
  const boltBody = createBeveledBox(0.88, 0.14, 0.18, 0.015, 2);
  boltBody.translate(0.12, 0.12, 0);
  boltGeos.push(boltBody);

  // Operating rod arm along right side (+Z)
  const opRodShaft = createCylinderX(0.036, 0.036, 2.85, 10);
  opRodShaft.translate(1.85, -0.02, 0.195);
  boltGeos.push(opRodShaft);

  // Swept charging handle knob
  const opHandleArm = createBeveledBox(0.14, 0.07, 0.18, 0.012, 2);
  opHandleArm.translate(0.32, 0.06, 0.26);
  boltGeos.push(opHandleArm);

  const opHandleKnob = createBeveledBox(0.11, 0.1, 0.11, 0.018, 2);
  opHandleKnob.translate(0.32, 0.09, 0.35);
  boltGeos.push(opHandleKnob);

  boltGroup.add(new THREE.Mesh(safeMerge(boltGeos), mats.boltChrome));
  registerPart(root, boltGroup, new THREE.Vector3(0, 0.32, 0.55), explodeGroups);

  // 3. Internal En-Bloc Brass Clip (M1 Garand) OR Detachable 20-Round Box Magazine (M14)
  const magGroup = new THREE.Group();
  magGroup.name = isM14 ? 'Magazine20rd' : 'EnBlocClip';
  if (isM14) {
    const m14MagGeos: THREE.BufferGeometry[] = [];
    const magBody = createBeveledBox(0.68, 1.32, 0.25, 0.014, 2);
    magBody.rotateZ(0.05);
    magBody.translate(0.26, -0.82, 0);
    m14MagGeos.push(magBody);

    for (let i = 0; i < 3; i++) {
      const rib = createBeveledBox(0.69, 0.04, 0.27, 0.005, 1);
      rib.rotateZ(0.05);
      rib.translate(0.24 + i * 0.015, -0.58 - i * 0.28, 0);
      m14MagGeos.push(rib);
    }
    const basePlate = createBeveledBox(0.73, 0.07, 0.28, 0.008, 1);
    basePlate.rotateZ(0.05);
    basePlate.translate(0.22, -1.48, 0);
    m14MagGeos.push(basePlate);

    magGroup.add(new THREE.Mesh(safeMerge(m14MagGeos), mats.steelMag));

    // Top brass 7.62 NATO cartridge visible when exploded
    const topRound = createCylinderX(0.044, 0.028, 0.52, 10);
    topRound.translate(0.28, -0.14, 0);
    magGroup.add(new THREE.Mesh(topRound, mats.brassAccent));
    registerPart(root, magGroup, new THREE.Vector3(0.1, -0.9, 0), explodeGroups);
  } else {
    // 8-round .30-06 brass clip visible inside open receiver
    const clipFrame = new THREE.Mesh(
      createBeveledBox(0.72, 0.36, 0.19, 0.008, 1),
      mats.barrelMetal
    );
    clipFrame.position.set(0.25, -0.08, 0);
    magGroup.add(clipFrame);

    const brassGeos: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 8; i++) {
      const cart = createCylinderX(0.036, 0.025, 0.68, 10);
      cart.translate(
        0.26,
        0.05 - Math.floor(i / 2) * 0.068,
        (i % 2 === 0 ? -1 : 1) * 0.046
      );
      brassGeos.push(cart);
    }
    magGroup.add(new THREE.Mesh(safeMerge(brassGeos), mats.brassAccent));
    registerPart(root, magGroup, new THREE.Vector3(0, 0.85, 0), explodeGroups);
  }

  // 4. Full-Length Sculpted Walnut Stock & Handguard
  const stockGroup = new THREE.Group();
  stockGroup.name = 'WoodStock';

  const stockShape = new THREE.Shape();
  stockShape.moveTo(-4.25, -0.82);
  stockShape.lineTo(-4.25, -0.05);
  stockShape.lineTo(-1.85, -0.08);
  // Semi-pistol-grip wrist curve
  stockShape.quadraticCurveTo(-1.35, -0.1, -1.1, -0.2);
  stockShape.lineTo(3.55, -0.14);
  stockShape.lineTo(3.55, 0.06);
  stockShape.lineTo(1.15, 0.08);
  stockShape.lineTo(1.15, -0.08);
  stockShape.lineTo(-0.95, -0.08);
  stockShape.lineTo(-1.05, -0.32);
  stockShape.quadraticCurveTo(-1.32, -0.68, -1.62, -0.66);
  stockShape.quadraticCurveTo(-2.1, -0.45, -2.55, -0.48);
  stockShape.lineTo(-4.25, -0.82);
  stockShape.closePath();

  const stockGeo = new THREE.ExtrudeGeometry(stockShape, {
    depth: 0.32,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.035,
    bevelSegments: 3,
  });
  stockGeo.translate(0, 0, -0.16);
  stockGroup.add(new THREE.Mesh(stockGeo, mats.woodFurniture));

  // Buttplate trapdoor, barrel bands, recoil crossbolt & sling swivels
  const plateGeos: THREE.BufferGeometry[] = [];
  const buttPlate = createBeveledBox(0.08, 0.86, 0.37, 0.012, 2);
  buttPlate.translate(-4.29, -0.44, 0);
  plateGeos.push(buttPlate);

  const trapDoor = new THREE.CylinderGeometry(0.065, 0.065, 0.03, 12);
  trapDoor.rotateZ(Math.PI / 2);
  trapDoor.translate(-4.33, -0.4, 0);
  plateGeos.push(trapDoor);

  if (isM14) {
    const rest = createBeveledBox(0.24, 0.06, 0.35, 0.008, 1);
    rest.translate(-4.18, 0.01, 0);
    plateGeos.push(rest);
  }
  const midBand = createBeveledBox(0.14, 0.34, 0.38, 0.01, 1);
  midBand.translate(2.38, 0.05, 0);
  plateGeos.push(midBand);

  const frontFerrule = createBeveledBox(0.16, 0.32, 0.36, 0.01, 1);
  frontFerrule.translate(3.56, 0.05, 0);
  plateGeos.push(frontFerrule);

  plateGeos.push(...createReceiverPins([[0.65, -0.14]], 0.37, 0.026));
  plateGeos.push(createSlingSwivel(-3.7, -0.74, 0, 0));
  plateGeos.push(createSlingSwivel(3.45, -0.15, 0, 0));

  stockGroup.add(new THREE.Mesh(safeMerge(plateGeos), mats.receiverMetal));
  registerPart(root, stockGroup, new THREE.Vector3(-0.65, -0.45, 0), explodeGroups);

  // 5. Upper Handguard Shell (Wood on M1 Garand, Vented Fiberglass/Polymer on M14)
  const hgGroup = new THREE.Group();
  hgGroup.name = 'UpperHandguard';
  const hgGeos: THREE.BufferGeometry[] = [];
  if (isM14) {
    const cover = createBeveledBox(2.25, 0.14, 0.33, 0.035, 2);
    cover.translate(2.35, 0.17, 0);
    hgGeos.push(cover);
    const ventSlots: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) {
      const slot = createBeveledBox(0.14, 0.04, 0.24, 0.006, 1);
      slot.translate(1.52 + i * 0.32, 0.23, 0);
      ventSlots.push(slot);
    }
    hgGroup.add(new THREE.Mesh(safeMerge(hgGeos), mats.bakeliteMag));
    hgGroup.add(new THREE.Mesh(safeMerge(ventSlots), mats.darkBore));
  } else {
    const rearWood = createBeveledBox(1.12, 0.15, 0.33, 0.038, 2);
    rearWood.translate(1.75, 0.16, 0);
    hgGeos.push(rearWood);
    const frontWood = createBeveledBox(1.06, 0.14, 0.31, 0.035, 2);
    frontWood.translate(2.96, 0.16, 0);
    hgGeos.push(frontWood);
    hgGroup.add(new THREE.Mesh(safeMerge(hgGeos), mats.woodFurniture));
  }
  registerPart(root, hgGroup, new THREE.Vector3(0.25, 0.52, 0), explodeGroups);

  // 6. Barrel, Gas Cylinder & Sights
  const barrelGroup = new THREE.Group();
  barrelGroup.name = 'BarrelAssembly';
  const bGeos: THREE.BufferGeometry[] = [];

  const barrelLen = isM14 ? 4.35 : 4.75;
  const barrel = createCylinderX(0.082, 0.072, barrelLen, 16);
  barrel.translate(1.15 + barrelLen / 2, 0.08, 0);
  bGeos.push(barrel);

  // Under-barrel gas cylinder + figure-8 gas lock screw
  const gasStart = isM14 ? 3.55 : 3.62;
  const gasLen = isM14 ? 0.92 : 1.95;
  const gasTube = createCylinderX(0.088, 0.082, gasLen, 14);
  gasTube.translate(gasStart + gasLen / 2, -0.07, 0);
  bGeos.push(gasTube);

  const gasPlug = createBeveledBox(0.16, 0.24, 0.18, 0.01, 1);
  gasPlug.translate(gasStart + gasLen - 0.12, 0.0, 0);
  bGeos.push(gasPlug);

  const gasScrew = createCylinderX(0.055, 0.055, 0.14, 12);
  gasScrew.translate(gasStart + gasLen + 0.02, -0.07, 0);
  bGeos.push(gasScrew);

  // Rear sight windage drums & aperture ears
  const rearSight = createBeveledBox(0.24, 0.18, 0.28, 0.01, 1);
  rearSight.translate(-0.92, 0.3, 0);
  bGeos.push(rearSight);

  const windageKnob = new THREE.CylinderGeometry(0.075, 0.075, 0.42, 12);
  windageKnob.rotateX(Math.PI / 2);
  windageKnob.translate(-0.92, 0.24, 0);
  bGeos.push(windageKnob);

  // Front sight ears
  const frontX = isM14 ? 5.28 : 5.65;
  const fsBase = createBeveledBox(0.2, 0.22, 0.16, 0.008, 1);
  fsBase.translate(frontX, 0.19, 0);
  bGeos.push(fsBase);
  for (const side of [-1, 1]) {
    const ear = createBeveledBox(0.14, 0.15, 0.03, 0.004, 1);
    ear.translate(frontX, 0.32, side * 0.065);
    bGeos.push(ear);
  }
  const blade = createBeveledBox(0.03, 0.12, 0.028, 0.003, 1);
  blade.translate(frontX, 0.31, 0);
  bGeos.push(blade);

  barrelGroup.add(new THREE.Mesh(safeMerge(bGeos), mats.barrelMetal));
  const peepHole = createCylinderX(0.03, 0.03, 0.12, 10);
  peepHole.translate(-0.92, 0.33, 0);
  barrelGroup.add(new THREE.Mesh(peepHole, mats.darkBore));
  registerPart(root, barrelGroup, new THREE.Vector3(0.65, 0.12, 0), explodeGroups);

  // 7. Muzzle Device (M14 slotted flash suppressor OR Garand bayonet lug & muzzle crown)
  const muzzleGroup = new THREE.Group();
  muzzleGroup.name = 'MuzzleDevice';
  const muzzleGeos: THREE.BufferGeometry[] = [];
  const muzzleDark: THREE.BufferGeometry[] = [];
  let tipX = 1.15 + barrelLen;

  if (isM14) {
    const base = createCylinderX(0.11, 0.11, 0.2, 16);
    base.translate(tipX + 0.06, 0.08, 0);
    muzzleGeos.push(base);

    // Slotted flash suppressor tines
    for (let i = 0; i < 5; i++) {
      const ang = (i * Math.PI * 2) / 5;
      const tine = createBeveledBox(0.54, 0.038, 0.038, 0.004, 1);
      tine.translate(tipX + 0.42, 0.08 + Math.sin(ang) * 0.09, Math.cos(ang) * 0.09);
      muzzleGeos.push(tine);
    }
    const lug = createBeveledBox(0.18, 0.12, 0.08, 0.006, 1);
    lug.translate(tipX + 0.12, -0.06, 0);
    muzzleGeos.push(lug);
    tipX += 0.72;
    muzzleDark.push(createMuzzleBore(tipX - 0.04, 0.08, 0.065, 0.12));
  } else {
    const crown = createCylinderX(0.09, 0.082, 0.16, 16);
    crown.translate(tipX + 0.04, 0.08, 0);
    muzzleGeos.push(crown);
    const lug = createBeveledBox(0.22, 0.14, 0.09, 0.008, 1);
    lug.translate(tipX - 0.2, -0.14, 0);
    muzzleGeos.push(lug);
    tipX += 0.14;
    muzzleDark.push(createMuzzleBore(tipX - 0.02, 0.08, 0.048, 0.08));
  }

  muzzleGroup.add(new THREE.Mesh(safeMerge(muzzleGeos), mats.barrelMetal));
  muzzleGroup.add(new THREE.Mesh(safeMerge(muzzleDark), mats.darkBore));
  registerPart(root, muzzleGroup, new THREE.Vector3(1.3, 0.1, 0), explodeGroups);

  // 8. Muzzle Flash
  const muzzleFlash = createMuzzleFlash(tipX, 0.08);
  root.add(muzzleFlash);

  enableShadows(root);
  muzzleFlash.castShadow = false;
  muzzleFlash.receiveShadow = false;

  const box = new THREE.Box3().setFromObject(root);
  root.position.set(-(box.min.x + box.max.x) / 2, 0, 0);

  return {
    id,
    root,
    boltGroup,
    boltBaseX: boltGroup.position.x,
    triggerMesh,
    muzzleFlash,
    muzzleTipLocal: new THREE.Vector3(tipX, 0.08, 0),
    explodeGroups,
    metrics: countModelMetrics(root),
  };
}

// ============================================================================
// 2. AR-15 FAMILY: M16 (A2/A4), M16A1 (Vietnam), M4 Carbine
// ============================================================================
function buildAR15Family(
  id: 'm16' | 'm16a1' | 'm4',
  mats: WeaponMaterialSet
): BuiltWeapon {
  const isA1 = id === 'm16a1';
  const isM4 = id === 'm4';
  const root = new THREE.Group();
  root.name = `Weapon_${id.toUpperCase()}`;
  const explodeGroups: BuiltWeapon['explodeGroups'] = [];

  // 1. Forged Lower Receiver + Controls
  const receiverGroup = new THREE.Group();
  receiverGroup.name = 'LowerReceiver';
  const lowerGeos: THREE.BufferGeometry[] = [];

  const lowerMain = createBeveledBox(2.22, 0.44, 0.34, 0.014, 2);
  lowerMain.translate(-0.02, -0.16, 0);
  lowerGeos.push(lowerMain);

  // Flared AR-15 magazine well
  const magwell = createBeveledBox(0.84, 0.38, 0.38, 0.015, 2);
  magwell.translate(0.62, -0.35, 0);
  lowerGeos.push(magwell);

  // Buffer tower reinforcement ring
  const bufTower = createCylinderX(0.18, 0.18, 0.38, 16);
  bufTower.translate(-1.05, 0.0, 0);
  lowerGeos.push(bufTower);

  // Trigger guard
  const guard = createBeveledBox(0.56, 0.04, 0.14, 0.006, 1);
  guard.translate(-0.24, -0.56, 0);
  lowerGeos.push(guard);

  const guardPost = createBeveledBox(0.05, 0.2, 0.14, 0.006, 1);
  guardPost.translate(-0.5, -0.46, 0);
  lowerGeos.push(guardPost);

  // Left-side bolt catch paddle (-Z) & selector switch
  const boltCatch = createBeveledBox(0.12, 0.22, 0.04, 0.005, 1);
  boltCatch.translate(0.18, 0.02, -0.19);
  lowerGeos.push(boltCatch);

  const selector = createBeveledBox(0.16, 0.05, 0.05, 0.006, 1);
  selector.translate(-0.68, -0.12, -0.195);
  lowerGeos.push(selector);

  // Right-side mag release button (+Z) + receiver takedown, pivot & FCG pins
  const magRelease = createBeveledBox(0.14, 0.09, 0.04, 0.006, 1);
  magRelease.translate(0.32, -0.14, 0.19);
  lowerGeos.push(magRelease);

  lowerGeos.push(
    ...createReceiverPins(
      [
        [-0.95, 0.02], // rear takedown pin
        [0.98, 0.02],  // front pivot pin
        [-0.26, -0.14], // trigger pin
        [-0.08, -0.08], // hammer pin
      ],
      0.38,
      0.022
    )
  );

  receiverGroup.add(new THREE.Mesh(safeMerge(lowerGeos), mats.receiverMetal));

  // Trigger
  const triggerShape = new THREE.Shape();
  triggerShape.moveTo(0, 0);
  triggerShape.lineTo(0.05, 0);
  triggerShape.quadraticCurveTo(0.01, -0.12, 0.06, -0.19);
  triggerShape.lineTo(0.02, -0.2);
  triggerShape.quadraticCurveTo(-0.04, -0.1, 0, 0);
  const triggerGeo = new THREE.ExtrudeGeometry(triggerShape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1,
  });
  triggerGeo.translate(0, 0, -0.025);
  const triggerMesh = new THREE.Mesh(triggerGeo, mats.barrelMetal);
  triggerMesh.position.set(-0.26, -0.34, 0);
  receiverGroup.add(triggerMesh);
  root.add(receiverGroup);

  // 2. Upper Receiver + Carry Handle / Flat-top Rail + Sights
  const upperGroup = new THREE.Group();
  upperGroup.name = 'UpperReceiver';
  const upperGeos: THREE.BufferGeometry[] = [];
  const railGeos: THREE.BufferGeometry[] = [];
  const upperDarkGeos: THREE.BufferGeometry[] = [];

  const upperBody = createBeveledBox(2.26, 0.34, 0.34, 0.016, 2);
  upperBody.translate(-0.02, 0.21, 0);
  upperGeos.push(upperBody);

  // Ejection port dark recessed window (+Z)
  const portRecess = createBeveledBox(0.68, 0.14, 0.04, 0.005, 1);
  portRecess.translate(0.28, 0.2, 0.16);
  upperDarkGeos.push(portRecess);

  // Forward assist plunger (+Z rear) — teardrop on A1, round on A2/M4
  const fwdAssist = createCylinderX(0.068, 0.068, 0.36, 12);
  fwdAssist.rotateY(0.28);
  fwdAssist.translate(-0.74, 0.14, 0.21);
  upperGeos.push(fwdAssist);
  const fwdCap = new THREE.CylinderGeometry(isA1 ? 0.088 : 0.075, isA1 ? 0.088 : 0.075, 0.04, 12);
  fwdCap.rotateZ(Math.PI / 2);
  fwdCap.rotateY(0.28);
  fwdCap.translate(-0.91, 0.14, 0.26);
  upperGeos.push(fwdCap);

  // Brass deflector wedge on M16A2 & M4 (absent on classic M16A1!)
  if (!isA1) {
    const deflector = createBeveledBox(0.18, 0.22, 0.13, 0.012, 1);
    deflector.rotateY(-0.25);
    deflector.translate(-0.36, 0.18, 0.21);
    upperGeos.push(deflector);
  }

  // Open ejection port dust cover flap below port (+Z) + hinge pin
  const portFlap = createBeveledBox(0.68, 0.14, 0.03, 0.005, 1);
  portFlap.rotateX(Math.PI / 2.2);
  portFlap.translate(0.28, 0.06, 0.22);
  upperGeos.push(portFlap);

  const portPin = createCylinderX(0.016, 0.016, 0.72, 8);
  portPin.translate(0.28, 0.11, 0.18);
  upperGeos.push(portPin);

  if (isA1) {
    // Integral A1 Carry Handle + windage wheel
    const chRear = createBeveledBox(0.32, 0.38, 0.22, 0.012, 2);
    chRear.translate(-0.96, 0.54, 0);
    upperGeos.push(chRear);

    const chFront = createBeveledBox(0.24, 0.36, 0.2, 0.012, 2);
    chFront.rotateZ(-0.26);
    chFront.translate(0.62, 0.52, 0);
    upperGeos.push(chFront);

    const chTop = createBeveledBox(1.75, 0.12, 0.2, 0.012, 2);
    chTop.translate(-0.18, 0.69, 0);
    upperGeos.push(chTop);

    const rearAperture = createBeveledBox(0.14, 0.16, 0.26, 0.008, 1);
    rearAperture.translate(-0.98, 0.64, 0);
    upperGeos.push(rearAperture);

    const windDrum = new THREE.CylinderGeometry(0.055, 0.055, 0.06, 12);
    windDrum.rotateX(Math.PI / 2);
    windDrum.translate(-0.98, 0.64, 0.145);
    upperGeos.push(windDrum);
  } else if (id === 'm16') {
    // M16 Flat-Top Upper + Detachable Carry Handle with Windage & Elevation Drums
    const topRail = createPicatinnyRail(2.1, 0.21, 0.06);
    topRail.translate(-0.02, 0.38, 0);
    railGeos.push(topRail);

    const chBase = createBeveledBox(1.85, 0.08, 0.24, 0.01, 1);
    chBase.translate(-0.08, 0.46, 0);
    railGeos.push(chBase);

    const chRear = createBeveledBox(0.34, 0.32, 0.23, 0.012, 2);
    chRear.translate(-0.88, 0.61, 0);
    railGeos.push(chRear);

    const chFront = createBeveledBox(0.22, 0.3, 0.2, 0.01, 2);
    chFront.rotateZ(-0.28);
    chFront.translate(0.66, 0.6, 0);
    railGeos.push(chFront);

    const chTop = createBeveledBox(1.68, 0.11, 0.2, 0.012, 2);
    chTop.translate(-0.1, 0.74, 0);
    railGeos.push(chTop);

    const elevDrum = new THREE.CylinderGeometry(0.075, 0.075, 0.08, 12);
    elevDrum.translate(-0.88, 0.56, 0);
    railGeos.push(elevDrum);

    const windDrum = new THREE.CylinderGeometry(0.06, 0.06, 0.06, 12);
    windDrum.rotateX(Math.PI / 2);
    windDrum.translate(-0.88, 0.72, 0.13);
    railGeos.push(windDrum);

    // Thumb nuts on left side (-Z)
    for (const nx of [-0.62, 0.32]) {
      const nut = new THREE.CylinderGeometry(0.065, 0.065, 0.07, 12);
      nut.rotateX(Math.PI / 2);
      nut.translate(nx, 0.45, -0.14);
      railGeos.push(nut);
    }
  } else {
    // M4 Flat-Top Picatinny Upper + Low-Profile Flip-Up Rear BUIS
    const topRail = createPicatinnyRail(2.14, 0.21, 0.065);
    topRail.translate(-0.02, 0.38, 0);
    railGeos.push(topRail);

    const buisBase = createBeveledBox(0.32, 0.11, 0.25, 0.01, 1);
    buisBase.translate(-0.92, 0.48, 0);
    railGeos.push(buisBase);

    const buisSight = createBeveledBox(0.09, 0.2, 0.21, 0.008, 1);
    buisSight.translate(-1.02, 0.62, 0);
    railGeos.push(buisSight);

    const buisPeep = createCylinderX(0.032, 0.032, 0.11, 10);
    buisPeep.translate(-1.02, 0.64, 0);
    upperDarkGeos.push(buisPeep);
  }

  upperGroup.add(new THREE.Mesh(safeMerge(upperGeos), mats.receiverMetal));
  if (railGeos.length > 0) {
    upperGroup.add(new THREE.Mesh(safeMerge(railGeos), mats.railAnodized));
  }
  upperGroup.add(new THREE.Mesh(safeMerge(upperDarkGeos), mats.darkBore));
  registerPart(root, upperGroup, new THREE.Vector3(0, 0.58, 0), explodeGroups);

  // 3. Bolt Carrier & Rear T-Charging Handle with Latch Hook (cycles back on fire!)
  const boltGroup = new THREE.Group();
  boltGroup.name = 'BoltAndChargingHandle';
  const boltGeos: THREE.BufferGeometry[] = [];

  const bcg = createCylinderX(0.11, 0.11, 0.85, 14);
  bcg.translate(0.28, 0.2, 0.04);
  boltGeos.push(bcg);

  // Gas key on top of BCG
  const gasKey = createBeveledBox(0.45, 0.07, 0.09, 0.008, 1);
  gasKey.translate(0.24, 0.31, 0.04);
  boltGeos.push(gasKey);

  // Rear T-Charging Handle + left latch hook
  const chStem = createBeveledBox(0.32, 0.06, 0.14, 0.006, 1);
  chStem.translate(-1.26, 0.32, 0);
  boltGeos.push(chStem);

  const chT = createBeveledBox(0.11, 0.075, 0.44, 0.012, 2);
  chT.translate(-1.4, 0.32, 0);
  boltGeos.push(chT);

  const chLatch = createBeveledBox(0.14, 0.06, 0.07, 0.006, 1);
  chLatch.translate(-1.38, 0.32, -0.23);
  boltGeos.push(chLatch);

  boltGroup.add(new THREE.Mesh(safeMerge(boltGeos), mats.boltChrome));
  registerPart(root, boltGroup, new THREE.Vector3(-0.75, 0.25, 0.35), explodeGroups);

  // 4. Barrel, A-Frame Front Sight Block & Flash Hider
  const barrelGroup = new THREE.Group();
  barrelGroup.name = 'BarrelAssembly';
  const bGeos: THREE.BufferGeometry[] = [];

  const fsbX = isM4 ? 2.95 : 3.65;
  const barrelLen = isM4 ? 2.95 : 4.08;

  if (isM4) {
    // Stepped M4 14.5" barrel with M203 cut ahead of FSB
    const rearBbl = createCylinderX(0.088, 0.088, 1.9, 16);
    rearBbl.translate(2.02, 0.2, 0);
    bGeos.push(rearBbl);

    const stepCut = createCylinderX(0.068, 0.068, 0.42, 16);
    stepCut.translate(3.18, 0.2, 0);
    bGeos.push(stepCut);

    const frontBbl = createCylinderX(0.085, 0.085, 0.66, 16);
    frontBbl.translate(3.72, 0.2, 0);
    bGeos.push(frontBbl);
  } else {
    const bbl = createCylinderX(0.082, 0.076, barrelLen, 16);
    bbl.translate(1.12 + barrelLen / 2, 0.2, 0);
    bGeos.push(bbl);
  }

  // Iconic A-frame Triangular Front Sight Block (FSB)
  const fsbCollar = createCylinderX(0.115, 0.115, 0.42, 14);
  fsbCollar.translate(fsbX, 0.2, 0);
  bGeos.push(fsbCollar);

  const fsbRearLeg = createBeveledBox(0.09, 0.36, 0.11, 0.008, 1);
  fsbRearLeg.rotateZ(-0.35);
  fsbRearLeg.translate(fsbX - 0.12, 0.4, 0);
  bGeos.push(fsbRearLeg);

  const fsbFrontLeg = createBeveledBox(0.09, 0.36, 0.11, 0.008, 1);
  fsbFrontLeg.rotateZ(0.22);
  fsbFrontLeg.translate(fsbX + 0.12, 0.4, 0);
  bGeos.push(fsbFrontLeg);

  const fsbTop = createBeveledBox(0.18, 0.12, 0.13, 0.008, 1);
  fsbTop.translate(fsbX, 0.56, 0);
  bGeos.push(fsbTop);

  for (const side of [-1, 1]) {
    const ear = createBeveledBox(0.12, 0.14, 0.03, 0.004, 1);
    ear.translate(fsbX, 0.66, side * 0.055);
    bGeos.push(ear);
  }
  const post = createBeveledBox(0.03, 0.11, 0.03, 0.003, 1);
  post.translate(fsbX, 0.65, 0);
  bGeos.push(post);

  const bayoLug = createBeveledBox(0.18, 0.11, 0.08, 0.006, 1);
  bayoLug.translate(fsbX + 0.1, 0.08, 0);
  bGeos.push(bayoLug);

  // Gas tube above barrel & sling swivel under FSB
  const gasLen = fsbX - 1.15;
  const gasTube = createCylinderX(0.025, 0.025, gasLen, 8);
  gasTube.translate(1.15 + gasLen / 2, 0.33, 0);
  bGeos.push(gasTube);
  bGeos.push(createSlingSwivel(fsbX - 0.12, 0.03, 0, 0));

  barrelGroup.add(new THREE.Mesh(safeMerge(bGeos), mats.barrelMetal));
  if (isM4) {
    const dot = new THREE.SphereGeometry(0.016, 8, 6);
    dot.translate(fsbX - 0.01, 0.68, 0);
    barrelGroup.add(new THREE.Mesh(dot, mats.tritiumSight));
  }
  registerPart(root, barrelGroup, new THREE.Vector3(0.6, 0, 0), explodeGroups);

  // 5. Muzzle Device (3-prong duckbill on M16A1 vs A2 birdcage on M16/M4)
  const muzzleGroup = new THREE.Group();
  muzzleGroup.name = 'FlashHider';
  const muzzleGeos: THREE.BufferGeometry[] = [];
  const muzzleDarkGeos: THREE.BufferGeometry[] = [];
  const muzzleStartX = isM4 ? 4.05 : 5.18;

  const baseCollar = createCylinderX(0.105, 0.105, 0.16, 14);
  baseCollar.translate(muzzleStartX + 0.08, 0.2, 0);
  muzzleGeos.push(baseCollar);

  if (isA1) {
    // 3-Prong Vietnam-era Duckbill Flash Hider
    for (let i = 0; i < 3; i++) {
      const ang = (i * Math.PI * 2) / 3 + Math.PI / 6;
      const prong = createBeveledBox(0.38, 0.045, 0.048, 0.006, 1);
      prong.translate(
        muzzleStartX + 0.34,
        0.2 + Math.sin(ang) * 0.08,
        Math.cos(ang) * 0.08
      );
      muzzleGeos.push(prong);
    }
    muzzleDarkGeos.push(createMuzzleBore(muzzleStartX + 0.2, 0.2, 0.048, 0.08));
  } else {
    // A2 Birdcage Flash Hider + dark port slots & crown bore
    for (let i = 0; i < 5; i++) {
      const ang = (i * Math.PI) / 4 - Math.PI / 2;
      const bar = createBeveledBox(0.32, 0.032, 0.032, 0.004, 1);
      bar.translate(
        muzzleStartX + 0.3,
        0.2 + Math.sin(ang) * 0.085,
        Math.cos(ang) * 0.085
      );
      muzzleGeos.push(bar);
    }
    const frontRing = createCylinderX(0.105, 0.105, 0.1, 14);
    frontRing.translate(muzzleStartX + 0.46, 0.2, 0);
    muzzleGeos.push(frontRing);
    muzzleDarkGeos.push(createMuzzleBore(muzzleStartX + 0.52, 0.2, 0.052, 0.12));
  }
  const tipX = muzzleStartX + 0.56;
  muzzleGroup.add(new THREE.Mesh(safeMerge(muzzleGeos), mats.barrelMetal));
  muzzleGroup.add(new THREE.Mesh(safeMerge(muzzleDarkGeos), mats.darkBore));
  registerPart(root, muzzleGroup, new THREE.Vector3(1.25, 0, 0), explodeGroups);

  // 6. Handguard (Triangular A1 vs Round Ribbed A2 vs M4 KAC Quad-Rail + Vertical Foregrip)
  const hgGroup = new THREE.Group();
  hgGroup.name = 'Handguard';
  const hgGeos: THREE.BufferGeometry[] = [];
  const hgRailGeos: THREE.BufferGeometry[] = [];
  const fgGeos: THREE.BufferGeometry[] = [];
  const hgDarkGeos: THREE.BufferGeometry[] = [];

  // Delta slip ring at x = 1.18 + front handguard cap
  const deltaRing = createCylinderX(0.24, 0.2, 0.22, 18);
  deltaRing.translate(1.2, 0.2, 0);
  hgRailGeos.push(deltaRing);

  const frontCap = createCylinderX(0.19, 0.19, 0.08, 16);
  frontCap.translate(isM4 ? 2.72 : 3.42, 0.2, 0);
  hgRailGeos.push(frontCap);

  if (isA1) {
    // Tapered triangular Vietnam-era handguard (x: 1.32 to 3.40) + cooling vent holes
    const triPts = [
      new THREE.Vector2(0.24, 0),
      new THREE.Vector2(0.23, 0.45),
      new THREE.Vector2(0.17, 2.08),
    ];
    const triBody = createLatheX(triPts, 3);
    triBody.rotateX(-Math.PI / 2);
    triBody.scale(1, 1.15, 0.92);
    triBody.translate(1.32, 0.2, 0);
    hgGeos.push(triBody);

    for (let i = 0; i < 6; i++) {
      const vent = createBeveledBox(0.08, 0.03, 0.08, 0.004, 1);
      vent.translate(1.65 + i * 0.28, 0.42 - i * 0.012, 0);
      hgDarkGeos.push(vent);
    }
  } else if (id === 'm16') {
    // Round ribbed A2 handguard (x: 1.32 to 3.40) with cooling vent row
    const tube = createCylinderX(0.23, 0.2, 2.08, 16);
    tube.translate(2.36, 0.2, 0);
    hgGeos.push(tube);

    for (let i = 0; i < 11; i++) {
      const rib = createCylinderX(0.245, 0.245, 0.055, 16);
      rib.translate(1.48 + i * 0.17, 0.2, 0);
      hgGeos.push(rib);
    }
    for (let i = 0; i < 7; i++) {
      const hole = new THREE.CylinderGeometry(0.028, 0.028, 0.48, 8);
      hole.translate(1.75 + i * 0.22, 0.2, 0);
      hgDarkGeos.push(hole);
    }
  } else {
    // M4 KAC RAS Quad-Rail (x: 1.32 to 2.70) + side rail covers + VFG lock collar
    const core = createCylinderX(0.21, 0.21, 1.38, 14);
    core.translate(2.01, 0.2, 0);
    hgGeos.push(core);

    const topR = createPicatinnyRail(1.35, 0.21, 0.06);
    topR.translate(2.01, 0.38, 0);
    hgRailGeos.push(topR);

    const botR = createPicatinnyRail(1.32, 0.2, 0.055);
    botR.rotateX(Math.PI);
    botR.translate(2.01, 0.02, 0);
    hgRailGeos.push(botR);

    for (const side of [-1, 1]) {
      const sideR = createPicatinnyRail(1.26, 0.18, 0.055);
      sideR.rotateX((side * Math.PI) / 2);
      sideR.translate(2.01, 0.2, side * 0.185);
      hgRailGeos.push(sideR);

      const cover = createBeveledBox(0.76, 0.14, 0.04, 0.008, 1);
      cover.translate(1.98, 0.2, side * 0.225);
      fgGeos.push(cover);
    }

    // M4 Vertical Tactical Foregrip (broomstick) + lock nut
    const vfgMount = createBeveledBox(0.24, 0.1, 0.23, 0.01, 1);
    vfgMount.translate(2.15, -0.05, 0);
    fgGeos.push(vfgMount);

    const vfgPost = new THREE.CylinderGeometry(0.115, 0.125, 0.72, 14);
    vfgPost.translate(2.15, -0.45, 0);
    fgGeos.push(vfgPost);

    const vfgRing = new THREE.CylinderGeometry(0.138, 0.138, 0.07, 14);
    vfgRing.translate(2.15, -0.18, 0);
    hgRailGeos.push(vfgRing);
  }

  hgGroup.add(new THREE.Mesh(safeMerge(hgGeos), mats.polymerFurniture));
  if (hgRailGeos.length > 0) {
    hgGroup.add(new THREE.Mesh(safeMerge(hgRailGeos), mats.railAnodized));
  }
  if (fgGeos.length > 0) {
    hgGroup.add(new THREE.Mesh(safeMerge(fgGeos), mats.polymerGrip));
  }
  if (hgDarkGeos.length > 0) {
    hgGroup.add(new THREE.Mesh(safeMerge(hgDarkGeos), mats.darkBore));
  }
  registerPart(root, hgGroup, new THREE.Vector3(0.42, -0.32, 0), explodeGroups);

  // 7. Stock (Fixed A1/A2 Buttstock vs M4 4-Position Collapsible Waffle Stock)
  const stockGroup = new THREE.Group();
  stockGroup.name = 'Stock';
  if (isM4) {
    const polyGeos: THREE.BufferGeometry[] = [];
    const metalGeos: THREE.BufferGeometry[] = [];

    // Castle nut + exposed buffer tube + 6-position indexing rail
    const castleNut = createCylinderX(0.19, 0.19, 0.14, 12);
    castleNut.translate(-1.28, 0.16, 0);
    metalGeos.push(castleNut);

    const bufTube = createCylinderX(0.145, 0.145, 1.95, 16);
    bufTube.translate(-2.3, 0.16, 0);
    metalGeos.push(bufTube);

    const indexBar = createBeveledBox(1.65, 0.07, 0.08, 0.005, 1);
    indexBar.translate(-2.45, 0.02, 0);
    metalGeos.push(indexBar);

    // Collapsible M4 Waffle Stock body + release latch + sling loop
    const topSleeve = createBeveledBox(1.55, 0.34, 0.34, 0.025, 2);
    topSleeve.translate(-2.72, 0.16, 0);
    polyGeos.push(topSleeve);

    const lowerStrut = createBeveledBox(1.42, 0.12, 0.22, 0.015, 2);
    lowerStrut.rotateZ(-0.4);
    lowerStrut.translate(-2.75, -0.3, 0);
    polyGeos.push(lowerStrut);

    const latch = createBeveledBox(0.42, 0.09, 0.14, 0.008, 1);
    latch.translate(-2.45, -0.14, 0);
    metalGeos.push(latch);

    const rearButt = createBeveledBox(0.24, 0.98, 0.34, 0.02, 2);
    rearButt.translate(-3.45, -0.22, 0);
    polyGeos.push(rearButt);

    metalGeos.push(createSlingSwivel(-3.32, -0.62, 0, 0));

    const pad = createBeveledBox(0.12, 1.0, 0.35, 0.018, 2);
    pad.translate(-3.6, -0.22, 0);
    stockGroup.add(new THREE.Mesh(pad, mats.rubberPad));
    stockGroup.add(new THREE.Mesh(safeMerge(polyGeos), mats.polymerFurniture));
    stockGroup.add(new THREE.Mesh(safeMerge(metalGeos), mats.railAnodized));
  } else {
    // Fixed Solid A1/A2 Buttstock + rear sling swivel & trapdoor
    const sShape = new THREE.Shape();
    sShape.moveTo(-1.18, 0.28);
    sShape.lineTo(-3.82, 0.18);
    sShape.lineTo(-3.82, -0.82);
    sShape.lineTo(-1.85, -0.28);
    sShape.lineTo(-1.18, -0.14);
    sShape.closePath();

    const sGeo = new THREE.ExtrudeGeometry(sShape, {
      depth: 0.28,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.025,
      bevelSegments: 2,
    });
    sGeo.translate(0, 0, -0.14);
    stockGroup.add(new THREE.Mesh(sGeo, mats.polymerFurniture));

    const buttPlate = createBeveledBox(0.1, 1.02, 0.33, 0.012, 2);
    buttPlate.translate(-3.86, -0.32, 0);
    stockGroup.add(new THREE.Mesh(buttPlate, mats.rubberPad));
    stockGroup.add(
      new THREE.Mesh(createSlingSwivel(-3.42, -0.74, 0, 0), mats.receiverMetal)
    );
  }
  registerPart(root, stockGroup, new THREE.Vector3(-0.95, 0, 0), explodeGroups);

  // 8. Pistol Grip (Smooth A1 vs Finger-Nub A2)
  const gripGroup = new THREE.Group();
  gripGroup.name = 'PistolGrip';
  const gripShape = new THREE.Shape();
  gripShape.moveTo(-0.14, 0);
  gripShape.lineTo(0.15, 0);
  if (!isA1) {
    gripShape.lineTo(0.08, -0.32);
    gripShape.lineTo(0.12, -0.4); // A2 finger nub
    gripShape.lineTo(0.02, -0.5);
  }
  gripShape.lineTo(-0.12, -0.92);
  gripShape.lineTo(-0.44, -0.94);
  gripShape.lineTo(-0.14, 0);
  gripShape.closePath();

  const gripGeo = new THREE.ExtrudeGeometry(gripShape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  gripGeo.translate(0, 0, -0.11);
  const gripMesh = new THREE.Mesh(gripGeo, mats.polymerGrip);
  gripMesh.position.set(-0.76, -0.32, 0);
  gripGroup.add(gripMesh);
  registerPart(root, gripGroup, new THREE.Vector3(-0.1, -0.58, 0), explodeGroups);

  // 9. STANAG Magazine (Short Straight 20rd for M16A1 vs Curved 30rd for M16/M4) + top brass round
  const magGroup = new THREE.Group();
  magGroup.name = isA1 ? 'Magazine20rd' : 'Magazine30rd';
  if (isA1) {
    const mag20 = createBeveledBox(0.56, 1.05, 0.22, 0.012, 2);
    mag20.rotateZ(0.06);
    mag20.translate(0.62, -0.82, 0);
    const lip20 = createBeveledBox(0.6, 0.06, 0.24, 0.008, 1);
    lip20.rotateZ(0.06);
    lip20.translate(0.59, -1.34, 0);
    magGroup.add(new THREE.Mesh(safeMerge([mag20, lip20]), mats.steelMag));
  } else {
    // Straight upper magwell section + gently curved 30rd lower body
    const upperNeck = createBeveledBox(0.56, 0.42, 0.22, 0.012, 2);
    upperNeck.translate(0.62, -0.52, 0);

    const curvedBody = createCurvedMagazineGeometry({
      sweepDeg: 18,
      length: 1.18,
      width: 0.56,
      thickness: 0.22,
      ribCount: 3,
    });
    curvedBody.translate(0.62, -0.68, 0);
    magGroup.add(new THREE.Mesh(safeMerge([upperNeck, curvedBody]), mats.steelMag));
  }
  const top556 = createCylinderX(0.036, 0.022, 0.42, 10);
  top556.translate(0.62, -0.26, 0);
  magGroup.add(new THREE.Mesh(top556, mats.brassAccent));
  registerPart(root, magGroup, new THREE.Vector3(0.15, -0.92, 0), explodeGroups);

  // 10. Muzzle Flash
  const muzzleFlash = createMuzzleFlash(tipX, 0.2);
  root.add(muzzleFlash);

  enableShadows(root);
  muzzleFlash.castShadow = false;
  muzzleFlash.receiveShadow = false;

  const box = new THREE.Box3().setFromObject(root);
  root.position.set(-(box.min.x + box.max.x) / 2, 0, 0);

  return {
    id,
    root,
    boltGroup,
    boltBaseX: boltGroup.position.x,
    triggerMesh,
    muzzleFlash,
    muzzleTipLocal: new THREE.Vector3(tipX, 0.2, 0),
    explodeGroups,
    metrics: countModelMetrics(root),
  };
}

export function buildUsWeaponModel(id: UsWeaponId, mats: WeaponMaterialSet): BuiltWeapon {
  if (id === 'm1garand' || id === 'm14') {
    return buildM1OrM14(id, mats);
  }
  return buildAR15Family(id, mats);
}
