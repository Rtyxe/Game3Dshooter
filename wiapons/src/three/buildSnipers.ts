import * as THREE from 'three';
import { SniperWeaponId } from '../types/weapons';
import { BuiltWeapon, countModelMetrics } from './buildWeapons';
import { WeaponMaterialSet } from './materials';
import {
  createBeveledBox,
  createCylinderX,
  createKnurledRingX,
  createLatheX,
  createMuzzleBore,
  createPicatinnyRail,
  createPistolGripGeometry,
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

function createSniperMuzzleFlash(tipX: number, y: number, heavy50 = false): THREE.Mesh {
  const flashGeo = new THREE.ConeGeometry(heavy50 ? 0.34 : 0.24, heavy50 ? 1.15 : 0.85, 8);
  flashGeo.rotateZ(-Math.PI / 2);
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffb84d,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const flash = new THREE.Mesh(flashGeo, flashMat);
  flash.name = 'MuzzleFlash';
  flash.position.set(tipX + (heavy50 ? 0.55 : 0.4), y, 0);
  flash.visible = false;
  return flash;
}

function createTriggerMesh(x: number, y: number, mats: WeaponMaterialSet): THREE.Mesh {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0.05, 0);
  s.quadraticCurveTo(0.01, -0.12, 0.06, -0.2);
  s.lineTo(0.02, -0.21);
  s.quadraticCurveTo(-0.04, -0.1, 0, 0);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1,
  });
  g.translate(0, 0, -0.025);
  const mesh = new THREE.Mesh(g, mats.barrelMetal);
  mesh.name = 'Trigger';
  mesh.position.set(x, y, 0);
  return mesh;
}

/**
 * Builds a high-magnification tactical sniper scope with dual Torx-bolted rings,
 * knurled turrets, magnification throw lever, sunshade recess, and coated lenses.
 */
function buildTacticalScope(
  centerX: number,
  mountY: number,
  totalLen: number,
  mats: WeaponMaterialSet
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'TacticalScope';

  const bodyGeos: THREE.BufferGeometry[] = [];
  const ringGeos: THREE.BufferGeometry[] = [];
  const glassGeos: THREE.BufferGeometry[] = [];
  const darkGeos: THREE.BufferGeometry[] = [];

  const tubeY = mountY + 0.34;
  const ocularLen = totalLen * 0.25;
  const midLen = totalLen * 0.36;
  const bellLen = totalLen * 0.39;
  const startX = centerX - totalLen / 2;

  // Lathed scope tube profile (ocular bell -> 34mm main tube -> flared 50mm objective bell)
  const pts = [
    new THREE.Vector2(0.185, 0),
    new THREE.Vector2(0.185, ocularLen * 0.72),
    new THREE.Vector2(0.125, ocularLen),
    new THREE.Vector2(0.125, ocularLen + midLen),
    new THREE.Vector2(0.225, ocularLen + midLen + bellLen * 0.42),
    new THREE.Vector2(0.225, totalLen),
    new THREE.Vector2(0.195, totalLen),
    new THREE.Vector2(0.195, totalLen - 0.14),
  ];
  const scopeTube = createLatheX(pts, 24);
  scopeTube.translate(startX, tubeY, 0);
  bodyGeos.push(scopeTube);

  // Diopter focus ring & magnification zoom ring with throw lever
  const diopter = createKnurledRingX(0.186, 0.08, 18);
  diopter.translate(startX + 0.06, tubeY, 0);
  ringGeos.push(diopter);

  const zoomX = startX + ocularLen * 0.86;
  const zoomRing = createKnurledRingX(0.15, 0.11, 16);
  zoomRing.translate(zoomX, tubeY, 0);
  ringGeos.push(zoomRing);

  const throwLever = createBeveledBox(0.045, 0.14, 0.045, 0.008, 1);
  throwLever.rotateX(0.55);
  throwLever.translate(zoomX, tubeY - 0.14, 0.12);
  ringGeos.push(throwLever);

  // Elevation, windage & parallax turrets with knurled grip ribs
  const turretX = startX + ocularLen + midLen * 0.5;
  const elevTurret = new THREE.CylinderGeometry(0.11, 0.11, 0.16, 18);
  elevTurret.translate(turretX, tubeY + 0.18, 0);
  bodyGeos.push(elevTurret);

  const elevCap = new THREE.CylinderGeometry(0.092, 0.092, 0.03, 14);
  elevCap.translate(turretX, tubeY + 0.27, 0);
  ringGeos.push(elevCap);

  for (let i = 0; i < 12; i++) {
    const ang = (i * Math.PI * 2) / 12;
    const rib = createBeveledBox(0.016, 0.13, 0.016, 0.003, 1);
    rib.translate(turretX + Math.cos(ang) * 0.11, tubeY + 0.18, Math.sin(ang) * 0.11);
    ringGeos.push(rib);
  }

  const windTurret = new THREE.CylinderGeometry(0.1, 0.1, 0.14, 16);
  windTurret.rotateX(Math.PI / 2);
  windTurret.translate(turretX, tubeY, 0.17);
  bodyGeos.push(windTurret);

  const paraTurret = new THREE.CylinderGeometry(0.1, 0.1, 0.14, 16);
  paraTurret.rotateX(Math.PI / 2);
  paraTurret.translate(turretX, tubeY, -0.17);
  bodyGeos.push(paraTurret);

  for (const side of [-1, 1]) {
    const cap = new THREE.CylinderGeometry(0.082, 0.082, 0.025, 14);
    cap.rotateX(Math.PI / 2);
    cap.translate(turretX, tubeY, side * 0.245);
    ringGeos.push(cap);
  }

  // Dual heavy tactical scope rings with top/bottom clamp ears and Torx cross-bolts
  for (const offset of [-midLen * 0.32, midLen * 0.34]) {
    const rx = turretX + offset;
    const ring = createCylinderX(0.168, 0.168, 0.19, 18);
    ring.translate(rx, tubeY, 0);
    ringGeos.push(ring);

    const clampFlange = createBeveledBox(0.17, 0.06, 0.42, 0.008, 1);
    clampFlange.translate(rx, tubeY, 0);
    ringGeos.push(clampFlange);

    const base = createBeveledBox(0.22, 0.24, 0.26, 0.01, 1);
    base.translate(rx, mountY + 0.14, 0);
    ringGeos.push(base);

    // Cross-bolt locking nut on +Z
    const nut = new THREE.CylinderGeometry(0.036, 0.036, 0.05, 6);
    nut.rotateX(Math.PI / 2);
    nut.translate(rx, mountY + 0.09, 0.15);
    bodyGeos.push(nut);
  }

  // Dark optical cavities behind front/rear glass lenses for realistic sunshade depth
  const frontCav = createCylinderX(0.194, 0.194, 0.12, 20);
  frontCav.translate(startX + totalLen - 0.08, tubeY, 0);
  darkGeos.push(frontCav);

  const rearCav = createCylinderX(0.158, 0.158, 0.07, 20);
  rearCav.translate(startX + 0.02, tubeY, 0);
  darkGeos.push(rearCav);

  // Coated sapphire-emerald front & rear optical lenses
  const frontLens = createCylinderX(0.188, 0.188, 0.025, 20);
  frontLens.translate(startX + totalLen - 0.13, tubeY, 0);
  glassGeos.push(frontLens);

  const rearLens = createCylinderX(0.152, 0.152, 0.025, 20);
  rearLens.translate(startX + 0.045, tubeY, 0);
  glassGeos.push(rearLens);

  group.add(new THREE.Mesh(safeMerge(bodyGeos), mats.barrelMetal));
  group.add(new THREE.Mesh(safeMerge(ringGeos), mats.railAnodized));
  group.add(new THREE.Mesh(safeMerge(darkGeos), mats.darkBore));
  group.add(new THREE.Mesh(safeMerge(glassGeos), mats.opticGlass));
  return group;
}

