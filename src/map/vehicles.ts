import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CONTAINERS, VEHICLES, VehicleCondition, VehiclePlacement } from './layout';
import { TextureLibrary } from './mapBridge';
import { groundHeightAt } from './streets.js';
import { createCar } from '../vehicles/car.js';
import { createBus } from '../vehicles/bus.js';
import {
  createCargoTruck,
  createDumpTruck,
  createFlatbedTruck,
  createMilitaryTruck,
  createTankerTruck,
} from '../vehicles/heavy.js';
import { createWheel } from '../vehicles/parts.js';
import { getSharedVehicleMaterials } from '../vehicles/materials.js';

export interface VehicleBuildResult {
  group: THREE.Group;
  craneBeacon: THREE.Mesh | null;
  craneSpotLight: THREE.SpotLight | null;
  vehicleSpotLights: THREE.SpotLight[];
  disposables: (THREE.BufferGeometry | THREE.Material)[];
}

function makePaintMaterial(
  hex: string,
  condition: VehicleCondition,
  disposables: (THREE.BufferGeometry | THREE.Material)[],
): THREE.MeshStandardMaterial {
  const col = new THREE.Color(hex);
  if (condition === 'burned') {
    col.multiplyScalar(0.18);
  } else if (condition === 'rusty' || condition === 'wrecked' || condition === 'shot') {
    col.lerp(new THREE.Color('#7C4B2C'), 0.42);
  } else if (condition === 'overturned') {
    col.lerp(new THREE.Color('#8A6A42'), 0.3);
  }
  const mat = new THREE.MeshStandardMaterial({
    color: col,
    roughness: condition === 'intact' ? 0.45 : 0.85,
    metalness: condition === 'intact' ? 0.35 : 0.15,
  });
  disposables.push(mat);
  return mat;
}

