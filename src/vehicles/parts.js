import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const wheelGeoCache = new Map();
const partGeoCache = new Map();

/**
 * Ensures geometry has position, normal, uv, and uv2 (for aoMap) before merging.
 */
export function normalizeForMerge(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.attributes.normal) {
    g.computeVertexNormals();
  }
  const posCount = g.attributes.position.count;
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(posCount * 2), 2));
  }
  if (!g.attributes.uv2) {
    g.setAttribute('uv2', g.attributes.uv.clone());
  }
  if (g.attributes.tangent) {
    g.deleteAttribute('tangent');
  }
  return g;
}

/**
 * Safely merges an array of BufferGeometries into one draw call.
 */
export function mergeNormalized(geos) {
  if (!geos || geos.length === 0) return null;
  if (geos.length === 1) return normalizeForMerge(geos[0]);
  const normalized = geos.map(normalizeForMerge);
  const merged = BufferGeometryUtils.mergeGeometries(normalized, false);
  for (const ng of normalized) ng.dispose();
  return merged;
}

/**
 * Creates a rounded-profile tire carcass LatheGeometry with molded circumferential grooves
 * (no fuzzy noise bump maps!), rotated so its axle lies along X.
 */
function getTireGeometry(radius, width, flat = false, radialSegs = 12, simplified = false) {
  const key = `tire_v6_${radius.toFixed(3)}_${width.toFixed(3)}_${flat ? 1 : 0}_${radialSegs}_${simplified ? 1 : 0}`;
  if (wheelGeoCache.has(key)) return wheelGeoCache.get(key);

  const rimR = radius * 0.56;
  const hw = width * 0.5;
  const crownR = radius * (simplified ? 1.0 : 0.976); // blocks sit proudly on top up to full radius
  const bulgeW = hw * (flat ? 1.12 : 1.03);

  const pts = simplified
    ? [
        new THREE.Vector2(rimR * 0.98, -hw * 0.82),
        new THREE.Vector2(crownR, -hw * 0.7),
        new THREE.Vector2(crownR, hw * 0.7),
        new THREE.Vector2(rimR * 0.98, hw * 0.82),
      ]
    : [
        // Clean 8-point rounded carcass profile (rim bead -> bulge -> shoulder -> crown)
        new THREE.Vector2(rimR * 0.98, -hw * 0.82),
        new THREE.Vector2(radius * 0.8, -bulgeW),
        new THREE.Vector2(radius * 0.94, -hw * 0.86),
        new THREE.Vector2(crownR, -hw * 0.6),
        new THREE.Vector2(crownR, hw * 0.6),
        new THREE.Vector2(radius * 0.94, hw * 0.86),
        new THREE.Vector2(radius * 0.8, bulgeW),
        new THREE.Vector2(rimR * 0.98, hw * 0.82),
      ];

  const geo = new THREE.LatheGeometry(pts, radialSegs);
  geo.rotateZ(Math.PI / 2);

  if (flat) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < -radius * 0.52) {
        const excess = -radius * 0.52 - y;
        pos.setY(i, -radius * 0.52 - excess * 0.35);
        pos.setX(i, pos.getX(i) * 1.12);
        pos.setZ(i, pos.getZ(i) * 1.06);
      }
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  geo.computeBoundingSphere();
  wheelGeoCache.set(key, geo);
  return geo;
}

/**
 * Generates real 3D tread lug block geometry (8-tri open-bottom wedge for InstancedMesh).
 */
