import * as THREE from 'three';
import { createBeveledBoxGeometry, createLoftedLimbGeometry, tagPart } from './anatomy';
import {
  WeaponAnchors,
  createAkBoltRackQuaternion,
  createBoltTapQuaternion,
  createHandGripQuaternion,
  createMagGripQuaternion,
} from './armIk';
import { CharacterMaterialLibrary } from './materials';

function attachWeaponAnchors(
  gun: THREE.Group,
  spec: {
    gripR: [number, number, number];
    gripL: [number, number, number];
    stock: [number, number, number];
    muzzle: [number, number, number];
    magGrip: [number, number, number];
    magTiltX: number;
    boltTap: [number, number, number];
    boltTapQuat?: THREE.Quaternion;
    gripCant?: number;
  }
): WeaponAnchors {
  const gripR = new THREE.Object3D();
  gripR.name = 'gripR';
  gripR.position.set(...spec.gripR);
  gripR.quaternion.copy(createHandGripQuaternion('right', spec.gripCant ?? 0));
  gun.add(gripR);

  const gripL = new THREE.Object3D();
  gripL.name = 'gripL';
  gripL.position.set(...spec.gripL);
  gripL.quaternion.copy(createHandGripQuaternion('left'));
  gun.add(gripL);

  const stock = new THREE.Object3D();
  stock.name = 'stock';
  stock.position.set(...spec.stock);
  gun.add(stock);

  const muzzle = new THREE.Object3D();
  muzzle.name = 'muzzle';
  muzzle.position.set(...spec.muzzle);
  gun.add(muzzle);

  const magGrip = new THREE.Object3D();
  magGrip.name = 'magGrip';
  magGrip.position.set(...spec.magGrip);
  magGrip.quaternion.copy(createMagGripQuaternion(spec.magTiltX));
  gun.add(magGrip);

  const boltTap = new THREE.Object3D();
  boltTap.name = 'boltTap';
  boltTap.position.set(...spec.boltTap);
  boltTap.quaternion.copy(spec.boltTapQuat ?? createBoltTapQuaternion());
  gun.add(boltTap);

  const anchors: WeaponAnchors = { gripR, gripL, stock, muzzle, magGrip, boltTap };
  gun.userData.anchors = anchors;
  return anchors;
}

/**
 * Multi-part procedural M4A1 Carbine (facing +Z along barrel axis).
 */
