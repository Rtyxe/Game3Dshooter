import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Normalizes a geometry so mergeGeometries never complains about mismatched attributes.
 */
export function prepForMerge(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
  if (!nonIndexed.attributes.normal) {
    nonIndexed.computeVertexNormals();
  }
  if (!nonIndexed.attributes.uv) {
    const count = nonIndexed.attributes.position.count;
    nonIndexed.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  // Remove tangent or extra attributes if present inconsistently
  for (const key of Object.keys(nonIndexed.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      nonIndexed.deleteAttribute(key);
    }
  }
  return nonIndexed;
}

export function safeMerge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const prepped = geos.map(prepForMerge);
  const merged = mergeGeometries(prepped, false);
  for (const g of prepped) g.dispose();
  if (!merged) {
    return new THREE.BoxGeometry(0.1, 0.1, 0.1);
  }
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

/**
 * Creates a beveled box centered at origin using ExtrudeGeometry along Z.
 */
export function createBeveledBox(
  w: number,
  h: number,
  d: number,
  bevel = 0.014,
  bevelSegments = 2
): THREE.BufferGeometry {
  const hw = Math.max(0.005, w / 2 - bevel);
  const hh = Math.max(0.005, h / 2 - bevel);
  const depth = Math.max(0.005, d - bevel * 2);

  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments,
    curveSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

/**
 * Creates an arched AK dust cover shell along X from startX to endX.
 */
export function createDustCoverGeometry(
  length: number,
  width = 0.34,
  height = 0.21,
  isFlatTop = false
): THREE.BufferGeometry {
  const hw = width / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(-hw, height * 0.45);
  if (isFlatTop) {
    shape.lineTo(-hw * 0.62, height * 0.94);
    shape.lineTo(hw * 0.62, height * 0.94);
  } else {
    shape.quadraticCurveTo(-hw * 0.72, height, 0, height);
    shape.quadraticCurveTo(hw * 0.72, height, hw, height * 0.45);
  }
  shape.lineTo(hw, height * 0.45);
  shape.lineTo(hw, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length - 0.02,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 6,
  });
  // Extrude goes along +Z; rotate so it extrudes along +X
  geo.rotateY(Math.PI / 2);
  geo.translate(-(length - 0.02) / 2, 0, 0);
  return geo;
}

/**
 * Creates a MIL-STD-1913 Picatinny rail along +X, centered at X=0, bottom at Y=0.
 */
export function createPicatinnyRail(length: number, width = 0.21, height = 0.065): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Dovetail base bar
  const base = createBeveledBox(length, height * 0.48, width * 0.76, 0.005, 1);
  base.translate(0, height * 0.24, 0);
  parts.push(base);

  // Top lug teeth (real MIL-STD-1913 spacing ~ 10mm = 0.10 units)
  const pitch = 0.1;
  const toothLen = 0.052;
  const count = Math.max(2, Math.floor((length - 0.04) / pitch));
  const startX = -((count - 1) * pitch) / 2;

  for (let i = 0; i < count; i++) {
    const tooth = createBeveledBox(toothLen, height * 0.56, width, 0.004, 1);
    tooth.translate(startX + i * pitch, height * 0.72, 0);
    parts.push(tooth);
  }

  return safeMerge(parts);
}

/**
 * Creates a curved AK banana magazine centered at top feed lip (0, 0, 0), curving down (-Y) and forward (+X).
 */
export function createCurvedMagazineGeometry(options: {
  sweepDeg: number;
  length: number;
  width: number;
  thickness: number;
  ribCount: number;
  wafflePattern?: boolean;
}): THREE.BufferGeometry {
  const { sweepDeg, length, width, thickness, ribCount, wafflePattern } = options;
  const sweepRad = THREE.MathUtils.degToRad(sweepDeg);
  const radius = length / sweepRad;
  const segments = 14;

  const spineParts: THREE.BufferGeometry[] = [];

  // Curved main body extruded along Z
  const shape = new THREE.Shape();
  const outerR = radius + width / 2;
  const innerR = radius - width / 2;

  // Pivot center of curvature at (+radius, 0) so at theta=PI the mag points straight down, sweeping toward +X
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const angle = Math.PI + t * sweepRad;
    const x = radius + Math.cos(angle) * outerR;
    const y = Math.sin(angle) * outerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = segments; i >= 0; i--) {
    const t = i / segments;
    const angle = Math.PI + t * sweepRad;
    const x = radius + Math.cos(angle) * innerR;
    const y = Math.sin(angle) * innerR;
    shape.lineTo(x, y);
  }
  shape.closePath();

  const body = new THREE.ExtrudeGeometry(shape, {
    depth: thickness - 0.02,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 4,
  });
  body.translate(0, 0, -(thickness - 0.02) / 2);
  spineParts.push(body);

  // Horizontal reinforcement ribs / waffle pads along the curve
  if (ribCount > 0) {
    for (let i = 1; i <= ribCount; i++) {
      const t = (i / (ribCount + 1)) * 0.86 + 0.08;
      const angle = Math.PI + t * sweepRad;
      const cx = radius + Math.cos(angle) * radius;
      const cy = Math.sin(angle) * radius;
      const rib = createBeveledBox(
        wafflePattern ? width * 0.84 : width * 0.96,
        0.036,
        thickness + 0.026,
        0.006,
        1
      );
      rib.rotateZ(angle - Math.PI);
      rib.translate(cx, cy, 0);
      spineParts.push(rib);
    }
  }

  // Reinforced floorplate at bottom tip
  const endAngle = Math.PI + sweepRad;
  const ex = radius + Math.cos(endAngle) * radius;
  const ey = Math.sin(endAngle) * radius;
  const floorplate = createBeveledBox(width + 0.06, 0.075, thickness + 0.04, 0.008, 2);
  floorplate.rotateZ(endAngle - Math.PI);
  floorplate.translate(ex, ey, 0);
  spineParts.push(floorplate);

  return safeMerge(spineParts);
}

