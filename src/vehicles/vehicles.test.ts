import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createHeavyWheel, createWheel } from './parts.js';
import { CAR_SPECS, createCar } from './car.js';
import { createBus } from './bus.js';
import {
  createCargoTruck,
  createDumpTruck,
  createFlatbedTruck,
  createHeavyChassis,
  createMilitaryTruck,
  createTankerTruck,
} from './heavy.js';
import { generateCrackNetwork } from './glass.js';
import { applyBodyDamageDeformation, createGlassShatterShards } from './damage.js';
import { getSharedVehicleMaterials, setVehicleDustLevel } from './materials.js';

const REQUIRED_GROUPS = ['body', 'wheels', 'glass', 'lights', 'interior', 'undercarriage'];

test('generateCrackNetwork builds asymmetric radial/concentric cracks, stops at intersections, and Voronoi tempered cutouts', () => {
  const intact = generateCrackNetwork(512, 0, 101, { mode: 'intact' });
  assert.equal(intact.polylines.length, 0);

  const laminated = generateCrackNetwork(512, 3, 202, { glassType: 'laminated', mode: 'cracked' });
  assert.equal(laminated.impactPoints.length, 3);
  assert.ok(laminated.polylines.length >= 24, `Expected >=24 crack polylines across 3 impacts, got ${laminated.polylines.length}`);
  assert.ok(laminated.stoppedByIntersection > 0, 'Expected multi-impact radial cracks to terminate at intersecting cracks');

  const otherSeed = generateCrackNetwork(512, 3, 777, { glassType: 'laminated', mode: 'cracked' });
  assert.notDeepEqual(laminated.impactPoints[0], otherSeed.impactPoints[0], 'Different seeds must produce unique crack patterns');

  const tempered = generateCrackNetwork(512, 3, 303, { glassType: 'tempered', mode: 'shattered' });
  assert.ok(tempered.voronoiSeeds.length > 200, 'Expected dense Voronoi granule tessellation for tempered glass');
  assert.ok(tempered.voronoiSeeds.some((s) => s.dropped), 'Expected irregular dropout holes in shattered tempered glass');
});

test('damage.js applies vertex denting and generates InstancedMesh glass shatter shards', () => {
  const box = new THREE.BoxGeometry(1, 1, 1, 4, 4, 4);
  const beforeX = box.attributes.position.getX(0);
  applyBodyDamageDeformation(box, {
    dents: [{ x: beforeX, y: box.attributes.position.getY(0), z: box.attributes.position.getZ(0), radius: 1.5, depth: 0.2, dirX: -1 }],
  });
  assert.ok(box.attributes.position.getX(0) < beforeX, 'Expected vertex displacement inside dent radius');

  const shards = createGlassShatterShards([{ x: 0, y: 0.3, z: 0, rx: 0.2, rz: 0.3 }], {}, 55, 16);
  assert.ok(shards && shards.isInstancedMesh && shards.count === 16);
});

test('createWheel and createHeavyWheel build 3D tread blocks, rims, hubs, and support rimOnly mode', () => {
  const fullWheel = createWheel(0.325, 0.225, 'alloy5');
  assert.ok(fullWheel.getObjectByName('tire_tread_blocks'), 'Expected real 3D InstancedMesh tread blocks');
  assert.ok(fullWheel.children.length >= 5, 'Expected tire, tread blocks, rim, rotor, caliper');

  const bareRim = createWheel(0.325, 0.225, 'steel', { rimOnly: true });
  assert.equal(bareRim.children.length, 3, 'Expected rim, rotor, caliper without rubber tire');

  const heavyOuter = createHeavyWheel(0.52, 0.28, { side: 1 });
  assert.ok(heavyOuter.getObjectByName('tire_tread_blocks'), 'Expected 3D tread blocks on heavy truck wheel');
  assert.ok(heavyOuter.children.length >= 5, 'Expected tire, tread blocks, 10-hole rim, drum, oil hub cap');
});

test('createCar supports all 7 silhouettes (including minivan), multi-layer glass, and live dust uniform update', () => {
  for (const type of Object.keys(CAR_SPECS)) {
    const car = createCar({
      type,
      color: '#3A6588',
      wear: 0.25,
      dust: 0.3,
      condition: 'intact',
      glassImpacts: 2,
      lightsOn: false,
    });
    for (const grpName of REQUIRED_GROUPS) {
      assert.ok(car.getObjectByName(grpName), `Missing group "${grpName}" on ${type}`);
    }
    const wheelsGrp = car.getObjectByName('wheels')!;
    const expectedWheels = type === 'suv' || type === 'jeep' ? 5 : 4;
    assert.equal(wheelsGrp.children.length, expectedWheels, `${type} wheel count`);

    // Layer 1 base panes (4 on pickup, 6 on 4-door vehicles; Layer 2 adds +N in browser Canvas2D)
    const glassGrp = car.getObjectByName('glass')!;
    assert.ok(glassGrp.children.length >= 4, `${type} should have glass panes when impacts > 0`);

    assert.ok(car.userData.triangleCount >= 3000, `${type} should retain multi-part silhouette, got ${car.userData.triangleCount}`);
    assert.ok(car.userData.triangleCount <= 9000, `${type} should stay within optimized poly budget, got ${car.userData.triangleCount}`);

    car.userData.setLights(true);
    assert.ok(car.userData.lightRefs.headlightMat.emissiveIntensity > 1.5);
    car.userData.setLights(false);
    assert.ok(car.userData.lightRefs.headlightMat.emissiveIntensity < 0.3);

    setVehicleDustLevel(car, 0.85);
    let dustMesh: THREE.Mesh | undefined;
    car.traverse((c) => {
      if ((c as THREE.Mesh).isMesh && (c as THREE.Mesh).material) {
        const m = (c as THREE.Mesh).material as THREE.Material;
        if (m.userData?.dustUniforms?.uDustLevel) dustMesh = c as THREE.Mesh;
      }
    });
    assert.ok(dustMesh, 'Expected at least one mesh with dustUniforms');
    assert.equal((dustMesh.material as THREE.Material).userData.dustUniforms.uDustLevel.value, 0.85);
  }
});