export function buildM4A1Carbine(mats: CharacterMaterialLibrary): THREE.Group {
  const gun = new THREE.Group();
  const M4_SCALE = 0.86;
  const bodyRoot = new THREE.Group();
  bodyRoot.scale.setScalar(M4_SCALE);
  gun.add(bodyRoot);

  // Upper & lower forged receiver
  const receiver = new THREE.Mesh(
    createBeveledBoxGeometry(0.044, 0.072, 0.235, 0.008, 0.004),
    mats.gunmetal
  );
  bodyRoot.add(receiver);

  // Ejection port dust cover, brass deflector, and forward assist plunger (right side, -X)
  const dustCover = new THREE.Mesh(
    createBeveledBoxGeometry(0.006, 0.018, 0.068, 0.002, 0.001),
    mats.weaponPolymer
  );
  dustCover.position.set(-0.023, 0.018, 0.025);
  bodyRoot.add(dustCover);

  const deflector = new THREE.Mesh(
    createBeveledBoxGeometry(0.014, 0.026, 0.022, 0.003, 0.002),
    mats.gunmetal
  );
  deflector.position.set(-0.024, 0.018, -0.028);
  bodyRoot.add(deflector);

  const forwardAssist = new THREE.Mesh(
    new THREE.CylinderGeometry(0.007, 0.007, 0.028, 10),
    mats.gunmetal
  );
  forwardAssist.rotation.x = Math.PI / 2;
  forwardAssist.rotation.y = -0.35;
  forwardAssist.position.set(-0.024, 0.016, -0.062);
  bodyRoot.add(forwardAssist);

  // Selector switch & magazine release
  const selector = new THREE.Mesh(
    createBeveledBoxGeometry(0.008, 0.008, 0.022, 0.002, 0.001),
    mats.gunmetal
  );
  selector.position.set(0.024, -0.012, -0.062);
  selector.rotation.x = 0.4;
  bodyRoot.add(selector);

  // T-charging handle latch at rear of upper
  const chargingHandle = new THREE.Mesh(
    createBeveledBoxGeometry(0.032, 0.010, 0.016, 0.002, 0.001),
    mats.gunmetal
  );
  chargingHandle.position.set(0, 0.034, -0.118);
  bodyRoot.add(chargingHandle);

  // Iconic M4 detachable carry handle + rear sight wheel & picatinny rail teeth
  const carryHandle = new THREE.Mesh(
    createBeveledBoxGeometry(0.026, 0.024, 0.165, 0.004, 0.002),
    mats.gunmetal
  );
  carryHandle.position.set(0, 0.056, -0.01);
  bodyRoot.add(carryHandle);

  for (const z of [-0.072, 0.058]) {
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.028, 0.024),
      mats.gunmetal
    );
    post.position.set(0, 0.04, z);
    bodyRoot.add(post);
  }

  for (let i = 0; i < 6; i++) {
    const railSlot = new THREE.Mesh(
      new THREE.BoxGeometry(0.028, 0.004, 0.008),
      mats.weaponPolymer
    );
    railSlot.position.set(0, 0.069, -0.06 + i * 0.022);
    bodyRoot.add(railSlot);
  }

  // Quad-rail tactical KAC RIS handguard with ribbed rail covers
  const handguard = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, 0.21, 14),
    mats.weaponPolymer
  );
  handguard.rotation.x = Math.PI / 2;
  handguard.position.set(0, 0.012, 0.22);
  bodyRoot.add(handguard);

  const deltaRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.031, 0.033, 0.022, 14),
    mats.gunmetal
  );
  deltaRing.rotation.x = Math.PI / 2;
  deltaRing.position.set(0, 0.012, 0.116);
  bodyRoot.add(deltaRing);

  for (let i = 0; i < 9; i++) {
    const rib = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0315, 0.0315, 0.009, 12),
      mats.weaponPolymer
    );
    rib.rotation.x = Math.PI / 2;
    rib.position.set(0, 0.012, 0.132 + i * 0.021);
    bodyRoot.add(rib);
  }

  // Barrel, gas tube, sling swivel, bayonet lug, and birdcage flash suppressor
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.010, 0.011, 0.23, 12),
    mats.gunmetal
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.014, 0.425);
  bodyRoot.add(barrel);

  const muzzle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013, 0.013, 0.046, 12),
    mats.gunmetal
  );
  muzzle.rotation.x = Math.PI / 2;
  muzzle.position.set(0, 0.014, 0.55);
  bodyRoot.add(muzzle);

  // Triangle A-frame front sight post + sling swivel
  const frontSight = new THREE.Mesh(
    createBeveledBoxGeometry(0.014, 0.056, 0.038, 0.003, 0.002),
    mats.gunmetal
  );
  frontSight.position.set(0, 0.042, 0.345);
  bodyRoot.add(frontSight);

  const frontSling = new THREE.Mesh(
    new THREE.TorusGeometry(0.011, 0.0025, 6, 12),
    mats.gunmetal
  );
  frontSling.position.set(0, -0.012, 0.345);
  bodyRoot.add(frontSling);

  // Ergonomic A2 pistol grip & trigger + guard
  const grip = new THREE.Mesh(
    createBeveledBoxGeometry(0.032, 0.106, 0.042, 0.007, 0.003),
    mats.weaponPolymer
  );
  grip.position.set(0, -0.072, -0.076);
  grip.rotation.x = -0.34;
  bodyRoot.add(grip);

  const trigger = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0025, 0.0025, 0.018, 6),
    mats.gunmetal
  );
  trigger.position.set(0, -0.036, -0.034);
  trigger.rotation.x = 0.3;
  bodyRoot.add(trigger);

  const triggerGuard = new THREE.Mesh(
    new THREE.TorusGeometry(0.018, 0.0038, 6, 14, Math.PI),
    mats.gunmetal
  );
  triggerGuard.rotation.y = Math.PI / 2;
  triggerGuard.rotation.z = Math.PI;
  triggerGuard.position.set(0, -0.038, -0.028);
  bodyRoot.add(triggerGuard);

  // Curved 30-round STANAG magazine with stamped ribs & floorplate (grouped for reload)
  const magGroup = new THREE.Group();
  magGroup.name = 'magGroup';
  const mag = new THREE.Mesh(
    createBeveledBoxGeometry(0.028, 0.148, 0.062, 0.004, 0.002),
    mats.gunmetal
  );
  mag.position.set(0, -0.095, 0.055);
  mag.rotation.x = 0.14;
  magGroup.add(mag);

  const magFloor = new THREE.Mesh(
    createBeveledBoxGeometry(0.032, 0.010, 0.066, 0.003, 0.0015),
    mats.weaponPolymer
  );
  magFloor.position.set(0, -0.168, 0.066);
  magFloor.rotation.x = 0.14;
  magGroup.add(magFloor);
  bodyRoot.add(magGroup);
  gun.userData.magGroup = magGroup;

  // Buffer tube, castle nut & collapsible 6-position LE buttstock
  const bufferTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 0.19, 12),
    mats.gunmetal
  );
  bufferTube.rotation.x = Math.PI / 2;
  bufferTube.position.set(0, 0.01, -0.205);
  bodyRoot.add(bufferTube);

  const stock = new THREE.Mesh(
    createBeveledBoxGeometry(0.042, 0.116, 0.155, 0.009, 0.004),
    mats.weaponPolymer
  );
  stock.position.set(0, -0.016, -0.245);
  bodyRoot.add(stock);

  const rubberButtpad = new THREE.Mesh(
    createBeveledBoxGeometry(0.044, 0.120, 0.014, 0.005, 0.002),
    mats.gasMaskRubber
  );
  rubberButtpad.position.set(0, -0.018, -0.324);
  bodyRoot.add(rubberButtpad);

  attachWeaponAnchors(gun, {
    gripR: [0, -0.076 * M4_SCALE, -0.072 * M4_SCALE],
    gripL: [0, -0.018 * M4_SCALE, 0.175 * M4_SCALE],
    stock: [0, -0.018 * M4_SCALE, -0.331 * M4_SCALE],
    muzzle: [0, 0.014 * M4_SCALE, 0.573 * M4_SCALE],
    magGrip: [0, -0.125 * M4_SCALE, 0.058 * M4_SCALE],
    magTiltX: 0.14,
    boltTap: [0.030 * M4_SCALE, 0.004 * M4_SCALE, 0.024 * M4_SCALE],
  });

  tagPart(gun, 'weapon_rifle');
  return gun;
}

