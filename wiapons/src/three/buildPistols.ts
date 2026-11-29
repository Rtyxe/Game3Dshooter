import * as THREE from 'three';
import { PistolWeaponId } from '../types/weapons';
import { BuiltWeapon, countModelMetrics } from './buildWeapons';
import { WeaponMaterialSet } from './materials';
import {
  createBeveledBox,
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

function createPistolMuzzleFlash(tipX: number, y: number, small = false): THREE.Mesh {
  const flashGeo = new THREE.ConeGeometry(small ? 0.1 : 0.17, small ? 0.32 : 0.56, 8);
  flashGeo.rotateZ(-Math.PI / 2);
  const flashMat = new THREE.MeshBasicMaterial({
    color: small ? 0xffd599 : 0xffb84d,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const flash = new THREE.Mesh(flashGeo, flashMat);
  flash.name = 'MuzzleFlash';
  flash.position.set(tipX + (small ? 0.16 : 0.26), y, 0);
  flash.visible = false;
  return flash;
}

function createPistolTrigger(x: number, y: number, mats: WeaponMaterialSet): THREE.Mesh {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0.04, 0);
  s.quadraticCurveTo(0.01, -0.09, 0.055, -0.15);
  s.lineTo(0.015, -0.16);
  s.quadraticCurveTo(-0.03, -0.08, 0, 0);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 1,
  });
  g.translate(0, 0, -0.0225);
  const mesh = new THREE.Mesh(g, mats.barrelMetal);
  mesh.name = 'Trigger';
  mesh.position.set(x, y, 0);
  return mesh;
}

function createPistolGripShape(
  topFrontX: number,
  topBackX: number,
  height: number,
  sweepBack: number,
  fingerGrooves = false
): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(topBackX, 0);
  s.lineTo(topFrontX, 0);
  if (fingerGrooves) {
    s.lineTo(topFrontX - sweepBack * 0.25, -height * 0.28);
    s.quadraticCurveTo(
      topFrontX - sweepBack * 0.32,
      -height * 0.42,
      topFrontX - sweepBack * 0.48,
      -height * 0.56
    );
    s.quadraticCurveTo(
      topFrontX - sweepBack * 0.58,
      -height * 0.72,
      topFrontX - sweepBack * 0.78,
      -height * 0.94
    );
  } else {
    s.lineTo(topFrontX - sweepBack * 0.92, -height * 0.96);
  }
  s.lineTo(topFrontX - sweepBack, -height);
  s.lineTo(topBackX - sweepBack, -height * 0.98);
  s.quadraticCurveTo(
    topBackX - sweepBack * 0.35,
    -height * 0.45,
    topBackX,
    0
  );
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.024,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.12);
  return geo;
}

