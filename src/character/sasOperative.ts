import * as THREE from 'three';
import {
  OperativeRig,
  applyPoseToRig,
  buildArticulatedHand,
  buildCargoPocket,
  buildCombatBoot,
  createBaseRig,
  createBeveledBoxGeometry,
  createCurvedArmorPadGeometry,
  createFullFaceMaskShellGeometry,
  createLoftedLimbGeometry,
  sampleLoftEllipse,
  tagPart,
} from './anatomy';
import type { GearCollider, WeaponAnchors } from './armIk';
import { BODY_BUILDS, BodyBuildId, POSES, getAdjustedPoseForBuild } from './characterSpec';
import { CharacterMaterialLibrary } from './materials';
import { buildDropLegHolster, buildM4A1Carbine } from './weapons';

export function buildSasOperative(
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

  // --- PELVIS & NAVY TROUSER SEAT WITH FLY PLACKET & SLASH POCKETS ---
  const pelvisMesh = new THREE.Mesh(
    createLoftedLimbGeometry(
      isHeavy
        ? [
            { y: -0.095, rx: 0.194, rz: 0.142, offsetZ: 0.016, foldAmp: 0.018, foldFreq: 6, foldPhase: 0.5 },
            { y: -0.015, rx: 0.216, rz: 0.156, offsetZ: 0.028, foldAmp: 0.016, foldFreq: 5, foldPhase: 1.1 },
            { y: 0.085, rx: 0.210, rz: 0.164, offsetZ: 0.038, foldAmp: 0.012, foldFreq: 5, foldPhase: 1.9 },
          ]
        : [
            { y: -0.095, rx: 0.146, rz: 0.114, offsetZ: -0.004, foldAmp: 0.025, foldFreq: 6, foldPhase: 0.5 },
            { y: -0.015, rx: 0.168, rz: 0.125, foldAmp: 0.020, foldFreq: 5, foldPhase: 1.1 },
            { y: 0.08, rx: 0.158, rz: 0.118 },
          ],
      28
    ),
    mats.navyTrousers
  );
  pelvisMesh.castShadow = true;
  pelvisMesh.receiveShadow = true;
  rig.pelvis.add(pelvisMesh);

  // Trouser front fly placket & angled hip slash pocket welts
  const trouserFly = new THREE.Mesh(
    createBeveledBoxGeometry(0.026, 0.122, 0.014, 0.004, 0.002),
    mats.navyJacket
  );
  trouserFly.position.set(0, -0.008, isHeavy ? 0.186 : 0.119);
  if (isHeavy) trouserFly.rotation.x = -0.14;
  rig.pelvis.add(trouserFly);

  for (const side of [-1, 1]) {
    const slashPocket = new THREE.Mesh(
      createBeveledBoxGeometry(0.012, 0.105, 0.036, 0.003, 0.0015),
      mats.navyJacket
    );
    slashPocket.position.set(
      side * (isHeavy ? 0.186 : 0.142),
      0.002,
      isHeavy ? 0.102 : 0.068
    );
    slashPocket.rotation.set(-0.22, side * 0.42, side * -0.18);
    rig.pelvis.add(slashPocket);

    const rearPocket = new THREE.Mesh(
      createBeveledBoxGeometry(isHeavy ? 0.122 : 0.105, 0.11, 0.018, 0.006, 0.003),
      mats.navyTrousers
    );
    rearPocket.position.set(
      side * (isHeavy ? 0.094 : 0.075),
      -0.015,
      isHeavy ? -0.130 : -0.118
    );
    rearPocket.rotation.y = side * -0.16;
    rig.pelvis.add(rearPocket);

    const rearFlap = new THREE.Mesh(
      createBeveledBoxGeometry(isHeavy ? 0.126 : 0.108, 0.032, 0.020, 0.005, 0.0025),
      mats.navyJacket
    );
    rearFlap.position.set(
      side * (isHeavy ? 0.094 : 0.075),
      0.026,
      isHeavy ? -0.132 : -0.120
    );
    rearFlap.rotation.y = side * -0.16;
    rig.pelvis.add(rearFlap);
  }

  // Duty belt & buckle (explodable)
  const beltGroup = new THREE.Group();
  const beltBand = new THREE.Mesh(
    createLoftedLimbGeometry(
      isHeavy
        ? [
            { y: 0.042, rx: 0.216, rz: 0.172, offsetZ: 0.042 },
            { y: 0.092, rx: 0.214, rz: 0.172, offsetZ: 0.044 },
          ]
        : [
            { y: 0.045, rx: 0.168, rz: 0.128 },
            { y: 0.095, rx: 0.166, rz: 0.126 },
          ],
      28
    ),
    mats.strapWebbing
  );
  beltGroup.add(beltBand);

  const beltFrontZ = isHeavy ? 0.218 : 0.13;
  const beltBuckle = new THREE.Mesh(
    createBeveledBoxGeometry(0.076, 0.058, 0.026, 0.006, 0.003),
    mats.weaponPolymer
  );
  beltBuckle.position.set(0, 0.068, beltFrontZ);
  beltGroup.add(beltBuckle);

  const cobraTabs = new THREE.Mesh(
    createBeveledBoxGeometry(0.092, 0.024, 0.016, 0.004, 0.002),
    mats.gasMaskRimMetal
  );
  cobraTabs.position.set(0, 0.068, beltFrontZ + 0.008);
  beltGroup.add(cobraTabs);

  // Belt keeper loops
  for (const xKeep of isHeavy ? [-0.135, -0.068, 0.068, 0.135] : [-0.11, -0.055, 0.055, 0.11]) {
    const keeper = new THREE.Mesh(
      createBeveledBoxGeometry(0.014, 0.056, 0.018, 0.003, 0.0015),
      mats.strapWebbing
    );
    keeper.position.set(xKeep, 0.068, isHeavy ? 0.205 : 0.125);
    beltGroup.add(keeper);
  }

  // Rear waist lumbar pack on belt with flap & strap
  const lumbarZ = isHeavy ? -0.156 : -0.146;
  const lumbarPack = new THREE.Mesh(
    createBeveledBoxGeometry(isHeavy ? 0.225 : 0.195, 0.090, 0.068, 0.01, 0.005),
    mats.olivePouch
  );
  lumbarPack.position.set(0, 0.055, lumbarZ);
  beltGroup.add(lumbarPack);

  const lumbarLid = new THREE.Mesh(
    createBeveledBoxGeometry(isHeavy ? 0.228 : 0.198, 0.036, 0.072, 0.008, 0.004),
    mats.oliveCordura
  );
  lumbarLid.position.set(0, 0.084, lumbarZ - 0.002);
  beltGroup.add(lumbarLid);

  // Hip side belt pouches with flaps (streamlined lateral profile for clean forearm sweep)
  for (const side of [-1, 1]) {
    const sideX = side * (isHeavy ? 0.214 : 0.168);
    const sidePouch = new THREE.Mesh(
      createBeveledBoxGeometry(0.036, 0.095, 0.076, 0.008, 0.004),
      mats.olivePouch
    );
    sidePouch.position.set(sideX, 0.05, isHeavy ? 0.035 : 0.02);
    beltGroup.add(sidePouch);

    const sideLid = new THREE.Mesh(
      createBeveledBoxGeometry(0.040, 0.034, 0.080, 0.006, 0.003),
      mats.oliveCordura
    );
    sideLid.position.set(sideX + side * 0.001, 0.082, isHeavy ? 0.035 : 0.02);
    beltGroup.add(sideLid);
  }
  tagPart(beltGroup, 'duty_belt');
  rig.pelvis.add(beltGroup);
  registerExplodable('duty_belt', beltGroup);

  // --- SPINE & CHEST (NAVY FIELD JACKET) ---
  const lowerTorso = new THREE.Mesh(
    createLoftedLimbGeometry(
      isHeavy
        ? [
            { y: -0.02, rx: 0.210, rz: 0.158, offsetZ: 0.034, foldAmp: 0.012, foldFreq: 5, foldPhase: 0.4 },
            { y: 0.07, rx: 0.226, rz: 0.180, offsetZ: 0.056, foldAmp: 0.014, foldFreq: 5, foldPhase: 1.3 },
            { y: 0.15, rx: 0.228, rz: 0.174, offsetZ: 0.044, foldAmp: 0.012, foldFreq: 4, foldPhase: 2.1 },
            { y: 0.215, rx: 0.232, rz: 0.166, offsetZ: 0.030 },
          ]
        : [
            { y: -0.02, rx: 0.152, rz: 0.114 },
            { y: 0.10, rx: 0.158, rz: 0.118, offsetZ: 0.004 },
            { y: 0.21, rx: 0.172, rz: 0.128, offsetZ: 0.006 },
          ],
      28
    ),
    mats.navyJacket
  );
  lowerTorso.castShadow = true;
  lowerTorso.receiveShadow = true;
  rig.spine.add(lowerTorso);

  const upperTorso = new THREE.Mesh(
    createLoftedLimbGeometry(
      isHeavy
        ? [
            { y: -0.015, rx: 0.232, rz: 0.166, offsetZ: 0.028 },
            { y: 0.095, rx: 0.248, rz: 0.168, offsetZ: 0.022 },
            { y: 0.195, rx: 0.248, rz: 0.146, offsetZ: 0.010 },
            { y: 0.258, rx: 0.148, rz: 0.108, offsetZ: -0.002 },
          ]
        : [
            { y: -0.01, rx: 0.172, rz: 0.128, offsetZ: 0.004 },
            { y: 0.10, rx: 0.196, rz: 0.138, offsetZ: 0.008 },
            { y: 0.20, rx: 0.205, rz: 0.122, offsetZ: 0.002 },
            { y: 0.255, rx: 0.12, rz: 0.092, offsetZ: -0.004 },
          ],
      28
    ),
    mats.navyJacket
  );
  upperTorso.castShadow = true;
  upperTorso.receiveShadow = true;
  rig.chest.add(upperTorso);

  // Folded tactical hoodie collar & draped rear hood cowl + jacket placket
  const hoodieCollar = new THREE.Mesh(
    new THREE.TorusGeometry(isHeavy ? 0.106 : 0.088, isHeavy ? 0.044 : 0.038, 14, 28),
    mats.navyJacket
  );
  hoodieCollar.rotation.x = Math.PI / 2 + 0.16;
  hoodieCollar.position.set(0, 0.262, isHeavy ? -0.026 : -0.022);
  hoodieCollar.scale.set(1.12, 1.08, 0.96);
  hoodieCollar.castShadow = true;
  rig.chest.add(hoodieCollar);

  const rearHoodFold = new THREE.Mesh(
    createBeveledBoxGeometry(isHeavy ? 0.195 : 0.165, 0.056, 0.082, 0.022, 0.008),
    mats.navyJacket
  );
  rearHoodFold.position.set(0, 0.232, isHeavy ? -0.122 : -0.105);
  rearHoodFold.rotation.x = 0.28;
  rig.chest.add(rearHoodFold);

  const hoodieInnerRim = new THREE.Mesh(
    new THREE.TorusGeometry(isHeavy ? 0.092 : 0.076, isHeavy ? 0.024 : 0.022, 10, 24),
    mats.hoodGreyLining
  );
  hoodieInnerRim.rotation.x = Math.PI / 2 + 0.20;
  hoodieInnerRim.position.set(0, 0.270, isHeavy ? -0.020 : -0.018);
  rig.chest.add(hoodieInnerRim);

  // Jacket front zipper storm placket below vest (hugging the belly profile)
  const stormPlacket = new THREE.Mesh(
    createBeveledBoxGeometry(0.028, 0.18, 0.014, 0.004, 0.002),
    mats.navyJacket
  );
  stormPlacket.position.set(0, 0.075, isHeavy ? 0.228 : 0.114);
  if (isHeavy) stormPlacket.rotation.x = -0.14;
  rig.spine.add(stormPlacket);

  // --- PLATE CARRIER VEST (AAA CORDURA BINDING, PALS WEBBING & HARDWARE, EXPLODABLE) ---
  const carrierGroup = new THREE.Group();
  const carrierW = isHeavy ? 0.340 : 0.286;
  const frontZ = isHeavy ? 0.178 : 0.118;
  const backZ = isHeavy ? -0.136 : -0.114;
  const frontTilt = isHeavy ? -0.09 : 0;

  // Front assembly pivot lets all front vest plates, trims, MOLLE & admin pouch tilt naturally over the upper belly
  const frontCarrierPivot = new THREE.Group();
  frontCarrierPivot.position.set(0, isHeavy ? 0.078 : 0.06, frontZ);
  frontCarrierPivot.rotation.x = frontTilt;
  carrierGroup.add(frontCarrierPivot);

  const frontPlateH = isHeavy ? 0.300 : 0.34;
  const frontPlate = new THREE.Mesh(
    createBeveledBoxGeometry(carrierW, frontPlateH, 0.056, 0.026, 0.012),
    mats.oliveCordura
  );
  frontCarrierPivot.add(frontPlate);

  // Stitched nylon edge binding trim & lower plate-bag seam flap
  const frontTopTrim = new THREE.Mesh(
    createBeveledBoxGeometry(carrierW * 0.80, 0.016, 0.062, 0.006, 0.003),
    mats.strapWebbing
  );
  frontTopTrim.position.set(0, frontPlateH * 0.488, -0.002);
  frontCarrierPivot.add(frontTopTrim);

  const frontBottomTrim = new THREE.Mesh(
    createBeveledBoxGeometry(carrierW * 0.97, 0.018, 0.060, 0.006, 0.003),
    mats.strapWebbing
  );
  frontBottomTrim.position.set(0, -frontPlateH * 0.485, 0.0);
  frontCarrierPivot.add(frontBottomTrim);

  // Breathable padded inner spacer-mesh lining behind collar
  const innerMeshCollar = new THREE.Mesh(
    createBeveledBoxGeometry(isHeavy ? 0.295 : 0.245, 0.044, isHeavy ? 0.27 : 0.22, 0.012, 0.005),
    mats.gasMaskRubber
  );
  innerMeshCollar.position.set(0, 0.215, 0.010);
  carrierGroup.add(innerMeshCollar);

  // Upper chest admin pouch with stitched Velcro morale panel & zipper pull
  const adminVelcro = new THREE.Mesh(
    createBeveledBoxGeometry(isHeavy ? 0.205 : 0.175, 0.062, 0.014, 0.005, 0.003),
    mats.olivePouch
  );
  adminVelcro.position.set(0, frontPlateH * 0.275, 0.028);
  frontCarrierPivot.add(adminVelcro);

  const adminVelcroBorder = new THREE.Mesh(
    createBeveledBoxGeometry(isHeavy ? 0.188 : 0.160, 0.048, 0.006, 0.003, 0.0015),
    mats.strapWebbing
  );
  adminVelcroBorder.position.set(0, frontPlateH * 0.275, 0.034);
  frontCarrierPivot.add(adminVelcroBorder);

  const adminZipperPull = new THREE.Mesh(
    createBeveledBoxGeometry(0.012, 0.022, 0.008, 0.002, 0.001),
    mats.gasMaskRimMetal
  );
  adminZipperPull.position.set(isHeavy ? -0.084 : -0.072, frontPlateH * 0.33, 0.036);
  adminZipperPull.rotation.z = 0.22;
  frontCarrierPivot.add(adminZipperPull);

  // Chest-mounted steel carabiner & tactical marker tucked in right upper MOLLE loop
  const carabiner = new THREE.Mesh(
    new THREE.TorusGeometry(0.015, 0.0034, 6, 14),
    mats.gasMaskRimMetal
  );
  carabiner.position.set(isHeavy ? -0.132 : -0.112, frontPlateH * 0.20, 0.032);
  carabiner.rotation.y = 0.25;
  frontCarrierPivot.add(carabiner);

  const backPlate = new THREE.Mesh(
    createBeveledBoxGeometry(isHeavy ? 0.345 : 0.29, isHeavy ? 0.355 : 0.36, 0.054, 0.026, 0.012),
    mats.oliveCordura
  );
  backPlate.position.set(0, 0.07, backZ);
  carrierGroup.add(backPlate);

  // Side cummerbund panels with MOLLE webbing (slimmed laterally so arms pass freely)
  const cummerbundX = isHeavy ? 0.225 : 0.166;
  const cummerbundD = isHeavy ? 0.29 : 0.205;
  const cummerbundZ = isHeavy ? 0.020 : 0;
  for (const side of [-1, 1]) {
    const cummerbund = new THREE.Mesh(
      createBeveledBoxGeometry(0.028, 0.170, cummerbundD, 0.008, 0.004),
      mats.oliveCordura
    );
    cummerbund.position.set(side * cummerbundX, isHeavy ? -0.005 : -0.02, cummerbundZ);
    carrierGroup.add(cummerbund);

    for (let row = 0; row < 3; row++) {
      const sideMolle = new THREE.Mesh(
        new THREE.BoxGeometry(0.007, 0.016, cummerbundD * 0.84),
        mats.strapWebbing
      );
      sideMolle.position.set(side * (cummerbundX + 0.014), (isHeavy ? -0.050 : -0.065) + row * 0.042, cummerbundZ);
      carrierGroup.add(sideMolle);
    }

    // Padded shoulder straps + release buckles + D-rings + cable keeper loop
    const strap = new THREE.Mesh(
      createBeveledBoxGeometry(isHeavy ? 0.076 : 0.068, 0.042, isHeavy ? 0.26 : 0.20, 0.01, 0.005),
      mats.oliveCordura
    );
    strap.position.set(side * (isHeavy ? 0.145 : 0.118), 0.240, isHeavy ? 0.012 : 0);
    strap.rotation.z = side * -0.16;
    carrierGroup.add(strap);

    const cableKeeper = new THREE.Mesh(
      createBeveledBoxGeometry(isHeavy ? 0.080 : 0.072, 0.016, 0.026, 0.004, 0.002),
      mats.strapWebbing
    );
    cableKeeper.position.set(side * (isHeavy ? 0.145 : 0.118), 0.256, isHeavy ? 0.052 : 0.035);
    cableKeeper.rotation.z = side * -0.16;
    carrierGroup.add(cableKeeper);

    const buckle = new THREE.Mesh(
      createBeveledBoxGeometry(0.048, 0.028, 0.034, 0.004, 0.002),
      mats.weaponPolymer
    );
    buckle.position.set(side * (isHeavy ? 0.136 : 0.112), 0.198, isHeavy ? 0.172 : 0.128);
    carrierGroup.add(buckle);

    const dRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.012, 0.0032, 6, 12),
      mats.gasMaskRimMetal
    );
    dRing.position.set(side * (isHeavy ? 0.136 : 0.112), 0.172, isHeavy ? 0.188 : 0.145);
    carrierGroup.add(dRing);
  }

  // Horizontal PALS/MOLLE webbing strips + vertical bar-tack slots
  for (let row = 0; row < 5; row++) {
    const y = (isHeavy ? -0.030 : -0.040) + row * 0.038;
    const frontMolle = new THREE.Mesh(
      new THREE.BoxGeometry(carrierW * 0.85, 0.016, 0.012),
      mats.strapWebbing
    );
    frontMolle.position.set(0, y, 0.028);
    frontCarrierPivot.add(frontMolle);

    const backMolle = new THREE.Mesh(
      new THREE.BoxGeometry(carrierW * 0.85, 0.016, 0.012),
      mats.strapWebbing
    );
    backMolle.position.set(0, 0.02 + row * 0.038, backZ - 0.028);
    carrierGroup.add(backMolle);

    for (let col = -2; col <= 2; col++) {
      const tack = new THREE.Mesh(
        new THREE.BoxGeometry(0.004, 0.020, 0.014),
        mats.oliveCordura
      );
      tack.position.set(col * (isHeavy ? 0.052 : 0.044), y, 0.028);
      frontCarrierPivot.add(tack);
    }
  }
  tagPart(carrierGroup, 'plate_carrier');
  rig.chest.add(carrierGroup);
  registerExplodable('plate_carrier', carrierGroup);

  // --- FRONT QUAD MAGAZINE POUCHES (WITH STANAG MAG TOPS & PULL TABS, EXPLODABLE) ---
  const pouchesGroup = new THREE.Group();
  const frontPouchSpecs = isHeavy
    ? [
        { x: -0.138, w: 0.076, h: 0.125, d: 0.056, z: 0.214, ry: -0.18 },
        { x: -0.048, w: 0.072, h: 0.125, d: 0.056, z: 0.224, ry: -0.05 },
        { x: 0.048, w: 0.072, h: 0.125, d: 0.056, z: 0.224, ry: 0.05 },
        { x: 0.138, w: 0.076, h: 0.125, d: 0.056, z: 0.214, ry: 0.18 },
      ]
    : [
        { x: -0.122, w: 0.072, h: 0.135, d: 0.056, z: 0.155, ry: -0.18 },
        { x: -0.042, w: 0.068, h: 0.135, d: 0.056, z: 0.165, ry: -0.05 },
        { x: 0.042, w: 0.068, h: 0.135, d: 0.056, z: 0.165, ry: 0.05 },
        { x: 0.122, w: 0.072, h: 0.135, d: 0.056, z: 0.155, ry: 0.18 },
      ];
  for (const p of frontPouchSpecs) {
    const pouchUnit = new THREE.Group();
    pouchUnit.position.set(p.x, isHeavy ? -0.025 : -0.065, p.z);
    pouchUnit.rotation.set(frontTilt, p.ry, 0);

    const body = new THREE.Mesh(
      createBeveledBoxGeometry(p.w, p.h, p.d, 0.008, 0.004),
      mats.olivePouch
    );
    pouchUnit.add(body);

    const lid = new THREE.Mesh(
      createBeveledBoxGeometry(p.w * 1.05, 0.050, p.d * 1.07, 0.007, 0.004),
      mats.oliveCordura
    );
    lid.position.set(0, 0.046, 0.004);
    pouchUnit.add(lid);

    // Magazine floorplate pull-loop peeking subtly at pouch rim
    const magTop = new THREE.Mesh(
      createBeveledBoxGeometry(p.w * 0.62, 0.016, p.d * 0.65, 0.003, 0.0015),
      mats.gunmetal
    );
    magTop.position.set(0, 0.068, -0.002);
    pouchUnit.add(magTop);

    const retentionBand = new THREE.Mesh(
      new THREE.BoxGeometry(p.w * 1.06, 0.014, p.d * 1.04),
      mats.strapWebbing
    );
    retentionBand.position.set(0, -0.018, 0.001);
    pouchUnit.add(retentionBand);

    const lowerStitchTrim = new THREE.Mesh(
      new THREE.BoxGeometry(p.w * 1.02, 0.008, p.d * 1.02),
      mats.strapWebbing
    );
    lowerStitchTrim.position.set(0, -0.064, 0.0);
    pouchUnit.add(lowerStitchTrim);

    const pullTab = new THREE.Mesh(
      createBeveledBoxGeometry(0.018, 0.024, 0.008, 0.003, 0.0015),
      mats.strapWebbing
    );
    pullTab.position.set(0, 0.018, p.d * 0.56);
    pouchUnit.add(pullTab);

    pouchesGroup.add(pouchUnit);
  }
  tagPart(pouchesGroup, 'chest_pouches');
  rig.chest.add(pouchesGroup);
  registerExplodable('chest_pouches', pouchesGroup);

  // --- REAR RIG: FLASHBANG POUCHES, HYDRATION & DRAG HANDLE ---
  const rearRigGroup = new THREE.Group();
  const rearOffsetZ = isHeavy ? -0.022 : 0;
  const dragHandle = new THREE.Mesh(
    new THREE.TorusGeometry(0.042, 0.008, 6, 14, Math.PI),
    mats.strapWebbing
  );
  dragHandle.position.set(0, 0.21, -0.132 + rearOffsetZ);
  dragHandle.rotation.x = 0.25;
  rearRigGroup.add(dragHandle);

  for (const side of [-1, 1]) {
    const flashPouch = new THREE.Mesh(
      createBeveledBoxGeometry(0.054, 0.115, 0.045, 0.008, 0.004),
      mats.olivePouch
    );
    flashPouch.position.set(side * (isHeavy ? 0.055 : 0.042), 0.11, -0.156 + rearOffsetZ);
    rearRigGroup.add(flashPouch);
  }

  const backUtility = new THREE.Mesh(
    createBeveledBoxGeometry(isHeavy ? 0.165 : 0.145, 0.135, 0.068, 0.01, 0.005),
    mats.olivePouch
  );
  backUtility.position.set(isHeavy ? -0.055 : -0.045, -0.045, -0.164 + rearOffsetZ);
  rearRigGroup.add(backUtility);

  const backCanteenPouch = new THREE.Mesh(
    createBeveledBoxGeometry(isHeavy ? 0.105 : 0.088, 0.125, 0.062, 0.01, 0.005),
    mats.oliveCordura
  );
  backCanteenPouch.position.set(isHeavy ? 0.098 : 0.085, -0.045, -0.158 + rearOffsetZ);
  rearRigGroup.add(backCanteenPouch);

  tagPart(rearRigGroup, 'rear_rig');
  rig.chest.add(rearRigGroup);
  registerExplodable('rear_rig', rearRigGroup);

  // --- TACTICAL COMMS RADIO, PTT, HELICAL CABLE & WHIP ANTENNA ---
  const commsGroup = new THREE.Group();
  const commsX = isHeavy ? 0.144 : 0.118;
  const radioBody = new THREE.Mesh(
    createBeveledBoxGeometry(0.058, 0.128, 0.036, 0.006, 0.003),
    mats.weaponPolymer
  );
  radioBody.position.set(commsX, 0.08, -0.142 + rearOffsetZ);
  commsGroup.add(radioBody);

  // Radio LCD bezel & rotary channel knob
  const radioScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.038, 0.028, 0.006),
    mats.gasMaskRimMetal
  );
  radioScreen.position.set(commsX, 0.106, -0.160 + rearOffsetZ);
  commsGroup.add(radioScreen);

  const radioKnob = new THREE.Mesh(
    new THREE.CylinderGeometry(0.007, 0.007, 0.016, 10),
    mats.gasMaskRimMetal
  );
  radioKnob.position.set(commsX - 0.016, 0.150, -0.142 + rearOffsetZ);
  commsGroup.add(radioKnob);

  // Whip antenna rising above left shoulder
  const antenna = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0035, 0.0065, 0.25, 10),
    mats.weaponPolymer
  );
  antenna.position.set(commsX + 0.014, 0.265, -0.142 + rearOffsetZ);
  antenna.rotation.z = -0.08;
  commsGroup.add(antenna);

  // Chest PTT unit with outer housing & round push-button disc
  const pttX = isHeavy ? 0.118 : 0.095;
  const pttZ = isHeavy ? 0.196 : 0.148;
  const pttHousing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.023, 0.024, 0.015, 16),
    mats.weaponPolymer
  );
  pttHousing.rotation.x = Math.PI / 2;
  pttHousing.position.set(pttX, 0.145, pttZ);
  commsGroup.add(pttHousing);

  const pttButton = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.006, 14),
    mats.gasMaskRimMetal
  );
  pttButton.rotation.x = Math.PI / 2;
  pttButton.position.set(pttX, 0.145, pttZ + 0.008);
  commsGroup.add(pttButton);

  // Helical coiled cable arching over left shoulder
  const coilPoints: THREE.Vector3[] = [];
  const baseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(pttX, 0.158, pttZ),
    new THREE.Vector3(commsX + 0.010, 0.236, isHeavy ? 0.115 : 0.09),
    new THREE.Vector3(commsX + 0.016, 0.268, isHeavy ? 0.005 : -0.01),
    new THREE.Vector3(commsX + 0.008, 0.20, -0.12 + rearOffsetZ),
    new THREE.Vector3(commsX, 0.135, -0.14 + rearOffsetZ),
  ]);
  const coilSteps = 60;
  for (let i = 0; i <= coilSteps; i++) {
    const t = i / coilSteps;
    const pt = baseCurve.getPoint(t);
    const angle = t * Math.PI * 2 * 11;
    const amp = Math.sin(t * Math.PI) * 0.0065;
    pt.x += Math.cos(angle) * amp;
    pt.y += Math.sin(angle) * amp;
    coilPoints.push(pt);
  }
  const cable = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPoints), 64, 0.0038, 6, false),
    mats.weaponPolymer
  );
  commsGroup.add(cable);

  tagPart(commsGroup, 'comms_radio');
  rig.chest.add(commsGroup);
  registerExplodable('comms_radio', commsGroup);

  // --- NECK & HEAD WITH BALACLAVA, 6-POINT HARNESS & FULL-FACE S10 GAS MASK ---
  const neckMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(
      isHeavy ? 0.072 : 0.054,
      isHeavy ? 0.086 : 0.062,
      isHeavy ? 0.130 : 0.12,
      18
    ),
    mats.sasBalaclava
  );
  neckMesh.position.y = 0.05;
  neckMesh.castShadow = true;
  rig.neck.add(neckMesh);

  // Realistic human-proportioned cranium / balaclava hood (broader neck/jaw for heavy build)
  const sasSkullRings = isHeavy
    ? [
        { y: -0.055, rx: 0.078, rz: 0.086, offsetZ: 0.009 },
        { y: -0.005, rx: 0.094, rz: 0.104, offsetZ: 0.006 },
        { y: 0.060, rx: 0.096, rz: 0.110, offsetZ: -0.001 },
        { y: 0.115, rx: 0.093, rz: 0.108, offsetZ: -0.006 },
        { y: 0.152, rx: 0.078, rz: 0.090, offsetZ: -0.009 },
        { y: 0.174, rx: 0.046, rz: 0.054, offsetZ: -0.010 },
        { y: 0.184, rx: 0.012, rz: 0.014, offsetZ: -0.010 },
      ]
    : [
        { y: -0.055, rx: 0.062, rz: 0.070, offsetZ: 0.008 },
        { y: -0.005, rx: 0.080, rz: 0.092, offsetZ: 0.005 },
        { y: 0.060, rx: 0.089, rz: 0.104, offsetZ: -0.002 },
        { y: 0.115, rx: 0.089, rz: 0.105, offsetZ: -0.006 },
        { y: 0.152, rx: 0.075, rz: 0.088, offsetZ: -0.009 },
        { y: 0.174, rx: 0.044, rz: 0.052, offsetZ: -0.010 },
        { y: 0.184, rx: 0.012, rz: 0.014, offsetZ: -0.010 },
      ];

  const skull = new THREE.Mesh(
    createLoftedLimbGeometry(sasSkullRings, 28),
    mats.sasBalaclava
  );
  skull.castShadow = true;
  skull.receiveShadow = true;
  rig.head.add(skull);

  const skullPoint = (y: number, theta: number, clearance = 0.0045): THREE.Vector3 => {
    const s = sampleLoftEllipse(sasSkullRings, y);
    return new THREE.Vector3(
      s.offsetX + Math.sin(theta) * (s.rx + clearance),
      y,
      s.offsetZ + Math.cos(theta) * (s.rz + clearance)
    );
  };

  // --- 6-Point Elastomer Head Harness & Buckles (explodable) ---
  const harnessGroup = new THREE.Group();

  // Contoured rear occipital harness pad hugging the back of the hood
  const rearHarnessPad = new THREE.Mesh(
    createCurvedArmorPadGeometry({
      radius: isHeavy ? 0.108 : 0.105,
      halfArc: 0.30,
      height: 0.068,
      thickness: 0.009,
      waistPinch: 0.15,
      cornerRadius: 0.36,
      uvScale: 0.35,
    }),
    mats.gasMaskRubber
  );
  rearHarnessPad.rotation.y = Math.PI;
  rearHarnessPad.position.set(0, 0.084, -0.005);
  harnessGroup.add(rearHarnessPad);

  for (const side of [-1, 1]) {
    // 1. Top crown straps (forehead brow rim -> flush over parietal crown & occiput -> rear harness pad)
    const crownCurve = new THREE.CatmullRomCurve3([
      skullPoint(0.145, side * 0.36, 0.0032),
      new THREE.Vector3(side * 0.024, isHeavy ? 0.167 : 0.165, 0.052),
      new THREE.Vector3(side * 0.022, 0.1825, -0.010),
      new THREE.Vector3(side * 0.022, isHeavy ? 0.164 : 0.162, -0.074),
      new THREE.Vector3(side * 0.021, 0.146, isHeavy ? -0.100 : -0.098),
      new THREE.Vector3(side * 0.020, 0.126, isHeavy ? -0.109 : -0.107),
      skullPoint(0.102, side * 2.94, 0.0045),
    ]);
    harnessGroup.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(crownCurve, 26, 0.0056, 6, false),
        mats.weaponPolymer
      )
    );

    const browLug = new THREE.Mesh(
      createBeveledBoxGeometry(0.014, 0.013, 0.010, 0.0025, 0.001),
      mats.gasMaskRubber
    );
    browLug.position.copy(skullPoint(0.144, side * 0.36, 0.0042));
    browLug.rotation.set(-0.46, side * 0.34, 0);
    harnessGroup.add(browLug);

    // 2. Temple straps (mask temple lug -> rear harness pad)
    const templeCurve = new THREE.CatmullRomCurve3([
      skullPoint(0.105, side * 1.50, 0.0040),
      skullPoint(0.100, side * 2.00, 0.0035),
      skullPoint(0.094, side * 2.50, 0.0035),
      skullPoint(0.088, side * 2.94, 0.0035),
    ]);
    harnessGroup.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(templeCurve, 18, 0.0060, 6, false),
        mats.weaponPolymer
      )
    );

    // 3. Lower jaw/cheek straps (mask jawline lug -> rear harness pad)
    const cheekCurve = new THREE.CatmullRomCurve3([
      skullPoint(0.018, side * 1.38, 0.0040),
      skullPoint(0.036, side * 1.94, 0.0035),
      skullPoint(0.056, side * 2.48, 0.0035),
      skullPoint(0.072, side * 2.94, 0.0035),
    ]);
    harnessGroup.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(cheekCurve, 18, 0.0060, 6, false),
        mats.weaponPolymer
      )
    );

    // Matte polymer strap buckles seated cleanly at mask perimeter lugs
    const templeBuckle = new THREE.Mesh(
      createBeveledBoxGeometry(0.007, 0.018, 0.016, 0.002, 0.001),
      mats.weaponPolymer
    );
    templeBuckle.position.copy(skullPoint(0.104, side * 1.54, 0.0050));
    templeBuckle.rotation.y = side * 0.05;
    harnessGroup.add(templeBuckle);

    const cheekBuckle = new THREE.Mesh(
      createBeveledBoxGeometry(0.007, 0.016, 0.015, 0.002, 0.001),
      mats.weaponPolymer
    );
    cheekBuckle.position.copy(skullPoint(0.022, side * 1.44, 0.0050));
    cheekBuckle.rotation.y = side * 0.10;
    harnessGroup.add(cheekBuckle);
  }

  // Low-profile tactical comms ear-transducer under left temple strap (+X)
  const earCommsPad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.022, 0.012, 16),
    mats.weaponPolymer
  );
  earCommsPad.rotation.z = Math.PI / 2;
  earCommsPad.position.set(isHeavy ? 0.098 : 0.091, 0.058, -0.012);
  harnessGroup.add(earCommsPad);

  tagPart(harnessGroup, 'mask_harness');
  rig.head.add(harnessGroup);
  registerExplodable('mask_harness', harnessGroup);

  // --- S10 / FM12 FULL-FACE TACTICAL GAS MASK (EXPLODABLE) ---
  const gasMaskGroup = new THREE.Group();

  // Anatomical full-face vulcanized rubber shell covering chin to upper forehead & wrapping temples
  const faceShell = new THREE.Mesh(
    createFullFaceMaskShellGeometry(sasSkullRings),
    mats.gasMaskRubber
  );
  gasMaskGroup.add(faceShell);

  const maskForwardZ = isHeavy ? 0.008 : 0;

  // Contoured vulcanized rubber nose bridge fairing
  const noseBridge = new THREE.Mesh(
    new THREE.SphereGeometry(0.020, 16, 12),
    mats.gasMaskRubber
  );
  noseBridge.scale.set(0.74, 1.35, 0.92);
  noseBridge.position.set(0, 0.052, 0.109 + maskForwardZ);
  noseBridge.rotation.x = -0.22;
  gasMaskGroup.add(noseBridge);

  // Dual beveled optical eye housings + tinted lenses + clamp screws + subtle inner eye silhouettes
  for (const side of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * (isHeavy ? 0.041 : 0.038), 0.076, 0.104 + maskForwardZ);
    eyeGroup.rotation.y = side * 0.24;
    eyeGroup.rotation.x = -0.05;

    const outerBezel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.034, 0.024, 24),
      mats.gasMaskRubber
    );
    outerBezel.rotation.x = Math.PI / 2;
    eyeGroup.add(outerBezel);

    const metalRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.029, 0.0042, 10, 26),
      mats.gasMaskRimMetal
    );
    metalRim.position.z = 0.012;
    eyeGroup.add(metalRim);

    // 4 Bezel perimeter hex bolts
    for (let b = 0; b < 4; b++) {
      const ang = (b * Math.PI) / 2 + Math.PI / 4;
      const screw = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0022, 0.0022, 0.006, 6),
        mats.gasMaskRimMetal
      );
      screw.rotation.x = Math.PI / 2;
      screw.position.set(Math.cos(ang) * 0.031, Math.sin(ang) * 0.031, 0.013);
      eyeGroup.add(screw);
    }

    // Subtle inner eyeball sitting behind smoked lens
    const innerEye = new THREE.Mesh(
      new THREE.SphereGeometry(0.013, 12, 10),
      mats.eyeIris
    );
    innerEye.rotation.y = -Math.PI / 2;
    innerEye.position.set(0, 0, -0.010);
    eyeGroup.add(innerEye);

    const lens = new THREE.Mesh(
      new THREE.SphereGeometry(0.027, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.42),
      mats.gasMaskLens
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.z = 0.003;
    eyeGroup.add(lens);

    // Temple clamp bracket
    const clamp = new THREE.Mesh(
      createBeveledBoxGeometry(0.014, 0.016, 0.016, 0.003, 0.0015),
      mats.gasMaskRimMetal
    );
    clamp.position.set(side * 0.033, 0, 0);
    eyeGroup.add(clamp);

    gasMaskGroup.add(eyeGroup);
  }

  // Central exhale / speech diaphragm assembly
  const snoutGroup = new THREE.Group();
  snoutGroup.position.set(0, 0.005, 0.122 + maskForwardZ);
  snoutGroup.rotation.x = 0.14;

  const snoutBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.036, 0.038, 22),
    mats.gasMaskRubber
  );
  snoutBody.rotation.x = Math.PI / 2;
  snoutGroup.add(snoutBody);

  const snoutRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.028, 0.0045, 8, 22),
    mats.gasMaskRimMetal
  );
  snoutRing.position.z = 0.019;
  snoutGroup.add(snoutRing);

  const exhalePlate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.006, 20),
    mats.weaponPolymer
  );
  exhalePlate.rotation.x = Math.PI / 2;
  exhalePlate.position.z = 0.018;
  snoutGroup.add(exhalePlate);

  // Radial vent grille spokes & inner baffle ring
  for (let i = 0; i < 6; i++) {
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(0.044, 0.003, 0.006),
      mats.gasMaskRimMetal
    );
    spoke.position.z = 0.021;
    spoke.rotation.z = (i * Math.PI) / 6;
    snoutGroup.add(spoke);
  }
  const innerBaffle = new THREE.Mesh(
    new THREE.TorusGeometry(0.015, 0.0022, 6, 16),
    mats.gasMaskRimMetal
  );
  innerBaffle.position.z = 0.021;
  snoutGroup.add(innerBaffle);

  const centerHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.007, 0.007, 0.008, 12),
    mats.gasMaskRimMetal
  );
  centerHub.rotation.x = Math.PI / 2;
  centerHub.position.z = 0.022;
  snoutGroup.add(centerHub);
  gasMaskGroup.add(snoutGroup);

  // Left-cheek (+X) cylindrical filter canister with knurled ribs, intake grille & scratched BLUE collar
  const filterGroup = new THREE.Group();
  filterGroup.position.set(isHeavy ? 0.074 : 0.068, -0.006, 0.095 + maskForwardZ);
  filterGroup.rotation.set(0.28, 0.72, -0.18);

  const filterNeck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.024, 0.026, 18),
    mats.gasMaskRubber
  );
  filterNeck.rotation.x = Math.PI / 2;
  filterGroup.add(filterNeck);

  const canister = new THREE.Mesh(
    new THREE.CylinderGeometry(0.041, 0.041, 0.052, 24),
    mats.weaponPolymer
  );
  canister.rotation.x = Math.PI / 2;
  canister.position.z = 0.036;
  filterGroup.add(canister);

  // Knurled canister reinforcement rings
  for (const kz of [0.020, 0.032]) {
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(0.0415, 0.0022, 6, 24),
      mats.gasMaskRimMetal
    );
    rib.position.z = kz;
    filterGroup.add(rib);
  }

  // Signature anodized blue filter collar band (scratched metal texture)
  const blueBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0422, 0.0422, 0.013, 24),
    mats.filterBlueRing
  );
  blueBand.rotation.x = Math.PI / 2;
  blueBand.position.z = 0.048;
  filterGroup.add(blueBand);

  const filterCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.041, 0.008, 22),
    mats.gasMaskRimMetal
  );
  filterCap.rotation.x = Math.PI / 2;
  filterCap.position.z = 0.064;
  filterGroup.add(filterCap);

  const intakeGrille = new THREE.Mesh(
    new THREE.TorusGeometry(0.022, 0.0024, 6, 18),
    mats.weaponPolymer
  );
  intakeGrille.position.z = 0.068;
  filterGroup.add(intakeGrille);
  gasMaskGroup.add(filterGroup);

  // Right-cheek (-X) secondary voice emitter / blanking cap
  const sideValve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.024, 0.022, 16),
    mats.gasMaskRubber
  );
  sideValve.rotation.z = Math.PI / 2;
  sideValve.rotation.y = -0.45;
  sideValve.position.set(isHeavy ? -0.068 : -0.062, -0.004, 0.092 + maskForwardZ);
  gasMaskGroup.add(sideValve);

  const sideValveCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.017, 0.017, 0.008, 16),
    mats.gasMaskRimMetal
  );
  sideValveCap.rotation.z = Math.PI / 2;
  sideValveCap.rotation.y = -0.45;
  sideValveCap.position.set(isHeavy ? -0.076 : -0.070, -0.004, 0.096 + maskForwardZ);
  gasMaskGroup.add(sideValveCap);

  tagPart(gasMaskGroup, 'gas_mask');
  rig.head.add(gasMaskGroup);
  registerExplodable('gas_mask', gasMaskGroup);

  // --- ARMS: NAVY SLEEVES, UNION JACK PATCHES, TACTICAL GLOVES ---
  const buildArm = (side: 'left' | 'right') => {
    const sign = side === 'left' ? 1 : -1;
    const shoulder = side === 'left' ? rig.leftShoulder : rig.rightShoulder;
    const elbow = side === 'left' ? rig.leftElbow : rig.rightElbow;
    const wrist = side === 'left' ? rig.leftWrist : rig.rightWrist;

    // Rounded deltoid shoulder sphere + upper sleeve
    const deltoidCap = new THREE.Mesh(
      new THREE.SphereGeometry(isHeavy ? 0.074 : 0.062, 18, 14),
      mats.navyJacket
    );
    deltoidCap.scale.set(0.98, 1.0, 1.0);
    deltoidCap.castShadow = true;
    shoulder.add(deltoidCap);

    const upperArm = new THREE.Mesh(
      createLoftedLimbGeometry(
        isHeavy
          ? [
              { y: -0.285, rx: 0.072, rz: 0.074, foldAmp: 0.022, foldFreq: 6, foldPhase: 0.4 * sign },
              { y: -0.215, rx: 0.078, rz: 0.080, foldAmp: 0.018, foldFreq: 5, foldPhase: 1.3 },
              { y: -0.145, rx: 0.082, rz: 0.084, foldAmp: 0.015, foldFreq: 4, foldPhase: 0.7 },
              { y: -0.05, rx: 0.083, rz: 0.085, foldAmp: 0.012, foldFreq: 5, foldPhase: 2.0 },
              { y: 0.005, rx: 0.073, rz: 0.075 },
            ]
          : [
              { y: -0.285, rx: 0.056, rz: 0.058, foldAmp: 0.032, foldFreq: 6, foldPhase: 0.4 * sign },
              { y: -0.215, rx: 0.061, rz: 0.063, foldAmp: 0.022, foldFreq: 5, foldPhase: 1.3 },
              { y: -0.145, rx: 0.065, rz: 0.067, foldAmp: 0.018, foldFreq: 4, foldPhase: 0.7 },
              { y: -0.05, rx: 0.069, rz: 0.071, foldAmp: 0.014, foldFreq: 5, foldPhase: 2.0 },
              { y: 0.005, rx: 0.064, rz: 0.066 },
            ],
        24
      ),
      mats.navyJacket
    );
    upperArm.castShadow = true;
    upperArm.receiveShadow = true;
    shoulder.add(upperArm);

    // Union Jack velcro shoulder patch
    const patchGroup = new THREE.Group();
    const velcroBase = new THREE.Mesh(
      createBeveledBoxGeometry(0.014, 0.076, 0.092, 0.004, 0.002),
      mats.strapWebbing
    );
    velcroBase.position.set(sign * (isHeavy ? 0.086 : 0.066), -0.095, 0);
    patchGroup.add(velcroBase);

    const flagTile = new THREE.Mesh(
      new THREE.BoxGeometry(0.006, 0.052, 0.078),
      mats.unionJackPatch
    );
    flagTile.position.set(sign * (isHeavy ? 0.092 : 0.072), -0.095, 0);
    patchGroup.add(flagTile);
    tagPart(patchGroup, 'shoulder_patches');
    shoulder.add(patchGroup);
    registerExplodable('shoulder_patches', patchGroup);

    // Rounded elbow joint + forearm sleeve with realistic cloth bunching & ribbed cuff
    const elbowCap = new THREE.Mesh(
      new THREE.SphereGeometry(isHeavy ? 0.072 : 0.056, 18, 14),
      mats.navyJacket
    );
    elbowCap.scale.set(0.98, 1.02, 0.98);
    elbowCap.castShadow = true;
    elbow.add(elbowCap);

    // Reinforced elbow pad patch
    const elbowPatch = new THREE.Mesh(
      createBeveledBoxGeometry(isHeavy ? 0.058 : 0.048, 0.078, 0.024, 0.012, 0.004),
      mats.strapWebbing
    );
    elbowPatch.position.set(0, -0.012, isHeavy ? -0.062 : -0.046);
    elbow.add(elbowPatch);

    const forearm = new THREE.Mesh(
      createLoftedLimbGeometry(
        isHeavy
          ? [
              { y: -0.25, rx: 0.051, rz: 0.053, foldAmp: 0.022, foldFreq: 6, foldPhase: 0.3 },
              { y: -0.215, rx: 0.062, rz: 0.064, foldAmp: 0.036, foldFreq: 7, foldPhase: 1.5 },
              { y: -0.155, rx: 0.069, rz: 0.071, foldAmp: 0.025, foldFreq: 5, foldPhase: 2.3 },
              { y: -0.075, rx: 0.076, rz: 0.078, foldAmp: 0.016, foldFreq: 4, foldPhase: 0.9 },
              { y: 0.0, rx: 0.072, rz: 0.073 },
            ]
          : [
              { y: -0.25, rx: 0.042, rz: 0.044, foldAmp: 0.024, foldFreq: 6, foldPhase: 0.3 },
              { y: -0.215, rx: 0.050, rz: 0.052, foldAmp: 0.042, foldFreq: 7, foldPhase: 1.5 },
              { y: -0.155, rx: 0.054, rz: 0.056, foldAmp: 0.028, foldFreq: 5, foldPhase: 2.3 },
              { y: -0.075, rx: 0.060, rz: 0.062, foldAmp: 0.016, foldFreq: 4, foldPhase: 0.9 },
              { y: 0.0, rx: 0.055, rz: 0.056 },
            ],
        26
      ),
      mats.navyJacket
    );
    forearm.castShadow = true;
    forearm.receiveShadow = true;
    elbow.add(forearm);

    const sleeveCuff = new THREE.Mesh(
      new THREE.CylinderGeometry(isHeavy ? 0.053 : 0.045, isHeavy ? 0.050 : 0.042, 0.036, 18),
      mats.navyJacket
    );
    sleeveCuff.position.y = -0.242;
    elbow.add(sleeveCuff);

    const cuffVelcroTab = new THREE.Mesh(
      createBeveledBoxGeometry(0.012, 0.016, 0.038, 0.003, 0.0015),
      mats.strapWebbing
    );
    cuffVelcroTab.position.set(sign * (isHeavy ? 0.048 : 0.040), -0.242, 0.012);
    elbow.add(cuffVelcroTab);

    // Articulated black leather tactical glove
    const hand = buildArticulatedHand({
      side,
      palmMat: mats.gloveLeather,
      fingerMat: mats.gloveLeather,
      armorMat: mats.weaponPolymer,
      fingerless: false,
      heavy: isHeavy,
    });
    hand.castShadow = true;
    wrist.add(hand);
  };

  buildArm('left');
  buildArm('right');

  // --- LEGS: BAGGY CARGO TROUSERS, DROP-LEG HOLSTER, RIVETED KNEE PADS, BOOTS ---
  const buildLeg = (side: 'left' | 'right') => {
    const sign = side === 'left' ? 1 : -1;
    const hip = side === 'left' ? rig.leftHip : rig.rightHip;
    const knee = side === 'left' ? rig.leftKnee : rig.rightKnee;
    const ankle = side === 'left' ? rig.leftAnkle : rig.rightAnkle;

    // Rounded hip joint & thigh trouser
    const hipCap = new THREE.Mesh(
      new THREE.SphereGeometry(isHeavy ? 0.120 : 0.095, 18, 14),
      mats.navyTrousers
    );
    hipCap.scale.set(0.96, 0.82, 0.96);
    hip.add(hipCap);

    const thigh = new THREE.Mesh(
      createLoftedLimbGeometry(
        isHeavy
          ? [
              { y: -0.435, rx: 0.104, rz: 0.108, offsetZ: 0.002, foldAmp: 0.022, foldFreq: 5, foldPhase: 0.6 * sign },
              { y: -0.34, rx: 0.116, rz: 0.120, offsetZ: 0.003, foldAmp: 0.022, foldFreq: 5, foldPhase: 1.6 },
              { y: -0.25, rx: 0.124, rz: 0.128, offsetZ: 0.005, foldAmp: 0.018, foldFreq: 5, foldPhase: 2.3 },
              { y: -0.15, rx: 0.132, rz: 0.135, offsetZ: 0.004, foldAmp: 0.015, foldFreq: 4, foldPhase: 0.9 },
              { y: -0.07, rx: 0.138, rz: 0.140, offsetZ: 0.004, foldAmp: 0.012, foldFreq: 4, foldPhase: 1.9 },
              { y: 0.0, rx: 0.132, rz: 0.134 },
            ]
          : [
              { y: -0.435, rx: 0.083, rz: 0.087, offsetZ: 0.001, foldAmp: 0.022, foldFreq: 5, foldPhase: 0.6 * sign },
              { y: -0.34, rx: 0.092, rz: 0.096, offsetZ: 0.002, foldAmp: 0.024, foldFreq: 5, foldPhase: 1.6 },
              { y: -0.25, rx: 0.098, rz: 0.102, offsetZ: 0.004, foldAmp: 0.018, foldFreq: 5, foldPhase: 2.3 },
              { y: -0.15, rx: 0.105, rz: 0.108, offsetZ: 0.003, foldAmp: 0.015, foldFreq: 4, foldPhase: 0.9 },
              { y: -0.07, rx: 0.111, rz: 0.113, offsetZ: 0.003, foldAmp: 0.012, foldFreq: 4, foldPhase: 1.9 },
              { y: 0.0, rx: 0.105, rz: 0.107 },
            ],
        28
      ),
      mats.navyTrousers
    );
    thigh.castShadow = true;
    thigh.receiveShadow = true;
    hip.add(thigh);

    if (side === 'right') {
      // Right-thigh Safariland-style Drop-Leg Kydex Holster & tactical sidearm (explodable)
      const holsterGroup = buildDropLegHolster(mats, isHeavy);
      hip.add(holsterGroup);
      registerExplodable('drop_holster', holsterGroup);
    } else {
      // Multi-part pleated bellowed cargo pocket on left thigh only (matches reference)
      const cargoPocket = buildCargoPocket({
        side,
        pocketMat: mats.navyTrousers,
        flapMat: mats.navyJacket,
        hardwareMat: mats.gasMaskRimMetal,
      });
      cargoPocket.position.set(sign * (isHeavy ? 0.128 : 0.103), -0.255, -0.004);
      hip.add(cargoPocket);

      // Left-thigh contoured webbing drop strap + quick-release buckle above cargo flap
      const leftStrap = new THREE.Mesh(
        new THREE.TorusGeometry(isHeavy ? 0.132 : 0.105, 0.006, 8, 28),
        mats.strapWebbing
      );
      leftStrap.rotation.x = Math.PI / 2;
      leftStrap.scale.set(1.0, 1.03, 1.85);
      leftStrap.position.set(0, -0.158, 0.004);
      hip.add(leftStrap);

      const leftBuckle = new THREE.Mesh(
        createBeveledBoxGeometry(0.024, 0.022, 0.011, 0.003, 0.0015),
        mats.weaponPolymer
      );
      leftBuckle.position.set(isHeavy ? 0.094 : 0.075, -0.158, isHeavy ? 0.098 : 0.078);
      leftBuckle.rotation.y = 0.68;
      hip.add(leftBuckle);
    }

    // Rounded knee joint & shin trouser with seamless joint overlap
    const kneeCap = new THREE.Mesh(
      new THREE.SphereGeometry(isHeavy ? 0.102 : 0.081, 20, 14),
      mats.navyTrousers
    );
    kneeCap.scale.set(0.99, 1.05, 0.99);
    knee.add(kneeCap);

    const shin = new THREE.Mesh(
      createLoftedLimbGeometry(
        isHeavy
          ? [
              { y: -0.315, rx: 0.074, rz: 0.080, offsetZ: -0.004, foldAmp: 0.008, foldFreq: 7, foldPhase: 0.5 },
              { y: -0.24, rx: 0.092, rz: 0.098, offsetZ: -0.004, foldAmp: 0.016, foldFreq: 6, foldPhase: 1.5 },
              { y: -0.16, rx: 0.101, rz: 0.106, offsetZ: -0.002, foldAmp: 0.018, foldFreq: 5, foldPhase: 2.2 },
              { y: -0.07, rx: 0.105, rz: 0.109, offsetZ: 0.001, foldAmp: 0.018, foldFreq: 6, foldPhase: 0.9 },
              { y: 0.005, rx: 0.104, rz: 0.108, offsetZ: 0.001 },
            ]
          : [
              { y: -0.315, rx: 0.062, rz: 0.068, offsetZ: -0.004, foldAmp: 0.008, foldFreq: 7, foldPhase: 0.5 },
              { y: -0.24, rx: 0.075, rz: 0.081, offsetZ: -0.004, foldAmp: 0.016, foldFreq: 6, foldPhase: 1.5 },
              { y: -0.16, rx: 0.082, rz: 0.087, offsetZ: -0.002, foldAmp: 0.018, foldFreq: 5, foldPhase: 2.2 },
              { y: -0.07, rx: 0.084, rz: 0.088, offsetZ: 0.001, foldAmp: 0.018, foldFreq: 6, foldPhase: 0.9 },
              { y: 0.005, rx: 0.083, rz: 0.087, offsetZ: 0.001 },
            ],
        28
      ),
      mats.navyTrousers
    );
    shin.castShadow = true;
    shin.receiveShadow = true;
    knee.add(shin);

    // Anatomically curved Alta-style 6-Rivet Tactical Knee Pad (explodable)
    const kneePadGroup = new THREE.Group();
    const padR = isHeavy ? 0.108 : 0.086;
    const capR = isHeavy ? 0.119 : 0.097;

    // Contoured Cordura foam cushion wrapping cleanly around the knee cylinder
    const padCushion = new THREE.Mesh(
      createCurvedArmorPadGeometry({
        radius: padR,
        halfArc: isHeavy ? 0.72 : 0.80,
        height: isHeavy ? 0.154 : 0.148,
        thickness: 0.014,
        domeHeight: 0.0,
        waistPinch: 0.11,
        cornerRadius: 0.36,
        uvScale: 0.36,
      }),
      mats.oliveCordura
    );
    padCushion.position.set(0, -0.008, 0.001);
    kneePadGroup.add(padCushion);

    // Vertical contoured hard polymer impact shell (taller than wide, flush flange)
    const polymerCap = new THREE.Mesh(
      createCurvedArmorPadGeometry({
        radius: capR,
        halfArc: isHeavy ? 0.54 : 0.60,
        height: isHeavy ? 0.126 : 0.122,
        thickness: 0.008,
        domeHeight: 0.016,
        waistPinch: 0.09,
        cornerRadius: 0.42,
        uvScale: 0.40,
      }),
      mats.kneePadShell
    );
    polymerCap.position.set(0, -0.008, 0.001);
    kneePadGroup.add(polymerCap);

    // 6 Brass Grommet Rivets aligned perpendicular to the curved outer flange
    const rivetRows = [
      { py: -0.039, rSurf: isHeavy ? 0.126 : 0.104 },
      { py: 0.0, rSurf: isHeavy ? 0.129 : 0.107 },
      { py: 0.039, rSurf: isHeavy ? 0.126 : 0.104 },
    ];
    for (const side of [-1, 1]) {
      for (const row of rivetRows) {
        const theta = side * (isHeavy ? 0.39 : 0.44);
        const rx = Math.sin(theta) * row.rSurf;
        const rz = Math.cos(theta) * row.rSurf + 0.001;

        const rivetGroup = new THREE.Group();
        rivetGroup.position.set(rx, row.py - 0.008, rz);
        rivetGroup.rotation.y = theta;

        const washer = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0056, 0.0062, 0.0025, 12),
          mats.strapWebbing
        );
        washer.rotation.x = Math.PI / 2;
        rivetGroup.add(washer);

        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0040, 0.0044, 0.0042, 12),
          mats.kneePadRivet
        );
        cap.rotation.x = Math.PI / 2;
        cap.position.z = 0.0015;
        rivetGroup.add(cap);

        kneePadGroup.add(rivetGroup);
      }
    }

    // Tight dual elastic rear knee straps with side webbing anchor tabs & tension buckles
    for (const yStrap of [0.034, -0.048]) {
      const kStrap = new THREE.Mesh(
        new THREE.TorusGeometry(isHeavy ? 0.107 : 0.085, 0.0068, 8, 28),
        mats.strapWebbing
      );
      kStrap.rotation.x = Math.PI / 2;
      kStrap.scale.set(1.0, 1.04, 1.0);
      kStrap.position.set(0, yStrap, 0.001);
      kneePadGroup.add(kStrap);

      for (const side of [-1, 1]) {
        const strapLoop = new THREE.Mesh(
          createBeveledBoxGeometry(0.012, 0.019, 0.022, 0.003, 0.0015),
          mats.strapWebbing
        );
        const loopAng = side * (isHeavy ? 0.76 : 0.84);
        const loopR = isHeavy ? 0.112 : 0.090;
        strapLoop.position.set(Math.sin(loopAng) * loopR, yStrap, Math.cos(loopAng) * loopR);
        strapLoop.rotation.y = loopAng;
        kneePadGroup.add(strapLoop);
      }

      const rearBuckle = new THREE.Mesh(
        createBeveledBoxGeometry(0.028, 0.018, 0.010, 0.003, 0.0015),
        mats.weaponPolymer
      );
      rearBuckle.position.set(0, yStrap, isHeavy ? -0.108 : -0.086);
      kneePadGroup.add(rearBuckle);
    }
    tagPart(kneePadGroup, 'knee_pads');
    knee.add(kneePadGroup);
    registerExplodable('knee_pads', kneePadGroup);

    // Laced Black Combat Boot (grounded at ankleY - 0.11 = 0.00)
    const boot = buildCombatBoot({
      upperMat: mats.blackBootLeather,
      soleMat: mats.bootRubberSole,
      laceMat: mats.strapWebbing,
      eyeletMat: mats.gasMaskRimMetal,
      trouserCuffMat: mats.navyTrousers,
      heavy: isHeavy,
    });
    tagPart(boot, 'boots');
    ankle.add(boot);
    registerExplodable('boots', boot);
  };

  buildLeg('left');
  buildLeg('right');

  // --- M4A1 CARBINE ---
  const m4 = buildM4A1Carbine(mats);
  rig.weaponAnchor.add(m4);
  registerExplodable('weapon_rifle', m4);

  // Calibrate shoulder pocket anchor 2.8cm proud of vest/shoulder-strap pocket
  rig.shoulderAnchor.position.set(
    isHeavy ? -0.188 : -0.154,
    isHeavy ? 0.148 : 0.146,
    isHeavy ? 0.154 : 0.132
  );

  // Capsule colliders matching actual torso, front vest + mag pouches, rear pack, and side belt pouches
  const colliders: GearCollider[] = [
    {
      id: 'chest_plate',
      parent: rig.chest,
      localA: new THREE.Vector3(isHeavy ? -0.118 : -0.098, 0.085, isHeavy ? 0.120 : 0.082),
      localB: new THREE.Vector3(isHeavy ? 0.118 : 0.098, 0.085, isHeavy ? 0.120 : 0.082),
      radius: isHeavy ? 0.084 : 0.072,
      kind: 'vest',
    },
    {
      id: 'front_pouches',
      parent: rig.chest,
      localA: new THREE.Vector3(isHeavy ? -0.118 : -0.098, -0.045, isHeavy ? 0.168 : 0.120),
      localB: new THREE.Vector3(isHeavy ? 0.118 : 0.098, -0.045, isHeavy ? 0.168 : 0.120),
      radius: isHeavy ? 0.074 : 0.064,
      kind: 'pouch',
    },
    {
      id: 'belly_torso',
      parent: rig.spine,
      localA: new THREE.Vector3(0, 0.02, isHeavy ? 0.035 : 0.0),
      localB: new THREE.Vector3(0, 0.15, isHeavy ? 0.03 : 0.0),
      radius: isHeavy ? 0.175 : 0.125,
      kind: 'torso',
    },
    {
      id: 'rear_rig',
      parent: rig.chest,
      localA: new THREE.Vector3(0, 0.01, isHeavy ? -0.09 : -0.075),
      localB: new THREE.Vector3(0, 0.13, isHeavy ? -0.09 : -0.075),
      radius: isHeavy ? 0.105 : 0.090,
      kind: 'vest',
    },
    {
      id: 'belt_right',
      parent: rig.pelvis,
      localA: new THREE.Vector3(isHeavy ? -0.175 : -0.135, 0.04, 0.01),
      localB: new THREE.Vector3(isHeavy ? -0.175 : -0.135, 0.07, 0.04),
      radius: 0.052,
      kind: 'pouch',
    },
    {
      id: 'belt_left',
      parent: rig.pelvis,
      localA: new THREE.Vector3(isHeavy ? 0.175 : 0.135, 0.04, 0.01),
      localB: new THREE.Vector3(isHeavy ? 0.175 : 0.135, 0.07, 0.04),
      radius: 0.052,
      kind: 'pouch',
    },
  ];

  // Collect all selectable meshes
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
    weaponAnchors: m4.userData.anchors as WeaponAnchors,
    isHeavy,
    explodables,
    selectableMeshes,
    applyPoseImmediate,
  };
}