/**
 * Multi-part procedural AK-47 Rifle with laminated wood furniture, receiver rivets,
 * stamped-rib banana magazine, cleaning rod & slanted compensator.
 */
export function buildAK47Rifle(mats: CharacterMaterialLibrary): THREE.Group {
  const gun = new THREE.Group();
  const AK_SCALE = 0.86;
  const bodyRoot = new THREE.Group();
  bodyRoot.scale.setScalar(AK_SCALE);
  gun.add(bodyRoot);

  // Stamped steel receiver + ribbed top dust cover + trunnion rivets
  const receiver = new THREE.Mesh(
    createBeveledBoxGeometry(0.044, 0.068, 0.265, 0.006, 0.003),
    mats.gunmetal
  );
  bodyRoot.add(receiver);

  const dustCover = new THREE.Mesh(
    new THREE.CylinderGeometry(0.021, 0.021, 0.225, 14, 1, false, 0, Math.PI),
    mats.gunmetal
  );
  dustCover.rotation.z = Math.PI / 2;
  dustCover.rotation.y = Math.PI / 2;
  dustCover.position.set(0, 0.032, -0.01);
  bodyRoot.add(dustCover);

  for (let i = 0; i < 4; i++) {
    const coverRib = new THREE.Mesh(
      new THREE.TorusGeometry(0.0215, 0.0018, 6, 12, Math.PI),
      mats.gunmetal
    );
    coverRib.rotation.y = Math.PI / 2;
    coverRib.position.set(0, 0.032, -0.075 + i * 0.038);
    bodyRoot.add(coverRib);
  }

  // Selector lever & charging handle (-X right side)
  const selectorPlate = new THREE.Mesh(
    createBeveledBoxGeometry(0.006, 0.018, 0.095, 0.002, 0.001),
    mats.gunmetal
  );
  selectorPlate.position.set(-0.024, 0.006, -0.015);
  selectorPlate.rotation.x = 0.08;
  bodyRoot.add(selectorPlate);

  const boltHandle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0055, 0.0055, 0.026, 8),
    mats.gunmetal
  );
  boltHandle.rotation.z = Math.PI / 2;
  boltHandle.position.set(-0.028, 0.020, 0.035);
  bodyRoot.add(boltHandle);

  // Rear tangent sight leaf & front trunnion block
  const rearSight = new THREE.Mesh(
    createBeveledBoxGeometry(0.022, 0.018, 0.048, 0.003, 0.0015),
    mats.gunmetal
  );
  rearSight.position.set(0, 0.042, 0.105);
  bodyRoot.add(rearSight);

  // Laminated wood upper & lower handguard with cooling vents
  const handguard = new THREE.Mesh(
    createBeveledBoxGeometry(0.042, 0.056, 0.185, 0.01, 0.004),
    mats.woodFurniture
  );
  handguard.position.set(0, 0.008, 0.22);
  bodyRoot.add(handguard);

  const retainerBand = new THREE.Mesh(
    createBeveledBoxGeometry(0.045, 0.058, 0.016, 0.004, 0.002),
    mats.gunmetal
  );
  retainerBand.position.set(0, 0.008, 0.305);
  bodyRoot.add(retainerBand);

  // Gas tube, gas block, steel barrel, under-barrel cleaning rod & slanted muzzle brake
  const gasTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.011, 0.195, 10),
    mats.gunmetal
  );
  gasTube.rotation.x = Math.PI / 2;
  gasTube.position.set(0, 0.028, 0.24);
  bodyRoot.add(gasTube);

  const gasBlock = new THREE.Mesh(
    createBeveledBoxGeometry(0.020, 0.036, 0.028, 0.004, 0.002),
    mats.gunmetal
  );
  gasBlock.position.set(0, 0.018, 0.335);
  bodyRoot.add(gasBlock);

  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.010, 0.011, 0.245, 12),
    mats.gunmetal
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.008, 0.432);
  bodyRoot.add(barrel);

  const cleaningRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0032, 0.0032, 0.23, 8),
    mats.gunmetal
  );
  cleaningRod.rotation.x = Math.PI / 2;
  cleaningRod.position.set(0, -0.008, 0.395);
  bodyRoot.add(cleaningRod);

  const muzzleBrake = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013, 0.013, 0.042, 12),
    mats.gunmetal
  );
  muzzleBrake.rotation.x = Math.PI / 2;
  muzzleBrake.position.set(0, 0.008, 0.562);
  bodyRoot.add(muzzleBrake);

  const frontSight = new THREE.Mesh(
    createBeveledBoxGeometry(0.014, 0.048, 0.026, 0.003, 0.002),
    mats.gunmetal
  );
  frontSight.position.set(0, 0.032, 0.495);
  bodyRoot.add(frontSight);

  // Curved stamped AK banana magazine with reinforcement ribs (grouped for reload)
  const magGroup = new THREE.Group();
  magGroup.name = 'magGroup';
  const magTop = new THREE.Mesh(
    createBeveledBoxGeometry(0.03, 0.105, 0.068, 0.005, 0.003),
    mats.gunmetal
  );
  magTop.position.set(0, -0.075, 0.065);
  magTop.rotation.x = 0.16;
  magGroup.add(magTop);

  const magBottom = new THREE.Mesh(
    createBeveledBoxGeometry(0.029, 0.098, 0.064, 0.005, 0.003),
    mats.gunmetal
  );
  magBottom.position.set(0, -0.156, 0.096);
  magBottom.rotation.x = 0.44;
  magGroup.add(magBottom);

  const magSpine = new THREE.Mesh(
    createBeveledBoxGeometry(0.033, 0.014, 0.070, 0.003, 0.0015),
    mats.weaponPolymer
  );
  magSpine.position.set(0, -0.198, 0.115);
  magSpine.rotation.x = 0.44;
  magGroup.add(magSpine);
  bodyRoot.add(magGroup);
  gun.userData.magGroup = magGroup;

  // Checkered pistol grip & trigger guard
  const grip = new THREE.Mesh(
    createBeveledBoxGeometry(0.032, 0.102, 0.042, 0.006, 0.003),
    mats.woodFurniture
  );
  grip.position.set(0, -0.07, -0.085);
  grip.rotation.x = -0.35;
  bodyRoot.add(grip);

  const triggerGuard = new THREE.Mesh(
    new THREE.TorusGeometry(0.018, 0.0035, 6, 12, Math.PI),
    mats.gunmetal
  );
  triggerGuard.rotation.y = Math.PI / 2;
  triggerGuard.rotation.z = Math.PI;
  triggerGuard.position.set(0, -0.036, -0.032);
  bodyRoot.add(triggerGuard);

  // Classic wooden AK buttstock with steel buttplate & sling swivel (Warsaw-length stock)
  const stock = new THREE.Mesh(
    createBeveledBoxGeometry(0.040, 0.108, 0.205, 0.01, 0.005),
    mats.woodFurniture
  );
  stock.position.set(0, -0.020, -0.228);
  stock.rotation.x = 0.07;
  bodyRoot.add(stock);

  const buttplate = new THREE.Mesh(
    createBeveledBoxGeometry(0.042, 0.112, 0.014, 0.004, 0.002),
    mats.gunmetal
  );
  buttplate.position.set(0, -0.028, -0.331);
  bodyRoot.add(buttplate);

  const rearSling = new THREE.Mesh(
    new THREE.TorusGeometry(0.010, 0.0025, 6, 10),
    mats.gunmetal
  );
  rearSling.position.set(0, -0.062, -0.295);
  bodyRoot.add(rearSling);

  attachWeaponAnchors(gun, {
    gripR: [0, -0.074 * AK_SCALE, -0.081 * AK_SCALE],
    gripL: [0, -0.020 * AK_SCALE, 0.178 * AK_SCALE],
    stock: [0, -0.028 * AK_SCALE, -0.338 * AK_SCALE],
    muzzle: [0, 0.008 * AK_SCALE, 0.583 * AK_SCALE],
    magGrip: [0, -0.132 * AK_SCALE, 0.085 * AK_SCALE],
    magTiltX: 0.36,
    boltTap: [-0.036 * AK_SCALE, 0.044 * AK_SCALE, 0.035 * AK_SCALE],
    boltTapQuat: createAkBoltRackQuaternion(),
  });

  tagPart(gun, 'weapon_rifle');
  return gun;
}