function getTreadBlockGeometry(lugW, lugH, lugL) {
  const key = `lug_v3_${lugW.toFixed(3)}_${lugH.toFixed(3)}_${lugL.toFixed(3)}`;
  if (wheelGeoCache.has(key)) return wheelGeoCache.get(key);

  const hw = lugW * 0.46;
  const hl = lugL * 0.48;
  const topW = hw * 0.84;
  const topL = hl * 0.84;
  const y0 = -lugH * 0.15;
  const y1 = lugH * 0.75;

  // 4 side quads + 1 top quad = 10 tris (no hidden bottom face)
  const positions = new Float32Array([
    // Top face
    -topW, y1, -topL, -topW, y1, topL, topW, y1, topL,
    -topW, y1, -topL, topW, y1, topL, topW, y1, -topL,
    // Front (+Z)
    -hw, y0, hl, hw, y0, hl, topW, y1, topL,
    -hw, y0, hl, topW, y1, topL, -topW, y1, topL,
    // Back (-Z)
    hw, y0, -hl, -hw, y0, -hl, -topW, y1, -topL,
    hw, y0, -hl, -topW, y1, -topL, topW, y1, -topL,
    // Left (-X)
    -hw, y0, -hl, -hw, y0, hl, -topW, y1, topL,
    -hw, y0, -hl, -topW, y1, topL, -topW, y1, -topL,
    // Right (+X)
    hw, y0, hl, hw, y0, -hl, topW, y1, -topL,
    hw, y0, hl, topW, y1, -topL, topW, y1, topL,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  wheelGeoCache.set(key, geo);
  return geo;
}

/**
 * Creates an InstancedMesh of physical 3D tread blocks arranged in zigzag/chevron rows around the tire circumference.
 */
function createTireTreadBlocksMesh(radius, width, flat, style, material) {
  const isHeavy = style === 'heavy' || style === 'bus' || style === 'offroad';
  const pitches = isHeavy ? 10 : 8;
  const rows = 2;
  const total = pitches * rows;

  const blockH = isHeavy ? Math.max(0.014, radius * 0.036) : Math.max(0.008, radius * 0.024);
  const blockW = (width * 0.72) / rows - 0.01;
  const blockL = ((Math.PI * 2 * radius) / pitches) * 0.58;
  const baseR = radius * 0.976 + blockH * 0.35;

  const blockGeo = getTreadBlockGeometry(blockW, blockH, blockL);
  const inst = new THREE.InstancedMesh(blockGeo, material, total);
  inst.name = 'tire_tread_blocks';
  inst.castShadow = true;

  const dummy = new THREE.Object3D();
  const rowOffsets = [-0.22, 0.22];
  let idx = 0;

  for (let p = 0; p < pitches; p++) {
    const baseTheta = (p / pitches) * Math.PI * 2;
    for (let r = 0; r < rows; r++) {
      // Stagger left vs right shoulder lugs + chevron skew angle
      const phase = (r % 2) * (Math.PI / pitches);
      const theta = baseTheta + phase;
      const py = Math.cos(theta) * baseR;
      const pz = Math.sin(theta) * baseR;
      const px = rowOffsets[r] * width;

      if (flat && py < -radius * 0.62) {
        dummy.position.set(px, -radius * 0.62, pz);
        dummy.scale.set(1, 0.25, 1);
      } else {
        dummy.position.set(px, py, pz);
        dummy.scale.set(1, 1, 1);
      }

      // Orient block radially outward around X axis, then skew slightly for chevron tread grip
      dummy.rotation.set(theta, 0, 0);
      const chevronYaw = r === 0 ? -0.24 : 0.24;
      dummy.rotateY(chevronYaw);
      dummy.updateMatrix();
      inst.setMatrixAt(idx++, dummy.matrix);
    }
  }

  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere();
  return inst;
}

/**
 * Creates a cached alloy, steel, offroad, bus, or heavy truck rim geometry oriented with axle along X.
 */
function getRimGeometry(rimR, width, style = 'alloy5', simplified = false) {
  const key = `rim_v4_${rimR.toFixed(3)}_${width.toFixed(3)}_${style}_${simplified ? 1 : 0}`;
  if (wheelGeoCache.has(key)) return wheelGeoCache.get(key);

  const hw = width * 0.42;
  if (simplified) {
    // Ultra-light LOD1 rim: concave dished cylinder + hub cap (~64 tris)
    const barrel = new THREE.CylinderGeometry(rimR * 1.01, rimR * 1.01, hw * 1.85, 10, 1, false);
    barrel.rotateZ(Math.PI / 2);
    const merged = mergeNormalized([barrel]);
    barrel.dispose();
    merged.computeBoundingSphere();
    wheelGeoCache.set(key, merged);
    return merged;
  }

  const pieces = [];

  // 1. Deep-dish rim barrel via LatheGeometry (clean 5-point profile, 12 radial segs)
  const barrelPts = [
    new THREE.Vector2(rimR * 0.86, -hw),
    new THREE.Vector2(rimR * 1.03, -hw),
    new THREE.Vector2(rimR * 1.03, hw),
    new THREE.Vector2(rimR * 0.84, hw),
    new THREE.Vector2(rimR * 0.86, -hw),
  ];
  const barrel = new THREE.LatheGeometry(barrelPts, 10);
  barrel.rotateZ(Math.PI / 2);
  pieces.push(barrel);

  // 2. Center hub cylinder / heavy reduction cap
  const isHeavyDish = style === 'heavy' || style === 'bus';
  const hubR = isHeavyDish ? rimR * 0.36 : rimR * 0.27;
  const hub = new THREE.CylinderGeometry(hubR, hubR * 1.1, width * (isHeavyDish ? 0.44 : 0.32), 8);
  hub.rotateZ(Math.PI / 2);
  hub.translate(hw * (isHeavyDish ? 0.32 : 0.26), 0, 0);
  pieces.push(hub);

  if (style === 'steel' || style === 'bus' || style === 'offroad' || style === 'heavy') {
    const holeCount = style === 'heavy' ? 6 : 5;
    const dishShape = new THREE.Shape();
    dishShape.absarc(0, 0, rimR * 0.9, 0, Math.PI * 2, false);

    const holeOrbit = rimR * 0.64;
    const holeRadius = style === 'heavy' ? rimR * 0.12 : style === 'bus' ? rimR * 0.135 : rimR * 0.15;
    for (let i = 0; i < holeCount; i++) {
      const a = (i / holeCount) * Math.PI * 2;
      const hole = new THREE.Path();
      hole.absarc(Math.cos(a) * holeOrbit, Math.sin(a) * holeOrbit, holeRadius, 0, Math.PI * 2, true);
      dishShape.holes.push(hole);
    }

    const dish = new THREE.ExtrudeGeometry(dishShape, {
      depth: width * 0.08,
      bevelEnabled: false,
      curveSegments: 2,
    });
    dish.rotateY(Math.PI / 2);
    dish.translate(isHeavyDish ? -hw * 0.12 : hw * 0.32, 0, 0);
    pieces.push(dish);
  } else {
    // Sculpted 5/6-spoke alloy wheel
    const spokeCount = style === 'alloy6' ? 6 : 5;
    const spokeLen = rimR * 0.68;
    const spokeW = rimR * 0.135;
    for (let i = 0; i < spokeCount; i++) {
      const ang = (i / spokeCount) * Math.PI * 2;
      const spoke = new THREE.BoxGeometry(width * 0.09, spokeLen, spokeW);
      spoke.translate(hw * 0.44, rimR * 0.5, 0);
      spoke.rotateX(ang);
      pieces.push(spoke);
    }
  }

  // 3. Lug bolts / wheel nuts ring (12-tri BoxGeometry nuts)
  const lugCount = style === 'heavy' ? 6 : style === 'bus' ? 6 : style === 'alloy6' || style === 'offroad' ? 6 : 5;
  const lugOrbit = hubR * (isHeavyDish ? 0.96 : 0.72);
  const lugLen = isHeavyDish ? 0.036 : 0.026;
  const lugD = isHeavyDish ? 0.024 : 0.018;
  for (let i = 0; i < lugCount; i++) {
    const a = (i / lugCount) * Math.PI * 2;
    const lug = new THREE.BoxGeometry(lugLen, lugD, lugD);
    lug.translate(hw * (isHeavyDish ? 0.38 : 0.56), Math.cos(a) * lugOrbit, Math.sin(a) * lugOrbit);
    pieces.push(lug);
  }

  const merged = mergeNormalized(pieces);
  for (const p of pieces) p.dispose();
  merged.computeBoundingSphere();
  wheelGeoCache.set(key, merged);
  return merged;
}

/**
 * Functional passenger/van/bus wheel factory with physical 3D tread lugs, sculpted rim, lug bolts, hub, brake rotor & caliper.
 *
 * @param {number} radius Wheel outer radius in meters
 * @param {number} width Tire section width in meters
 * @param {'alloy5' | 'alloy6' | 'steel' | 'offroad' | 'bus' | 'heavy'} [style='alloy5']
 * @param {object} [options]
 * @returns {THREE.Group}
 */
export function createWheel(radius = 0.325, width = 0.225, style = 'alloy5', options = {}) {
  const {
    side = 1,
    flat = false,
    rimOnly = false,
    materials = null,
    includeBrake = true,
    includeTreadBlocks = true,
    detail = 'lod0',
  } = options;

  const isLod1 = detail === 'lod1';
  const wheelGroup = new THREE.Group();
  wheelGroup.name = 'wheel';

  const tireMat =
    materials?.tireRubberMat ||
    new THREE.MeshStandardMaterial({ color: '#1D1E20', roughness: 0.86, metalness: 0.04 });

  const treadMat =
    materials?.tireTreadMat ||
    new THREE.MeshStandardMaterial({ color: '#18191B', roughness: 0.88, metalness: 0.04 });

  const rimMat = rimOnly
    ? materials?.scorchedRimMat ||
      new THREE.MeshStandardMaterial({ color: '#2D2724', roughness: 0.88, metalness: 0.35 })
    : style === 'heavy'
      ? materials?.heavyRimMat ||
        new THREE.MeshStandardMaterial({ color: '#8C9298', roughness: 0.38, metalness: 0.76 })
      : style === 'steel' || style === 'bus'
        ? materials?.steelRimMat ||
          new THREE.MeshStandardMaterial({ color: '#787F86', roughness: 0.42, metalness: 0.72 })
        : materials?.alloyRimMat ||
          new THREE.MeshStandardMaterial({ color: '#CFD5DA', roughness: 0.2, metalness: 0.9 });

  const rimR = radius * 0.57;

  if (!rimOnly) {
    const tireGeo = getTireGeometry(radius, width, flat, isLod1 ? 10 : 12, isLod1);
    const tireMesh = new THREE.Mesh(tireGeo, tireMat);
    tireMesh.castShadow = true;
    tireMesh.receiveShadow = true;
    wheelGroup.add(tireMesh);

    if (includeTreadBlocks && !isLod1) {
      const blocks = createTireTreadBlocksMesh(radius, width, flat, style, treadMat);
      wheelGroup.add(blocks);
    }
  }

  const rimGeo = getRimGeometry(rimR, width, style, isLod1);
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  if (side < 0) {
    rimMesh.rotation.y = Math.PI;
  }
  rimMesh.castShadow = true;
  rimMesh.receiveShadow = true;
  wheelGroup.add(rimMesh);

  if (includeBrake && !isLod1) {
    const rotorKey = `rotor_v3_${rimR.toFixed(3)}`;
    let rotorGeo = wheelGeoCache.get(rotorKey);
    if (!rotorGeo) {
      rotorGeo = new THREE.CylinderGeometry(rimR * 0.72, rimR * 0.72, 0.026, 10);
      rotorGeo.rotateZ(Math.PI / 2);
      wheelGeoCache.set(rotorKey, rotorGeo);
    }
    const rotorMat =
      materials?.brakeRotorMat ||
      new THREE.MeshStandardMaterial({ color: '#8F959B', roughness: 0.32, metalness: 0.84 });
    const rotor = new THREE.Mesh(rotorGeo, rotorMat);
    rotor.position.x = -side * width * 0.18;
    wheelGroup.add(rotor);

    const calKey = `caliper_${rimR.toFixed(3)}`;
    let calGeo = wheelGeoCache.get(calKey);
    if (!calGeo) {
      calGeo = new THREE.BoxGeometry(0.055, rimR * 0.34, rimR * 0.24);
      wheelGeoCache.set(calKey, calGeo);
    }
    const calMat =
      materials?.caliperMat ||
      new THREE.MeshStandardMaterial({ color: '#B53324', roughness: 0.44, metalness: 0.34 });
    const caliper = new THREE.Mesh(calGeo, calMat);
    caliper.position.set(-side * width * 0.18, rimR * 0.46, rimR * 0.32);
    wheelGroup.add(caliper);
  }

  if (flat) {
    wheelGroup.position.y = -radius * 0.14;
  }

  return wheelGroup;
}

/**
 * Heavy-duty truck wheel factory (`createHeavyWheel`):
 * - Deep profiled carcass + 3D chevron/zigzag tread blocks via InstancedMesh (ZERO noise bump fur!)
 * - 8-hole stamped steel wheel with hex nuts, reduction hub & oil-sight cap, and brake drum.
 */
export function createHeavyWheel(radius = 0.52, width = 0.3, options = {}) {
  const {
    side = 1,
    flat = false,
    rimOnly = false,
    materials = null,
    includeBrake = true,
    includeTreadBlocks = true,
    isDualInner = false,
    detail = 'lod0',
  } = options;

  const isLod1 = detail === 'lod1';
  const group = createWheel(radius, width, 'heavy', {
    side: isDualInner ? -side : side,
    flat,
    rimOnly,
    materials,
    includeBrake: false,
    includeTreadBlocks: isDualInner ? false : includeTreadBlocks,
    detail,
  });
  group.name = 'heavy_wheel';

  // Heavy cast-iron brake drum on axle side
  if (includeBrake && !isDualInner && !isLod1) {
    const drumR = radius * 0.42;
    const drumKey = `heavy_drum_v2_${drumR.toFixed(3)}`;
    let drumGeo = wheelGeoCache.get(drumKey);
    if (!drumGeo) {
      drumGeo = new THREE.CylinderGeometry(drumR, drumR, width * 0.55, 10);
      drumGeo.rotateZ(Math.PI / 2);
      wheelGeoCache.set(drumKey, drumGeo);
    }
    const drumMat =
      materials?.undercarriageMat ||
      new THREE.MeshStandardMaterial({ color: '#242527', roughness: 0.82, metalness: 0.45 });
    const drum = new THREE.Mesh(drumGeo, drumMat);
    drum.position.x = -side * width * 0.45;
    group.add(drum);
  }

  // Oil-sight hub cap on outer heavy hubs
  if (!isDualInner && !isLod1) {
    const capGeo = new THREE.CylinderGeometry(radius * 0.11, radius * 0.13, 0.045, 8);
    capGeo.rotateZ(Math.PI / 2);
    const capMat =
      materials?.chromeMat ||
      new THREE.MeshStandardMaterial({ color: '#DDE2E6', roughness: 0.2, metalness: 0.9 });
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.x = side * width * 0.26;
    group.add(cap);
  }

  return group;
}

/**
 * Builds a single hollow concrete cinder block (used when wheels are missing/on_blocks).
 */
export function getCinderBlockGeometry() {
  if (partGeoCache.has('cinderBlock')) return partGeoCache.get('cinderBlock');

  const bw = 0.38;
  const bd = 0.22;
  const bh = 0.2;
  const shape = new THREE.Shape();
  shape.moveTo(-bw / 2, -bd / 2);
  shape.lineTo(bw / 2, -bd / 2);
  shape.lineTo(bw / 2, bd / 2);
  shape.lineTo(-bw / 2, bd / 2);
  shape.closePath();

  for (const hx of [-0.085, 0.085]) {
    const hole = new THREE.Path();
    hole.moveTo(hx - 0.055, -0.055);
    hole.lineTo(hx + 0.055, -0.055);
    hole.lineTo(hx + 0.055, 0.055);
    hole.lineTo(hx - 0.055, 0.055);
    hole.closePath();
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: bh,
    bevelEnabled: false,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingSphere();
  partGeoCache.set('cinderBlock', geo);
  return geo;
}

/**
 * Creates a sculpted suspension strut + coil spring inside a wheel well.
 */
export function createSuspensionStrut(height = 0.34, materials) {
  const key = `strut_v2_${height.toFixed(2)}`;
  let strutGeos = partGeoCache.get(key);
  if (!strutGeos) {
    const damper = new THREE.CylinderGeometry(0.024, 0.028, height, 6);
    const pts = [];
    const turns = 4;
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = t * turns * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * 0.048, (t - 0.5) * height * 0.72, Math.sin(a) * 0.048));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const coil = new THREE.TubeGeometry(curve, 12, 0.01, 4, false);
    strutGeos = { damper, coil };
    partGeoCache.set(key, strutGeos);
  }

  const group = new THREE.Group();
  const damperMesh = new THREE.Mesh(strutGeos.damper, materials.undercarriageMat);
  const coilMesh = new THREE.Mesh(strutGeos.coil, materials.suspensionSpringMat);
  group.add(damperMesh, coilMesh);
  return group;
}

/**
 * Generates a curved inner wheel-arch liner (dark tub recessed behind each wheel).
 */
export function getWheelArchLinerGeometry(archR, depth) {
  const key = `liner_v3_${archR.toFixed(3)}_${depth.toFixed(3)}`;
  if (partGeoCache.has(key)) return partGeoCache.get(key);

  const outer = new THREE.CylinderGeometry(archR, archR, depth, 10, 1, true, 0, Math.PI);
  outer.rotateZ(Math.PI / 2);

  const back = new THREE.CircleGeometry(archR, 10, 0, Math.PI);
  back.rotateY(Math.PI / 2);
  back.translate(-depth * 0.5, 0, 0);

  const merged = mergeNormalized([outer, back]);
  outer.dispose();
  back.dispose();
  merged.computeBoundingSphere();
  partGeoCache.set(key, merged);
  return merged;
}

/**
 * Applies smooth 3D body contouring to an extruded side flank or panel:
 * - Tumblehome (tapers X inward above beltline)
 * - Plan-view corner taper (rounds front nose and rear tail inward)
 * - Rocker tuck along lower sill
 */
export function contourVehicleVertices(geo, {
  halfW,
  halfL,
  beltY,
  topTaper = 0.14,
  cornerRound = 0.08,
  sideSign = 1,
}) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    if (y > beltY * 0.62) {
      const t = THREE.MathUtils.clamp((y - beltY * 0.62) / (beltY * 0.55), 0, 1);
      x -= sideSign * t * topTaper * 0.42;
    }

    const normZ = Math.abs(z) / halfL;
    if (normZ > 0.74) {
      const t = (normZ - 0.74) / 0.26;
      x -= sideSign * t * t * cornerRound;
    }

    if (y < beltY * 0.35) {
      const t = (beltY * 0.35 - y) / (beltY * 0.35);
      x -= sideSign * t * 0.038;
    }

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an extruded side flank silhouette in (Z, Y) with semicircular wheel-arch cutouts.
 */
export function createSideFlankGeometry({
  halfL,
  groundClearance,
  frontAxleZ,
  rearAxleZ,
  archR,
  hoodY,
  noseY,
  beltY,
  tailY,
  trunkCornerZ,
  hoodCornerZ,
  flankDepth,
}) {
  const shape = new THREE.Shape();

  shape.moveTo(-halfL + 0.06, groundClearance + 0.04);
  shape.quadraticCurveTo(-halfL - 0.02, noseY * 0.65, -halfL + 0.05, noseY);
  shape.lineTo(hoodCornerZ, hoodY);
  shape.lineTo(trunkCornerZ, beltY);
  shape.lineTo(halfL - 0.06, tailY);
  shape.quadraticCurveTo(halfL + 0.02, tailY * 0.65, halfL - 0.05, groundClearance + 0.05);

  const rearArchBack = rearAxleZ + archR;
  const frontArchBack = frontAxleZ + archR;

  shape.lineTo(rearArchBack, groundClearance);
  shape.absarc(rearAxleZ, groundClearance + 0.02, archR, 0, Math.PI, false);
  shape.lineTo(frontArchBack, groundClearance);
  shape.absarc(frontAxleZ, groundClearance + 0.02, archR, 0, Math.PI, false);
  shape.lineTo(-halfL + 0.06, groundClearance + 0.04);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: flankDepth,
    bevelEnabled: false,
    curveSegments: 6,
  });

  geo.rotateY(-Math.PI / 2);
  geo.translate(flankDepth * 0.5, 0, 0);

  const posAttr = geo.attributes.position;
  const uvAttr = geo.attributes.uv;
  const maxBodyY = Math.max(beltY, hoodY, tailY, 1.5);
  const fullLen = halfL * 2;
  for (let i = 0; i < posAttr.count; i++) {
    const pz = posAttr.getZ(i);
    const py = posAttr.getY(i);
    const u = THREE.MathUtils.clamp((pz + halfL) / fullLen, 0, 1);
    const v = THREE.MathUtils.clamp(py / maxBodyY, 0, 1);
    uvAttr.setXY(i, u, v);
  }
  uvAttr.needsUpdate = true;
  return geo;
}