function addContactShadow(
  parent: THREE.Group,
  w: number,
  l: number,
  planeGeo: THREE.BufferGeometry,
  mat: THREE.MeshBasicMaterial,
) {
  const shadow = new THREE.Mesh(planeGeo, mat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.038;
  shadow.scale.set(w * 1.15, l * 1.12, 1);
  parent.add(shadow);
}

function getWearForCondition(condition: VehicleCondition): number {
  switch (condition) {
    case 'intact':
    case 'open_door':
      return 0.15;
    case 'on_blocks':
      return 0.55;
    case 'rusty':
      return 0.72;
    case 'overturned':
      return 0.65;
    case 'wrecked':
    case 'shot':
      return 0.82;
    case 'burned':
      return 1.0;
    default:
      return 0.35;
  }
}

/**
 * Procedural vehicle generator:
 * - Passenger cars & off-roaders use detailed createCar() from src/vehicles/car.js
 * - City transit bus uses detailed createBus() from src/vehicles/bus.js
 * - Heavy/industrial vehicles use createWheel() from src/vehicles/parts.js
 */
export function createVehicle(
  spec: VehiclePlacement,
  texLib: TextureLibrary,
  shared: {
    boxGeo: THREE.BoxGeometry;
    planeGeo: THREE.PlaneGeometry;
    shadowMat: THREE.MeshBasicMaterial;
    headlightMat: THREE.MeshStandardMaterial;
    taillightMat: THREE.MeshStandardMaterial;
    crackedGlassMat: THREE.MeshStandardMaterial;
    vehicleMaterials: ReturnType<typeof getSharedVehicleMaterials>;
    renderer?: THREE.WebGLRenderer;
    isSoftwareGl: boolean;
  },
  disposables: (THREE.BufferGeometry | THREE.Material)[],
  indexSeed = 100,
): THREE.Group {
  if (
    spec.type === 'sedan' ||
    spec.type === 'hatchback' ||
    spec.type === 'wagon' ||
    spec.type === 'pickup' ||
    spec.type === 'suv' ||
    spec.type === 'jeep' ||
    spec.type === 'van'
  ) {
    const car = createCar({
      type: spec.type === 'van' ? 'minivan' : spec.type,
      color: spec.color,
      wear: getWearForCondition(spec.condition),
      condition: spec.condition,
      lightsOn: spec.condition === 'intact' && spec.id.startsWith('ct-'),
      glassImpacts: spec.glassImpacts ?? null,
      glassSeed: indexSeed * 43 + 11,
      seed: indexSeed * 37 + 17,
      renderer: shared.renderer ?? null,
      isSoftwareGl: shared.isSoftwareGl,
    });
    car.position.set(spec.x, spec.y ?? groundHeightAt(spec.x, spec.z), spec.z);
    car.rotation.y = spec.rotY;
    return car;
  }

  if (spec.type === 'bus') {
    const bus = createBus({
      color: spec.color,
      wear: getWearForCondition(spec.condition),
      condition: spec.condition,
      lightsOn: false,
      glassImpacts: spec.glassImpacts ?? null,
      glassSeed: indexSeed * 59 + 13,
      seed: indexSeed * 53 + 29,
      renderer: shared.renderer ?? null,
      isSoftwareGl: shared.isSoftwareGl,
    });
    bus.position.set(spec.x, spec.y ?? groundHeightAt(spec.x, spec.z), spec.z);
    bus.rotation.y = spec.rotY;
    return bus;
  }

  if (
    spec.type === 'tanker' ||
    spec.type === 'cargo' ||
    spec.type === 'truck' ||
    spec.type === 'dump' ||
    spec.type === 'flatbed' ||
    spec.type === 'military'
  ) {
    const heavyOpts = {
      color: spec.color,
      wear: getWearForCondition(spec.condition),
      condition: spec.condition,
      lightsOn: false,
      glassImpacts: spec.glassImpacts ?? (spec.condition === 'shot' ? 3 : spec.condition === 'wrecked' ? 2 : 0),
      glassSeed: indexSeed * 61 + 19,
      seed: indexSeed * 47 + 23,
      renderer: shared.renderer ?? null,
      isSoftwareGl: shared.isSoftwareGl,
    };
    const truck =
      spec.type === 'tanker'
        ? createTankerTruck(heavyOpts)
        : spec.type === 'dump'
          ? createDumpTruck(heavyOpts)
          : spec.type === 'flatbed'
            ? createFlatbedTruck(heavyOpts)
            : spec.type === 'military'
              ? createMilitaryTruck(heavyOpts)
              : createCargoTruck(heavyOpts);
    truck.position.set(spec.x, spec.y ?? groundHeightAt(spec.x, spec.z), spec.z);
    truck.rotation.y = spec.rotY;
    return truck;
  }

  // Industrial & utility vehicles (van, truck, forklift, excavator, mixer, tanker)
  const root = new THREE.Group();
  root.position.set(spec.x, spec.y ?? groundHeightAt(spec.x, spec.z), spec.z);
  root.rotation.y = spec.rotY;

  const paintMat = makePaintMaterial(spec.color, spec.condition, disposables);
  const glassMat =
    spec.condition === 'wrecked' || spec.condition === 'burned'
      ? shared.crackedGlassMat
      : texLib.darkGlassMat;

  const body = new THREE.Group();

  const addPart = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    rotX = 0,
    rotZ = 0,
  ) => {
    const m = new THREE.Mesh(shared.boxGeo, mat);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    if (rotX) m.rotation.x = rotX;
    if (rotZ) m.rotation.z = rotZ;
    m.castShadow = true;
    m.receiveShadow = true;
    body.add(m);
    return m;
  };

  if (spec.type === 'forklift') {
    const wheelR = 0.26;
    addPart(1.25, 0.85, 2.1, 0, wheelR + 0.42, 0.15, paintMat);
    addPart(1.25, 0.65, 0.55, 0, wheelR + 0.42, 1.05, texLib.tireRubberMat);
    for (const sx of [-0.52, 0.52]) {
      for (const sz of [-0.45, 0.55]) {
        addPart(0.07, 1.05, 0.07, sx, wheelR + 1.35, sz, texLib.tireRubberMat);
      }
    }
    addPart(1.12, 0.08, 1.1, 0, wheelR + 1.88, 0.05, texLib.tireRubberMat);
    addPart(0.1, 2.2, 0.12, -0.35, 1.25, -1.02, texLib.cleanSteelMat);
    addPart(0.1, 2.2, 0.12, 0.35, 1.25, -1.02, texLib.cleanSteelMat);
    addPart(0.9, 0.4, 0.08, 0, 0.45, -1.1, texLib.cleanSteelMat);
    addPart(0.12, 0.06, 1.15, -0.28, 0.18, -1.65, texLib.cleanSteelMat);
    addPart(0.12, 0.06, 1.15, 0.28, 0.18, -1.65, texLib.cleanSteelMat);

    for (const wx of [-0.56, 0.56]) {
      for (const wz of [-0.65, 0.72]) {
        const w = createWheel(wheelR, 0.2, 'steel', {
          side: wx < 0 ? -1 : 1,
          materials: shared.vehicleMaterials,
          includeBrake: false,
        });
        w.position.set(wx, wheelR, wz);
        body.add(w);
      }
    }
    addContactShadow(root, 1.4, 2.8, shared.planeGeo, shared.shadowMat);
  } else if (spec.type === 'excavator') {
    addPart(0.55, 0.55, 3.6, -0.95, 0.28, 0, texLib.tireRubberMat);
    addPart(0.55, 0.55, 3.6, 0.95, 0.28, 0, texLib.tireRubberMat);
    addPart(1.8, 0.35, 2.2, 0, 0.45, 0, texLib.cleanSteelMat);
    addPart(2.2, 1.1, 2.7, 0, 1.25, 0.25, paintMat);
    addPart(0.95, 1.45, 1.45, -0.55, 1.65, -0.25, paintMat);
    addPart(0.85, 0.95, 1.2, -0.55, 1.75, -0.35, glassMat);
    addPart(0.32, 0.42, 3.1, 0.35, 2.2, -1.5, paintMat, -0.55);
    addPart(0.26, 0.32, 2.4, 0.35, 1.9, -3.2, paintMat, 0.75);
    addPart(0.95, 0.65, 0.8, 0.35, 0.65, -3.7, texLib.cleanSteelMat);
    addContactShadow(root, 2.6, 5.0, shared.planeGeo, shared.shadowMat);
  } else if (spec.type === 'mixer' || spec.type === 'tanker') {
    const isMixer = spec.type === 'mixer';
    const wheelR = 0.5;
    addPart(2.1, 0.32, 7.2, 0, wheelR + 0.14, 0, texLib.tireRubberMat);
    addPart(2.2, 1.75, 2.0, 0, wheelR + 1.1, -2.55, paintMat);
    addPart(2.0, 0.7, 0.12, 0, wheelR + 1.45, -3.52, glassMat);

    if (isMixer) {
      const pts = [
        new THREE.Vector2(0.05, 0),
        new THREE.Vector2(0.95, 0.6),
        new THREE.Vector2(1.12, 1.8),
        new THREE.Vector2(0.92, 3.1),
        new THREE.Vector2(0.45, 3.85),
      ];
      const drumGeo = new THREE.LatheGeometry(pts, 14);
      const drum = new THREE.Mesh(drumGeo, texLib.concreteBarrierMat);
      drum.rotation.x = Math.PI / 2 + 0.26;
      drum.position.set(0, wheelR + 1.45, 2.5);
      drum.castShadow = true;
      drum.receiveShadow = true;
      body.add(drum);
      disposables.push(drumGeo);
    } else {
      const tankGeo = new THREE.CylinderGeometry(1.08, 1.08, 5.1, 14);
      tankGeo.rotateX(Math.PI / 2);
      const tank = new THREE.Mesh(tankGeo, texLib.rustySteelMat);
      tank.position.set(0, wheelR + 1.45, 1.05);
      tank.castShadow = true;
      tank.receiveShadow = true;
      body.add(tank);
      disposables.push(tankGeo);
    }

    for (const wx of [-1.02, 1.02]) {
      for (const wz of [-2.4, 1.3, 2.55]) {
        const w = createWheel(wheelR, 0.3, 'bus', {
          side: wx < 0 ? -1 : 1,
          materials: shared.vehicleMaterials,
          includeBrake: false,
        });
        w.position.set(wx, wheelR, wz);
        body.add(w);
      }
    }
    addContactShadow(root, 2.5, 7.6, shared.planeGeo, shared.shadowMat);
  }

  root.add(body);
  return root;
}