// ============================================================================
// 1. GLOCK 17 (9x19mm) & P250 (.357 SIG) & USP-S (.45 ACP)
// ============================================================================
function buildSemiAutoPistol(
  id: 'glock17' | 'usp' | 'p250',
  mats: WeaponMaterialSet
): BuiltWeapon {
  const isGlock = id === 'glock17';
  const isUsp = id === 'usp';
  const isP250 = id === 'p250';

  const root = new THREE.Group();
  root.name = `Weapon_${id.toUpperCase()}`;
  const explodeGroups: BuiltWeapon['explodeGroups'] = [];

  const frameLen = isP250 ? 1.72 : isUsp ? 1.92 : 1.94;
  const slideLen = isP250 ? 1.75 : isUsp ? 1.96 : 1.98;
  const slideStartX = -0.92;
  const slideEndX = slideStartX + slideLen;

  // 1. Polymer Frame + Trigger Guard + Grip
  const frameGroup = new THREE.Group();
  frameGroup.name = 'PolymerFrame';
  const frameGeos: THREE.BufferGeometry[] = [];

  // Dust cover & rail frame
  const dust = createBeveledBox(frameLen, 0.16, 0.27, 0.014, 2);
  dust.translate(slideStartX + frameLen / 2, 0.02, 0);
  frameGeos.push(dust);

  // Under-barrel rail slots
  const railSlots = isGlock ? 1 : isUsp ? 2 : 3;
  for (let i = 0; i < railSlots; i++) {
    const lug = createBeveledBox(0.06, 0.035, 0.22, 0.004, 1);
    lug.translate(slideEndX - 0.18 - i * 0.12, -0.07, 0);
    frameGeos.push(lug);
  }

  // Trigger guard (Glock & USP squared tactical, P250 rounded)
  const tgBot = createBeveledBox(0.46, 0.042, 0.12, 0.006, 1);
  tgBot.translate(-0.08, -0.26, 0);
  frameGeos.push(tgBot);

  const tgFront = createBeveledBox(0.048, 0.22, 0.12, 0.006, 1);
  if (isP250) tgFront.rotateZ(0.22);
  tgFront.translate(0.14, -0.15, 0);
  frameGeos.push(tgFront);

  // Grip
  const gripHeight = isP250 ? 0.9 : 1.02;
  const gripSweep = isGlock ? 0.34 : 0.26;
  const gripGeo = createPistolGripShape(-0.28, -0.82, gripHeight, gripSweep, isP250);
  gripGeo.translate(0, -0.04, 0);
  frameGeos.push(gripGeo);

  // Side stippled grip inlays (polymerGrip contrast panels)
  const gripPanelGeos: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const panel = createBeveledBox(0.36, gripHeight * 0.64, 0.032, 0.01, 1);
    panel.rotateZ(-0.24);
    panel.translate(-0.56 - gripSweep * 0.42, -0.52, side * 0.122);
    gripPanelGeos.push(panel);
  }

  // Side controls (slide stop, takedown lever, safety/hammer on USP) + frame cross-pins
  const ctrlGeos: THREE.BufferGeometry[] = [];
  const slideStop = createBeveledBox(0.22, 0.045, 0.03, 0.005, 1);
  slideStop.translate(-0.34, 0.08, -0.15);
  ctrlGeos.push(slideStop);

  // Takedown lock / lever
  const takedown = createBeveledBox(0.11, 0.055, 0.3, 0.005, 1);
  takedown.translate(0.12, 0.04, 0);
  ctrlGeos.push(takedown);

  ctrlGeos.push(
    ...createReceiverPins(
      [
        [-0.2, 0.02],
        [-0.7, 0.01],
      ],
      0.29,
      0.018
    )
  );

  // Exposed recoil spring guide rod tip beneath muzzle
  const guideRodTip = createCylinderX(0.038, 0.038, 0.06, 12);
  guideRodTip.translate(slideEndX + 0.01, 0.09, 0);
  ctrlGeos.push(guideRodTip);

  if (isUsp) {
    // USP iconic left-side frame safety/decocker, paddle mag release & exposed hammer spur
    const safety = createBeveledBox(0.16, 0.06, 0.04, 0.006, 1);
    safety.rotateZ(0.2);
    safety.translate(-0.68, 0.04, -0.155);
    ctrlGeos.push(safety);

    const paddle = createBeveledBox(0.09, 0.04, 0.26, 0.005, 1);
    paddle.translate(-0.32, -0.22, 0);
    ctrlGeos.push(paddle);

    const hammer = createBeveledBox(0.12, 0.075, 0.05, 0.008, 1);
    hammer.rotateZ(0.35);
    hammer.translate(slideStartX - 0.02, 0.14, 0);
    ctrlGeos.push(hammer);
  } else {
    const magBtn = createBeveledBox(0.08, 0.07, 0.04, 0.006, 1);
    magBtn.translate(-0.36, -0.14, -0.145);
    ctrlGeos.push(magBtn);
  }

  frameGroup.add(new THREE.Mesh(safeMerge(frameGeos), mats.polymerFurniture));
  frameGroup.add(new THREE.Mesh(safeMerge(gripPanelGeos), mats.polymerGrip));
  frameGroup.add(new THREE.Mesh(safeMerge(ctrlGeos), mats.barrelMetal));

  const triggerMesh = createPistolTrigger(-0.1, -0.05, mats);
  frameGroup.add(triggerMesh);
  root.add(frameGroup);

  // 2. Reciprocating Steel Slide (`boltGroup`)
  const boltGroup = new THREE.Group();
  boltGroup.name = 'Slide';

  const slideGeos: THREE.BufferGeometry[] = [];
  const slideHeight = isP250 ? 0.26 : isUsp ? 0.27 : 0.24;
  const slideWidth = 0.275;

  // Chamfered slide profile extruded along X
  const sw = slideWidth / 2;
  const chamfer = isGlock ? 0.032 : 0.055;
  const slideShape = new THREE.Shape();
  slideShape.moveTo(-sw, 0);
  slideShape.lineTo(-sw, slideHeight - chamfer);
  slideShape.lineTo(-sw + chamfer, slideHeight);
  slideShape.lineTo(sw - chamfer, slideHeight);
  slideShape.lineTo(sw, slideHeight - chamfer);
  slideShape.lineTo(sw, 0);
  slideShape.closePath();

  const slideBody = new THREE.ExtrudeGeometry(slideShape, {
    depth: slideLen,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  slideBody.rotateY(Math.PI / 2);
  slideBody.translate(slideStartX, 0.1, 0);
  slideGeos.push(slideBody);

  // External extractor claw on right side (+Z) behind ejection port
  const extractor = createBeveledBox(0.26, 0.045, 0.018, 0.004, 1);
  extractor.translate(-0.3, 0.1 + slideHeight * 0.62, sw + 0.006);
  slideGeos.push(extractor);

  // Rear cocking serrations
  const rearCount = 6;
  for (let i = 0; i < rearCount; i++) {
    for (const side of [-1, 1]) {
      const ser = createBeveledBox(0.022, slideHeight * 0.65, 0.016, 0.002, 1);
      if (isP250) ser.rotateZ(-0.18);
      ser.translate(slideStartX + 0.12 + i * 0.055, 0.1 + slideHeight * 0.45, side * (sw + 0.006));
      slideGeos.push(ser);
    }
  }

  // P250 front cocking serrations
  if (isP250) {
    for (let i = 0; i < 4; i++) {
      for (const side of [-1, 1]) {
        const fSer = createBeveledBox(0.022, slideHeight * 0.58, 0.016, 0.002, 1);
        fSer.rotateZ(-0.18);
        fSer.translate(slideEndX - 0.14 - i * 0.055, 0.1 + slideHeight * 0.42, side * (sw + 0.006));
        slideGeos.push(fSer);
      }
    }
  }

  // Raised Sights (USP gets taller suppressor-height sights!)
  const sightH = isUsp ? 0.085 : 0.05;
  const rearSight = createBeveledBox(0.11, sightH, 0.19, 0.006, 1);
  rearSight.translate(slideStartX + 0.12, 0.1 + slideHeight + sightH / 2, 0);
  slideGeos.push(rearSight);

  const frontSight = createBeveledBox(0.1, sightH, 0.045, 0.005, 1);
  frontSight.translate(slideEndX - 0.1, 0.1 + slideHeight + sightH / 2, 0);
  slideGeos.push(frontSight);

  boltGroup.add(new THREE.Mesh(safeMerge(slideGeos), mats.receiverMetal));

  // Tritium sight dots
  const dotGeos: THREE.BufferGeometry[] = [];
  const fDot = new THREE.SphereGeometry(0.014, 8, 6);
  fDot.translate(slideEndX - 0.145, 0.1 + slideHeight + sightH * 0.68, 0);
  dotGeos.push(fDot);
  for (const side of [-1, 1]) {
    const rDot = new THREE.SphereGeometry(0.012, 8, 6);
    rDot.translate(slideStartX + 0.065, 0.1 + slideHeight + sightH * 0.65, side * 0.055);
    dotGeos.push(rDot);
  }
  boltGroup.add(new THREE.Mesh(safeMerge(dotGeos), mats.tritiumSight));

  registerPart(root, boltGroup, new THREE.Vector3(-0.35, 0.42, 0), explodeGroups);

  // 3. Barrel, Hollow Bore & Ejection Port Chrome Hood
  const barrelGroup = new THREE.Group();
  barrelGroup.name = 'Barrel';
  const barrelLen = isUsp ? 1.45 : isP250 ? 1.1 : 1.25;
  const barrelTipX = slideEndX - barrelLen / 2 + (isUsp ? 0.14 : 0.02) + barrelLen / 2;
  const bbl = createCylinderX(0.068, 0.068, barrelLen, 16);
  bbl.translate(barrelTipX - barrelLen / 2, 0.23, 0);
  barrelGroup.add(new THREE.Mesh(bbl, mats.barrelMetal));
  barrelGroup.add(
    new THREE.Mesh(createMuzzleBore(barrelTipX, 0.23, 0.044, 0.08), mats.darkBore)
  );

  // Chrome chamber hood visible inside ejection port
  const hood = createBeveledBox(0.36, 0.11, 0.285, 0.008, 1);
  hood.translate(-0.08, 0.27, 0.01);
  barrelGroup.add(new THREE.Mesh(hood, mats.boltChrome));
  registerPart(root, barrelGroup, new THREE.Vector3(0.45, 0.15, 0), explodeGroups);

  // 4. USP Cylindrical Suppressor (Explodable!) with knurled base & dark bore
  let tipX = slideEndX + 0.04;
  if (isUsp) {
    const suppGroup = new THREE.Group();
    suppGroup.name = 'Suppressor';
    const suppLen = 1.56;
    const suppPts = [
      new THREE.Vector2(0.075, 0),
      new THREE.Vector2(0.145, 0.04),
      new THREE.Vector2(0.145, 0.18),
      new THREE.Vector2(0.172, 0.22),
      new THREE.Vector2(0.172, suppLen),
      new THREE.Vector2(0.065, suppLen),
    ];
    const suppGeo = createLatheX(suppPts, 24);
    suppGeo.translate(slideEndX + 0.08, 0.23, 0);
    suppGroup.add(new THREE.Mesh(suppGeo, mats.railAnodized));
    suppGroup.add(
      new THREE.Mesh(
        createMuzzleBore(slideEndX + 0.08 + suppLen, 0.23, 0.055, 0.12),
        mats.darkBore
      )
    );
    registerPart(root, suppGroup, new THREE.Vector3(1.15, 0, 0), explodeGroups);
    tipX = slideEndX + 0.08 + suppLen;
  }

  // 5. Magazine + top brass round
  const magGroup = new THREE.Group();
  magGroup.name = 'Magazine';
  const magGeos: THREE.BufferGeometry[] = [];
  const magBody = createBeveledBox(0.34, gripHeight - 0.06, 0.19, 0.01, 1);
  magBody.rotateZ(-0.24);
  magBody.translate(-0.55 - gripSweep * 0.45, -0.52, 0);
  magGeos.push(magBody);

  const magPad = createBeveledBox(0.44, 0.09, 0.24, 0.012, 2);
  magPad.rotateZ(-0.24);
  magPad.translate(-0.56 - gripSweep * 0.96, -0.05 - gripHeight, 0);
  magGeos.push(magPad);

  magGroup.add(
    new THREE.Mesh(safeMerge(magGeos), isGlock ? mats.polymerMag : mats.steelMag)
  );
  const topRound = createCylinderX(0.036, 0.032, 0.26, 10);
  topRound.translate(-0.46, -0.06, 0);
  magGroup.add(new THREE.Mesh(topRound, mats.brassAccent));
  registerPart(root, magGroup, new THREE.Vector3(-0.22, -0.78, 0), explodeGroups);

  // 6. Muzzle Flash
  const muzzleFlash = createPistolMuzzleFlash(tipX, 0.23, isUsp);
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
    muzzleTipLocal: new THREE.Vector3(tipX, 0.23, 0),
    explodeGroups,
    metrics: countModelMetrics(root),
  };
}