test('createCar handles all wear/damage conditions including on_blocks, burned, wrecked, open_door, and overturned', () => {
  const onBlocks = createCar({ type: 'sedan', condition: 'on_blocks' });
  assert.equal(onBlocks.getObjectByName('wheels')!.children.length, 0);

  const burned = createCar({ type: 'hatchback', condition: 'burned' });
  assert.equal(burned.getObjectByName('glass')!.children.length, 0, 'Burned car has no glass');
  burned.userData.setLights(true);
  assert.equal(burned.userData.lightRefs.headlightMat.emissiveIntensity, 0);

  const wrecked = createCar({ type: 'pickup', condition: 'wrecked' });
  assert.equal(wrecked.getObjectByName('wheels')!.children.length, 3, 'Wrecked car has 1 missing wheel on cinder block');
  assert.ok(wrecked.getObjectByName('open_driver_door'), 'Wrecked car has open hinged driver door');

  const openDoor = createCar({ type: 'sedan', condition: 'open_door' });
  assert.ok(openDoor.getObjectByName('open_driver_door'), 'open_door car has hinged driver door');

  const overturned = createCar({ type: 'wagon', condition: 'overturned' });
  const lod0 = overturned.getObjectByName('lod0_chassis')!;
  assert.ok(Math.abs(lod0.rotation.z - Math.PI) < 0.2, 'Overturned car should be flipped on roof');
});

test('createBus builds 10.8m bus with dual rear wheels, multi-layer glass, and overturned/burned states', () => {
  const bus = createBus({ condition: 'intact', wear: 0.2, glassImpacts: 2 });
  for (const grpName of REQUIRED_GROUPS) {
    assert.ok(bus.getObjectByName(grpName), `Missing group "${grpName}" on bus`);
  }
  assert.equal(bus.getObjectByName('wheels')!.children.length, 6, 'Bus has 2 front + 4 dual rear wheels');
  assert.ok(bus.userData.dimensions.length >= 10, 'Bus length >= 10m');
  assert.ok(bus.userData.triangleCount >= 4000 && bus.userData.triangleCount <= 12000, `Unexpected bus tri count: ${bus.userData.triangleCount}`);

  const overturnedBus = createBus({ condition: 'overturned' });
  const lod0 = overturnedBus.getObjectByName('lod0_bus')!;
  assert.ok(Math.abs(lod0.rotation.z - Math.PI / 2) < 0.15, 'Overturned bus should lie on its side');
  assert.ok(overturnedBus.userData.collider.halfW > 1.4, 'Overturned collider width swaps to bus height');

  const burnedBus = createBus({ condition: 'burned' });
  assert.equal(burnedBus.getObjectByName('glass')!.children.length, 0);
});

test('createHeavyChassis and all 5 heavy trucks build I-beam frames, dual rear wheels, multi-layer glass, and stay in triangle budget', () => {
  const ch3 = createHeavyChassis(3, 4.6, { materials: getSharedVehicleMaterials(null, false) });
  // 2 front + 8 dual rear + 1 under-chassis spare = 11 wheels
  assert.equal(ch3.wheelsGroup.children.length, 11);

  const factories = [
    { fn: createTankerTruck, type: 'tanker', wheels: 11 },
    { fn: createCargoTruck, type: 'cargo', wheels: 11 },
    { fn: createDumpTruck, type: 'dump', wheels: 11 },
    { fn: createFlatbedTruck, type: 'flatbed', wheels: 7 }, // 2-axle: 2 front + 4 dual rear + 1 spare
    { fn: createMilitaryTruck, type: 'military', wheels: 11 },
  ];

  for (const { fn, type, wheels } of factories) {
    const truck = fn({ condition: 'rusty', wear: 0.4, glassImpacts: 2 });
    assert.equal(truck.userData.vehicleType, type);
    for (const grpName of REQUIRED_GROUPS) {
      assert.ok(truck.getObjectByName(grpName), `Missing group "${grpName}" on ${type}`);
    }
    assert.equal(truck.getObjectByName('wheels')!.children.length, wheels, `${type} wheel + spare count`);
    assert.ok(
      truck.userData.triangleCount >= 4000 && truck.userData.triangleCount <= 15000,
      `${type} triangle count out of expected optimized range: ${truck.userData.triangleCount}`,
    );

    truck.userData.setLights(true);
    assert.ok(truck.userData.lightRefs.headlightMat.emissiveIntensity > 1.5);
    truck.userData.setLights(false);
    assert.ok(truck.userData.lightRefs.headlightMat.emissiveIntensity < 0.3);
  }
});
