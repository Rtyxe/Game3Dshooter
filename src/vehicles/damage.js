import * as THREE from 'three';

function seededRand(seed) {
  let s = Math.abs(Math.floor(seed)) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

let sharedShardGeo = null;
function getShardGeometry() {
  if (sharedShardGeo) return sharedShardGeo;
  const shape = new THREE.Shape();
  shape.moveTo(-0.008, -0.006);
  shape.lineTo(0.01, -0.004);
  shape.lineTo(0.002, 0.011);
  shape.closePath();
  sharedShardGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.004,
    bevelEnabled: false,
  });
  sharedShardGeo.computeVertexNormals();
  return sharedShardGeo;
}

/**
 * Applies smooth, physically plausible collision denting & metal buckling to body panel vertices.
 *
 * @param {THREE.BufferGeometry} geo
 * @param {object} [options]
 */
export function applyBodyDamageDeformation(geo, options = {}) {
  const {
    dents = [], // [{ x, y, z, radius, depth, dirX, dirY, dirZ }]
    buckleFreq = 12,
  } = options;

  if (!dents || dents.length === 0) return geo;

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let px = pos.getX(i);
    let py = pos.getY(i);
    let pz = pos.getZ(i);

    for (const d of dents) {
      const dx = px - d.x;
      const dy = py - d.y;
      const dz = pz - d.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < d.radius) {
        const u = 1 - dist / d.radius;
        const falloff = u * u * (3 - 2 * u);
        const crease = Math.sin(pz * buckleFreq + py * 9.5) * 0.012 * falloff;
        const mag = d.depth * falloff + crease;
        px += (d.dirX ?? 0) * mag;
        py += (d.dirY ?? 0) * mag;
        pz += (d.dirZ ?? 0) * mag;
      }
    }

    pos.setXYZ(i, px, py, pz);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an InstancedMesh of scattered tempered-glass triangular shards resting inside the cabin
 * (along door sills, dashboard cowl, and seats) when side/rear glass is shattered or knocked out.
 *
 * @param {Array<{ x: number, y: number, z: number, rx: number, rz: number }>} zones
 * @param {object} sharedPool
 * @param {number} [seed=303]
 * @param {number} [countPerZone=26]
 * @returns {THREE.InstancedMesh | null}
 */
export function createGlassShatterShards(zones, sharedPool, seed = 303, countPerZone = 26) {
  if (!zones || zones.length === 0) return null;

  const totalCount = zones.length * countPerZone;
  const geo = getShardGeometry();
  const mat =
    sharedPool?.glassIntactMat ||
    new THREE.MeshPhysicalMaterial({
      color: '#CFE6E0',
      roughness: 0.12,
      metalness: 0.15,
      transparent: true,
      opacity: 0.65,
    });

  const mesh = new THREE.InstancedMesh(geo, mat, totalCount);
  mesh.name = 'glass_shatter_shards';

  const rand = seededRand(seed);
  const dummy = new THREE.Object3D();
  let idx = 0;

  for (const z of zones) {
    for (let i = 0; i < countPerZone; i++) {
      dummy.position.set(
        z.x + (rand() - 0.5) * z.rx * 2,
        z.y + rand() * 0.015,
        z.z + (rand() - 0.5) * z.rz * 2,
      );
      dummy.rotation.set(
        Math.PI * 0.5 + (rand() - 0.5) * 0.45,
        rand() * Math.PI * 2,
        (rand() - 0.5) * 0.4,
      );
      const s = 0.65 + rand() * 1.15;
      dummy.scale.set(s, s, 0.8 + rand() * 0.5);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx++, dummy.matrix);
    }
  }

  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/**
 * Generates deterministic collision dent descriptors for a vehicle by condition & dimensions.
 */
export function getConditionDents(condition, { halfW, halfL, beltY, height, seed = 101 }) {
  if (condition !== 'wrecked' && condition !== 'shot' && condition !== 'overturned') {
    return [];
  }
  const rand = seededRand(seed + 41);
  const dents = [];

  if (condition === 'wrecked') {
    // Primary front-left corner/fender impact + rear quarter crease
    dents.push({
      x: -halfW * 0.85,
      y: beltY * 0.68,
      z: -halfL * 0.72,
      radius: 0.85,
      depth: 0.14,
      dirX: 1,
      dirY: -0.18,
      dirZ: 0.3,
    });
    dents.push({
      x: halfW * 0.72,
      y: beltY * 0.76,
      z: halfL * 0.55,
      radius: 0.58,
      depth: 0.08,
      dirX: -1,
      dirY: -0.1,
      dirZ: -0.15,
    });
  } else if (condition === 'shot') {
    for (let i = 0; i < 4; i++) {
      const s = i % 2 === 0 ? -1 : 1;
      dents.push({
        x: s * halfW * 0.88,
        y: beltY * (0.48 + rand() * 0.42),
        z: (rand() - 0.5) * halfL * 1.3,
        radius: 0.34,
        depth: 0.045,
        dirX: -s,
        dirY: -0.08,
        dirZ: 0,
      });
    }
  } else if (condition === 'overturned') {
    dents.push({
      x: halfW * 0.6,
      y: height * 0.92,
      z: -halfL * 0.15,
      radius: 0.95,
      depth: 0.09,
      dirX: -0.35,
      dirY: -1,
      dirZ: 0,
    });
  }

  return dents;
}

/**
 * Generates localized rusted metal patches along lower wheel arches and rocker sills for rusty/wrecked vehicles.
 */
export function createRustEdgePatches({
  halfW,
  frontAxleZ,
  rearAxleZ,
  archR,
  clearance,
  rustySteelMat,
}) {
  const group = new THREE.Group();
  group.name = 'rust_edge_patches';
  const geos = [];

  for (const s of [-1, 1]) {
    // Rocker sill lower rust strip
    const sillLen = Math.max(0.6, rearAxleZ - frontAxleZ - archR * 2.15);
    const sill = new THREE.BoxGeometry(0.022, 0.055, sillLen);
    sill.translate(s * (halfW - 0.015), clearance + 0.035, (frontAxleZ + rearAxleZ) * 0.5);
    geos.push(sill);

    // Wheel arch lip corrosion
    for (const az of [frontAxleZ, rearAxleZ]) {
      const lip = new THREE.TorusGeometry(archR * 1.005, 0.016, 5, 12, Math.PI * 0.72);
      lip.rotateY(Math.PI / 2);
      lip.rotateX(0.24);
      lip.translate(s * (halfW - 0.012), clearance + 0.02, az);
      geos.push(lip);
    }
  }

  for (const g of geos) {
    const m = new THREE.Mesh(g, rustySteelMat);
    m.receiveShadow = true;
    group.add(m);
  }
  return group;
}