/**
 * Generates a realistic car/truck chassis undercarriage (rails, floorpan, driveshaft, muffler, tailpipe).
 */
export function createUndercarriageGroup({
  width,
  length,
  groundClearance,
  frontAxleZ,
  rearAxleZ,
  materials,
}) {
  const group = new THREE.Group();
  group.name = 'undercarriage';

  const steelGeos = [];
  const exhaustGeos = [];

  const halfL = length * 0.5;
  const railW = 0.09;
  const railH = 0.08;
  const railY = groundClearance + 0.08;

  const pan = new THREE.BoxGeometry(width * 0.74, 0.05, length * 0.72);
  pan.translate(0, railY + 0.04, 0);
  steelGeos.push(pan);

  for (const rx of [-width * 0.27, width * 0.27]) {
    const rail = new THREE.BoxGeometry(railW, railH, length * 0.86);
    rail.translate(rx, railY, 0);
    steelGeos.push(rail);
  }

  const fAxle = new THREE.CylinderGeometry(0.035, 0.035, width * 0.84, 6);
  fAxle.rotateZ(Math.PI / 2);
  fAxle.translate(0, railY + 0.06, frontAxleZ);
  steelGeos.push(fAxle);

  const rAxle = new THREE.CylinderGeometry(0.04, 0.04, width * 0.84, 6);
  rAxle.rotateZ(Math.PI / 2);
  rAxle.translate(0, railY + 0.06, rearAxleZ);
  steelGeos.push(rAxle);

  const diff = new THREE.SphereGeometry(0.11, 8, 6);
  diff.translate(0, railY + 0.06, rearAxleZ);
  steelGeos.push(diff);

  const shaftLen = Math.abs(rearAxleZ - frontAxleZ) * 0.88;
  const shaft = new THREE.CylinderGeometry(0.032, 0.032, shaftLen, 6);
  shaft.rotateX(Math.PI / 2);
  shaft.translate(0, railY + 0.02, (frontAxleZ + rearAxleZ) * 0.5);
  steelGeos.push(shaft);

  const pipe = new THREE.CylinderGeometry(0.026, 0.026, length * 0.72, 6);
  pipe.rotateX(Math.PI / 2);
  pipe.translate(width * 0.16, railY - 0.01, 0.15);
  exhaustGeos.push(pipe);

  const muffler = new THREE.CylinderGeometry(0.085, 0.085, 0.56, 8);
  muffler.rotateX(Math.PI / 2);
  muffler.scale(1.3, 0.75, 1);
  muffler.translate(width * 0.21, railY, rearAxleZ + 0.45);
  exhaustGeos.push(muffler);

  const tailTip = new THREE.CylinderGeometry(0.034, 0.034, 0.26, 8);
  tailTip.rotateX(Math.PI / 2);
  tailTip.translate(width * 0.21, railY + 0.01, halfL - 0.04);
  exhaustGeos.push(tailTip);

  const steelMerged = mergeNormalized(steelGeos);
  for (const g of steelGeos) g.dispose();
  const steelMesh = new THREE.Mesh(steelMerged, materials.undercarriageMat);
  steelMesh.castShadow = true;
  steelMesh.receiveShadow = true;

  const exhaustMerged = mergeNormalized(exhaustGeos);
  for (const g of exhaustGeos) g.dispose();
  const exhaustMesh = new THREE.Mesh(exhaustMerged, materials.exhaustMat);
  exhaustMesh.castShadow = true;

  group.add(steelMesh, exhaustMesh);
  return group;
}