/**
 * High-detail procedural tactical 9mm sidearm (SIG P226 / Glock tactical hybrid)
 * with chamfered machined slide, front/rear serrations, ejection port + steel barrel,
 * dovetail tritium iron sights, under-barrel weapon light, curved trigger + guard,
 * and continuous ergonomic grip with textured panels, flared magwell & extended mag.
 *
 * Local orientation: barrel points +Z, top of slide +Y, right side -X.
 */
export function buildTacticalPistol(mats: CharacterMaterialLibrary): THREE.Group {
  const pistol = new THREE.Group();

  // 1. Machined steel upper slide with chamfered crown & beveled nose
  const slideMain = new THREE.Mesh(
    createBeveledBoxGeometry(0.028, 0.023, 0.174, 0.0035, 0.0018),
    mats.gunmetal
  );
  slideMain.position.set(0, 0.014, 0.025);
  slideMain.castShadow = true;
  pistol.add(slideMain);

  const slideCrown = new THREE.Mesh(
    createBeveledBoxGeometry(0.021, 0.007, 0.171, 0.0025, 0.0012),
    mats.gunmetal
  );
  slideCrown.position.set(0, 0.027, 0.025);
  pistol.add(slideCrown);

  // Rear & front cocking serrations on both flanks
  for (let i = 0; i < 7; i++) {
    const rearRib = new THREE.Mesh(
      new THREE.BoxGeometry(0.0294, 0.0155, 0.0026),
      mats.weaponPolymer
    );
    rearRib.position.set(0, 0.0145, -0.054 + i * 0.0056);
    pistol.add(rearRib);
  }
  for (let i = 0; i < 5; i++) {
    const frontRib = new THREE.Mesh(
      new THREE.BoxGeometry(0.0292, 0.0145, 0.0024),
      mats.weaponPolymer
    );
    frontRib.position.set(0, 0.0145, 0.072 + i * 0.0056);
    pistol.add(frontRib);
  }

  // Ejection port barrel hood + external extractor (right flank -X)
  const barrelHood = new THREE.Mesh(
    createBeveledBoxGeometry(0.023, 0.011, 0.040, 0.002, 0.001),
    mats.gasMaskRimMetal
  );
  barrelHood.position.set(-0.0035, 0.0225, 0.024);
  pistol.add(barrelHood);

  const extractor = new THREE.Mesh(
    new THREE.BoxGeometry(0.0032, 0.0055, 0.024),
    mats.gasMaskRimMetal
  );
  extractor.position.set(-0.0148, 0.0165, 0.006);
  pistol.add(extractor);

  // Protruding crowned steel barrel & hollow muzzle bore + recoil guide rod
  const muzzleBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0064, 0.0064, 0.020, 12),
    mats.gasMaskRimMetal
  );
  muzzleBarrel.rotation.x = Math.PI / 2;
  muzzleBarrel.position.set(0, 0.0135, 0.115);
  pistol.add(muzzleBarrel);

  const muzzleBore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0038, 0.0038, 0.004, 10),
    mats.weaponPolymer
  );
  muzzleBore.rotation.x = Math.PI / 2;
  muzzleBore.position.set(0, 0.0135, 0.124);
  pistol.add(muzzleBore);

  const guideRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0040, 0.0040, 0.014, 10),
    mats.gasMaskRimMetal
  );
  guideRod.rotation.x = Math.PI / 2;
  guideRod.position.set(0, -0.001, 0.114);
  pistol.add(guideRod);

  // Dovetail rear notch iron sight + front blade sight + tritium dot accents
  for (const sx of [-0.0065, 0.0065]) {
    const rearEar = new THREE.Mesh(
      createBeveledBoxGeometry(0.0055, 0.0065, 0.0095, 0.0012, 0.0006),
      mats.gunmetal
    );
    rearEar.position.set(sx, 0.0325, -0.052);
    pistol.add(rearEar);

    const rearDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.0012, 6, 6),
      mats.kneePadRivet
    );
    rearDot.position.set(sx, 0.0332, -0.0568);
    pistol.add(rearDot);
  }

  const rearSightBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.0185, 0.0026, 0.0095),
    mats.gunmetal
  );
  rearSightBase.position.set(0, 0.030, -0.052);
  pistol.add(rearSightBase);

  const frontSight = new THREE.Mesh(
    createBeveledBoxGeometry(0.0036, 0.0065, 0.0115, 0.001, 0.0005),
    mats.gunmetal
  );
  frontSight.position.set(0, 0.0325, 0.101);
  pistol.add(frontSight);

  const frontDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.0013, 6, 6),
    mats.kneePadRivet
  );
  frontDot.position.set(0, 0.0334, 0.0954);
  pistol.add(frontDot);

  // Rear striker backplate / serrated slide cover
  const backplate = new THREE.Mesh(
    createBeveledBoxGeometry(0.022, 0.018, 0.006, 0.002, 0.001),
    mats.weaponPolymer
  );
  backplate.position.set(0, 0.013, -0.062);
  pistol.add(backplate);

  // 2. Contoured Polymer Lower Frame, Picatinny Dust Cover & Beavertail Tang
  const lowerFrame = new THREE.Mesh(
    createBeveledBoxGeometry(0.0265, 0.018, 0.156, 0.0035, 0.0018),
    mats.weaponPolymer
  );
  lowerFrame.position.set(0, -0.004, 0.022);
  lowerFrame.castShadow = true;
  pistol.add(lowerFrame);

  for (let i = 0; i < 3; i++) {
    const railSlot = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.003, 0.005),
      mats.gunmetal
    );
    railSlot.position.set(0, -0.0135, 0.066 + i * 0.013);
    pistol.add(railSlot);
  }

  // Controls: slide stop levers, takedown latch, frame cross-pins
  for (const sx of [-1, 1]) {
    const slideStop = new THREE.Mesh(
      createBeveledBoxGeometry(0.0032, 0.0052, 0.022, 0.001, 0.0005),
      mats.gasMaskRimMetal
    );
    slideStop.position.set(sx * 0.0145, 0.001, -0.014);
    pistol.add(slideStop);

    const takedownLatch = new THREE.Mesh(
      createBeveledBoxGeometry(0.0034, 0.007, 0.009, 0.001, 0.0005),
      mats.gasMaskRimMetal
    );
    takedownLatch.position.set(sx * 0.0145, -0.002, 0.032);
    pistol.add(takedownLatch);
  }

  // Ergonomic beavertail tang extending smoothly over grip web
  const beavertail = new THREE.Mesh(
    createBeveledBoxGeometry(0.023, 0.013, 0.030, 0.004, 0.002),
    mats.weaponPolymer
  );
  beavertail.position.set(0, -0.001, -0.066);
  beavertail.rotation.x = 0.14;
  pistol.add(beavertail);

  // 3. Under-barrel Tactical Weapon Light (Surefire X300 style)
  const lightClamp = new THREE.Mesh(
    createBeveledBoxGeometry(0.027, 0.014, 0.044, 0.003, 0.0015),
    mats.weaponPolymer
  );
  lightClamp.position.set(0, -0.016, 0.078);
  pistol.add(lightClamp);

  const lightBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0122, 0.0122, 0.066, 14),
    mats.gunmetal
  );
  lightBody.rotation.x = Math.PI / 2;
  lightBody.position.set(0, -0.026, 0.082);
  pistol.add(lightBody);

  const lightBezel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0142, 0.0132, 0.020, 14),
    mats.gasMaskRimMetal
  );
  lightBezel.rotation.x = Math.PI / 2;
  lightBezel.position.set(0, -0.026, 0.116);
  pistol.add(lightBezel);

  const lightLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0112, 0.0112, 0.003, 12),
    mats.gasMaskLens
  );
  lightLens.rotation.x = Math.PI / 2;
  lightLens.position.set(0, -0.026, 0.125);
  pistol.add(lightLens);

  for (const sx of [-1, 1]) {
    const lightPaddle = new THREE.Mesh(
      createBeveledBoxGeometry(0.004, 0.010, 0.014, 0.001, 0.0005),
      mats.weaponPolymer
    );
    lightPaddle.position.set(sx * 0.0105, -0.025, 0.046);
    pistol.add(lightPaddle);
  }

  // 4. Contoured Tactical Trigger Guard & Curved Trigger
  const guardBottom = new THREE.Mesh(
    createBeveledBoxGeometry(0.013, 0.0048, 0.046, 0.0015, 0.0008),
    mats.weaponPolymer
  );
  guardBottom.position.set(0, -0.036, 0.014);
  pistol.add(guardBottom);

  const guardFront = new THREE.Mesh(
    createBeveledBoxGeometry(0.013, 0.028, 0.0055, 0.0015, 0.0008),
    mats.weaponPolymer
  );
  guardFront.position.set(0, -0.022, 0.036);
  guardFront.rotation.x = -0.14;
  pistol.add(guardFront);

  const trigger = new THREE.Mesh(
    new THREE.TorusGeometry(0.011, 0.0022, 6, 10, 1.4),
    mats.gasMaskRimMetal
  );
  trigger.rotation.y = Math.PI / 2;
  trigger.rotation.z = 2.6;
  trigger.position.set(0, -0.016, 0.013);
  pistol.add(trigger);

  // 5. Continuous Ergonomic Grip Assembly (pivoted at frame junction with natural ~109° cant)
  const gripPivot = new THREE.Group();
  gripPivot.position.set(0, -0.006, -0.044);
  gripPivot.rotation.x = 0.34;
  pistol.add(gripPivot);

  const gripCore = new THREE.Mesh(
    createBeveledBoxGeometry(0.0275, 0.104, 0.044, 0.006, 0.003),
    mats.weaponPolymer
  );
  gripCore.position.set(0, -0.046, 0);
  gripCore.castShadow = true;
  gripPivot.add(gripCore);

  // Textured side grip panels + brass/steel grip screws
  const gripPanels = new THREE.Mesh(
    createBeveledBoxGeometry(0.0315, 0.072, 0.030, 0.003, 0.0015),
    mats.gloveLeather
  );
  gripPanels.position.set(0, -0.048, -0.002);
  gripPivot.add(gripPanels);

  for (const sx of [-1, 1]) {
    for (const sy of [-0.030, -0.068]) {
      const gripScrew = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0026, 0.0026, 0.003, 8),
        mats.gasMaskRimMetal
      );
      gripScrew.rotation.z = Math.PI / 2;
      gripScrew.position.set(sx * 0.0156, sy, -0.002);
      gripPivot.add(gripScrew);
    }
  }

  // Sculpted frontstrap finger-groove ribs
  for (let i = 0; i < 3; i++) {
    const fingerRib = new THREE.Mesh(
      createBeveledBoxGeometry(0.022, 0.006, 0.007, 0.002, 0.001),
      mats.weaponPolymer
    );
    fingerRib.position.set(0, -0.028 - i * 0.019, 0.0215);
    gripPivot.add(fingerRib);
  }

  // Magazine release button on left/right grip neck
  const magRelease = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0042, 0.0042, 0.032, 10),
    mats.gasMaskRimMetal
  );
  magRelease.rotation.z = Math.PI / 2;
  magRelease.position.set(0, -0.014, 0.015);
  gripPivot.add(magRelease);

  // Flared tactical magwell collar + extended magazine bumper baseplate
  const magwell = new THREE.Mesh(
    createBeveledBoxGeometry(0.033, 0.012, 0.050, 0.004, 0.002),
    mats.gunmetal
  );
  magwell.position.set(0, -0.097, 0);
  gripPivot.add(magwell);

  const magFloorplate = new THREE.Mesh(
    createBeveledBoxGeometry(0.0285, 0.014, 0.044, 0.0035, 0.0018),
    mats.weaponPolymer
  );
  magFloorplate.position.set(0, -0.108, 0);
  gripPivot.add(magFloorplate);

  return pistol;
}