/**
 * Creates a classic or tactical AK pistol grip anchored at top (0, 0, 0), extending downward & backward.
 */
export function createPistolGripGeometry(tactical: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const gripShape = new THREE.Shape();

  if (tactical) {
    // Ergonomic AK-12/AK-15 grip with finger swells & flared base
    gripShape.moveTo(-0.14, 0);
    gripShape.lineTo(0.16, 0);
    gripShape.lineTo(0.11, -0.18);
    gripShape.quadraticCurveTo(0.03, -0.32, -0.02, -0.45);
    gripShape.quadraticCurveTo(-0.07, -0.58, -0.1, -0.72);
    gripShape.lineTo(-0.16, -0.94);
    gripShape.lineTo(-0.46, -0.96);
    gripShape.quadraticCurveTo(-0.4, -0.6, -0.32, -0.3);
    gripShape.lineTo(-0.14, 0);
  } else {
    // Classic angled AKM/AK-74 grip
    gripShape.moveTo(-0.13, 0);
    gripShape.lineTo(0.14, 0);
    gripShape.lineTo(-0.08, -0.88);
    gripShape.lineTo(-0.36, -0.91);
    gripShape.lineTo(-0.13, 0);
  }
  gripShape.closePath();

  const main = new THREE.ExtrudeGeometry(gripShape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.026,
    bevelSize: 0.022,
    bevelSegments: 2,
  });
  main.translate(0, 0, -0.11);
  parts.push(main);

  // Base cap plate
  const cap = createBeveledBox(0.32, 0.05, 0.27, 0.008, 1);
  cap.rotateZ(-0.12);
  cap.translate(tactical ? -0.31 : -0.22, tactical ? -0.95 : -0.9, 0);
  parts.push(cap);

  return safeMerge(parts);
}

/**
 * Creates a cylinder oriented along the X axis (default Three.js CylinderGeometry is along Y).
 */
export function createCylinderX(
  radiusTop: number,
  radiusBottom: number,
  length: number,
  radialSegments = 18
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(radiusTop, radiusBottom, length, radialSegments);
  geo.rotateZ(-Math.PI / 2);
  return geo;
}

/**
 * Creates a LatheGeometry oriented along +X from x=0 to x=max(points.y).
 */
export function createLatheX(points: THREE.Vector2[], segments = 24): THREE.BufferGeometry {
  const geo = new THREE.LatheGeometry(points, segments);
  geo.rotateZ(-Math.PI / 2);
  return geo;
}

/**
 * Creates cross-receiver mechanical pins / rivets piercing along Z.
 */
export function createReceiverPins(
  coords: Array<[number, number]>,
  zSpan: number,
  radius = 0.02
): THREE.BufferGeometry[] {
  const geos: THREE.BufferGeometry[] = [];
  for (const [px, py] of coords) {
    const pin = new THREE.CylinderGeometry(radius, radius, zSpan, 10);
    pin.rotateX(Math.PI / 2);
    pin.translate(px, py, 0);
    geos.push(pin);
  }
  return geos;
}

/**
 * Creates a dark recessed muzzle bore / crown cavity oriented along +X.
 */
export function createMuzzleBore(
  tipX: number,
  y: number,
  radius: number,
  depth = 0.06
): THREE.BufferGeometry {
  const bore = createCylinderX(radius, radius * 0.85, depth, 14);
  bore.translate(tipX - depth * 0.45, y, 0);
  return bore;
}

/**
 * Creates a stamped steel sling swivel bracket + D-ring loop.
 */
export function createSlingSwivel(
  x: number,
  y: number,
  z: number,
  rotY = 0
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const stud = createBeveledBox(0.06, 0.055, 0.045, 0.005, 1);
  parts.push(stud);

  const ring = new THREE.TorusGeometry(0.055, 0.014, 8, 14);
  ring.translate(0, -0.055, 0);
  parts.push(ring);

  const merged = safeMerge(parts);
  if (rotY !== 0) merged.rotateY(rotY);
  merged.translate(x, y, z);
  return merged;
}

/**
 * Creates a knurled/ribbed ring around the X axis (useful for scope turrets, throw levers, delta rings).
 */
export function createKnurledRingX(
  radius: number,
  length: number,
  ribCount = 14
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < ribCount; i++) {
    const ang = (i * Math.PI * 2) / ribCount;
    const rib = createBeveledBox(length, 0.022, 0.022, 0.004, 1);
    rib.translate(0, Math.sin(ang) * radius, Math.cos(ang) * radius);
    parts.push(rib);
  }
  return safeMerge(parts);
}