/**
 * Generates cabin interior visible through translucent glass:
 * contoured front/rear seats, headrests, dashboard cowl, 3-spoke steering wheel, center console, shifter, and pedals.
 */
export function createCarInteriorGroup({
  width,
  floorY,
  cabinCenterZ,
  cabinLen,
  materials,
  hasRearBench = true,
}) {
  const group = new THREE.Group();
  group.name = 'interior';

  const darkGeos = [];
  const seatGeos = [];
  const metalGeos = [];

  const dashZ = cabinCenterZ - cabinLen * 0.36;

  // Sculpted dashboard + instrument binnacle + center screen hood
  const dash = new THREE.BoxGeometry(width * 0.72, 0.24, 0.34);
  dash.translate(0, floorY + 0.48, dashZ);
  darkGeos.push(dash);

  const binnacle = new THREE.BoxGeometry(0.34, 0.11, 0.22);
  binnacle.translate(-width * 0.2, floorY + 0.62, dashZ + 0.03);
  darkGeos.push(binnacle);

  // Center tunnel + console + gear shifter
  const consoleBox = new THREE.BoxGeometry(0.24, 0.24, cabinLen * 0.56);
  consoleBox.translate(0, floorY + 0.2, cabinCenterZ - 0.06);
  darkGeos.push(consoleBox);

  const shifter = new THREE.CylinderGeometry(0.012, 0.014, 0.18, 6);
  shifter.rotateX(0.18);
  shifter.translate(0, floorY + 0.38, dashZ + 0.32);
  metalGeos.push(shifter);

  const shiftKnob = new THREE.SphereGeometry(0.026, 6, 4);
  shiftKnob.translate(0, floorY + 0.47, dashZ + 0.34);
  darkGeos.push(shiftKnob);

  // Driver footwell pedals (clutch, brake, accelerator)
  for (const px of [-width * 0.24, -width * 0.18, -width * 0.12]) {
    const pedal = new THREE.BoxGeometry(0.045, 0.09, 0.018);
    pedal.rotateX(-0.35);
    pedal.translate(px, floorY + 0.18, dashZ + 0.06);
    metalGeos.push(pedal);
  }

  // Steering column + 3-spoke steering wheel
  const col = new THREE.CylinderGeometry(0.025, 0.025, 0.26, 6);
  col.rotateX(Math.PI / 2 - 0.35);
  col.translate(-width * 0.2, floorY + 0.56, dashZ + 0.18);
  darkGeos.push(col);

  const sw = new THREE.TorusGeometry(0.15, 0.02, 5, 10);
  sw.rotateX(0.35);
  sw.translate(-width * 0.2, floorY + 0.61, dashZ + 0.29);
  darkGeos.push(sw);

  // Inner steering wheel spokes
  const spokeH = new THREE.BoxGeometry(0.28, 0.022, 0.018);
  spokeH.rotateX(0.35);
  spokeH.translate(-width * 0.2, floorY + 0.61, dashZ + 0.29);
  const spokeV = new THREE.BoxGeometry(0.026, 0.14, 0.018);
  spokeV.rotateX(0.35);
  spokeV.translate(-width * 0.2, floorY + 0.54, dashZ + 0.27);
  darkGeos.push(spokeH, spokeV);

  // Contoured front bucket seats
  const frontSeatZ = cabinCenterZ - cabinLen * 0.04;
  for (const sx of [-width * 0.2, width * 0.2]) {
    const cushion = new THREE.BoxGeometry(0.42, 0.12, 0.44);
    cushion.translate(sx, floorY + 0.22, frontSeatZ);
    seatGeos.push(cushion);

    const back = new THREE.BoxGeometry(0.4, 0.52, 0.11);
    back.rotateX(0.2);
    back.translate(sx, floorY + 0.48, frontSeatZ + 0.2);
    seatGeos.push(back);

    const head = new THREE.BoxGeometry(0.19, 0.14, 0.08);
    head.translate(sx, floorY + 0.8, frontSeatZ + 0.25);
    seatGeos.push(head);
  }

  // Rear bench
  if (hasRearBench) {
    const rearSeatZ = cabinCenterZ + cabinLen * 0.34;
    const rCushion = new THREE.BoxGeometry(width * 0.68, 0.14, 0.44);
    rCushion.translate(0, floorY + 0.23, rearSeatZ);
    seatGeos.push(rCushion);

    const rBack = new THREE.BoxGeometry(width * 0.68, 0.48, 0.12);
    rBack.rotateX(0.18);
    rBack.translate(0, floorY + 0.48, rearSeatZ + 0.2);
    seatGeos.push(rBack);

    for (const hx of [-width * 0.22, width * 0.22]) {
      const rHead = new THREE.BoxGeometry(0.19, 0.13, 0.08);
      rHead.translate(hx, floorY + 0.77, rearSeatZ + 0.24);
      seatGeos.push(rHead);
    }
  }

  const darkMerged = mergeNormalized(darkGeos);
  for (const g of darkGeos) g.dispose();
  const darkMesh = new THREE.Mesh(darkMerged, materials.interiorDarkMat);
  darkMesh.receiveShadow = true;

  const seatMerged = mergeNormalized(seatGeos);
  for (const g of seatGeos) g.dispose();
  const seatMesh = new THREE.Mesh(seatMerged, materials.interiorSeatMat);
  seatMesh.receiveShadow = true;

  const metalMerged = mergeNormalized(metalGeos);
  for (const g of metalGeos) g.dispose();
  const metalMesh = new THREE.Mesh(metalMerged, materials.brushedSteelMat || materials.chromeMat);

  group.add(darkMesh, seatMesh, metalMesh);
  return group;
}

/**
 * Toggles headlights/taillights emissive brightness and optional SpotLight beams on any vehicle.
 */
export function setVehicleLightsEnabled(vehicleRoot, enabled) {
  const lightRefs = vehicleRoot?.userData?.lightRefs;
  if (!lightRefs) return;
  const { headlightMat, taillightMat, indicatorMat, spotLights = [], isBurned = false } = lightRefs;
  if (isBurned) return;
  if (headlightMat) headlightMat.emissiveIntensity = enabled ? 2.2 : 0.1;
  if (taillightMat) taillightMat.emissiveIntensity = enabled ? 1.3 : 0.16;
  if (indicatorMat) indicatorMat.emissiveIntensity = enabled ? 0.55 : 0.08;
  for (const sp of spotLights) {
    sp.visible = Boolean(enabled);
  }
}