/**
 * Safariland-style contoured Kydex drop-leg holster platform + high-detail sidearm,
 * Y-harness belt drop hanger, curved dark Kydex leg shroud with wide thigh straps,
 * quick-release buckles, lofted tapered light-bearing Kydex shell, SLS rotating hood,
 * and retention screws.
 *
 * Designed to mount on rig.rightHip (outer thigh side = -X).
 */
export function buildDropLegHolster(
  mats: CharacterMaterialLibrary,
  heavy = false
): THREE.Group {
  const holsterGroup = new THREE.Group();
  const rScale = heavy ? 1.24 : 1.0;

  // 1. Two thigh-contour wide webbing straps + quick-release polymer buckles & keepers
  const strapSpecs = [
    { y: -0.155, radius: 0.106 * rScale, scaleY: 1.03 },
    { y: -0.245, radius: 0.100 * rScale, scaleY: 1.035 },
  ];
  for (const spec of strapSpecs) {
    const legStrap = new THREE.Mesh(
      new THREE.TorusGeometry(spec.radius, 0.0058, 8, 30),
      mats.strapWebbing
    );
    legStrap.rotation.x = Math.PI / 2;
    legStrap.scale.set(1.0, spec.scaleY, 2.25);
    legStrap.position.set(0, spec.y, 0.004);
    legStrap.castShadow = true;
    holsterGroup.add(legStrap);

    // Quick-release polymer buckle on front-outer curve
    const strapBuckle = new THREE.Mesh(
      createBeveledBoxGeometry(0.025, 0.024, 0.011, 0.003, 0.0015),
      mats.weaponPolymer
    );
    strapBuckle.position.set(-0.075 * rScale, spec.y, 0.079 * rScale);
    strapBuckle.rotation.y = -0.68;
    holsterGroup.add(strapBuckle);

    const buckleBridge = new THREE.Mesh(
      createBeveledBoxGeometry(0.010, 0.020, 0.013, 0.002, 0.001),
      mats.gasMaskRimMetal
    );
    buckleBridge.position.set(-0.075 * rScale, spec.y, 0.079 * rScale);
    buckleBridge.rotation.y = -0.68;
    holsterGroup.add(buckleBridge);
  }

  // Sub-group shifted laterally to sit cleanly outside thigh wall on both standard and heavy builds
  const outerRig = new THREE.Group();
  outerRig.position.x = heavy ? -0.025 : 0;
  holsterGroup.add(outerRig);

  // 2. Y-harness heavy webbing drop hanger + upper swivel buckle & tri-glide adjuster
  const upperDropStrap = new THREE.Mesh(
    createBeveledBoxGeometry(0.010, 0.115, 0.042, 0.003, 0.0015),
    mats.strapWebbing
  );
  upperDropStrap.position.set(-0.109, -0.055, 0.008);
  outerRig.add(upperDropStrap);

  for (const [sz, rx] of [
    [0.026, -0.18],
    [-0.010, 0.18],
  ]) {
    const yArm = new THREE.Mesh(
      createBeveledBoxGeometry(0.010, 0.082, 0.024, 0.0025, 0.0012),
      mats.strapWebbing
    );
    yArm.position.set(-0.108, -0.130, sz);
    yArm.rotation.x = rx;
    outerRig.add(yArm);
  }

  const upperSwivel = new THREE.Mesh(
    createBeveledBoxGeometry(0.015, 0.030, 0.048, 0.004, 0.002),
    mats.weaponPolymer
  );
  upperSwivel.position.set(-0.110, -0.026, 0.008);
  outerRig.add(upperSwivel);

  const triGlide = new THREE.Mesh(
    createBeveledBoxGeometry(0.014, 0.015, 0.046, 0.0025, 0.001),
    mats.gasMaskRimMetal
  );
  triGlide.position.set(-0.110, -0.088, 0.008);
  outerRig.add(triGlide);

  // 3. Curved contoured dark Kydex Safariland leg shroud backplate
  const shroudSpine = new THREE.Mesh(
    createBeveledBoxGeometry(0.011, 0.168, 0.056, 0.004, 0.002),
    mats.holsterKydex
  );
  shroudSpine.position.set(-0.110, -0.200, 0.006);
  shroudSpine.castShadow = true;
  outerRig.add(shroudSpine);

  const shroudFrontWing = new THREE.Mesh(
    createBeveledBoxGeometry(0.009, 0.142, 0.042, 0.004, 0.002),
    mats.holsterKydex
  );
  shroudFrontWing.position.set(-0.097, -0.200, 0.046);
  shroudFrontWing.rotation.y = 0.48;
  shroudFrontWing.castShadow = true;
  outerRig.add(shroudFrontWing);

  const shroudRearWing = new THREE.Mesh(
    createBeveledBoxGeometry(0.009, 0.142, 0.042, 0.004, 0.002),
    mats.holsterKydex
  );
  shroudRearWing.position.set(-0.097, -0.200, -0.034);
  shroudRearWing.rotation.y = -0.48;
  shroudRearWing.castShadow = true;
  outerRig.add(shroudRearWing);

  // Shroud T-nut mounting bolts
  for (const [sy, sz] of [
    [-0.148, 0.006],
    [-0.200, 0.006],
    [-0.252, 0.006],
  ]) {
    const shroudBolt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0042, 0.0042, 0.014, 8),
      mats.kneePadRivet
    );
    shroudBolt.rotation.z = Math.PI / 2;
    shroudBolt.position.set(-0.111, sy, sz);
    outerRig.add(shroudBolt);
  }

  // QLS receiver plate & locking fork spacer between shroud and holster shell
  const qlsReceiver = new THREE.Mesh(
    createBeveledBoxGeometry(0.014, 0.078, 0.046, 0.003, 0.0015),
    mats.weaponPolymer
  );
  qlsReceiver.position.set(-0.119, -0.194, 0.009);
  outerRig.add(qlsReceiver);

  // 4. Coaxial Sculpted Kydex Holster Shell + Pistol Socket (slight ergonomic forward cant)
  const holsterSocket = new THREE.Group();
  holsterSocket.position.set(-0.135, -0.186, 0.010);
  holsterSocket.rotation.x = -0.08;
  outerRig.add(holsterSocket);

  // Smooth lofted tapered Safariland Kydex body (encloses slide + light rail with zero corner poke-through)
  const loftedShell = new THREE.Mesh(
    createLoftedLimbGeometry(
      [
        { y: -0.104, rx: 0.0205, rz: 0.035, offsetZ: 0.0 },
        { y: -0.070, rx: 0.0225, rz: 0.039, offsetZ: 0.001 },
        { y: -0.025, rx: 0.0245, rz: 0.042, offsetZ: 0.001 },
        { y: 0.016, rx: 0.0245, rz: 0.041, offsetZ: 0.001 },
      ],
      24
    ),
    mats.holsterKydex
  );
  loftedShell.castShadow = true;
  loftedShell.receiveShadow = true;
  holsterSocket.add(loftedShell);

  // Dark inner throat collar & lower muzzle rim to seal lofted Kydex tube cleanly
  const throatSeal = new THREE.Mesh(
    createBeveledBoxGeometry(0.039, 0.020, 0.072, 0.004, 0.002),
    mats.weaponPolymer
  );
  throatSeal.position.set(0, 0.004, 0.001);
  holsterSocket.add(throatSeal);

  const muzzleCollar = new THREE.Mesh(
    new THREE.TorusGeometry(0.021, 0.0036, 6, 18),
    mats.weaponPolymer
  );
  muzzleCollar.rotation.x = Math.PI / 2;
  muzzleCollar.scale.set(0.95, 1.56, 1.0);
  muzzleCollar.position.set(0, -0.104, 0.0);
  holsterSocket.add(muzzleCollar);

  // Molded front-sight track spine (+Z) & weapon-light housing contour rib (-Z)
  const sightChannelRib = new THREE.Mesh(
    createBeveledBoxGeometry(0.015, 0.118, 0.014, 0.003, 0.0015),
    mats.weaponPolymer
  );
  sightChannelRib.position.set(0, -0.042, 0.039);
  holsterSocket.add(sightChannelRib);

  const lightChannelBulge = new THREE.Mesh(
    createBeveledBoxGeometry(0.031, 0.088, 0.018, 0.004, 0.002),
    mats.holsterKydex
  );
  lightChannelBulge.position.set(0, -0.056, -0.030);
  holsterSocket.add(lightChannelBulge);

  // Outer molded Kydex contour saddle + 3 steel hardware bolts on outer flank (-X)
  const outerContourRib = new THREE.Mesh(
    createBeveledBoxGeometry(0.005, 0.068, 0.044, 0.0025, 0.0012),
    mats.weaponPolymer
  );
  outerContourRib.position.set(-0.0235, -0.026, 0.0);
  holsterSocket.add(outerContourRib);

  for (const [sy, sz] of [
    [-0.008, -0.014],
    [-0.008, 0.014],
    [-0.044, 0.0],
  ]) {
    const outerBolt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0032, 0.0032, 0.005, 8),
      mats.gasMaskRimMetal
    );
    outerBolt.rotation.z = Math.PI / 2;
    outerBolt.position.set(-0.026, sy, sz);
    holsterSocket.add(outerBolt);
  }

  // Front spine retention tension screws + rubber spacers
  for (const sy of [0.002, -0.052]) {
    const spacer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0048, 0.0048, 0.016, 10),
      mats.gasMaskRubber
    );
    spacer.rotation.z = Math.PI / 2;
    spacer.position.set(0, sy, 0.044);
    holsterSocket.add(spacer);

    const tensionScrew = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0032, 0.0032, 0.019, 8),
      mats.kneePadRivet
    );
    tensionScrew.rotation.z = Math.PI / 2;
    tensionScrew.position.set(0, sy, 0.044);
    holsterSocket.add(tensionScrew);
  }

  // SLS rotating retention hood arch curving over the rear backplate clear of sights
  const hoodStrap = new THREE.Mesh(
    new THREE.TorusGeometry(0.026, 0.0038, 8, 16, Math.PI * 0.92),
    mats.weaponPolymer
  );
  hoodStrap.rotation.y = Math.PI / 2;
  hoodStrap.rotation.z = -0.45;
  hoodStrap.scale.set(1.0, 1.10, 1.70);
  hoodStrap.position.set(0, 0.055, 0.004);
  holsterSocket.add(hoodStrap);

  const hoodThumbRelease = new THREE.Mesh(
    createBeveledBoxGeometry(0.009, 0.015, 0.014, 0.002, 0.001),
    mats.gasMaskRimMetal
  );
  hoodThumbRelease.position.set(0.018, 0.046, -0.010);
  holsterSocket.add(hoodThumbRelease);

  // 5. High-detail tactical pistol nested inside the coaxial holster socket
  const pistol = buildTacticalPistol(mats);
  // Rotate pistol so +Z barrel points down (-Y), +Y slide points forward (+Z), grip sweeps -Z/+Y
  pistol.rotation.x = Math.PI / 2;
  pistol.position.set(0, 0.002, 0.004);
  holsterSocket.add(pistol);

  tagPart(holsterGroup, 'drop_holster');
  return holsterGroup;
}