/**
 * Tall lattice Tower Crane anchored on A Site (NE corner) with counterweight,
 * jib boom, trolley, suspended steel cable & hook, and blinking warning beacon.
 */
export function createTowerCrane(
  x: number,
  z: number,
  texLib: TextureLibrary,
  disposables: (THREE.BufferGeometry | THREE.Material)[],
): { group: THREE.Group; beacon: THREE.Mesh; spot: THREE.SpotLight } {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.rotation.y = Math.PI * 0.72;

  const craneYellowMat = new THREE.MeshStandardMaterial({
    color: '#D4922A',
    roughness: 0.62,
    metalness: 0.35,
  });
  const beaconMat = new THREE.MeshBasicMaterial({ color: '#FF3A1F' });
  disposables.push(craneYellowMat, beaconMat);

  const baseGeo = new THREE.BoxGeometry(3.4, 0.8, 3.4);
  const baseMesh = new THREE.Mesh(baseGeo, texLib.concreteBarrierMat);
  baseMesh.position.y = 0.4;
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);
  disposables.push(baseGeo);

  const mastH = 17.5;
  const chordGeo = new THREE.BoxGeometry(0.16, mastH, 0.16);
  for (const cx of [-0.75, 0.75]) {
    for (const cz of [-0.75, 0.75]) {
      const m = new THREE.Mesh(chordGeo, craneYellowMat);
      m.position.set(cx, mastH / 2 + 0.8, cz);
      m.castShadow = true;
      group.add(m);
    }
  }
  const braceGeo = new THREE.BoxGeometry(1.55, 0.1, 0.1);
  for (let y = 2.0; y <= mastH; y += 2.0) {
    const b1 = new THREE.Mesh(braceGeo, craneYellowMat);
    b1.position.set(0, y, 0.75);
    const b2 = new THREE.Mesh(braceGeo, craneYellowMat);
    b2.position.set(0, y, -0.75);
    const b3 = new THREE.Mesh(braceGeo, craneYellowMat);
    b3.rotation.y = Math.PI / 2;
    b3.position.set(0.75, y, 0);
    const b4 = new THREE.Mesh(braceGeo, craneYellowMat);
    b4.rotation.y = Math.PI / 2;
    b4.position.set(-0.75, y, 0);
    group.add(b1, b2, b3, b4);
  }
  disposables.push(chordGeo, braceGeo);

  const cabGeo = new THREE.BoxGeometry(1.7, 2.0, 2.0);
  const cab = new THREE.Mesh(cabGeo, craneYellowMat);
  cab.position.set(1.2, mastH + 1.5, 0.4);
  cab.castShadow = true;
  const cabGlassGeo = new THREE.BoxGeometry(1.55, 1.1, 1.85);
  const cabGlass = new THREE.Mesh(cabGlassGeo, texLib.darkGlassMat);
  cabGlass.position.set(1.26, mastH + 1.75, 0.45);
  group.add(cab, cabGlass);
  disposables.push(cabGeo, cabGlassGeo);

  const apexGeo = new THREE.ConeGeometry(1.1, 3.6, 4);
  const apex = new THREE.Mesh(apexGeo, craneYellowMat);
  apex.rotation.y = Math.PI / 4;
  apex.position.set(0, mastH + 3.2, 0);
  group.add(apex);
  disposables.push(apexGeo);

  const jibLen = 20.5;
  const jibGeo = new THREE.BoxGeometry(1.1, 1.1, jibLen);
  const jib = new THREE.Mesh(jibGeo, craneYellowMat);
  jib.position.set(0, mastH + 1.9, jibLen / 2 - 4.5);
  jib.castShadow = true;
  group.add(jib);
  disposables.push(jibGeo);

  const cwGeo = new THREE.BoxGeometry(2.1, 1.6, 2.6);
  const cw = new THREE.Mesh(cwGeo, texLib.concreteBarrierMat);
  cw.position.set(0, mastH + 1.4, -5.8);
  cw.castShadow = true;
  group.add(cw);
  disposables.push(cwGeo);

  const trolleyZ = 12.0;
  const cableLen = 9.5;
  const cableGeo = new THREE.CylinderGeometry(0.035, 0.035, cableLen, 6);
  const cable = new THREE.Mesh(cableGeo, texLib.cleanSteelMat);
  cable.position.set(0, mastH + 1.4 - cableLen / 2, trolleyZ);
  const hookGeo = new THREE.BoxGeometry(0.55, 0.75, 0.35);
  const hook = new THREE.Mesh(hookGeo, craneYellowMat);
  hook.position.set(0, mastH + 1.4 - cableLen - 0.35, trolleyZ);
  hook.castShadow = true;
  group.add(cable, hook);
  disposables.push(cableGeo, hookGeo);

  const beaconGeo = new THREE.SphereGeometry(0.24, 10, 10);
  const beacon = new THREE.Mesh(beaconGeo, beaconMat);
  beacon.position.set(0, mastH + 5.1, 0);
  group.add(beacon);
  disposables.push(beaconGeo);

  const spot = new THREE.SpotLight('#FFD699', 26, 48, Math.PI / 4.5, 0.55, 1.5);
  spot.position.set(0, mastH + 1.1, 10);
  spot.target.position.set(0, 0, 13);
  group.add(spot, spot.target);

  return { group, beacon, spot };
}