// ============================================================================
// 1. BARRETT M82A1 (.50 BMG)
// ============================================================================
function buildBarrettM82A1(mats: WeaponMaterialSet): BuiltWeapon {
  const root = new THREE.Group();
  root.name = 'Weapon_M82A1';
  const explodeGroups: BuiltWeapon['explodeGroups'] = [];

  // 1. Long Inline Upper & Lower Receiver + Rubber Recoil Buttpad + Carry Handle
  const receiverGroup = new THREE.Group();
  receiverGroup.name = 'BarrettReceiver';
  const recGeos: THREE.BufferGeometry[] = [];
  const railGeos: THREE.BufferGeometry[] = [];
  const darkGeos: THREE.BufferGeometry[] = [];

  // Lower receiver extending from buttpad (x=-4.1) to magwell front (x=+2.1)
  const lower = createBeveledBox(6.2, 0.44, 0.44, 0.018, 2);
  lower.translate(-1.0, -0.1, 0);
  recGeos.push(lower);

  // Upper receiver housing
  const upper = createBeveledBox(6.15, 0.36, 0.42, 0.018, 2);
  upper.translate(-1.0, 0.28, 0);
  recGeos.push(upper);

  // Flared magwell lip & reinforcement rib
  const magwell = createBeveledBox(1.25, 0.22, 0.47, 0.014, 2);
  magwell.translate(0.15, -0.35, 0);
  recGeos.push(magwell);

  const magRelease = createBeveledBox(0.16, 0.14, 0.24, 0.008, 1);
  magRelease.translate(-0.52, -0.36, 0);
  railGeos.push(magRelease);

  // Trigger guard
  const tgBot = createBeveledBox(0.62, 0.045, 0.16, 0.008, 1);
  tgBot.translate(-1.05, -0.58, 0);
  recGeos.push(tgBot);
  const tgFront = createBeveledBox(0.05, 0.26, 0.16, 0.008, 1);
  tgFront.translate(-0.74, -0.45, 0);
  recGeos.push(tgFront);

  // Full-length top Picatinny rail
  const topRail = createPicatinnyRail(5.85, 0.22, 0.07);
  topRail.translate(-0.98, 0.46, 0);
  railGeos.push(topRail);

  // Signature Carry Handle ahead of scope (x: +0.65 to +1.85)
  const chFrontPost = createBeveledBox(0.16, 0.32, 0.14, 0.01, 1);
  chFrontPost.translate(1.85, 0.65, 0);
  railGeos.push(chFrontPost);
  const chRearPost = createBeveledBox(0.16, 0.32, 0.14, 0.01, 1);
  chRearPost.translate(0.75, 0.65, 0);
  railGeos.push(chRearPost);
  const chBar = createCylinderX(0.075, 0.075, 1.32, 12);
  chBar.translate(1.3, 0.8, 0);
  recGeos.push(chBar);

  // Carry handle clamp cross-bolts
  railGeos.push(...createReceiverPins([[0.75, 0.56], [1.85, 0.56]], 0.22, 0.022));

  // Upper/lower takedown push-pins, FCG pins, safety selector, ejection port recess, forearm vent slots
  railGeos.push(
    ...createReceiverPins(
      [
        [1.95, 0.09],
        [-3.82, 0.09],
        [-1.08, -0.18],
        [-0.82, -0.18],
      ],
      0.49,
      0.026
    )
  );

  // Safety selector switch above pistol grip
  const safety = createBeveledBox(0.16, 0.055, 0.06, 0.006, 1);
  safety.rotateZ(0.25);
  safety.translate(-1.38, -0.06, 0.24);
  railGeos.push(safety);

  // Dark ejection port recess (+Z side)
  const ejectPort = createBeveledBox(1.18, 0.18, 0.06, 0.008, 1);
  ejectPort.translate(0.22, 0.27, 0.195);
  darkGeos.push(ejectPort);

  // Forearm side cooling/lightening vent slots (5 per side)
  for (let i = 0; i < 5; i++) {
    const slot = createBeveledBox(0.16, 0.11, 0.44, 0.006, 1);
    slot.translate(0.95 + i * 0.24, 0.28, 0);
    darkGeos.push(slot);
  }

  // Rear sling swivel
  railGeos.push(createSlingSwivel(-3.95, -0.35, 0, Math.PI / 2));

  receiverGroup.add(new THREE.Mesh(safeMerge(recGeos), mats.receiverMetal));
  receiverGroup.add(new THREE.Mesh(safeMerge(railGeos), mats.railAnodized));
  receiverGroup.add(new THREE.Mesh(safeMerge(darkGeos), mats.darkBore));

  // Textured rubberized sleeve on carry handle
  const chGrip = createCylinderX(0.088, 0.088, 0.88, 14);
  chGrip.translate(1.3, 0.8, 0);
  receiverGroup.add(new THREE.Mesh(chGrip, mats.polymerGrip));

  // Heavy rubber buttpad & rear monopod with knurled adjustment collar
  const padGeo = createBeveledBox(0.24, 0.96, 0.46, 0.025, 2);
  padGeo.translate(-4.2, -0.02, 0);
  receiverGroup.add(new THREE.Mesh(padGeo, mats.rubberPad));

  const monoGeos: THREE.BufferGeometry[] = [];
  const monoLeg = new THREE.CylinderGeometry(0.075, 0.065, 0.55, 12);
  monoLeg.translate(-3.75, -0.58, 0);
  monoGeos.push(monoLeg);
  const monoFoot = new THREE.CylinderGeometry(0.095, 0.085, 0.09, 14);
  monoFoot.translate(-3.75, -0.84, 0);
  monoGeos.push(monoFoot);
  const monoCollar = new THREE.CylinderGeometry(0.098, 0.098, 0.1, 14);
  monoCollar.translate(-3.75, -0.44, 0);
  monoGeos.push(monoCollar);
  receiverGroup.add(new THREE.Mesh(safeMerge(monoGeos), mats.barrelMetal));

  const triggerMesh = createTriggerMesh(-1.05, -0.34, mats);
  receiverGroup.add(triggerMesh);
  root.add(receiverGroup);

  // 2. Side Charging Handle & Bolt Carrier (`boltGroup`)
  const boltGroup = new THREE.Group();
  boltGroup.name = 'BoltCarrier';
  const boltBody = createBeveledBox(1.15, 0.18, 0.16, 0.012, 2);
  boltBody.translate(0.15, 0.24, 0.15);
  const boltGuide = createCylinderX(0.045, 0.045, 0.72, 10);
  boltGuide.translate(0.95, 0.25, 0.12);
  const boltStem = createBeveledBox(0.16, 0.08, 0.26, 0.012, 2);
  boltStem.translate(0.1, 0.22, 0.3);
  const boltKnob = new THREE.CylinderGeometry(0.085, 0.085, 0.16, 14);
  boltKnob.rotateX(Math.PI / 2);
  boltKnob.translate(0.1, 0.22, 0.42);
  boltGroup.add(
    new THREE.Mesh(safeMerge([boltBody, boltGuide, boltStem, boltKnob]), mats.boltChrome)
  );
  registerPart(root, boltGroup, new THREE.Vector3(0, 0.22, 0.65), explodeGroups);

  // 3. Fluted Heavy .50 BMG Barrel + Recoil Spring Guide Collar
  const barrelGroup = new THREE.Group();
  barrelGroup.name = 'FlutedBarrel';
  const bGeos: THREE.BufferGeometry[] = [];
  const collar = createCylinderX(0.2, 0.2, 0.65, 18);
  collar.translate(2.35, 0.22, 0);
  bGeos.push(collar);

  const springCollar = createKnurledRingX(0.215, 0.16, 14);
  springCollar.translate(2.58, 0.22, 0);
  bGeos.push(springCollar);

  const bbl = createCylinderX(0.14, 0.115, 5.15, 18);
  bbl.translate(4.95, 0.22, 0);
  bGeos.push(bbl);

  // Longitudinal fluting ribs along barrel
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3;
    const flute = createBeveledBox(3.6, 0.03, 0.03, 0.005, 1);
    flute.translate(4.65, 0.22 + Math.sin(ang) * 0.132, Math.cos(ang) * 0.132);
    bGeos.push(flute);
  }
  barrelGroup.add(new THREE.Mesh(safeMerge(bGeos), mats.barrelMetal));
  registerPart(root, barrelGroup, new THREE.Vector3(0.85, 0, 0), explodeGroups);

  // 4. Massive Arrowhead V-Shaped Tank Muzzle Brake with Dark Baffle Ports & .50 Bore
  const muzzleGroup = new THREE.Group();
  muzzleGroup.name = 'ArrowheadMuzzleBrake';
  const mGeos: THREE.BufferGeometry[] = [];
  const mDarkGeos: THREE.BufferGeometry[] = [];

  const mBase = createCylinderX(0.16, 0.16, 0.28, 16);
  mBase.translate(7.6, 0.22, 0);
  mGeos.push(mBase);

  const wedgeShape = new THREE.Shape();
  wedgeShape.moveTo(0, -0.28);
  wedgeShape.lineTo(0.88, -0.18);
  wedgeShape.lineTo(0.88, 0.18);
  wedgeShape.lineTo(0, 0.28);
  wedgeShape.closePath();

  const wedge = new THREE.ExtrudeGeometry(wedgeShape, {
    depth: 0.42,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  wedge.rotateX(Math.PI / 2);
  wedge.translate(7.68, 0.42, 0);
  mGeos.push(wedge);

  // Dark angled side baffle port cavities & .50 BMG bore
  for (const bx of [7.88, 8.24]) {
    const portCav = createBeveledBox(0.22, 0.28, 0.56, 0.01, 1);
    portCav.rotateY(0.18);
    portCav.translate(bx, 0.22, 0);
    mDarkGeos.push(portCav);
  }
  mDarkGeos.push(createMuzzleBore(8.58, 0.22, 0.088, 0.14));

  muzzleGroup.add(new THREE.Mesh(safeMerge(mGeos), mats.barrelMetal));
  muzzleGroup.add(new THREE.Mesh(safeMerge(mDarkGeos), mats.darkBore));
  registerPart(root, muzzleGroup, new THREE.Vector3(1.65, 0, 0), explodeGroups);

  // 5. Large .50 BMG 10-Round Box Magazine + Top Brass Cartridge
  const magGroup = new THREE.Group();
  magGroup.name = 'Magazine50BMG';
  const magBody = createBeveledBox(1.12, 1.38, 0.36, 0.018, 2);
  magBody.rotateZ(0.08);
  magBody.translate(0.12, -0.98, 0);
  const magRib = createBeveledBox(0.12, 1.24, 0.39, 0.008, 1);
  magRib.rotateZ(0.08);
  magRib.translate(-0.22, -0.98, 0);
  const magLip = createBeveledBox(1.18, 0.09, 0.4, 0.012, 1);
  magLip.rotateZ(0.08);
  magLip.translate(0.06, -1.66, 0);
  magGroup.add(new THREE.Mesh(safeMerge([magBody, magRib, magLip]), mats.steelMag));

  const round50 = createCylinderX(0.065, 0.055, 0.85, 12);
  round50.translate(0.18, -0.27, 0);
  magGroup.add(new THREE.Mesh(round50, mats.brassAccent));
  registerPart(root, magGroup, new THREE.Vector3(0.15, -1.05, 0), explodeGroups);

  // 6. Pistol Grip
  const gripGroup = new THREE.Group();
  gripGroup.name = 'PistolGrip';
  const gripMesh = new THREE.Mesh(createPistolGripGeometry(true), mats.polymerGrip);
  gripMesh.position.set(-1.42, -0.32, 0);
  gripGroup.add(gripMesh);
  registerPart(root, gripGroup, new THREE.Vector3(-0.15, -0.65, 0), explodeGroups);

  // 7. Tactical Scope
  const scope = buildTacticalScope(-1.15, 0.49, 2.85, mats);
  registerPart(root, scope, new THREE.Vector3(0, 0.85, 0), explodeGroups);

  const tipX = 8.65;
  const muzzleFlash = createSniperMuzzleFlash(tipX, 0.22, true);
  root.add(muzzleFlash);

  enableShadows(root);
  muzzleFlash.castShadow = false;
  muzzleFlash.receiveShadow = false;

  const box = new THREE.Box3().setFromObject(root);
  root.position.set(-(box.min.x + box.max.x) / 2, 0, 0);

  return {
    id: 'm82a1',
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

// ============================================================================
// 2. BOLT-ACTION SNIPERS: STEYR SSG 08, SIG SAUER SSG 3000, M40A5
// ============================================================================
function buildBoltActionSniper(
  id: 'ssg08' | 'ssg3000' | 'm40a5',
  mats: WeaponMaterialSet
): BuiltWeapon {
  const isSsg08 = id === 'ssg08';
  const isSsg3000 = id === 'ssg3000';
  const isM40 = id === 'm40a5';

  const root = new THREE.Group();
  root.name = `Weapon_${id.toUpperCase()}`;
  const explodeGroups: BuiltWeapon['explodeGroups'] = [];

  // 1. Cylindrical Precision Receiver + Top 20-MOA Picatinny Rail + Trigger Guard
  const receiverGroup = new THREE.Group();
  receiverGroup.name = 'PrecisionReceiver';
  const recGeos: THREE.BufferGeometry[] = [];
  const railGeos: THREE.BufferGeometry[] = [];
  const recDarkGeos: THREE.BufferGeometry[] = [];

  const recTube = createCylinderX(0.18, 0.18, 2.15, 20);
  recTube.translate(0.1, 0.16, 0);
  recGeos.push(recTube);

  const recBed = createBeveledBox(2.15, 0.26, 0.35, 0.015, 2);
  recBed.translate(0.1, -0.02, 0);
  recGeos.push(recBed);

  // Recoil lug under front of receiver
  const recoilLug = createBeveledBox(0.14, 0.16, 0.32, 0.008, 1);
  recoilLug.translate(1.06, -0.18, 0);
  recGeos.push(recoilLug);

  // Trigger guard & paddle mag release
  const tgBot = createBeveledBox(0.56, 0.04, 0.14, 0.006, 1);
  tgBot.translate(-0.52, -0.42, 0);
  recGeos.push(tgBot);
  const tgFront = createBeveledBox(0.045, 0.22, 0.14, 0.006, 1);
  tgFront.rotateZ(-0.18);
  tgFront.translate(-0.26, -0.32, 0);
  recGeos.push(tgFront);

  const magCatch = createBeveledBox(0.09, 0.14, 0.13, 0.006, 1);
  magCatch.rotateZ(-0.22);
  magCatch.translate(-0.19, -0.34, 0);
  railGeos.push(magCatch);

  // Dark ejection port recess on +Z side of receiver cylinder
  const ejectPort = createBeveledBox(0.86, 0.14, 0.06, 0.008, 1);
  ejectPort.translate(0.24, 0.17, 0.16);
  recDarkGeos.push(ejectPort);

  // Action bedding cross-screws, rear tang safety & left bolt-release catch
  railGeos.push(...createReceiverPins([[-0.82, -0.05], [0.92, -0.05]], 0.39, 0.022));

  const tangSafety = createBeveledBox(0.12, 0.05, 0.055, 0.005, 1);
  tangSafety.translate(-0.88, 0.2, 0.16);
  railGeos.push(tangSafety);

  const boltRelease = createBeveledBox(0.14, 0.07, 0.04, 0.005, 1);
  boltRelease.translate(-0.78, 0.15, -0.185);
  railGeos.push(boltRelease);

  // Full-length Picatinny rail (SSG 08 spans forend, M40A5 has elevated front EFR bridge!)
  const topRail = createPicatinnyRail(isSsg08 ? 3.8 : 2.1, 0.21, 0.065);
  topRail.translate(isSsg08 ? 0.9 : 0.1, 0.34, 0);
  railGeos.push(topRail);

  if (isM40) {
    // M40A5 signature Night-Vision Embedded Front Rail (EFR) ahead of scope + side rail & bolts
    const efrBridge = createBeveledBox(1.12, 0.22, 0.3, 0.012, 1);
    efrBridge.translate(1.85, 0.24, 0);
    railGeos.push(efrBridge);
    const efrRail = createPicatinnyRail(1.06, 0.21, 0.06);
    efrRail.translate(1.85, 0.36, 0);
    railGeos.push(efrRail);

    const efrSideRail = createBeveledBox(0.74, 0.1, 0.045, 0.005, 1);
    efrSideRail.translate(1.85, 0.24, 0.17);
    railGeos.push(efrSideRail);

    railGeos.push(...createReceiverPins([[1.48, 0.24], [1.85, 0.24], [2.22, 0.24]], 0.35, 0.018));
  }

  receiverGroup.add(new THREE.Mesh(safeMerge(recGeos), mats.receiverMetal));
  receiverGroup.add(new THREE.Mesh(safeMerge(railGeos), mats.railAnodized));
  receiverGroup.add(new THREE.Mesh(safeMerge(recDarkGeos), mats.darkBore));

  const triggerMesh = createTriggerMesh(-0.54, -0.2, mats);
  receiverGroup.add(triggerMesh);
  root.add(receiverGroup);

  // 2. Bolt Action Assembly (`boltGroup` — rotates & cycles back on fire!)
  const boltGroup = new THREE.Group();
  boltGroup.name = 'BoltAction';
  const boltGeos: THREE.BufferGeometry[] = [];

  const boltCyl = createCylinderX(0.098, 0.098, 1.05, 16);
  boltCyl.translate(-0.12, 0.16, 0.06);
  boltGeos.push(boltCyl);

  const boltShroud = createCylinderX(0.118, 0.118, 0.18, 16);
  boltShroud.translate(-0.68, 0.16, 0.06);
  boltGeos.push(boltShroud);

  const extractor = createBeveledBox(0.32, 0.028, 0.035, 0.004, 1);
  extractor.translate(0.24, 0.19, 0.145);
  boltGeos.push(extractor);

  const handleArm = createBeveledBox(0.09, 0.22, 0.26, 0.012, 2);
  handleArm.rotateX(0.45);
  handleArm.translate(-0.56, 0.09, 0.2);
  boltGeos.push(handleArm);

  const boltKnob = isSsg08
    ? createBeveledBox(0.11, 0.15, 0.11, 0.025, 2) // Steyr butter-knife/paddle knob
    : new THREE.SphereGeometry(0.095, 14, 10); // Badger / SIG tactical round knob
  boltKnob.translate(-0.58, -0.02, 0.33);
  boltGeos.push(boltKnob);

  boltGroup.add(new THREE.Mesh(safeMerge(boltGeos), mats.boltChrome));
  registerPart(root, boltGroup, new THREE.Vector3(-0.85, 0.22, 0.45), explodeGroups);

  // 3. Chassis / Tactical Stock & Forend
  const stockGroup = new THREE.Group();
  stockGroup.name = 'SniperChassisStock';
  const sPolyGeos: THREE.BufferGeometry[] = [];
  const sPolyGripGeos: THREE.BufferGeometry[] = [];
  const sMetalGeos: THREE.BufferGeometry[] = [];
  const sDarkGeos: THREE.BufferGeometry[] = [];

  if (isSsg08) {
    // Steyr SSG 08: Skeletonized Folding Stock + Adjustable Cheek Pad + Rear Monopod + Ventilated Forend
    const hinge = createBeveledBox(0.24, 0.38, 0.35, 0.012, 1);
    hinge.translate(-1.08, 0.0, 0);
    sMetalGeos.push(hinge);

    // Folding hinge pin & latch button
    const hingePin = new THREE.CylinderGeometry(0.035, 0.035, 0.41, 12);
    hingePin.translate(-1.08, 0.0, 0.16);
    sMetalGeos.push(hingePin);

    const upperBeam = createBeveledBox(2.45, 0.14, 0.24, 0.015, 2);
    upperBeam.translate(-2.4, 0.06, 0);
    sMetalGeos.push(upperBeam);

    const lowerStrut = createBeveledBox(2.35, 0.11, 0.18, 0.012, 2);
    lowerStrut.rotateZ(-0.24);
    lowerStrut.translate(-2.38, -0.4, 0);
    sMetalGeos.push(lowerStrut);

    const cheekPad = createBeveledBox(1.12, 0.18, 0.34, 0.03, 2);
    cheekPad.translate(-2.65, 0.22, 0);
    sPolyGeos.push(cheekPad);

    const buttFrame = createBeveledBox(0.28, 0.92, 0.3, 0.018, 2);
    buttFrame.translate(-3.68, -0.3, 0);
    sPolyGeos.push(buttFrame);

    // Dual buttpad steel guide rods
    for (const ry of [-0.08, -0.52]) {
      const rod = createCylinderX(0.032, 0.032, 0.28, 10);
      rod.translate(-3.76, ry, 0);
      sMetalGeos.push(rod);
    }

    // Rear extendable monopod with knurled locking collar & foot
    const mono = new THREE.CylinderGeometry(0.055, 0.055, 0.48, 12);
    mono.translate(-3.35, -0.82, 0);
    sMetalGeos.push(mono);
    const monoCollar = new THREE.CylinderGeometry(0.078, 0.078, 0.08, 14);
    monoCollar.translate(-3.35, -0.68, 0);
    sMetalGeos.push(monoCollar);
    const monoFoot = new THREE.CylinderGeometry(0.072, 0.072, 0.06, 14);
    monoFoot.translate(-3.35, -1.04, 0);
    sMetalGeos.push(monoFoot);

    // Ventilated SSG 08 chassis forend + 4 dark M-LOK cooling slots
    const forend = createBeveledBox(2.55, 0.34, 0.38, 0.028, 2);
    forend.translate(2.35, -0.02, 0);
    sPolyGeos.push(forend);

    for (let i = 0; i < 4; i++) {
      const mSlot = createBeveledBox(0.36, 0.075, 0.4, 0.005, 1);
      mSlot.translate(1.55 + i * 0.5, -0.02, 0);
      sDarkGeos.push(mSlot);
    }

    // QD sling cups & swivel
    sMetalGeos.push(createSlingSwivel(3.4, -0.18, 0, 0));

    // Contrasting polymerGrip pistol grip
    const grip = createPistolGripGeometry(true);
    grip.translate(-0.98, -0.2, 0);
    sPolyGripGeos.push(grip);
  } else if (isSsg3000) {
    // SIG Sauer SSG 3000: Real Open Thumbhole Target Stock + 4-Slot Vented Forearm
    const sShape = new THREE.Shape();
    sShape.moveTo(-0.95, 0.06);
    sShape.lineTo(-2.15, 0.06);
    sShape.lineTo(-2.35, 0.22); // raised target cheekpiece
    sShape.lineTo(-3.45, 0.18);
    sShape.lineTo(-3.75, 0.1);
    sShape.lineTo(-3.75, -0.85);
    sShape.lineTo(-2.25, -0.45);
    sShape.lineTo(-1.45, -0.85); // vertical target pistol grip bottom
    sShape.lineTo(-1.05, -0.85);
    sShape.lineTo(-0.95, -0.25);
    sShape.lineTo(3.55, -0.14);
    sShape.lineTo(3.55, 0.14);
    sShape.closePath();

    // Open thumbhole cutout inside the stock
    const thumbHole = new THREE.Path();
    thumbHole.moveTo(-1.44, -0.14);
    thumbHole.lineTo(-2.08, -0.12);
    thumbHole.lineTo(-2.22, -0.32);
    thumbHole.lineTo(-1.62, -0.62);
    thumbHole.lineTo(-1.4, -0.55);
    thumbHole.closePath();
    sShape.holes.push(thumbHole);

    const body = new THREE.ExtrudeGeometry(sShape, {
      depth: 0.34,
      bevelEnabled: true,
      bevelThickness: 0.032,
      bevelSize: 0.028,
      bevelSegments: 2,
    });
    body.translate(0, 0, -0.17);
    sPolyGeos.push(body);

    // Adjustable cheekpiece twin vertical guide posts & locking knob
    for (const px of [-2.65, -3.15]) {
      const post = new THREE.CylinderGeometry(0.032, 0.032, 0.16, 10);
      post.translate(px, 0.08, 0);
      sMetalGeos.push(post);
    }
    const cheekKnob = new THREE.CylinderGeometry(0.055, 0.055, 0.06, 12);
    cheekKnob.rotateX(Math.PI / 2);
    cheekKnob.translate(-2.9, -0.06, 0.2);
    sMetalGeos.push(cheekKnob);

    // 4 signature rectangular SSG 3000 cooling vents with dark inner recesses
    for (let i = 0; i < 4; i++) {
      const vx = 1.52 + i * 0.48;
      const vent = createBeveledBox(0.32, 0.11, 0.41, 0.006, 1);
      vent.translate(vx, 0.02, 0);
      sMetalGeos.push(vent);

      const ventDark = createBeveledBox(0.26, 0.065, 0.425, 0.004, 1);
      ventDark.translate(vx, 0.02, 0);
      sDarkGeos.push(ventDark);
    }

    sMetalGeos.push(createSlingSwivel(3.35, -0.15, 0, 0));
    sMetalGeos.push(createSlingSwivel(-3.55, -0.78, 0, 0));
  } else {
    // M40A5: McMillan A4 Tactical Stock with Saddle Cheekpiece + Textured Panels + QD Cups
    const a4Shape = new THREE.Shape();
    a4Shape.moveTo(-0.95, 0.06);
    a4Shape.lineTo(-1.95, 0.06);
    a4Shape.lineTo(-2.1, 0.24); // adjustable saddle cheekpiece
    a4Shape.lineTo(-3.3, 0.22);
    a4Shape.lineTo(-3.82, 0.14);
    a4Shape.lineTo(-3.82, -0.82);
    a4Shape.lineTo(-3.25, -0.82); // straight hook cut
    a4Shape.lineTo(-2.6, -0.48);
    a4Shape.lineTo(-1.42, -0.88); // vertical tactical grip
    a4Shape.lineTo(-1.06, -0.88);
    a4Shape.lineTo(-0.95, -0.25);
    a4Shape.lineTo(3.45, -0.14);
    a4Shape.lineTo(3.45, 0.14);
    a4Shape.closePath();

    const a4Body = new THREE.ExtrudeGeometry(a4Shape, {
      depth: 0.36,
      bevelEnabled: true,
      bevelThickness: 0.034,
      bevelSize: 0.028,
      bevelSegments: 2,
    });
    a4Body.translate(0, 0, -0.18);
    sPolyGeos.push(a4Body);

    // Contrasting stippled grip & forend panels
    const gripPanel = createBeveledBox(0.28, 0.46, 0.42, 0.014, 1);
    gripPanel.rotateZ(-0.34);
    gripPanel.translate(-1.22, -0.52, 0);
    sPolyGripGeos.push(gripPanel);

    const forePanel = createBeveledBox(1.55, 0.14, 0.425, 0.012, 1);
    forePanel.translate(2.25, -0.01, 0);
    sPolyGripGeos.push(forePanel);

    // Cheekpiece thumbwheels & flush-cup QD sling sockets
    for (const side of [-1, 1]) {
      const wheel = new THREE.CylinderGeometry(0.065, 0.065, 0.06, 12);
      wheel.rotateX(Math.PI / 2);
      wheel.translate(-2.7, 0.04, side * 0.21);
      sMetalGeos.push(wheel);

      const qdCup = new THREE.CylinderGeometry(0.045, 0.045, 0.04, 12);
      qdCup.rotateX(Math.PI / 2);
      qdCup.translate(-3.45, -0.2, side * 0.195);
      sDarkGeos.push(qdCup);
    }

    sMetalGeos.push(createSlingSwivel(3.25, -0.15, 0, 0));
  }

  // Rubber buttpad
  const pad = createBeveledBox(0.14, 0.96, 0.36, 0.02, 2);
  pad.translate(isSsg08 ? -3.86 : -3.88, isSsg08 ? -0.3 : -0.34, 0);
  stockGroup.add(new THREE.Mesh(pad, mats.rubberPad));
  stockGroup.add(new THREE.Mesh(safeMerge(sPolyGeos), mats.polymerFurniture));
  if (sPolyGripGeos.length > 0) {
    stockGroup.add(new THREE.Mesh(safeMerge(sPolyGripGeos), mats.polymerGrip));
  }
  if (sMetalGeos.length > 0) {
    stockGroup.add(new THREE.Mesh(safeMerge(sMetalGeos), mats.railAnodized));
  }
  if (sDarkGeos.length > 0) {
    stockGroup.add(new THREE.Mesh(safeMerge(sDarkGeos), mats.darkBore));
  }
  registerPart(root, stockGroup, new THREE.Vector3(-0.75, -0.35, 0), explodeGroups);

  // 4. Heavy Match Barrel + Chamber Collar + Muzzle Brake
  const barrelGroup = new THREE.Group();
  barrelGroup.name = 'MatchBarrel';
  const barrelLen = 5.05;
  const bChamber = createCylinderX(0.132, 0.118, 0.45, 18);
  bChamber.translate(1.38, 0.16, 0);
  const bbl = createCylinderX(0.112, 0.095, barrelLen, 18);
  bbl.translate(1.15 + barrelLen / 2, 0.16, 0);
  barrelGroup.add(new THREE.Mesh(safeMerge([bChamber, bbl]), mats.barrelMetal));
  registerPart(root, barrelGroup, new THREE.Vector3(0.7, 0, 0), explodeGroups);

  const muzzleGroup = new THREE.Group();
  muzzleGroup.name = 'SniperMuzzleBrake';
  const mStart = 1.15 + barrelLen;
  const mGeos: THREE.BufferGeometry[] = [];
  const mDarkGeos: THREE.BufferGeometry[] = [];
  let tipX = mStart + 0.65;

  if (isSsg08) {
    // Steyr multi-baffle stepped cylindrical brake
    const brakePts = [
      new THREE.Vector2(0.096, 0),
      new THREE.Vector2(0.145, 0.06),
      new THREE.Vector2(0.145, 0.22),
      new THREE.Vector2(0.115, 0.25),
      new THREE.Vector2(0.145, 0.3),
      new THREE.Vector2(0.145, 0.46),
      new THREE.Vector2(0.115, 0.49),
      new THREE.Vector2(0.145, 0.54),
      new THREE.Vector2(0.14, 0.68),
      new THREE.Vector2(0.095, 0.68),
    ];
    const bMesh = createLatheX(brakePts, 20);
    bMesh.translate(mStart, 0.16, 0);
    mGeos.push(bMesh);

    for (const bx of [mStart + 0.14, mStart + 0.38, mStart + 0.6]) {
      const slot = createBeveledBox(0.08, 0.16, 0.3, 0.004, 1);
      slot.translate(bx, 0.16, 0);
      mDarkGeos.push(slot);
    }
    tipX = mStart + 0.68;
  } else if (isSsg3000) {
    // 2-port rectangular match brake
    const collar = createCylinderX(0.125, 0.125, 0.18, 16);
    collar.translate(mStart + 0.09, 0.16, 0);
    mGeos.push(collar);
    const blk = createBeveledBox(0.48, 0.24, 0.28, 0.015, 2);
    blk.translate(mStart + 0.4, 0.16, 0);
    mGeos.push(blk);

    for (const bx of [mStart + 0.3, mStart + 0.5]) {
      const port = createBeveledBox(0.11, 0.15, 0.3, 0.005, 1);
      port.translate(bx, 0.16, 0);
      mDarkGeos.push(port);
    }
    tipX = mStart + 0.64;
  } else {
    // M40A5 SureFire-style stepped dual-chamber suppressor-mount brake
    const collar = createCylinderX(0.125, 0.125, 0.24, 16);
    collar.translate(mStart + 0.12, 0.16, 0);
    mGeos.push(collar);
    const chamber1 = createBeveledBox(0.2, 0.23, 0.25, 0.012, 1);
    chamber1.translate(mStart + 0.34, 0.16, 0);
    mGeos.push(chamber1);
    const chamber2 = createBeveledBox(0.18, 0.23, 0.25, 0.012, 1);
    chamber2.translate(mStart + 0.54, 0.16, 0);
    mGeos.push(chamber2);

    for (const bx of [mStart + 0.34, mStart + 0.54]) {
      const port = createBeveledBox(0.1, 0.14, 0.27, 0.004, 1);
      port.translate(bx, 0.16, 0);
      mDarkGeos.push(port);
    }
    tipX = mStart + 0.63;
  }

  mDarkGeos.push(createMuzzleBore(tipX, 0.16, 0.058, 0.1));
  muzzleGroup.add(new THREE.Mesh(safeMerge(mGeos), mats.barrelMetal));
  muzzleGroup.add(new THREE.Mesh(safeMerge(mDarkGeos), mats.darkBore));
  registerPart(root, muzzleGroup, new THREE.Vector3(1.4, 0, 0), explodeGroups);

  // 5. Sniper Magazine (10rd for SSG 08, 5rd for SSG 3000 & M40A5) + Visible Brass Round
  const magGroup = new THREE.Group();
  magGroup.name = 'SniperMagazine';
  const magH = isSsg08 ? 0.92 : 0.64;
  const magW = isSsg08 ? 0.92 : 0.78;
  const magBody = createBeveledBox(magW, magH, 0.26, 0.014, 2);
  magBody.translate(0.18, -0.25 - magH / 2, 0);
  const magRib = createBeveledBox(0.1, magH * 0.85, 0.285, 0.006, 1);
  magRib.translate(0.18, -0.26 - magH / 2, 0);
  const magBase = createBeveledBox(magW + 0.06, 0.07, 0.29, 0.01, 1);
  magBase.translate(0.18, -0.26 - magH, 0);
  magGroup.add(
    new THREE.Mesh(
      safeMerge([magBody, magRib, magBase]),
      isSsg08 ? mats.polymerMag : mats.steelMag
    )
  );

  const sniperRound = createCylinderX(0.044, 0.036, isSsg08 ? 0.68 : 0.56, 10);
  sniperRound.translate(0.18, -0.22, 0);
  magGroup.add(new THREE.Mesh(sniperRound, mats.brassAccent));
  registerPart(root, magGroup, new THREE.Vector3(0.1, -0.85, 0), explodeGroups);

  // 6. Tactical Scope
  const scope = buildTacticalScope(0.12, 0.38, 2.75, mats);
  registerPart(root, scope, new THREE.Vector3(0, 0.82, 0), explodeGroups);

  const muzzleFlash = createSniperMuzzleFlash(tipX + 0.05, 0.16, false);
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
    muzzleTipLocal: new THREE.Vector3(tipX, 0.16, 0),
    explodeGroups,
    metrics: countModelMetrics(root),
  };
}

export function buildSniperModel(id: SniperWeaponId, mats: WeaponMaterialSet): BuiltWeapon {
  if (id === 'm82a1') {
    return buildBarrettM82A1(mats);
  }
  return buildBoltActionSniper(id, mats);
}