// ============================================================================
// 2. DESERT EAGLE (.50 AE)
// ============================================================================
function buildDesertEagle(mats: WeaponMaterialSet): BuiltWeapon {
  const root = new THREE.Group();
  root.name = 'Weapon_DEAGLE';
  const explodeGroups: BuiltWeapon['explodeGroups'] = [];

  // 1. Massive Frame + Beavertail + Rubber Wrap-Around Grip
  const frameGroup = new THREE.Group();
  frameGroup.name = 'DeagleFrame';
  const frameGeos: THREE.BufferGeometry[] = [];

  const mainFrame = createBeveledBox(1.92, 0.2, 0.31, 0.015, 2);
  mainFrame.translate(-0.18, 0.02, 0);
  frameGeos.push(mainFrame);

  const dustLug = createBeveledBox(1.38, 0.16, 0.29, 0.014, 2);
  dustLug.translate(0.55, 0.04, 0);
  frameGeos.push(dustLug);

  const beavertail = createBeveledBox(0.32, 0.09, 0.28, 0.015, 2);
  beavertail.translate(-1.12, 0.06, 0);
  frameGeos.push(beavertail);

  const tgBot = createBeveledBox(0.52, 0.045, 0.13, 0.008, 1);
  tgBot.translate(-0.12, -0.26, 0);
  frameGeos.push(tgBot);

  const tgFront = createBeveledBox(0.055, 0.24, 0.13, 0.008, 1);
  tgFront.translate(0.12, -0.15, 0);
  frameGeos.push(tgFront);

  // Frame cross-pin, slide-stop lever & mag release button
  frameGeos.push(...createReceiverPins([[-0.3, 0.02]], 0.34, 0.022));
  const deSlideStop = createBeveledBox(0.24, 0.05, 0.035, 0.005, 1);
  deSlideStop.translate(-0.4, 0.08, -0.17);
  frameGeos.push(deSlideStop);

  const deMagBtn = createBeveledBox(0.09, 0.08, 0.04, 0.006, 1);
  deMagBtn.translate(-0.42, -0.14, -0.165);
  frameGeos.push(deMagBtn);

  // Skeletonized exposed hammer at rear of frame
  const deHammer = createBeveledBox(0.15, 0.11, 0.055, 0.008, 1);
  deHammer.rotateZ(0.42);
  deHammer.translate(-1.14, 0.2, 0);
  frameGeos.push(deHammer);

  frameGroup.add(new THREE.Mesh(safeMerge(frameGeos), mats.boltChrome));

  // Wrap-around black rubberized grip + hex grip screw
  const gripGeo = createPistolGripShape(-0.34, -0.96, 1.12, 0.32, true);
  gripGeo.scale(1, 1, 1.16);
  gripGeo.translate(0, -0.04, 0);
  frameGroup.add(new THREE.Mesh(gripGeo, mats.polymerGrip));

  const gripScrew = new THREE.CylinderGeometry(0.036, 0.036, 0.31, 8);
  gripScrew.rotateX(Math.PI / 2);
  gripScrew.translate(-0.74, -0.58, 0);
  frameGroup.add(new THREE.Mesh(gripScrew, mats.boltChrome));

  const triggerMesh = createPistolTrigger(-0.14, -0.05, mats);
  frameGroup.add(triggerMesh);
  root.add(frameGroup);

  // 2. Signature Triangular / Hexagonal Fixed Barrel Shroud (x: 0.02 to +1.48)
  const barrelGroup = new THREE.Group();
  barrelGroup.name = 'TriangularBarrelShroud';
  const shroudShape = new THREE.Shape();
  shroudShape.moveTo(-0.15, 0);
  shroudShape.lineTo(-0.15, 0.18);
  shroudShape.lineTo(-0.085, 0.35);
  shroudShape.lineTo(0.085, 0.35);
  shroudShape.lineTo(0.15, 0.18);
  shroudShape.lineTo(0.15, 0);
  shroudShape.closePath();

  const shroudGeo = new THREE.ExtrudeGeometry(shroudShape, {
    depth: 1.46,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  shroudGeo.rotateY(Math.PI / 2);
  shroudGeo.translate(0.02, 0.1, 0);

  const bGeos: THREE.BufferGeometry[] = [shroudGeo];
  const bDarkGeos: THREE.BufferGeometry[] = [];
  // Front sight ramp + top Weaver slots + hollow .50 AE muzzle bore & gas port
  const frontRamp = createBeveledBox(0.16, 0.075, 0.05, 0.006, 1);
  frontRamp.translate(1.36, 0.48, 0);
  bGeos.push(frontRamp);

  for (let i = 0; i < 2; i++) {
    const slot = createBeveledBox(0.09, 0.028, 0.17, 0.003, 1);
    slot.translate(0.55 + i * 0.36, 0.45, 0);
    bDarkGeos.push(slot);
  }

  const muzzleCrown = createCylinderX(0.085, 0.085, 0.14, 16);
  muzzleCrown.translate(1.44, 0.25, 0);
  bGeos.push(muzzleCrown);
  bDarkGeos.push(createMuzzleBore(1.51, 0.25, 0.062, 0.1));
  bDarkGeos.push(createMuzzleBore(1.48, 0.15, 0.028, 0.06));

  barrelGroup.add(new THREE.Mesh(safeMerge(bGeos), mats.boltChrome));
  barrelGroup.add(new THREE.Mesh(safeMerge(bDarkGeos), mats.darkBore));
  registerPart(root, barrelGroup, new THREE.Vector3(0.55, 0.25, 0), explodeGroups);

  // 3. Rear Reciprocating Slide (`boltGroup`) + Ambidextrous Safeties + Extractor
  const boltGroup = new THREE.Group();
  boltGroup.name = 'DeagleSlide';
  const slideGeos: THREE.BufferGeometry[] = [];

  const slideBody = createBeveledBox(1.12, 0.33, 0.3, 0.018, 2);
  slideBody.translate(-0.54, 0.26, 0);
  slideGeos.push(slideBody);

  const deExtractor = createBeveledBox(0.32, 0.05, 0.02, 0.004, 1);
  deExtractor.translate(-0.32, 0.3, 0.155);
  slideGeos.push(deExtractor);

  // Slanted rear serrations
  for (let i = 0; i < 6; i++) {
    for (const side of [-1, 1]) {
      const ser = createBeveledBox(0.024, 0.21, 0.018, 0.003, 1);
      ser.rotateZ(-0.22);
      ser.translate(-0.96 + i * 0.058, 0.24, side * 0.152);
      slideGeos.push(ser);
    }
  }
  // Safety wing levers
  for (const side of [-1, 1]) {
    const saf = createBeveledBox(0.15, 0.055, 0.04, 0.006, 1);
    saf.translate(-0.96, 0.29, side * 0.165);
    slideGeos.push(saf);
  }
  // Target rear sight
  const rearSight = createBeveledBox(0.13, 0.065, 0.2, 0.006, 1);
  rearSight.translate(-0.96, 0.45, 0);
  slideGeos.push(rearSight);

  boltGroup.add(new THREE.Mesh(safeMerge(slideGeos), mats.boltChrome));
  registerPart(root, boltGroup, new THREE.Vector3(-0.52, 0.38, 0), explodeGroups);

  // 4. Heavy .50 AE Magazine + top cartridge
  const magGroup = new THREE.Group();
  magGroup.name = 'Magazine50AE';
  const magGeos: THREE.BufferGeometry[] = [];
  const magBody = createBeveledBox(0.42, 1.06, 0.21, 0.012, 1);
  magBody.rotateZ(-0.22);
  magBody.translate(-0.78, -0.58, 0);
  magGeos.push(magBody);

  const magBase = createBeveledBox(0.5, 0.1, 0.26, 0.014, 2);
  magBase.rotateZ(-0.22);
  magBase.translate(-0.92, -1.16, 0);
  magGeos.push(magBase);

  magGroup.add(new THREE.Mesh(safeMerge(magGeos), mats.steelMag));
  const top50 = createCylinderX(0.055, 0.048, 0.34, 12);
  top50.translate(-0.62, -0.05, 0);
  magGroup.add(new THREE.Mesh(top50, mats.brassAccent));
  registerPart(root, magGroup, new THREE.Vector3(-0.25, -0.82, 0), explodeGroups);

  const tipX = 1.52;
  const muzzleFlash = createPistolMuzzleFlash(tipX, 0.25, false);
  root.add(muzzleFlash);

  enableShadows(root);
  muzzleFlash.castShadow = false;
  muzzleFlash.receiveShadow = false;

  const box = new THREE.Box3().setFromObject(root);
  root.position.set(-(box.min.x + box.max.x) / 2, 0, 0);

  return {
    id: 'deagle',
    root,
    boltGroup,
    boltBaseX: boltGroup.position.x,
    triggerMesh,
    muzzleFlash,
    muzzleTipLocal: new THREE.Vector3(tipX, 0.25, 0),
    explodeGroups,
    metrics: countModelMetrics(root),
  };
}

// ============================================================================
// 3. R8 REVOLVER (.357 Magnum, 8-Shot Fluted Cylinder + Picatinny Rails)
// ============================================================================
function buildR8Revolver(mats: WeaponMaterialSet): BuiltWeapon {
  const root = new THREE.Group();
  root.name = 'Weapon_R8';
  const explodeGroups: BuiltWeapon['explodeGroups'] = [];

  // 1. Revolver Frame + Heavy Underlug Barrel + Top & Bottom Picatinny Rails
  const frameGroup = new THREE.Group();
  frameGroup.name = 'RevolverFrame';
  const fGeos: THREE.BufferGeometry[] = [];
  const railGeos: THREE.BufferGeometry[] = [];

  // Cylinder window frame (top strap + lower crane + rear shield)
  const topStrap = createBeveledBox(0.76, 0.08, 0.26, 0.01, 2);
  topStrap.translate(-0.18, 0.43, 0);
  fGeos.push(topStrap);

  const bottomFrame = createBeveledBox(0.78, 0.14, 0.26, 0.012, 2);
  bottomFrame.translate(-0.22, -0.07, 0);
  fGeos.push(bottomFrame);

  const recoilShield = createBeveledBox(0.32, 0.44, 0.28, 0.015, 2);
  recoilShield.translate(-0.66, 0.18, 0);
  fGeos.push(recoilShield);

  // Heavy full-underlug barrel shroud (x: 0.18 to +1.62)
  const shroud = createBeveledBox(1.42, 0.38, 0.25, 0.018, 2);
  shroud.translate(0.9, 0.22, 0);
  fGeos.push(shroud);

  // 3 signature R8 vertical barrel shroud vent cutouts + cylinder thumb release latch & crane pin
  const r8DarkGeos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const slot = createBeveledBox(0.11, 0.18, 0.27, 0.005, 1);
    slot.translate(0.55 + i * 0.24, 0.15, 0);
    r8DarkGeos.push(slot);
  }
  const cylRelease = createBeveledBox(0.15, 0.075, 0.04, 0.006, 1);
  cylRelease.translate(-0.58, 0.24, -0.155);
  fGeos.push(cylRelease);

  fGeos.push(...createReceiverPins([[-0.2, -0.06], [-0.55, -0.02]], 0.28, 0.018));

  // Top & bottom Picatinny rails
  const topRail = createPicatinnyRail(1.55, 0.21, 0.06);
  topRail.translate(0.45, 0.44, 0);
  railGeos.push(topRail);

  const botRail = createPicatinnyRail(0.92, 0.19, 0.055);
  botRail.rotateX(Math.PI);
  botRail.translate(1.02, 0.03, 0);
  railGeos.push(botRail);

  // Trigger guard
  const tgBot = createBeveledBox(0.44, 0.04, 0.12, 0.006, 1);
  tgBot.translate(-0.34, -0.32, 0);
  fGeos.push(tgBot);

  const tgFront = createBeveledBox(0.045, 0.24, 0.12, 0.006, 1);
  tgFront.rotateZ(0.24);
  tgFront.translate(-0.14, -0.2, 0);
  fGeos.push(tgFront);

  // Front ramp sight & adjustable rear sight
  const frontRamp = createBeveledBox(0.16, 0.09, 0.05, 0.005, 1);
  frontRamp.translate(1.5, 0.54, 0);
  fGeos.push(frontRamp);

  const rearSight = createBeveledBox(0.14, 0.08, 0.18, 0.006, 1);
  rearSight.translate(-0.62, 0.5, 0);
  fGeos.push(rearSight);

  frameGroup.add(new THREE.Mesh(safeMerge(fGeos), mats.receiverMetal));
  frameGroup.add(new THREE.Mesh(safeMerge(railGeos), mats.railAnodized));
  frameGroup.add(new THREE.Mesh(safeMerge(r8DarkGeos), mats.darkBore));

  // Tritium front dot
  const fDot = new THREE.SphereGeometry(0.015, 8, 6);
  fDot.translate(1.42, 0.56, 0);
  frameGroup.add(new THREE.Mesh(fDot, mats.tritiumSight));

  // Ergonomic revolver grip + hex grip screw
  const gripGeo = createPistolGripShape(-0.48, -0.98, 1.05, 0.42, true);
  gripGeo.translate(0, -0.02, 0);
  frameGroup.add(new THREE.Mesh(gripGeo, mats.polymerGrip));

  const r8Screw = new THREE.CylinderGeometry(0.032, 0.032, 0.26, 8);
  r8Screw.rotateX(Math.PI / 2);
  r8Screw.translate(-0.92, -0.58, 0);
  frameGroup.add(new THREE.Mesh(r8Screw, mats.boltChrome));

  const triggerMesh = createPistolTrigger(-0.36, -0.1, mats);
  frameGroup.add(triggerMesh);
  root.add(frameGroup);

  // 2. Rotating 8-Shot Fluted Cylinder (`cylinderGroup`) + Ejector Rod & Front Chamber Throats
  const cylinderGroup = new THREE.Group();
  cylinderGroup.name = 'Cylinder8Shot';
  cylinderGroup.position.set(-0.17, 0.2, 0);

  const cylGeos: THREE.BufferGeometry[] = [];
  const mainCyl = createCylinderX(0.195, 0.195, 0.56, 24);
  cylGeos.push(mainCyl);

  const ejectorRod = createCylinderX(0.036, 0.036, 0.44, 10);
  ejectorRod.translate(0.42, -0.02, 0);
  cylGeos.push(ejectorRod);

  // 8 recessed flutes / ribs around perimeter
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI * 2) / 8;
    const rib = createBeveledBox(0.46, 0.038, 0.038, 0.005, 1);
    rib.translate(0.02, Math.sin(ang) * 0.19, Math.cos(ang) * 0.19);
    cylGeos.push(rib);
  }
  cylinderGroup.add(new THREE.Mesh(safeMerge(cylGeos), mats.barrelMetal));

  // 8 brass cartridge rims at rear + 8 dark front chamber throats!
  const brassGeos: THREE.BufferGeometry[] = [];
  const chamberDark: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const ang = ((i + 0.5) * Math.PI * 2) / 8;
    const rim = createCylinderX(0.042, 0.042, 0.06, 10);
    rim.translate(-0.27, Math.sin(ang) * 0.125, Math.cos(ang) * 0.125);
    brassGeos.push(rim);

    const bore = createCylinderX(0.038, 0.038, 0.04, 10);
    bore.translate(0.27, Math.sin(ang) * 0.125, Math.cos(ang) * 0.125);
    chamberDark.push(bore);
  }
  cylinderGroup.add(new THREE.Mesh(safeMerge(brassGeos), mats.brassAccent));
  cylinderGroup.add(new THREE.Mesh(safeMerge(chamberDark), mats.darkBore));
  registerPart(root, cylinderGroup, new THREE.Vector3(0, 0.1, 0.58), explodeGroups);

  // 3. Exposed Hammer (`boltGroup` acts as hammer kick)
  const boltGroup = new THREE.Group();
  boltGroup.name = 'Hammer';
  const hammerSpur = createBeveledBox(0.18, 0.12, 0.06, 0.01, 2);
  hammerSpur.rotateZ(0.45);
  hammerSpur.translate(-0.84, 0.36, 0);
  boltGroup.add(new THREE.Mesh(hammerSpur, mats.boltChrome));
  registerPart(root, boltGroup, new THREE.Vector3(-0.35, 0.25, 0), explodeGroups);

  // 4. Inner Rifled Barrel + Hollow .357 Bore
  const barrelGroup = new THREE.Group();
  barrelGroup.name = 'InnerBarrel';
  const innerBbl = createCylinderX(0.072, 0.072, 1.48, 14);
  innerBbl.translate(0.92, 0.31, 0);
  barrelGroup.add(new THREE.Mesh(innerBbl, mats.barrelMetal));
  barrelGroup.add(
    new THREE.Mesh(createMuzzleBore(1.66, 0.31, 0.046, 0.09), mats.darkBore)
  );
  registerPart(root, barrelGroup, new THREE.Vector3(0.75, 0, 0), explodeGroups);

  const tipX = 1.66;
  const muzzleFlash = createPistolMuzzleFlash(tipX, 0.31, false);
  root.add(muzzleFlash);

  enableShadows(root);
  muzzleFlash.castShadow = false;
  muzzleFlash.receiveShadow = false;

  const box = new THREE.Box3().setFromObject(root);
  root.position.set(-(box.min.x + box.max.x) / 2, 0, 0);

  return {
    id: 'r8',
    root,
    boltGroup,
    boltBaseX: boltGroup.position.x,
    cylinderGroup,
    triggerMesh,
    muzzleFlash,
    muzzleTipLocal: new THREE.Vector3(tipX, 0.31, 0),
    explodeGroups,
    metrics: countModelMetrics(root),
  };
}