/**
 * Builds all vehicles, tower crane, and corrugated shipping containers across the map.
 */
export function buildVehiclesAndContainers(
  texLib: TextureLibrary,
  renderer?: THREE.WebGLRenderer,
  isSoftwareGl = false,
): VehicleBuildResult {
  const group = new THREE.Group();
  group.name = 'VehiclesAndContainersGroup';
  const disposables: (THREE.BufferGeometry | THREE.Material)[] = [];

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const planeGeo = new THREE.PlaneGeometry(1, 1);

  const shadowMat = new THREE.MeshBasicMaterial({
    map: texLib.contactShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#FFF1CC',
    emissive: '#FFE099',
    emissiveIntensity: 0.25,
    roughness: 0.2,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: '#8C2318',
    emissive: '#D93824',
    emissiveIntensity: 0.15,
    roughness: 0.3,
  });
  const crackedGlassMat = new THREE.MeshStandardMaterial({
    color: '#465359',
    roughness: 0.65,
    metalness: 0.15,
  });

  disposables.push(boxGeo, planeGeo, shadowMat, headlightMat, taillightMat, crackedGlassMat);

  const vehicleMaterials = getSharedVehicleMaterials(renderer ?? null, isSoftwareGl, {
    enableTransmission: false,
    enableClearcoat: false,
  });

  const shared = {
    boxGeo,
    planeGeo,
    shadowMat,
    headlightMat,
    taillightMat,
    crackedGlassMat,
    vehicleMaterials,
    renderer,
    isSoftwareGl,
  };

  const vehicleSpotLights: THREE.SpotLight[] = [];

  VEHICLES.forEach((v, idx) => {
    const vGroup = createVehicle(v, texLib, shared, disposables, idx + 1);
    batchVehicleMeshes(vGroup, disposables);
    vGroup.traverse((obj) => {
      if ((obj as THREE.SpotLight).isSpotLight) {
        vehicleSpotLights.push(obj as THREE.SpotLight);
      }
      if ((obj as THREE.InstancedMesh).isInstancedMesh && obj.name === 'tire_tread_blocks') {
        obj.castShadow = false;
      }
    });
    vGroup.userData.devItem = {
      id: v.id,
      name: `${v.type} (${v.id})`,
      category: 'vehicle',
      colliderId: v.id,
      x: v.x,
      y: v.y ?? 0,
      z: v.z,
    };
    group.add(vGroup);
  });

  const cont6Geo = new THREE.BoxGeometry(2.45, 2.58, 6.0);
  const cont12Geo = new THREE.BoxGeometry(2.45, 2.58, 12.0);
  const lockBarGeo = new THREE.CylinderGeometry(0.03, 0.03, 2.35, 6);
  disposables.push(cont6Geo, cont12Geo, lockBarGeo);

  for (const c of CONTAINERS) {
    const cGroup = new THREE.Group();
    cGroup.position.set(c.x, c.y, c.z);
    cGroup.rotation.y = c.rotY;

    const key = `${c.color}_${c.rusty ? 1 : 0}`;
    const mat =
      texLib.containerMaterials.get(key) ??
      texLib.containerMaterials.values().next().value!;

    const mesh = new THREE.Mesh(c.length === 12 ? cont12Geo : cont6Geo, mat);
    mesh.position.y = 1.29;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    cGroup.add(mesh);

    for (const lx of [-0.32, 0.32]) {
      const bar = new THREE.Mesh(lockBarGeo, texLib.cleanSteelMat);
      bar.position.set(lx, 1.29, c.length / 2 + 0.03);
      cGroup.add(bar);
    }

    if (c.y === 0) {
      addContactShadow(cGroup, 2.5, c.length, planeGeo, shadowMat);
    }
    cGroup.userData.devItem = {
      id: c.id,
      name: `Container ${c.length}m (${c.id})`,
      category: 'container',
      colliderId: c.id,
      x: c.x,
      y: c.y,
      z: c.z,
    };
    group.add(cGroup);
  }

  const crane = createTowerCrane(47, -46, texLib, disposables);
  crane.group.userData.devItem = {
    id: 'a-crane-base',
    name: 'Tower Crane (A Site)',
    category: 'landmark',
    colliderId: 'a-crane-base',
    x: 47,
    y: 0,
    z: -46,
  };
  group.add(crane.group);

  return {
    group,
    craneBeacon: crane.beacon,
    craneSpotLight: crane.spot,
    vehicleSpotLights,
    disposables,
  };
}

