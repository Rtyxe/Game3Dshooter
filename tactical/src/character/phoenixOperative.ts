import * as THREE from 'three';
import {
  OperativeRig,
  applyPoseToRig,
  buildArticulatedHand,
  buildCargoPocket,
  buildCombatBoot,
  createBaseRig,
  createBeveledBoxGeometry,
  createLoftedLimbGeometry,
  tagPart,
} from './anatomy';
import type { GearCollider, WeaponAnchors } from './armIk';
import { BODY_BUILDS, BodyBuildId, POSES, getAdjustedPoseForBuild } from './characterSpec';
import { CharacterMaterialLibrary } from './materials';
import { buildAK47Rifle } from './weapons';

export function buildPhoenixOperative(
  mats: CharacterMaterialLibrary,
  buildId: BodyBuildId = 'standard'
): OperativeRig {
  const isHeavy = buildId === 'heavy';
  const buildSpec = BODY_BUILDS[buildId];
  const rig = createBaseRig({
    shoulderX: buildSpec.shoulderX,
    hipX: buildSpec.hipX,
  });
  const explodables: OperativeRig['explodables'] = [];
  const registerExplodable = (partId: string, group: THREE.Object3D) => {
    explodables.push({
      partId,
      group,
      basePos: group.position.clone(),
    });
  };

  // --- PELVIS & OLIVE-BROWN CARGO TROUSERS ---
  const pelvisMesh = new THREE.Mesh(
    createLoftedLimbGeometry(
      isHeavy
        ? [
            { y: -0.095, rx: 0.194, rz: 0.142, offsetZ: 0.016, foldAmp: 0.004, foldFreq: 5, foldPhase: 0.3 },
            { y: -0.01, rx: 0.216, rz: 0.154, offsetZ: 0.028, foldAmp: 0.004, foldFreq: 4, foldPhase: 1.1 },
            { y: 0.085, rx: 0.210, rz: 0.162, offsetZ: 0.036 },
          ]
        : [
            { y: -0.09, rx: 0.145, rz: 0.112, offsetZ: -0.004, foldAmp: 0.0035, foldFreq: 5, foldPhase: 0.3 },
            { y: -0.01, rx: 0.165, rz: 0.122, foldAmp: 0.003, foldFreq: 4, foldPhase: 1.1 },
            { y: 0.08, rx: 0.155, rz: 0.116 },
          ],
      28
    ),
    mats.brownCargo
  );
  pelvisMesh.castShadow = true;
  pelvisMesh.receiveShadow = true;
  rig.pelvis.add(pelvisMesh);

  // Rear patch pockets
  for (const side of [-1, 1]) {
    const rearPocket = new THREE.Mesh(
      createBeveledBoxGeometry(isHeavy ? 0.122 : 0.105, 0.115, 0.018, 0.006, 0.003),
      mats.brownCargo
    );
    rearPocket.position.set(
      side * (isHeavy ? 0.094 : 0.074),
      -0.015,
      isHeavy ? -0.130 : -0.115
    );
    rearPocket.rotation.y = side * -0.15;
    rig.pelvis.add(rearPocket);
  }

  // --- HEAVY BELT WITH BRASS CLAW BUCKLE & HIP POUCHES (EXPLODABLE) ---
  const beltGroup = new THREE.Group();
  const beltBand = new THREE.Mesh(
    createLoftedLimbGeometry(
      isHeavy
        ? [
            { y: 0.042, rx: 0.214, rz: 0.166, offsetZ: 0.036 },
            { y: 0.092, rx: 0.212, rz: 0.166, offsetZ: 0.038 },
          ]
        : [
            { y: 0.045, rx: 0.166, rz: 0.126 },
            { y: 0.095, rx: 0.164, rz: 0.124 },
          ],
      28
    ),
    mats.strapWebbing
  );
  beltGroup.add(beltBand);

  const beltFrontZ = isHeavy ? 0.205 : 0.128;

  // Brass claw buckle centerpiece with crossbar & pin
  const buckleFrame = new THREE.Mesh(
    createBeveledBoxGeometry(0.074, 0.056, 0.022, 0.008, 0.003),
    mats.brassBuckle
  );
  buckleFrame.position.set(0, 0.068, beltFrontZ);
  beltGroup.add(buckleFrame);

  const buckleCenterPin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.004, 0.004, 0.048, 8),
    mats.brassBuckle
  );
  buckleCenterPin.position.set(0, 0.068, beltFrontZ + 0.010);
  beltGroup.add(buckleCenterPin);

  for (const side of [-1, 1]) {
    const claw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0075, 0.0075, 0.050, 8),
      mats.brassBuckle
    );
    claw.position.set(side * 0.026, 0.068, beltFrontZ + 0.008);
    beltGroup.add(claw);

    const beltKeeper = new THREE.Mesh(
      createBeveledBoxGeometry(0.014, 0.056, 0.018, 0.003, 0.0015),
      mats.strapWebbing
    );
    beltKeeper.position.set(side * (isHeavy ? 0.110 : 0.088), 0.068, isHeavy ? 0.192 : 0.125);
    beltGroup.add(beltKeeper);
  }

  // Right hip cylindrical grenade/utility pouch (-X) with lid (streamlined laterally)
  const rightHipX = isHeavy ? -0.212 : -0.166;
  const rightHipPouch = new THREE.Mesh(
    createBeveledBoxGeometry(0.036, 0.088, 0.056, 0.012, 0.005),
    mats.brownCargo
  );
  rightHipPouch.position.set(rightHipX, 0.045, isHeavy ? 0.055 : 0.04);
  beltGroup.add(rightHipPouch);

  const rightHipLid = new THREE.Mesh(
    createBeveledBoxGeometry(0.040, 0.032, 0.060, 0.010, 0.004),
    mats.strapWebbing
  );
  rightHipLid.position.set(rightHipX - 0.001, 0.076, isHeavy ? 0.055 : 0.04);
  beltGroup.add(rightHipLid);

  // Left hip dual utility/mag pouches (+X) with individual lids
  const leftHipX = isHeavy ? 0.214 : 0.168;
  for (const zOff of isHeavy ? [-0.010, 0.050] : [-0.025, 0.035]) {
    const leftHipPouch = new THREE.Mesh(
      createBeveledBoxGeometry(0.038, 0.098, 0.050, 0.008, 0.004),
      mats.strapWebbing
    );
    leftHipPouch.position.set(leftHipX, 0.048, zOff);
    beltGroup.add(leftHipPouch);

    const leftHipLid = new THREE.Mesh(
      createBeveledBoxGeometry(0.042, 0.034, 0.054, 0.006, 0.003),
      mats.tanPouch
    );
    leftHipLid.position.set(leftHipX + 0.001, 0.082, zOff);
    beltGroup.add(leftHipLid);
  }

  // Rear hip tool pouches with lids
  for (const side of [-1, 1]) {
    const rearHipZ = isHeavy ? -0.140 : -0.128;
    const rearHip = new THREE.Mesh(
      createBeveledBoxGeometry(0.068, 0.082, 0.044, 0.008, 0.004),
      mats.strapWebbing
    );
    rearHip.position.set(side * (isHeavy ? 0.132 : 0.11), 0.045, rearHipZ);
    beltGroup.add(rearHip);

    const rearHipLid = new THREE.Mesh(
      createBeveledBoxGeometry(0.072, 0.028, 0.048, 0.006, 0.003),
      mats.brownCargo
    );
    rearHipLid.position.set(side * (isHeavy ? 0.132 : 0.11), 0.074, rearHipZ - 0.001);
    beltGroup.add(rearHipLid);
  }
  tagPart(beltGroup, 'duty_belt');
  rig.pelvis.add(beltGroup);
  registerExplodable('duty_belt', beltGroup);

  // --- SPINE & CHEST (PLAID WORK SHIRT) ---
  const lowerTorso = new THREE.Mesh(
    createLoftedLimbGeometry(
      isHeavy
        ? [
            { y: -0.02, rx: 0.210, rz: 0.166, offsetZ: 0.040, foldAmp: 0.006, foldFreq: 6, foldPhase: 0.4 },
            { y: 0.065, rx: 0.228, rz: 0.184, offsetZ: 0.060, foldAmp: 0.006, foldFreq: 5, foldPhase: 1.3 },
            { y: 0.14, rx: 0.228, rz: 0.175, offsetZ: 0.046, foldAmp: 0.005, foldFreq: 5, foldPhase: 2.0 },
            { y: 0.215, rx: 0.230, rz: 0.165, offsetZ: 0.030 },
          ]
        : [
            { y: -0.02, rx: 0.148, rz: 0.110, foldAmp: 0.003, foldFreq: 6, foldPhase: 0.4 },
            { y: 0.06, rx: 0.152, rz: 0.113, offsetZ: 0.003, foldAmp: 0.0035, foldFreq: 5, foldPhase: 1.3 },
            { y: 0.13, rx: 0.158, rz: 0.117, offsetZ: 0.004, foldAmp: 0.0025, foldFreq: 5, foldPhase: 2.0 },
            { y: 0.21, rx: 0.168, rz: 0.124, offsetZ: 0.006 },
          ],
      28
    ),
    mats.plaidShirt
  );
  lowerTorso.castShadow = true;
  lowerTorso.receiveShadow = true;
  rig.spine.add(lowerTorso);

  const upperTorso = new THREE.Mesh(
    createLoftedLimbGeometry(
      isHeavy
        ? [
            { y: -0.015, rx: 0.230, rz: 0.165, offsetZ: 0.028 },
            { y: 0.095, rx: 0.244, rz: 0.166, offsetZ: 0.022 },
            { y: 0.195, rx: 0.244, rz: 0.142, offsetZ: 0.010 },
            { y: 0.258, rx: 0.146, rz: 0.106, offsetZ: -0.002 },
          ]
        : [
            { y: -0.01, rx: 0.168, rz: 0.124, offsetZ: 0.004 },
            { y: 0.10, rx: 0.192, rz: 0.134, offsetZ: 0.008 },
            { y: 0.20, rx: 0.200, rz: 0.118, offsetZ: 0.002 },
            { y: 0.255, rx: 0.116, rz: 0.090, offsetZ: -0.004 },
          ],
      28
    ),
    mats.plaidShirt
  );
  upperTorso.castShadow = true;
  upperTorso.receiveShadow = true;
  rig.chest.add(upperTorso);

  // Shirt front button placket below vest (hugging the protruding plaid belly)
  const shirtPlacket = new THREE.Mesh(
    createBeveledBoxGeometry(0.026, 0.17, 0.012, 0.004, 0.002),
    mats.plaidShirt
  );
  shirtPlacket.position.set(0, 0.072, isHeavy ? 0.236 : 0.112);
  if (isHeavy) shirtPlacket.rotation.x = -0.15;
  rig.spine.add(shirtPlacket);

  for (let b = 0; b < 3; b++) {
    const button = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0045, 0.0045, 0.004, 10),
      mats.tanPouch
    );
    button.rotation.x = Math.PI / 2;
    const by = 0.02 + b * 0.048;
    const bz = isHeavy ? (b === 1 ? 0.243 : 0.236) : 0.118;
    button.position.set(0, by, bz);
    rig.spine.add(button);
  }

  // Folded plaid shirt collar around neck
  const shirtCollar = new THREE.Mesh(
    new THREE.TorusGeometry(isHeavy ? 0.102 : 0.084, isHeavy ? 0.026 : 0.022, 12, 26),
    mats.plaidShirt
  );
  shirtCollar.rotation.x = Math.PI / 2 + 0.16;
  shirtCollar.position.set(0, 0.246, isHeavy ? -0.006 : -0.005);
  shirtCollar.scale.set(1.06, 1.05, 1.15);
  shirtCollar.castShadow = true;
  rig.chest.add(shirtCollar);

  // --- TAN / KHAKI KEVLAR PLATE CARRIER (EXPLODABLE) ---
  const carrierGroup = new THREE.Group();
  const vestW = isHeavy ? 0.332 : 0.280;
  const vestH = isHeavy ? 0.282 : 0.326;
  const frontVestZ = isHeavy ? 0.172 : 0.115;
  const vestTilt = isHeavy ? -0.11 : 0;

  const frontVestPivot = new THREE.Group();
  frontVestPivot.position.set(0, isHeavy ? 0.084 : 0.055, frontVestZ);
  frontVestPivot.rotation.x = vestTilt;
  carrierGroup.add(frontVestPivot);

  const frontVest = new THREE.Mesh(
    createBeveledBoxGeometry(vestW, vestH, 0.056, 0.026, 0.012),
    mats.tanKevlarVest
  );
  frontVestPivot.add(frontVest);

  // Horizontal Kevlar carrier chest seam strip + admin pocket slit
  const chestSeam = new THREE.Mesh(
    new THREE.BoxGeometry(vestW * 0.87, 0.012, 0.010),
    mats.tanPouch
  );
  chestSeam.position.set(0, -0.015, 0.027);
  frontVestPivot.add(chestSeam);

  const backVestZ = isHeavy ? -0.132 : -0.110;
  const backVest = new THREE.Mesh(
    createBeveledBoxGeometry(isHeavy ? 0.338 : 0.282, isHeavy ? 0.335 : 0.34, 0.054, 0.026, 0.012),
    mats.tanKevlarVest
  );
  backVest.position.set(0, 0.068, backVestZ);
  carrierGroup.add(backVest);

  // Upper chest velcro ID patch + small dark ID tab
  const chestIdPatch = new THREE.Mesh(
    createBeveledBoxGeometry(0.072, 0.026, 0.012, 0.003, 0.002),
    mats.tanPouch
  );
  chestIdPatch.position.set(isHeavy ? 0.084 : 0.072, 0.042, 0.029);
  frontVestPivot.add(chestIdPatch);

  const chestIdTrim = new THREE.Mesh(
    new THREE.BoxGeometry(0.062, 0.016, 0.004),
    mats.strapWebbing
  );
  chestIdTrim.position.set(isHeavy ? 0.084 : 0.072, 0.042, 0.034);
  frontVestPivot.add(chestIdTrim);

  // Side cummerbund & padded shoulder straps (slimmed laterally so arms pass freely)
  const sideWrapX = isHeavy ? 0.222 : 0.163;
  const sideWrapD = isHeavy ? 0.28 : 0.195;
  const sideWrapZ = isHeavy ? 0.020 : 0;
  for (const side of [-1, 1]) {
    const sideWrap = new THREE.Mesh(
      createBeveledBoxGeometry(0.028, 0.162, sideWrapD, 0.008, 0.004),
      mats.tanKevlarVest
    );
    sideWrap.position.set(side * sideWrapX, isHeavy ? -0.004 : -0.02, sideWrapZ);
    carrierGroup.add(sideWrap);

    const sideStrap = new THREE.Mesh(
      new THREE.BoxGeometry(0.007, 0.022, sideWrapD * 0.86),
      mats.tanPouch
    );
    sideStrap.position.set(side * (sideWrapX + 0.014), isHeavy ? -0.004 : -0.02, sideWrapZ);
    carrierGroup.add(sideStrap);

    const shoulderStrap = new THREE.Mesh(
      createBeveledBoxGeometry(isHeavy ? 0.074 : 0.066, 0.038, isHeavy ? 0.25 : 0.195, 0.01, 0.004),
      mats.tanKevlarVest
    );
    shoulderStrap.position.set(side * (isHeavy ? 0.142 : 0.114), 0.236, isHeavy ? 0.012 : 0);
    shoulderStrap.rotation.z = side * -0.16;
    carrierGroup.add(shoulderStrap);

    const strapBuckle = new THREE.Mesh(
      createBeveledBoxGeometry(0.046, 0.024, 0.028, 0.004, 0.002),
      mats.strapWebbing
    );
    strapBuckle.position.set(side * (isHeavy ? 0.132 : 0.108), 0.194, isHeavy ? 0.166 : 0.125);
    carrierGroup.add(strapBuckle);
  }
  tagPart(carrierGroup, 'plate_carrier');
  rig.chest.add(carrierGroup);
  registerExplodable('plate_carrier', carrierGroup);

  // --- FRONT INTEGRATED TAN POUCHES WITH RETENTION & PULL TABS (EXPLODABLE) ---
  const pouchesGroup = new THREE.Group();
  const tanFrontPouches = isHeavy
    ? [
        { x: -0.132, w: 0.072, h: 0.096, d: 0.048, z: 0.202, ry: -0.16 },
        { x: -0.045, w: 0.068, h: 0.096, d: 0.048, z: 0.211, ry: -0.04 },
        { x: 0.045, w: 0.068, h: 0.096, d: 0.048, z: 0.211, ry: 0.04 },
        { x: 0.132, w: 0.072, h: 0.096, d: 0.048, z: 0.202, ry: 0.16 },
      ]
    : [
        { x: -0.112, w: 0.068, h: 0.108, d: 0.048, z: 0.148, ry: -0.16 },
        { x: -0.038, w: 0.064, h: 0.108, d: 0.048, z: 0.156, ry: -0.04 },
        { x: 0.038, w: 0.064, h: 0.108, d: 0.048, z: 0.156, ry: 0.04 },
        { x: 0.112, w: 0.068, h: 0.108, d: 0.048, z: 0.148, ry: 0.16 },
      ];
  for (const p of tanFrontPouches) {
    const unit = new THREE.Group();
    unit.position.set(p.x, isHeavy ? -0.024 : -0.062, p.z);
    unit.rotation.set(vestTilt, p.ry, 0);

    const body = new THREE.Mesh(
      createBeveledBoxGeometry(p.w, p.h, p.d, 0.008, 0.004),
      mats.tanPouch
    );
    unit.add(body);

    const lid = new THREE.Mesh(
      createBeveledBoxGeometry(p.w * 1.04, 0.040, p.d * 1.06, 0.006, 0.003),
      mats.tanKevlarVest
    );
    lid.position.set(0, p.h * 0.36, 0.004);
    unit.add(lid);

    const pullTab = new THREE.Mesh(
      createBeveledBoxGeometry(0.016, 0.020, 0.008, 0.003, 0.0015),
      mats.strapWebbing
    );
    pullTab.position.set(0, 0.012, p.d * 0.55);
    unit.add(pullTab);

    pouchesGroup.add(unit);
  }
  tagPart(pouchesGroup, 'chest_pouches');
  rig.chest.add(pouchesGroup);
  registerExplodable('chest_pouches', pouchesGroup);

  // --- REAR VEST POUCHES & ID STRIP (EXPLODABLE) ---
  const rearRigGroup = new THREE.Group();
  const rearOffZ = isHeavy ? -0.022 : 0;
  const rearIdStrip = new THREE.Mesh(
    createBeveledBoxGeometry(0.12, 0.028, 0.014, 0.004, 0.002),
    mats.strapWebbing
  );
  rearIdStrip.position.set(0, 0.175, -0.138 + rearOffZ);
  rearRigGroup.add(rearIdStrip);

  for (const xOff of isHeavy ? [-0.112, 0, 0.112] : [-0.095, 0, 0.095]) {
    const rPouch = new THREE.Mesh(
      createBeveledBoxGeometry(0.072, 0.105, 0.046, 0.008, 0.004),
      mats.tanPouch
    );
    rPouch.position.set(xOff, -0.055, -0.145 + rearOffZ);
    rearRigGroup.add(rPouch);

    const rLid = new THREE.Mesh(
      createBeveledBoxGeometry(0.075, 0.036, 0.050, 0.006, 0.003),
      mats.tanKevlarVest
    );
    rLid.position.set(xOff, -0.018, -0.147 + rearOffZ);
    rearRigGroup.add(rLid);
  }
  tagPart(rearRigGroup, 'rear_rig');
  rig.chest.add(rearRigGroup);
  registerExplodable('rear_rig', rearRigGroup);

  // --- NECK & SEAMLESS RIBBED 3-HOLE BALACLAVA HEAD ---
  const neckMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(
      isHeavy ? 0.070 : 0.052,
      isHeavy ? 0.084 : 0.060,
      isHeavy ? 0.100 : 0.09,
      18
    ),
    mats.ribKnitBalaclava
  );
  neckMesh.position.y = 0.032;
  neckMesh.castShadow = true;
  rig.neck.add(neckMesh);

  // Seamless UV-mapped 3-Hole Olive Knit Balaclava Head (explodable)
  const balaclavaGroup = new THREE.Group();
  const hoodHead = new THREE.Mesh(
    createLoftedLimbGeometry(
      isHeavy
        ? [
            { y: -0.056, rx: 0.076, rz: 0.085, offsetZ: 0.005 },
            { y: -0.015, rx: 0.088, rz: 0.098, offsetZ: 0.005 },
            { y: 0.015, rx: 0.093, rz: 0.104, offsetZ: 0.003 },
            { y: 0.055, rx: 0.094, rz: 0.106, offsetZ: 0.002 },
            { y: 0.092, rx: 0.094, rz: 0.106, offsetZ: 0.0 },
            { y: 0.128, rx: 0.086, rz: 0.098, offsetZ: -0.005 },
            { y: 0.158, rx: 0.067, rz: 0.078, offsetZ: -0.008 },
            { y: 0.178, rx: 0.025, rz: 0.029, offsetZ: -0.010 },
          ]
        : [
            { y: -0.056, rx: 0.062, rz: 0.072, offsetZ: 0.004 },
            { y: -0.015, rx: 0.074, rz: 0.088, offsetZ: 0.004 },
            { y: 0.015, rx: 0.082, rz: 0.097, offsetZ: 0.002 },
            { y: 0.055, rx: 0.086, rz: 0.100, offsetZ: 0.002 },
            { y: 0.092, rx: 0.088, rz: 0.101, offsetZ: 0.0 },
            { y: 0.128, rx: 0.082, rz: 0.095, offsetZ: -0.005 },
            { y: 0.158, rx: 0.064, rz: 0.076, offsetZ: -0.008 },
            { y: 0.178, rx: 0.024, rz: 0.028, offsetZ: -0.010 },
          ],
      36
    ),
    mats.phoenixHeadBalaclava
  );
  hoodHead.castShadow = true;
  hoodHead.receiveShadow = true;
  balaclavaGroup.add(hoodHead);

  const faceZ = isHeavy ? 0.007 : 0;

  // Subtle 3D sculpted nose ridge under knit
  const knitNoseBridge = new THREE.Mesh(
    createBeveledBoxGeometry(0.017, 0.038, 0.022, 0.007, 0.004),
    mats.ribKnitBalaclava
  );
  knitNoseBridge.position.set(0, 0.044, 0.095 + faceZ);
  knitNoseBridge.rotation.x = -0.22;
  balaclavaGroup.add(knitNoseBridge);

  // Stitched thick knit borders flush around the two eye cutouts
  for (const side of [-1, 1]) {
    const eyeTrim = new THREE.Mesh(
      new THREE.TorusGeometry(0.019, 0.0045, 8, 22),
      mats.knitEyeTrim
    );
    eyeTrim.scale.set(1.22, 0.72, 0.65);
    eyeTrim.position.set(side * (isHeavy ? 0.033 : 0.031), 0.068, 0.095 + faceZ);
    eyeTrim.rotation.y = side * 0.30;
    balaclavaGroup.add(eyeTrim);
  }

  // Stitched thick knit border flush around the mouth cutout
  const mouthTrim = new THREE.Mesh(
    new THREE.TorusGeometry(0.021, 0.005, 8, 22),
    mats.knitEyeTrim
  );
  mouthTrim.scale.set(1.24, 0.72, 0.65);
  mouthTrim.position.set(0, 0.002, 0.097 + faceZ);
  balaclavaGroup.add(mouthTrim);

  tagPart(balaclavaGroup, 'balaclava_knit');
  rig.head.add(balaclavaGroup);
  registerExplodable('balaclava_knit', balaclavaGroup);

  // --- ARMS: ROLLED PLAID SLEEVES, MUSCULAR BARE FOREARMS, FINGERLESS GLOVES ---
  const buildArm = (side: 'left' | 'right') => {
    const shoulder = side === 'left' ? rig.leftShoulder : rig.rightShoulder;
    const elbow = side === 'left' ? rig.leftElbow : rig.rightElbow;
    const wrist = side === 'left' ? rig.leftWrist : rig.rightWrist;

    // Rounded deltoid shoulder sphere + rolled plaid sleeve
    const deltoidCap = new THREE.Mesh(
      new THREE.SphereGeometry(isHeavy ? 0.073 : 0.060, 18, 14),
      mats.plaidShirt
    );
    deltoidCap.scale.set(0.98, 1.0, 1.0);
    deltoidCap.castShadow = true;
    shoulder.add(deltoidCap);

    const upperSleeve = new THREE.Mesh(
      createLoftedLimbGeometry(
        isHeavy
          ? [
              { y: -0.225, rx: 0.073, rz: 0.075, foldAmp: 0.018, foldFreq: 5, foldPhase: 0.6 },
              { y: -0.15, rx: 0.078, rz: 0.080, foldAmp: 0.015, foldFreq: 4, foldPhase: 1.7 },
              { y: -0.08, rx: 0.080, rz: 0.082, foldAmp: 0.012, foldFreq: 5, foldPhase: 0.2 },
              { y: -0.03, rx: 0.079, rz: 0.081 },
              { y: 0.005, rx: 0.071, rz: 0.073 },
            ]
          : [
              { y: -0.225, rx: 0.056, rz: 0.058, foldAmp: 0.026, foldFreq: 5, foldPhase: 0.6 },
              { y: -0.15, rx: 0.061, rz: 0.063, foldAmp: 0.020, foldFreq: 4, foldPhase: 1.7 },
              { y: -0.08, rx: 0.065, rz: 0.067, foldAmp: 0.015, foldFreq: 5, foldPhase: 0.2 },
              { y: -0.03, rx: 0.066, rz: 0.068 },
              { y: 0.005, rx: 0.062, rz: 0.064 },
            ],
        24
      ),
      mats.plaidShirt
    );
    upperSleeve.castShadow = true;
    upperSleeve.receiveShadow = true;
    shoulder.add(upperSleeve);

    // Double-layered rolled shirt cuff ring + keeper tab
    const rolledCuff = new THREE.Mesh(
      new THREE.TorusGeometry(isHeavy ? 0.072 : 0.056, isHeavy ? 0.015 : 0.013, 12, 24),
      mats.plaidShirt
    );
    rolledCuff.rotation.x = Math.PI / 2;
    rolledCuff.position.y = -0.225;
    rolledCuff.castShadow = true;
    shoulder.add(rolledCuff);

    const rolledCuffInner = new THREE.Mesh(
      new THREE.TorusGeometry(isHeavy ? 0.070 : 0.054, isHeavy ? 0.011 : 0.009, 10, 22),
      mats.plaidShirt
    );
    rolledCuffInner.rotation.x = Math.PI / 2;
    rolledCuffInner.position.y = -0.208;
    shoulder.add(rolledCuffInner);

    // Bare upper arm / elbow skin transition + elbow joint sphere
    const bareUpperElbow = new THREE.Mesh(
      new THREE.CylinderGeometry(isHeavy ? 0.063 : 0.048, isHeavy ? 0.061 : 0.046, 0.065, 18),
      mats.skin
    );
    bareUpperElbow.position.y = -0.258;
    bareUpperElbow.castShadow = true;
    shoulder.add(bareUpperElbow);

    const elbowCap = new THREE.Mesh(
      new THREE.SphereGeometry(isHeavy ? 0.063 : 0.048, 18, 14),
      mats.skin
    );
    elbowCap.castShadow = true;
    elbow.add(elbowCap);

    // Heavy / muscular bare forearm tapering cleanly to wrist
    const bareForearm = new THREE.Mesh(
      createLoftedLimbGeometry(
        isHeavy
          ? [
              { y: -0.252, rx: 0.046, rz: 0.048 },
              { y: -0.17, rx: 0.058, rz: 0.061, offsetZ: 0.002 },
              { y: -0.07, rx: 0.068, rz: 0.070, offsetZ: 0.003 },
              { y: 0.0, rx: 0.062, rz: 0.064 },
            ]
          : [
              { y: -0.252, rx: 0.036, rz: 0.038 },
              { y: -0.17, rx: 0.044, rz: 0.048, offsetZ: 0.002 },
              { y: -0.07, rx: 0.052, rz: 0.055, offsetZ: 0.003 },
              { y: 0.0, rx: 0.047, rz: 0.048 },
            ],
        26
      ),
      mats.skin
    );
    bareForearm.castShadow = true;
    bareForearm.receiveShadow = true;
    elbow.add(bareForearm);

    // Fingerless black tactical gloves with exposed skin fingers
    const hand = buildArticulatedHand({
      side,
      palmMat: mats.gloveLeather,
      fingerMat: mats.skin,
      armorMat: mats.weaponPolymer,
      fingerless: true,
      heavy: isHeavy,
    });
    hand.castShadow = true;
    wrist.add(hand);
  };

  buildArm('left');
  buildArm('right');

  // --- LEGS: OLIVE-BROWN CARGO TROUSERS & TAN SUEDE COMBAT BOOTS ---
  const buildLeg = (side: 'left' | 'right') => {
    const sign = side === 'left' ? 1 : -1;
    const hip = side === 'left' ? rig.leftHip : rig.rightHip;
    const knee = side === 'left' ? rig.leftKnee : rig.rightKnee;
    const ankle = side === 'left' ? rig.leftAnkle : rig.rightAnkle;

    // Rounded hip cap & thigh trouser
    const hipCap = new THREE.Mesh(
      new THREE.SphereGeometry(isHeavy ? 0.118 : 0.094, 18, 14),
      mats.brownCargo
    );
    hipCap.scale.set(0.96, 0.82, 0.96);
    hip.add(hipCap);

    const thigh = new THREE.Mesh(
      createLoftedLimbGeometry(
        isHeavy
          ? [
              { y: -0.435, rx: 0.104, rz: 0.108, foldAmp: 0.008, foldFreq: 5, foldPhase: 0.7 },
              { y: -0.34, rx: 0.116, rz: 0.120, offsetZ: 0.003, foldAmp: 0.014, foldFreq: 6, foldPhase: 1.9 },
              { y: -0.26, rx: 0.124, rz: 0.128, offsetZ: 0.005, foldAmp: 0.014, foldFreq: 4, foldPhase: 0.4 },
              { y: -0.15, rx: 0.132, rz: 0.136, offsetZ: 0.005, foldAmp: 0.012, foldFreq: 5, foldPhase: 1.5 },
              { y: -0.08, rx: 0.136, rz: 0.138, offsetZ: 0.004, foldAmp: 0.009, foldFreq: 4, foldPhase: 2.3 },
              { y: 0.0, rx: 0.130, rz: 0.132 },
            ]
          : [
              { y: -0.43, rx: 0.082, rz: 0.086, foldAmp: 0.024, foldFreq: 5, foldPhase: 0.7 },
              { y: -0.34, rx: 0.091, rz: 0.095, offsetZ: 0.002, foldAmp: 0.022, foldFreq: 6, foldPhase: 1.9 },
              { y: -0.26, rx: 0.098, rz: 0.102, offsetZ: 0.004, foldAmp: 0.016, foldFreq: 4, foldPhase: 0.4 },
              { y: -0.15, rx: 0.105, rz: 0.108, offsetZ: 0.004, foldAmp: 0.014, foldFreq: 5, foldPhase: 1.5 },
              { y: -0.08, rx: 0.108, rz: 0.110, offsetZ: 0.003, foldAmp: 0.010, foldFreq: 4, foldPhase: 2.3 },
              { y: 0.0, rx: 0.102, rz: 0.104 },
            ],
        30
      ),
      mats.brownCargo
    );
    thigh.castShadow = true;
    thigh.receiveShadow = true;
    hip.add(thigh);

    // Multi-part pleated cargo pocket with gussets, snap buttons & grommet
    const cargoPocket = buildCargoPocket({
      side,
      pocketMat: mats.brownCargo,
      flapMat: mats.brownCargo,
      hardwareMat: mats.brassBuckle,
    });
    cargoPocket.position.set(sign * (isHeavy ? 0.128 : 0.100), -0.245, -0.005);
    hip.add(cargoPocket);

    // Rounded knee cap & shin trouser
    const kneeCap = new THREE.Mesh(
      new THREE.SphereGeometry(isHeavy ? 0.103 : 0.074, 18, 14),
      mats.brownCargo
    );
    kneeCap.scale.set(0.96, 1.06, 0.96);
    knee.add(kneeCap);

    const shin = new THREE.Mesh(
      createLoftedLimbGeometry(
        isHeavy
          ? [
              { y: -0.315, rx: 0.074, rz: 0.080, offsetZ: -0.004, foldAmp: 0.008, foldFreq: 6, foldPhase: 0.5 },
              { y: -0.24, rx: 0.092, rz: 0.098, offsetZ: -0.004, foldAmp: 0.013, foldFreq: 5, foldPhase: 1.6 },
              { y: -0.20, rx: 0.098, rz: 0.103, offsetZ: -0.003, foldAmp: 0.014, foldFreq: 4, foldPhase: 2.4 },
              { y: -0.14, rx: 0.102, rz: 0.106, offsetZ: 0.0, foldAmp: 0.012, foldFreq: 5, foldPhase: 0.9 },
              { y: -0.07, rx: 0.104, rz: 0.107, offsetZ: 0.002, foldAmp: 0.010, foldFreq: 6, foldPhase: 1.8 },
              { y: 0.02, rx: 0.103, rz: 0.107, offsetZ: 0.002 },
            ]
          : [
              { y: -0.315, rx: 0.062, rz: 0.068, offsetZ: -0.004, foldAmp: 0.008, foldFreq: 6, foldPhase: 0.5 },
              { y: -0.24, rx: 0.074, rz: 0.079, offsetZ: -0.004, foldAmp: 0.015, foldFreq: 5, foldPhase: 1.6 },
              { y: -0.20, rx: 0.078, rz: 0.084, offsetZ: -0.004, foldAmp: 0.017, foldFreq: 4, foldPhase: 2.4 },
              { y: -0.14, rx: 0.081, rz: 0.085, offsetZ: 0.0, foldAmp: 0.015, foldFreq: 5, foldPhase: 0.9 },
              { y: -0.07, rx: 0.082, rz: 0.086, offsetZ: 0.003, foldAmp: 0.016, foldFreq: 6, foldPhase: 1.8 },
              { y: 0.0, rx: 0.080, rz: 0.084, offsetZ: 0.004 },
            ],
        28
      ),
      mats.brownCargo
    );
    shin.castShadow = true;
    shin.receiveShadow = true;
    knee.add(shin);

    // Tan suede combat boot
    const boot = buildCombatBoot({
      upperMat: mats.tanBootSuede,
      soleMat: mats.bootRubberSole,
      laceMat: mats.tanPouch,
      eyeletMat: mats.brassBuckle,
      trouserCuffMat: mats.brownCargo,
      heavy: isHeavy,
    });
    tagPart(boot, 'boots');
    ankle.add(boot);
    registerExplodable('boots', boot);
  };

  buildLeg('left');
  buildLeg('right');

  // --- AK-47 RIFLE ---
  const ak47 = buildAK47Rifle(mats);
  rig.weaponAnchor.add(ak47);
  registerExplodable('weapon_rifle', ak47);

  // Calibrate shoulder pocket anchor 2.8cm proud of vest/shoulder-strap pocket
  rig.shoulderAnchor.position.set(
    isHeavy ? -0.186 : -0.152,
    isHeavy ? 0.148 : 0.146,
    isHeavy ? 0.150 : 0.129
  );

  // Capsule colliders matching actual torso, vest, front pouches, rear pouches, and side belt pouches
  const colliders: GearCollider[] = [
    {
      id: 'chest_plate',
      parent: rig.chest,
      localA: new THREE.Vector3(isHeavy ? -0.114 : -0.094, 0.085, isHeavy ? 0.116 : 0.080),
      localB: new THREE.Vector3(isHeavy ? 0.114 : 0.094, 0.085, isHeavy ? 0.116 : 0.080),
      radius: isHeavy ? 0.082 : 0.070,
      kind: 'vest',
    },
    {
      id: 'front_pouches',
      parent: rig.chest,
      localA: new THREE.Vector3(isHeavy ? -0.114 : -0.094, -0.042, isHeavy ? 0.162 : 0.115),
      localB: new THREE.Vector3(isHeavy ? 0.114 : 0.094, -0.042, isHeavy ? 0.162 : 0.115),
      radius: isHeavy ? 0.070 : 0.060,
      kind: 'pouch',
    },
    {
      id: 'belly_torso',
      parent: rig.spine,
      localA: new THREE.Vector3(0, 0.02, isHeavy ? 0.035 : 0.0),
      localB: new THREE.Vector3(0, 0.15, isHeavy ? 0.03 : 0.0),
      radius: isHeavy ? 0.172 : 0.122,
      kind: 'torso',
    },
    {
      id: 'rear_rig',
      parent: rig.chest,
      localA: new THREE.Vector3(0, 0.01, isHeavy ? -0.088 : -0.072),
      localB: new THREE.Vector3(0, 0.13, isHeavy ? -0.088 : -0.072),
      radius: isHeavy ? 0.102 : 0.086,
      kind: 'vest',
    },
    {
      id: 'belt_right',
      parent: rig.pelvis,
      localA: new THREE.Vector3(isHeavy ? -0.172 : -0.132, 0.04, 0.01),
      localB: new THREE.Vector3(isHeavy ? -0.172 : -0.132, 0.07, 0.04),
      radius: 0.050,
      kind: 'pouch',
    },
    {
      id: 'belt_left',
      parent: rig.pelvis,
      localA: new THREE.Vector3(isHeavy ? 0.172 : 0.132, 0.04, 0.01),
      localB: new THREE.Vector3(isHeavy ? 0.172 : 0.132, 0.07, 0.04),
      radius: 0.050,
      kind: 'pouch',
    },
  ];

  // Collect selectable meshes
  const selectableMeshes: THREE.Mesh[] = [];
  rig.root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && obj.userData.partId) {
      selectableMeshes.push(obj as THREE.Mesh);
    }
  });

  const applyPoseImmediate = (pose = POSES.apose) => {
    applyPoseToRig(rig, getAdjustedPoseForBuild(pose, buildId));
  };
  applyPoseImmediate(POSES.apose);

  return {
    ...rig,
    colliders,
    weaponAnchors: ak47.userData.anchors as WeaponAnchors,
    isHeavy,
    explodables,
    selectableMeshes,
    applyPoseImmediate,
  };
}