// ============================================================================
// 4. TEC-9 (9x19mm Intratec TEC-9 — Terrorist Side)
// ============================================================================
function buildTec9(mats: WeaponMaterialSet): BuiltWeapon {
  const root = new THREE.Group();
  root.name = 'Weapon_TEC9';
  const explodeGroups: BuiltWeapon['explodeGroups'] = [];

  // 1. Polymer Lower Frame + Front Magwell + Grip + Cross Pins
  const lowerGroup = new THREE.Group();
  lowerGroup.name = 'Tec9LowerFrame';
  const lGeos: THREE.BufferGeometry[] = [];

  const lowerChassis = createBeveledBox(1.88, 0.26, 0.34, 0.016, 2);
  lowerChassis.translate(-0.08, -0.02, 0);
  lGeos.push(lowerChassis);

  // Front magwell ahead of trigger guard + mag release collar
  const frontMagwell = createBeveledBox(0.48, 0.34, 0.32, 0.016, 2);
  frontMagwell.translate(0.6, -0.22, 0);
  lGeos.push(frontMagwell);

  const magLatch = createBeveledBox(0.11, 0.09, 0.35, 0.006, 1);
  magLatch.translate(0.36, -0.28, 0);
  lGeos.push(magLatch);

  // Trigger guard
  const tgBot = createBeveledBox(0.52, 0.04, 0.14, 0.006, 1);
  tgBot.translate(-0.02, -0.34, 0);
  lGeos.push(tgBot);

  const tgFront = createBeveledBox(0.05, 0.24, 0.14, 0.006, 1);
  tgFront.translate(0.24, -0.22, 0);
  lGeos.push(tgFront);

  // Rear polymer pistol grip + textured grip side panels
  const gripGeo = createPistolGripShape(-0.34, -0.88, 1.05, 0.32, false);
  gripGeo.translate(0, -0.08, 0);
  lGeos.push(gripGeo);

  lowerGroup.add(new THREE.Mesh(safeMerge(lGeos), mats.polymerFurniture));

  const gripPanelGeos: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const p = createBeveledBox(0.36, 0.65, 0.032, 0.01, 1);
    p.rotateZ(-0.24);
    p.translate(-0.68, -0.58, side * 0.122);
    gripPanelGeos.push(p);
  }
  lowerGroup.add(new THREE.Mesh(safeMerge(gripPanelGeos), mats.polymerGrip));
  lowerGroup.add(
    new THREE.Mesh(
      safeMerge(createReceiverPins([[-0.82, 0.03], [0.42, 0.03]], 0.37, 0.024)),
      mats.barrelMetal
    )
  );

  const triggerMesh = createPistolTrigger(-0.04, -0.13, mats);
  lowerGroup.add(triggerMesh);
  root.add(lowerGroup);

  // 2. Tubular Steel Upper Receiver + Ejection Port + Rear Sling Cap
  const upperGroup = new THREE.Group();
  upperGroup.name = 'Tec9UpperTube';
  const uGeos: THREE.BufferGeometry[] = [];

  // Main cylindrical receiver tube (x: -1.04 to +0.92)
  const recTube = createCylinderX(0.185, 0.185, 1.96, 20);
  recTube.translate(-0.06, 0.22, 0);
  uGeos.push(recTube);

  // Rear screw cap & sling ring
  const rearCap = createCylinderX(0.195, 0.195, 0.14, 18);
  rearCap.translate(-1.08, 0.22, 0);
  uGeos.push(rearCap);
  uGeos.push(createSlingSwivel(-1.16, 0.22, 0, 0));

  // Stamped rear peep sight with ears
  const rearSight = createBeveledBox(0.14, 0.11, 0.18, 0.006, 1);
  rearSight.translate(-0.88, 0.42, 0);
  uGeos.push(rearSight);

  upperGroup.add(new THREE.Mesh(safeMerge(uGeos), mats.receiverMetal));
  const ejSlot = createBeveledBox(0.46, 0.12, 0.04, 0.005, 1);
  ejSlot.translate(0.32, 0.24, 0.175);
  upperGroup.add(new THREE.Mesh(ejSlot, mats.darkBore));
  registerPart(root, upperGroup, new THREE.Vector3(0, 0.42, 0), explodeGroups);

  // Perforated Barrel Shroud + Inner Barrel + Winged Front Sight
  const shroudGroup = new THREE.Group();
  shroudGroup.name = 'PerforatedBarrelShroud';
  const sGeos: THREE.BufferGeometry[] = [];

  const shroudTube = createCylinderX(0.172, 0.172, 1.24, 20);
  shroudTube.translate(1.54, 0.22, 0);
  sGeos.push(shroudTube);

  // Dark cooling hole rings along the shroud
  const holeGeos: THREE.BufferGeometry[] = [];
  for (let row = 0; row < 4; row++) {
    const hx = 1.14 + row * 0.24;
    for (let a = 0; a < 6; a++) {
      const ang = (a * Math.PI) / 3 + (row % 2) * (Math.PI / 6);
      const hole = new THREE.CylinderGeometry(0.044, 0.044, 0.03, 10);
      hole.rotateX(ang);
      hole.translate(hx, 0.22 + Math.cos(ang) * 0.162, Math.sin(ang) * 0.162);
      holeGeos.push(hole);
    }
  }

  // Front muzzle collar, winged sight & hollow bore
  const frontCollar = createCylinderX(0.182, 0.182, 0.12, 18);
  frontCollar.translate(2.14, 0.22, 0);
  sGeos.push(frontCollar);

  for (const side of [-1, 1]) {
    const ear = createBeveledBox(0.12, 0.13, 0.026, 0.004, 1);
    ear.translate(2.12, 0.42, side * 0.055);
    sGeos.push(ear);
  }
  const frontPost = createBeveledBox(0.03, 0.11, 0.026, 0.004, 1);
  frontPost.translate(2.12, 0.41, 0);
  sGeos.push(frontPost);

  const innerBbl = createCylinderX(0.068, 0.068, 1.45, 14);
  innerBbl.translate(1.58, 0.22, 0);
  sGeos.push(innerBbl);
  holeGeos.push(createMuzzleBore(2.3, 0.22, 0.044, 0.08));

  shroudGroup.add(new THREE.Mesh(safeMerge(sGeos), mats.barrelMetal));
  shroudGroup.add(new THREE.Mesh(safeMerge(holeGeos), mats.darkBore));
  registerPart(root, shroudGroup, new THREE.Vector3(0.85, 0.15, 0), explodeGroups);

  // 3. Left-Side Reciprocating Charging Bolt (`boltGroup`)
  const boltGroup = new THREE.Group();
  boltGroup.name = 'BoltHandle';
  const boltBody = createCylinderX(0.11, 0.11, 0.58, 14);
  boltBody.translate(0.15, 0.22, 0.04);

  const leftKnob = createBeveledBox(0.1, 0.075, 0.22, 0.014, 2);
  leftKnob.translate(-0.18, 0.22, -0.24);

  boltGroup.add(new THREE.Mesh(safeMerge([boltBody, leftKnob]), mats.boltChrome));
  registerPart(root, boltGroup, new THREE.Vector3(-0.35, 0.25, -0.45), explodeGroups);

  // 4. Long Straight 32-Round Front Stick Magazine with Ribs & Top Brass Round
  const magGroup = new THREE.Group();
  magGroup.name = 'Magazine32rd';
  const mGeos: THREE.BufferGeometry[] = [];
  const stick = createBeveledBox(0.36, 1.62, 0.21, 0.012, 2);
  stick.rotateZ(0.05);
  stick.translate(0.56, -1.04, 0);
  mGeos.push(stick);

  for (let i = 0; i < 5; i++) {
    const rib = createBeveledBox(0.37, 0.032, 0.225, 0.004, 1);
    rib.rotateZ(0.05);
    rib.translate(0.53 + i * 0.012, -0.55 - i * 0.28, 0);
    mGeos.push(rib);
  }

  const floorplate = createBeveledBox(0.4, 0.07, 0.24, 0.008, 1);
  floorplate.rotateZ(0.05);
  floorplate.translate(0.52, -1.85, 0);
  mGeos.push(floorplate);

  magGroup.add(new THREE.Mesh(safeMerge(mGeos), mats.steelMag));
  const tecRound = createCylinderX(0.036, 0.03, 0.28, 10);
  tecRound.translate(0.6, -0.22, 0);
  magGroup.add(new THREE.Mesh(tecRound, mats.brassAccent));
  registerPart(root, magGroup, new THREE.Vector3(0.1, -0.95, 0), explodeGroups);

  const tipX = 2.32;
  const muzzleFlash = createPistolMuzzleFlash(tipX, 0.22, false);
  root.add(muzzleFlash);

  enableShadows(root);
  muzzleFlash.castShadow = false;
  muzzleFlash.receiveShadow = false;

  const box = new THREE.Box3().setFromObject(root);
  root.position.set(-(box.min.x + box.max.x) / 2, 0, 0);

  return {
    id: 'tec9',
    root,
    boltGroup,
    boltBaseX: boltGroup.position.x,
    triggerMesh,
    muzzleFlash,
    muzzleTipLocal: new THREE.Vector3(tipX, 0.22, 0),
    explodeGroups,
    metrics: countModelMetrics(root),
  };
}

export function buildPistolModel(id: PistolWeaponId, mats: WeaponMaterialSet): BuiltWeapon {
  switch (id) {
    case 'deagle':
      return buildDesertEagle(mats);
    case 'r8':
      return buildR8Revolver(mats);
    case 'tec9':
      return buildTec9(mats);
    case 'glock17':
    case 'usp':
    case 'p250':
    default:
      return buildSemiAutoPistol(id, mats);
  }
}