function batchSubtreeByMaterial(root: THREE.Object3D, disposables: (THREE.BufferGeometry | THREE.Material)[]) {
  root.updateMatrixWorld(true);
  const invRoot = root.matrixWorld.clone().invert();
  const relMatrix = new THREE.Matrix4();
  const buckets = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; cast: boolean; recv: boolean }>();
  const removeMeshes: THREE.Mesh[] = [];

  root.traverse((obj) => {
    const m = obj as THREE.Mesh & { isInstancedMesh?: boolean };
    if (!m.isMesh || m.isInstancedMesh || !m.geometry || !m.material || Array.isArray(m.material)) return;
    const mat = m.material;
    const key = `${mat.uuid}_${m.castShadow ? 1 : 0}`;
    let b = buckets.get(key);
    if (!b) {
      b = { mat, geos: [], cast: m.castShadow, recv: m.receiveShadow };
      buckets.set(key, b);
    }
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    relMatrix.multiplyMatrices(invRoot, m.matrixWorld);
    g.applyMatrix4(relMatrix);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    for (const attr of Object.keys(g.attributes)) {
      if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
        g.deleteAttribute(attr);
      }
    }
    b.geos.push(g);
    removeMeshes.push(m);
  });

  if (removeMeshes.length < 4) return;
  for (const m of removeMeshes) {
    m.parent?.remove(m);
  }
  for (const { mat, geos, cast, recv } of buckets.values()) {
    if (geos.length === 0) continue;
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    if (merged.attributes.uv) merged.setAttribute('uv2', merged.attributes.uv.clone());
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = cast;
    mesh.receiveShadow = recv;
    root.add(mesh);
    disposables.push(merged);
  }
}

function batchVehicleMeshes(vGroup: THREE.Object3D, disposables: (THREE.BufferGeometry | THREE.Material)[]) {
  vGroup.updateMatrixWorld(true);
  const lods: THREE.LOD[] = [];
  vGroup.traverse((obj) => {
    const asLod = obj as THREE.LOD;
    if (asLod.isLOD && Array.isArray(asLod.levels)) {
      lods.push(asLod);
    }
  });
  if (lods.length > 0) {
    for (const lod of lods) {
      for (const lvl of lod.levels) {
        if (lvl.object) {
          batchSubtreeByMaterial(lvl.object, disposables);
        }
      }
    }
    return;
  }
  batchSubtreeByMaterial(vGroup, disposables);
}
