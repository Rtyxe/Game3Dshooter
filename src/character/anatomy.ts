import * as THREE from 'three';
import type { GearCollider, WeaponAnchors } from './armIk';
import { OperativePose } from './characterSpec';

export interface LimbRing {
  y: number;
  rx: number;
  rz: number;
  offsetZ?: number;
  offsetX?: number;
  foldAmp?: number;
  foldFreq?: number;
  foldPhase?: number;
}

/**
 * Builds a smooth, watertight lofted organic BufferGeometry with elliptical rings
 * and optional asymmetric fabric-fold harmonics for realistic uniforms, cuffs, and anatomy.
 */
export function createLoftedLimbGeometry(
  rings: LimbRing[],
  radialSegments = 24,
  capEnds = true
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const ringCount = rings.length;
  const minY = rings[0].y;
  const maxY = rings[ringCount - 1].y;
  const spanY = Math.max(0.0001, maxY - minY);

  for (let r = 0; r < ringCount; r++) {
    const ring = rings[r];
    const v = (ring.y - minY) / spanY;
    const ox = ring.offsetX ?? 0;
    const oz = ring.offsetZ ?? 0;
    const fAmp = ring.foldAmp ?? 0;
    const fFreq = ring.foldFreq ?? 5;
    const fPhase = ring.foldPhase ?? 0;

    for (let s = 0; s <= radialSegments; s++) {
      const u = s / radialSegments;
      const theta = u * Math.PI * 2;
      const fold =
        fAmp > 0
          ? 1 +
            fAmp *
              (Math.sin(theta * fFreq + fPhase) * 0.65 +
                Math.cos(theta * (fFreq + 2) - fPhase * 1.4) * 0.35)
          : 1;
      const x = ox + Math.cos(theta) * ring.rx * fold;
      const z = oz + Math.sin(theta) * ring.rz * fold;
      positions.push(x, ring.y, z);
      uvs.push(u, v);
    }
  }

  const stride = radialSegments + 1;
  for (let r = 0; r < ringCount - 1; r++) {
    for (let s = 0; s < radialSegments; s++) {
      const a = r * stride + s;
      const b = (r + 1) * stride + s;
      const c = (r + 1) * stride + (s + 1);
      const d = r * stride + (s + 1);
      // Outward facing winding (+X/+Z normal)
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  if (capEnds) {
    // Bottom cap
    const bottomCenterIdx = positions.length / 3;
    const first = rings[0];
    positions.push(first.offsetX ?? 0, first.y, first.offsetZ ?? 0);
    uvs.push(0.5, 0);
    for (let s = 0; s < radialSegments; s++) {
      indices.push(bottomCenterIdx, s, s + 1);
    }

    // Top cap
    const topCenterIdx = positions.length / 3;
    const last = rings[ringCount - 1];
    const topStart = (ringCount - 1) * stride;
    positions.push(last.offsetX ?? 0, last.y, last.offsetZ ?? 0);
    uvs.push(0.5, 1);
    for (let s = 0; s < radialSegments; s++) {
      indices.push(topCenterIdx, topStart + s + 1, topStart + s);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a rounded-corner beveled rectangular prism centered in X/Z, extruded along Z.
 */
export function createBeveledBoxGeometry(
  width: number,
  height: number,
  depth: number,
  radius = 0.012,
  bevelSize = 0.005
): THREE.ExtrudeGeometry {
  const hw = Math.max(0.002, width / 2 - bevelSize);
  const hh = Math.max(0.002, height / 2 - bevelSize);
  const r = Math.min(radius, hw * 0.45, hh * 0.45);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const extrudeDepth = Math.max(0.002, depth - bevelSize * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize: bevelSize,
    bevelSegments: 3,
    curveSegments: 6,
  });
  geo.center();
  return geo;
}

export interface CurvedArmorPadOptions {
  radius: number;
  halfArc: number;
  height: number;
  thickness: number;
  domeHeight?: number;
  waistPinch?: number;
  cornerRadius?: number;
  uvScale?: number;
}

/**
 * Builds a watertight, anatomically curved shield/pad mesh wrapping around a limb
 * cylinder along X/Z with rounded corners, subtle hourglass waist, and raised front dome.
 */
export function createCurvedArmorPadGeometry(opts: CurvedArmorPadOptions): THREE.BufferGeometry {
  const {
    radius,
    halfArc,
    height,
    thickness,
    domeHeight = 0,
    waistPinch = 0.08,
    cornerRadius = 0.34,
    uvScale = 0.45,
  } = opts;

  const cols = 18;
  const rows = 20;

  // Maps square grid [-1,1]x[-1,1] smoothly onto a rounded-corner square boundary
  const mapRounded = (ax: number, ay: number): [number, number, number] => {
    const t = Math.max(Math.abs(ax), Math.abs(ay));
    if (t < 1e-6) return [0, 0, 0];
    const ux = ax / t;
    const uy = ay / t;
    const inner = 1 - cornerRadius;
    // Ray intersection with rounded rectangle [-1,1]^2 of corner radius cornerRadius
    let bx = ux;
    let by = uy;
    if (Math.abs(ux) > inner && Math.abs(uy) > inner) {
      const sx = Math.sign(ux);
      const sy = Math.sign(uy);
      const cx = sx * inner;
      const cy = sy * inner;
      // Solve |s*(ux, uy) - (cx, cy)|^2 = cornerRadius^2
      const a = ux * ux + uy * uy;
      const b = -2 * (ux * cx + uy * cy);
      const c = cx * cx + cy * cy - cornerRadius * cornerRadius;
      const disc = Math.max(0, b * b - 4 * a * c);
      const s = (-b + Math.sqrt(disc)) / (2 * a);
      bx = ux * s;
      by = uy * s;
    }
    return [t * bx, t * by, t];
  };

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const evalSurface = (ax: number, ay: number, isFront: boolean): [number, number, number, number, number] => {
    const [px, py, t] = mapRounded(ax, ay);
    const contourX = 1 - waistPinch * Math.exp(-py * py * 5.0) + py * 0.04;
    const theta = px * contourX * halfArc;
    const y = py * height * 0.5;

    let r = radius;
    if (isFront) {
      const rimBevel = Math.pow(Math.max(0, 1 - Math.pow(t, 3.6)), 0.45);
      const domeMask = Math.max(0, 1 - (px * px * 1.15 + py * py * 0.92));
      const dome = domeHeight * Math.pow(domeMask, 1.35);
      r = radius + 0.002 + thickness * rimBevel + dome;
    }

    const x = Math.sin(theta) * r;
    const z = Math.cos(theta) * r;
    const u = (px * 0.5 + 0.5) * uvScale;
    const v = (py * 0.5 + 0.5) * uvScale;
    return [x, y, z, u, v];
  };

  const stride = cols + 1;
  const frontCount = (rows + 1) * stride;

  // Front vertices
  for (let iy = 0; iy <= rows; iy++) {
    const ay = (iy / rows) * 2 - 1;
    for (let ix = 0; ix <= cols; ix++) {
      const ax = (ix / cols) * 2 - 1;
      const [x, y, z, u, v] = evalSurface(ax, ay, true);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  // Back vertices
  for (let iy = 0; iy <= rows; iy++) {
    const ay = (iy / rows) * 2 - 1;
    for (let ix = 0; ix <= cols; ix++) {
      const ax = (ix / cols) * 2 - 1;
      const [x, y, z, u, v] = evalSurface(ax, ay, false);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  // Front & back grid faces
  for (let iy = 0; iy < rows; iy++) {
    for (let ix = 0; ix < cols; ix++) {
      const a = iy * stride + ix;
      const b = iy * stride + (ix + 1);
      const c = (iy + 1) * stride + (ix + 1);
      const d = (iy + 1) * stride + ix;
      indices.push(a, b, d);
      indices.push(b, c, d);

      const ba = frontCount + a;
      const bb = frontCount + b;
      const bc = frontCount + c;
      const bd = frontCount + d;
      indices.push(ba, bd, bb);
      indices.push(bb, bd, bc);
    }
  }

  // Perimeter loop CCW around front face
  const loop: number[] = [];
  for (let ix = 0; ix < cols; ix++) loop.push(ix);
  for (let iy = 0; iy < rows; iy++) loop.push(iy * stride + cols);
  for (let ix = cols; ix > 0; ix--) loop.push(rows * stride + ix);
  for (let iy = rows; iy > 0; iy--) loop.push(iy * stride);

  for (let k = 0; k < loop.length; k++) {
    const f0 = loop[k];
    const f1 = loop[(k + 1) % loop.length];
    const b0 = frontCount + f0;
    const b1 = frontCount + f1;
    indices.push(b0, b1, f0);
    indices.push(b1, f1, f0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function sampleLoftEllipse(
  rings: LimbRing[],
  y: number
): { rx: number; rz: number; offsetX: number; offsetZ: number } {
  if (y <= rings[0].y) {
    return {
      rx: rings[0].rx,
      rz: rings[0].rz,
      offsetX: rings[0].offsetX ?? 0,
      offsetZ: rings[0].offsetZ ?? 0,
    };
  }
  const last = rings[rings.length - 1];
  if (y >= last.y) {
    return {
      rx: last.rx,
      rz: last.rz,
      offsetX: last.offsetX ?? 0,
      offsetZ: last.offsetZ ?? 0,
    };
  }
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i];
    const b = rings[i + 1];
    if (y >= a.y && y <= b.y) {
      const span = Math.max(1e-5, b.y - a.y);
      const t = (y - a.y) / span;
      return {
        rx: THREE.MathUtils.lerp(a.rx, b.rx, t),
        rz: THREE.MathUtils.lerp(a.rz, b.rz, t),
        offsetX: THREE.MathUtils.lerp(a.offsetX ?? 0, b.offsetX ?? 0, t),
        offsetZ: THREE.MathUtils.lerp(a.offsetZ ?? 0, b.offsetZ ?? 0, t),
      };
    }
  }
  return { rx: last.rx, rz: last.rz, offsetX: last.offsetX ?? 0, offsetZ: last.offsetZ ?? 0 };
}

/**
 * Builds a watertight, anatomically sculpted full-face gas mask shell that hugs
 * the underlying cranium/balaclava profile from under-chin up to the upper forehead
 * and wraps smoothly around temples, cheeks, and jawline.
 */
export function createFullFaceMaskShellGeometry(skullRings: LimbRing[]): THREE.BufferGeometry {
  const cols = 30;
  const rows = 26;
  const stride = cols + 1;
  const frontCount = (rows + 1) * stride;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const lerpWrap = (v: number): number => {
    if (v <= -0.30) {
      const t = (v + 1) / 0.70;
      return THREE.MathUtils.lerp(1.08, 1.45, THREE.MathUtils.smoothstep(t, 0, 1));
    }
    if (v <= 0.35) {
      const t = (v + 0.30) / 0.65;
      return THREE.MathUtils.lerp(1.45, 1.54, THREE.MathUtils.smoothstep(t, 0, 1));
    }
    const t = (v - 0.35) / 0.65;
    return THREE.MathUtils.lerp(1.54, 1.36, THREE.MathUtils.smoothstep(t, 0, 1));
  };

  const evalVertex = (
    u: number,
    v: number,
    isFront: boolean
  ): [number, number, number, number, number] => {
    // Smooth natural forehead arch and contoured chin cup
    const yTop = 0.157 - 0.018 * u * u;
    const yBot = -0.056 + 0.022 * u * u;
    const y = THREE.MathUtils.lerp(yBot, yTop, (v + 1) * 0.5);

    const halfArc = lerpWrap(v);
    const theta = u * halfArc;
    const skull = sampleLoftEllipse(skullRings, y);

    const sx = skull.offsetX + Math.sin(theta) * skull.rx;
    const sz = skull.offsetZ + Math.cos(theta) * skull.rz;

    // Distance to rounded boundary in [0, 1]
    const cornerMask = Math.pow(Math.pow(Math.abs(u), 3.6) + Math.pow(Math.abs(v), 3.6), 1 / 3.6);
    const edge = Math.min(1, cornerMask);
    const interior = Math.max(0, 1 - Math.pow(edge, 4.5));

    let radialOffset: number;
    if (isFront) {
      // Base peripheral rubber sealing edge + subtle molded gasket lip
      const edgeRim = 0.0022 + 0.0024 * Math.pow(interior, 0.45);
      const gasketBead = 0.0026 * Math.exp(-Math.pow((edge - 0.88) / 0.07, 2));

      // Orbital brow arch above lenses
      const browFactor =
        Math.exp(-Math.pow((v - 0.44) / 0.17, 2)) * Math.max(0, Math.cos(u * 1.9));
      // Central S10 respirator snout/muzzle contour
      const snoutFactor =
        Math.exp(-Math.pow((v + 0.18) / 0.34, 2)) *
        Math.pow(Math.max(0, 1 - (u / 0.52) * (u / 0.52)), 1.25);
      // Chin cup contour
      const chinFactor =
        Math.exp(-Math.pow((v + 0.68) / 0.18, 2)) *
        Math.max(0, 1 - (u / 0.48) * (u / 0.48));

      const relief = interior * (0.005 * browFactor + 0.015 * snoutFactor + 0.007 * chinFactor);
      radialOffset = edgeRim + gasketBead + relief;
    } else {
      // Inner surface sits cleanly inside skull so perimeter lip seals seamlessly
      radialOffset = -0.004 * interior - 0.0005;
    }

    const nx = Math.sin(theta);
    const nz = Math.cos(theta);
    const x = sx + nx * radialOffset;
    const z = sz + nz * radialOffset;
    return [x, y, z, (u * 0.5 + 0.5) * 0.6, (v * 0.5 + 0.5) * 0.6];
  };

  for (let iy = 0; iy <= rows; iy++) {
    const v = (iy / rows) * 2 - 1;
    for (let ix = 0; ix <= cols; ix++) {
      const u = (ix / cols) * 2 - 1;
      const [x, y, z, tu, tv] = evalVertex(u, v, true);
      positions.push(x, y, z);
      uvs.push(tu, tv);
    }
  }

  for (let iy = 0; iy <= rows; iy++) {
    const v = (iy / rows) * 2 - 1;
    for (let ix = 0; ix <= cols; ix++) {
      const u = (ix / cols) * 2 - 1;
      const [x, y, z, tu, tv] = evalVertex(u, v, false);
      positions.push(x, y, z);
      uvs.push(tu, tv);
    }
  }

  for (let iy = 0; iy < rows; iy++) {
    for (let ix = 0; ix < cols; ix++) {
      const a = iy * stride + ix;
      const b = iy * stride + (ix + 1);
      const c = (iy + 1) * stride + (ix + 1);
      const d = (iy + 1) * stride + ix;
      indices.push(a, b, d);
      indices.push(b, c, d);

      const ba = frontCount + a;
      const bb = frontCount + b;
      const bc = frontCount + c;
      const bd = frontCount + d;
      indices.push(ba, bd, bb);
      indices.push(bb, bd, bc);
    }
  }

  const loop: number[] = [];
  for (let ix = 0; ix < cols; ix++) loop.push(ix);
  for (let iy = 0; iy < rows; iy++) loop.push(iy * stride + cols);
  for (let ix = cols; ix > 0; ix--) loop.push(rows * stride + ix);
  for (let iy = rows; iy > 0; iy--) loop.push(iy * stride);

  for (let k = 0; k < loop.length; k++) {
    const f0 = loop[k];
    const f1 = loop[(k + 1) % loop.length];
    const b0 = frontCount + f0;
    const b1 = frontCount + f1;
    indices.push(b0, b1, f0);
    indices.push(b1, f1, f0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function tagPart(
  obj: THREE.Object3D,
  partId: string,
  castShadow = true,
  receiveShadow = true
): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.userData.partId = partId;
      mesh.layers.enable(1);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
    }
  });
}

export interface ArticulatedHandOptions {
  side: 'left' | 'right';
  palmMat: THREE.Material;
  fingerMat: THREE.Material;
  armorMat: THREE.Material;
  fingerless?: boolean;
  heavy?: boolean;
}

export function buildArticulatedHand(opts: ArticulatedHandOptions): THREE.Group {
  const hand = new THREE.Group();
  const sign = opts.side === 'left' ? 1 : -1;

  // Layered tactical wrist cuff with Velcro cinch strap & rubber pull tab
  const cuff = new THREE.Mesh(
    createLoftedLimbGeometry(
      [
        { y: -0.022, rx: 0.027, rz: 0.036 },
        { y: -0.002, rx: 0.030, rz: 0.039 },
        { y: 0.012, rx: 0.033, rz: 0.041 },
      ],
      18
    ),
    opts.palmMat
  );
  hand.add(cuff);

  const wristStrap = new THREE.Mesh(
    createLoftedLimbGeometry(
      [
        { y: -0.019, rx: 0.0295, rz: 0.0385 },
        { y: -0.004, rx: 0.0305, rz: 0.0395 },
      ],
      18
    ),
    opts.armorMat
  );
  hand.add(wristStrap);

  const strapTab = new THREE.Mesh(
    createBeveledBoxGeometry(0.008, 0.014, 0.026, 0.003, 0.0015),
    opts.armorMat
  );
  strapTab.position.set(sign * 0.028, -0.011, 0.014);
  hand.add(strapTab);

  // Sculpted anatomical metacarpal palm (narrow at wrist, flared & slightly cupped at knuckles)
  const palm = new THREE.Mesh(
    createLoftedLimbGeometry(
      [
        { y: -0.088, rx: 0.016, rz: 0.038, offsetX: -sign * 0.002 },
        { y: -0.068, rx: 0.020, rz: 0.040, offsetX: -sign * 0.001 },
        { y: -0.042, rx: 0.021, rz: 0.038 },
        { y: -0.018, rx: 0.023, rz: 0.034 },
      ],
      20
    ),
    opts.palmMat
  );
  hand.add(palm);

  // Inner padded leather palm reinforcement patch
  const palmPad = new THREE.Mesh(
    createBeveledBoxGeometry(0.010, 0.048, 0.056, 0.008, 0.003),
    opts.armorMat
  );
  palmPad.position.set(-sign * 0.014, -0.054, 0.002);
  hand.add(palmPad);

  // Sculpted thenar muscle pad on radial (+Z) thumb base
  const thenarPad = new THREE.Mesh(
    new THREE.SphereGeometry(0.020, 14, 12),
    opts.palmMat
  );
  thenarPad.scale.set(0.85, 1.35, 0.92);
  thenarPad.position.set(-sign * 0.006, -0.038, 0.030);
  hand.add(thenarPad);

  // Contoured dorsal carbon-fiber knuckle shell with stitched leather trim & 4 knuckle domes
  const knuckleBridge = new THREE.Mesh(
    createBeveledBoxGeometry(0.012, 0.020, 0.072, 0.006, 0.003),
    opts.armorMat
  );
  knuckleBridge.position.set(sign * 0.015, -0.078, 0.001);
  hand.add(knuckleBridge);

  const dorsalSeam = new THREE.Mesh(
    createBeveledBoxGeometry(0.004, 0.036, 0.056, 0.002, 0.001),
    opts.palmMat
  );
  dorsalSeam.position.set(sign * 0.0205, -0.044, 0.0);
  hand.add(dorsalSeam);

  const fingerZOffsets = [0.027, 0.009, -0.009, -0.026];
  for (let i = 0; i < 4; i++) {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.0085, 10, 8),
      opts.armorMat
    );
    dome.scale.set(0.75, 1.0, 1.0);
    dome.position.set(sign * 0.019, -0.080, fingerZOffsets[i]);
    hand.add(dome);
  }

  // 4 Articulated 3-phalanx fingers (index -> pinky along +Z to -Z)
  const fingerSpecs = [
    { z: 0.027, len: 0.071, r: 0.0079, curl: 0.22, splayX: 0.03 },
    { z: 0.009, len: 0.076, r: 0.0082, curl: 0.27, splayX: 0.0 },
    { z: -0.009, len: 0.071, r: 0.0079, curl: 0.31, splayX: -0.02 },
    { z: -0.026, len: 0.064, r: 0.0073, curl: 0.36, splayX: -0.04 },
  ];

  const fingerJoints: Array<{
    prox: THREE.Group;
    mid: THREE.Group;
    dist: THREE.Group;
    baseCurl: number;
    index: number;
  }> = [];

  for (let fi = 0; fi < fingerSpecs.length; fi++) {
    const f = fingerSpecs[fi];
    const fingerPivot = new THREE.Group();
    fingerPivot.position.set(-sign * 0.002, -0.085, f.z);
    fingerPivot.rotation.set(f.splayX, 0, -sign * f.curl);

    const proxLen = f.len * 0.44;
    const midLen = f.len * 0.32;
    const distLen = f.len * 0.24;

    // Proximal phalanx + dorsal knuckle pad
    const prox = new THREE.Mesh(
      new THREE.CapsuleGeometry(f.r, proxLen, 4, 10),
      opts.fingerless ? opts.palmMat : opts.fingerMat
    );
    prox.position.y = -proxLen * 0.52;
    fingerPivot.add(prox);

    const dorsalPad = new THREE.Mesh(
      createBeveledBoxGeometry(0.006, proxLen * 0.65, f.r * 1.4, 0.002, 0.001),
      opts.armorMat
    );
    dorsalPad.position.set(sign * (f.r * 0.72), -proxLen * 0.48, 0);
    fingerPivot.add(dorsalPad);

    // Middle phalanx (skin on fingerless, glove on full glove)
    const midPivot = new THREE.Group();
    midPivot.position.y = -proxLen - 0.002;
    midPivot.rotation.z = -sign * 0.34;
    const mid = new THREE.Mesh(
      new THREE.CapsuleGeometry(f.r * 0.88, midLen, 4, 10),
      opts.fingerMat
    );
    mid.position.y = -midLen * 0.52;
    midPivot.add(mid);

    // Joint ring collar
    const jointRing = new THREE.Mesh(
      new THREE.TorusGeometry(f.r * 0.85, 0.0016, 6, 12),
      opts.fingerless ? opts.palmMat : opts.armorMat
    );
    jointRing.rotation.x = Math.PI / 2;
    midPivot.add(jointRing);

    // Distal phalanx fingertip
    const distPivot = new THREE.Group();
    distPivot.position.y = -midLen - 0.001;
    distPivot.rotation.z = -sign * 0.28;
    const dist = new THREE.Mesh(
      new THREE.CapsuleGeometry(f.r * 0.78, distLen, 4, 10),
      opts.fingerMat
    );
    dist.position.y = -distLen * 0.5;
    distPivot.add(dist);

    midPivot.add(distPivot);
    fingerPivot.add(midPivot);
    hand.add(fingerPivot);
    fingerJoints.push({
      prox: fingerPivot,
      mid: midPivot,
      dist: distPivot,
      baseCurl: f.curl,
      index: fi,
    });
  }

  // Anatomically placed Thumb on radial (+Z) edge, angled forward (+Z) and slightly inward — NEVER overlapping index
  const thumbPivot = new THREE.Group();
  thumbPivot.position.set(-sign * 0.008, -0.042, 0.036);
  thumbPivot.rotation.set(-0.62, sign * 0.14, -sign * 0.16);

  const thumbProx = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.0092, 0.026, 4, 10),
    opts.fingerless ? opts.palmMat : opts.fingerMat
  );
  thumbProx.position.y = -0.015;
  thumbPivot.add(thumbProx);

  const thumbArmor = new THREE.Mesh(
    createBeveledBoxGeometry(0.005, 0.016, 0.012, 0.002, 0.001),
    opts.armorMat
  );
  thumbArmor.position.set(sign * 0.006, -0.014, 0.003);
  thumbPivot.add(thumbArmor);

  const thumbDistPivot = new THREE.Group();
  thumbDistPivot.position.set(0, -0.030, 0);
  thumbDistPivot.rotation.set(0.12, 0, -sign * 0.18);
  const thumbTip = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.0080, 0.022, 4, 10),
    opts.fingerMat
  );
  thumbTip.position.y = -0.012;
  thumbDistPivot.add(thumbTip);
  thumbPivot.add(thumbDistPivot);
  hand.add(thumbPivot);

  hand.userData.fingerRig = {
    sign,
    fingers: fingerJoints,
    thumbProx: thumbPivot,
    thumbDist: thumbDistPivot,
  };

  if (opts.heavy) {
    hand.scale.set(1.14, 1.04, 1.14);
  }
  return hand;
}

export interface CombatBootOptions {
  upperMat: THREE.Material;
  soleMat: THREE.Material;
  laceMat: THREE.Material;
  eyeletMat: THREE.Material;
  trouserCuffMat: THREE.Material;
  heavy?: boolean;
}

function createBootUpperShellGeometry(
  sMin: number,
  sMax: number,
  extraWidth = 0,
  extraHeight = 0
): THREE.BufferGeometry {
  const slices = 24;
  const arcSegs = 20;
  const stride = arcSegs + 1;
  const zMin = -0.082;
  const zMax = 0.192;
  const yBase = -0.088;

  const evalHalfWidth = (s: number): number => {
    const pts: Array<[number, number]> = [
      [0.0, 0.008],
      [0.04, 0.034],
      [0.18, 0.042],
      [0.37, 0.036],
      [0.64, 0.050],
      [0.82, 0.044],
      [0.93, 0.030],
      [1.0, 0.005],
    ];
    for (let i = 0; i < pts.length - 1; i++) {
      const [s0, w0] = pts[i];
      const [s1, w1] = pts[i + 1];
      if (s <= s1) {
        const t = THREE.MathUtils.smoothstep((s - s0) / Math.max(1e-5, s1 - s0), 0, 1);
        return THREE.MathUtils.lerp(w0, w1, t);
      }
    }
    return 0.005;
  };

  const evalTopY = (s: number): number => {
    if (s <= 0.32) {
      const t = s / 0.32;
      return THREE.MathUtils.lerp(-0.018, -0.016, t);
    }
    if (s <= 0.66) {
      const t = THREE.MathUtils.smoothstep((s - 0.32) / 0.34, 0, 1);
      return THREE.MathUtils.lerp(-0.016, -0.044, t);
    }
    const t = Math.min(1, (s - 0.66) / 0.34);
    const drop = 1 - Math.sqrt(Math.max(0, 1 - t * t));
    return THREE.MathUtils.lerp(-0.044, -0.085, drop);
  };

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= slices; i++) {
    const frac = i / slices;
    const s = THREE.MathUtils.lerp(sMin, sMax, frac);
    const z = THREE.MathUtils.lerp(zMin, zMax, s);
    const hw = evalHalfWidth(s) + extraWidth;
    const topY = evalTopY(s) + extraHeight;

    for (let j = 0; j <= arcSegs; j++) {
      const v = j / arcSegs;
      const phi = v * Math.PI;
      const x = Math.cos(phi) * hw;
      const arch = Math.pow(Math.sin(phi), 0.72);
      const y = THREE.MathUtils.lerp(yBase, topY, arch);
      positions.push(x, y, z);
      uvs.push(s * 0.85, v * 0.85);
    }
  }

  for (let i = 0; i < slices; i++) {
    for (let j = 0; j < arcSegs; j++) {
      const a = i * stride + j;
      const b = i * stride + (j + 1);
      const c = (i + 1) * stride + (j + 1);
      const d = (i + 1) * stride + j;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  // Cap front & back openings cleanly
  const addCap = (ringStart: number, flip: boolean) => {
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let j = 0; j <= arcSegs; j++) {
      cx += positions[(ringStart + j) * 3];
      cy += positions[(ringStart + j) * 3 + 1];
      cz += positions[(ringStart + j) * 3 + 2];
    }
    const centerIdx = positions.length / 3;
    positions.push(cx / stride, cy / stride, cz / stride);
    uvs.push(0.5, 0.5);
    for (let j = 0; j < arcSegs; j++) {
      const p0 = ringStart + j;
      const p1 = ringStart + j + 1;
      if (flip) indices.push(centerIdx, p1, p0);
      else indices.push(centerIdx, p0, p1);
    }
  };
  addCap(0, true);
  addCap(slices * stride, false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createFootprintExtrudeGeometry(
  pts2D: Array<[number, number]>,
  depth: number,
  bevelThickness: number,
  bevelSize: number
): THREE.BufferGeometry {
  const vectors = pts2D.map(([x, z]) => new THREE.Vector2(x, z));
  const shape = new THREE.Shape();
  shape.moveTo(vectors[0].x, vectors[0].y);
  shape.splineThru([...vectors.slice(1), vectors[0]]);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 24,
  });
  geo.rotateX(Math.PI / 2);
  return geo;
}

/**
 * Builds a grounded anatomical multi-part combat boot whose outsole bottom sits at local y = -0.11
 * (matching ANATOMY.ankleToSole = 0.11 relative to the ankle pivot).
 */
export function buildCombatBoot(opts: CombatBootOptions): THREE.Group {
  const boot = new THREE.Group();

  const soleOutline: Array<[number, number]> = [
    [0, -0.086],
    [0.032, -0.078],
    [0.045, -0.036],
    [0.038, 0.018],
    [0.054, 0.096],
    [0.047, 0.150],
    [0.029, 0.181],
    [0, 0.197],
    [-0.029, 0.181],
    [-0.047, 0.150],
    [-0.054, 0.096],
    [-0.038, 0.018],
    [-0.045, -0.036],
    [-0.032, -0.078],
  ];

  // Contoured anatomical rubber outsole (zero rectangular corners)
  const outsole = new THREE.Mesh(
    createFootprintExtrudeGeometry(soleOutline, 0.011, 0.002, 0.0022),
    opts.soleMat
  );
  outsole.position.y = -0.093;
  boot.add(outsole);

  // Stitched midsole welt tucked flush around boot last perimeter
  const midsoleOutline = soleOutline.map(([x, z]) => [x * 0.94, z * 0.985] as [number, number]);
  const midsoleWelt = new THREE.Mesh(
    createFootprintExtrudeGeometry(midsoleOutline, 0.006, 0.0015, 0.0015),
    opts.upperMat
  );
  midsoleWelt.position.y = -0.086;
  boot.add(midsoleWelt);

  // Separate contoured heel block & forefoot lug pad grounding cleanly at y = -0.110
  const heelPadOutline: Array<[number, number]> = [
    [0, -0.084],
    [0.031, -0.076],
    [0.043, -0.038],
    [0.038, -0.012],
    [0, -0.010],
    [-0.038, -0.012],
    [-0.043, -0.038],
    [-0.031, -0.076],
  ];
  const heelPad = new THREE.Mesh(
    createFootprintExtrudeGeometry(heelPadOutline, 0.004, 0.001, 0.001),
    opts.soleMat
  );
  heelPad.position.y = -0.105;
  boot.add(heelPad);

  const forefootOutline: Array<[number, number]> = [
    [0, 0.046],
    [0.041, 0.052],
    [0.052, 0.096],
    [0.045, 0.148],
    [0.027, 0.179],
    [0, 0.194],
    [-0.027, 0.179],
    [-0.045, 0.148],
    [-0.052, 0.096],
    [-0.041, 0.052],
  ];
  const forefootPad = new THREE.Mesh(
    createFootprintExtrudeGeometry(forefootOutline, 0.004, 0.001, 0.001),
    opts.soleMat
  );
  forefootPad.position.y = -0.105;
  boot.add(forefootPad);

  // Sculpted anatomical 3D boot last upper + stitched toe cap & reinforced heel counter overlays
  const vamp = new THREE.Mesh(
    createBootUpperShellGeometry(0.01, 0.995, 0, 0),
    opts.upperMat
  );
  boot.add(vamp);

  const toeCap = new THREE.Mesh(
    createBootUpperShellGeometry(0.67, 0.992, 0.0022, 0.0022),
    opts.upperMat
  );
  boot.add(toeCap);

  const heelCounter = new THREE.Mesh(
    createBootUpperShellGeometry(0.015, 0.29, 0.0022, 0.0022),
    opts.upperMat
  );
  boot.add(heelCounter);

  // Contoured boot shaft rising cleanly inside bloused trouser cuff
  const shaft = new THREE.Mesh(
    createLoftedLimbGeometry(
      [
        { y: -0.052, rx: 0.046, rz: 0.064, offsetZ: -0.010 },
        { y: 0.015, rx: 0.049, rz: 0.062, offsetZ: -0.006 },
        { y: 0.082, rx: 0.053, rz: 0.063, offsetZ: -0.005 },
      ],
      22
    ),
    opts.upperMat
  );
  boot.add(shaft);

  // Contoured quarter reinforcement trim, flush lace eyestays & rear pull-loop
  for (const side of [-1, 1]) {
    const anklePad = new THREE.Mesh(
      createBeveledBoxGeometry(0.006, 0.044, 0.042, 0.014, 0.002),
      opts.upperMat
    );
    anklePad.position.set(side * 0.045, 0.016, -0.008);
    anklePad.rotation.y = side * -0.14;
    boot.add(anklePad);

    // Flush angled leather lace eyestay facing hugging the instep-to-shaft slope
    const eyestay = new THREE.Mesh(
      createBeveledBoxGeometry(0.010, 0.078, 0.016, 0.004, 0.002),
      opts.upperMat
    );
    eyestay.position.set(side * 0.020, 0.014, 0.054);
    eyestay.rotation.x = -0.22;
    eyestay.rotation.z = side * -0.06;
    boot.add(eyestay);
  }

  const heelPullLoop = new THREE.Mesh(
    new THREE.TorusGeometry(0.012, 0.0035, 6, 12, Math.PI),
    opts.laceMat
  );
  heelPullLoop.rotation.y = Math.PI / 2;
  heelPullLoop.position.set(0, 0.068, -0.063);
  boot.add(heelPullLoop);

  // Tucked padded boot tongue & contoured ankle collar
  const tongue = new THREE.Mesh(
    createBeveledBoxGeometry(0.034, 0.078, 0.012, 0.005, 0.0025),
    opts.upperMat
  );
  tongue.position.set(0, 0.014, 0.049);
  tongue.rotation.x = -0.20;
  boot.add(tongue);

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.051, 0.010, 10, 20),
    opts.upperMat
  );
  collar.rotation.x = Math.PI / 2;
  collar.scale.set(1.0, 1.15, 1.0);
  collar.position.set(0, 0.076, -0.005);
  boot.add(collar);

  // Criss-cross laces, metal speed-lace eyelets & top knot hugging the angled eyestays
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const y = THREE.MathUtils.lerp(-0.022, 0.048, t);
    const z = THREE.MathUtils.lerp(0.070, 0.052, t);
    const laceA = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0026, 0.0026, 0.040, 6),
      opts.laceMat
    );
    laceA.rotation.z = Math.PI / 2;
    laceA.rotation.y = 0.28;
    laceA.position.set(0, y, z);
    boot.add(laceA);

    const laceB = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0026, 0.0026, 0.040, 6),
      opts.laceMat
    );
    laceB.rotation.z = Math.PI / 2;
    laceB.rotation.y = -0.28;
    laceB.position.set(0, y, z);
    boot.add(laceB);

    for (const side of [-1, 1]) {
      const eyelet = new THREE.Mesh(
        new THREE.TorusGeometry(0.0033, 0.0014, 6, 10),
        opts.eyeletMat
      );
      eyelet.rotation.y = Math.PI / 2;
      eyelet.position.set(side * 0.020, y, z);
      boot.add(eyelet);
    }
  }

  const laceKnot = new THREE.Mesh(
    createBeveledBoxGeometry(0.015, 0.008, 0.010, 0.003, 0.002),
    opts.laceMat
  );
  laceKnot.position.set(0, 0.054, 0.051);
  boot.add(laceKnot);

  // Smooth bloused trouser cuff draping cleanly over boot collar
  const trouserCuff = new THREE.Mesh(
    createLoftedLimbGeometry(
      [
        { y: 0.062, rx: 0.062, rz: 0.070, offsetZ: -0.005, foldAmp: 0.016, foldFreq: 6, foldPhase: 0.4 },
        { y: 0.092, rx: 0.076, rz: 0.083, offsetZ: -0.004, foldAmp: 0.020, foldFreq: 7, foldPhase: 1.2 },
        { y: 0.128, rx: 0.075, rz: 0.081, offsetZ: -0.004, foldAmp: 0.015, foldFreq: 6, foldPhase: 2.1 },
        { y: 0.160, rx: 0.071, rz: 0.077, offsetZ: -0.004, foldAmp: 0.010, foldFreq: 5, foldPhase: 0.8 },
      ],
      26
    ),
    opts.trouserCuffMat
  );
  boot.add(trouserCuff);

  if (opts.heavy) {
    boot.scale.set(1.15, 1.0, 1.08);
  }

  return boot;
}

export interface CargoPocketOptions {
  side: 'left' | 'right';
  pocketMat: THREE.Material;
  flapMat: THREE.Material;
  hardwareMat: THREE.Material;
}

/**
 * Builds a multi-part pleated tactical cargo pocket with accordion gussets,
 * center box-pleat ridge, contoured snap flap, and drainage grommet.
 */
export function buildCargoPocket(opts: CargoPocketOptions): THREE.Group {
  const pocket = new THREE.Group();
  const sign = opts.side === 'left' ? 1 : -1;

  // Main pocket shell
  const body = new THREE.Mesh(
    createBeveledBoxGeometry(0.028, 0.165, 0.130, 0.008, 0.004),
    opts.pocketMat
  );
  pocket.add(body);

  // Accordion pleated front & back side gussets
  for (const zPleat of [-0.058, 0.058]) {
    const gusset = new THREE.Mesh(
      createBeveledBoxGeometry(0.022, 0.152, 0.014, 0.004, 0.002),
      opts.flapMat
    );
    gusset.position.set(-sign * 0.004, -0.004, zPleat);
    pocket.add(gusset);
  }

  // Vertical center box-pleat ridge
  const centerPleat = new THREE.Mesh(
    createBeveledBoxGeometry(0.008, 0.145, 0.024, 0.003, 0.0015),
    opts.flapMat
  );
  centerPleat.position.set(sign * 0.013, -0.012, 0);
  pocket.add(centerPleat);

  // Contoured overhanging pocket flap
  const flap = new THREE.Mesh(
    createBeveledBoxGeometry(0.033, 0.044, 0.136, 0.007, 0.003),
    opts.flapMat
  );
  flap.position.set(sign * 0.002, 0.068, 0);
  flap.rotation.z = -sign * 0.06;
  pocket.add(flap);

  // Dual concealed snap-button reliefs & bottom drainage eyelet
  for (const zSnap of [-0.036, 0.036]) {
    const snap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0055, 0.0055, 0.005, 10),
      opts.hardwareMat
    );
    snap.rotation.z = Math.PI / 2;
    snap.position.set(sign * 0.018, 0.056, zSnap);
    pocket.add(snap);
  }

  const grommet = new THREE.Mesh(
    new THREE.TorusGeometry(0.004, 0.0015, 6, 10),
    opts.hardwareMat
  );
  grommet.rotation.y = Math.PI / 2;
  grommet.position.set(sign * 0.014, -0.072, 0);
  pocket.add(grommet);

  return pocket;
}

export interface OperativeRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  leftWrist: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  rightWrist: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  leftAnkle: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  rightAnkle: THREE.Group;
  weaponAnchor: THREE.Group;
  shoulderAnchor: THREE.Object3D;
  colliders: GearCollider[];
  weaponAnchors?: WeaponAnchors;
  isHeavy: boolean;
  explodables: Array<{
    partId: string;
    group: THREE.Object3D;
    basePos: THREE.Vector3;
  }>;
  selectableMeshes: THREE.Mesh[];
  applyPoseImmediate: (pose: OperativePose) => void;
}

export interface BaseRigOptions {
  shoulderX?: number;
  hipX?: number;
}

export function createBaseRig(options?: BaseRigOptions): Omit<
  OperativeRig,
  'explodables' | 'selectableMeshes' | 'applyPoseImmediate' | 'colliders' | 'weaponAnchors' | 'isHeavy'
> {
  const shoulderX = options?.shoulderX ?? 0.192;
  const hipX = options?.hipX ?? 0.098;
  const root = new THREE.Group();

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.96, 0);
  root.add(pelvis);

  const spine = new THREE.Group();
  spine.position.set(0, 0.10, 0);
  pelvis.add(spine);

  const chest = new THREE.Group();
  chest.position.set(0, 0.18, 0);
  spine.add(chest);

  const neck = new THREE.Group();
  neck.position.set(0, 0.25, 0);
  chest.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 0.10, 0.01);
  neck.add(head);

  const leftShoulder = new THREE.Group();
  leftShoulder.position.set(shoulderX, 0.195, -0.008);
  chest.add(leftShoulder);

  const leftElbow = new THREE.Group();
  leftElbow.position.set(0, -0.285, 0);
  leftShoulder.add(leftElbow);

  const leftWrist = new THREE.Group();
  leftWrist.position.set(0, -0.255, 0);
  leftElbow.add(leftWrist);

  const rightShoulder = new THREE.Group();
  rightShoulder.position.set(-shoulderX, 0.195, -0.008);
  chest.add(rightShoulder);

  const rightElbow = new THREE.Group();
  rightElbow.position.set(0, -0.285, 0);
  rightShoulder.add(rightElbow);

  const rightWrist = new THREE.Group();
  rightWrist.position.set(0, -0.255, 0);
  rightElbow.add(rightWrist);

  const leftHip = new THREE.Group();
  leftHip.position.set(hipX, -0.025, 0);
  pelvis.add(leftHip);

  const leftKnee = new THREE.Group();
  leftKnee.position.set(0, -0.43, 0);
  leftHip.add(leftKnee);

  const leftAnkle = new THREE.Group();
  leftAnkle.position.set(0, -0.40, 0);
  leftKnee.add(leftAnkle);

  const rightHip = new THREE.Group();
  rightHip.position.set(-hipX, -0.025, 0);
  pelvis.add(rightHip);

  const rightKnee = new THREE.Group();
  rightKnee.position.set(0, -0.43, 0);
  rightHip.add(rightKnee);

  const rightAnkle = new THREE.Group();
  rightAnkle.position.set(0, -0.40, 0);
  rightKnee.add(rightAnkle);

  const weaponAnchor = new THREE.Group();
  root.add(weaponAnchor);

  const shoulderAnchor = new THREE.Object3D();
  shoulderAnchor.name = 'shoulderAnchor';
  shoulderAnchor.position.set(-(shoulderX - 0.034), 0.145, 0.172);
  chest.add(shoulderAnchor);

  return {
    root,
    pelvis,
    spine,
    chest,
    neck,
    head,
    leftShoulder,
    leftElbow,
    leftWrist,
    rightShoulder,
    rightElbow,
    rightWrist,
    leftHip,
    leftKnee,
    leftAnkle,
    rightHip,
    rightKnee,
    rightAnkle,
    weaponAnchor,
    shoulderAnchor,
  };
}

export function applyPoseToRig(
  rig: Omit<OperativeRig, 'explodables' | 'selectableMeshes' | 'applyPoseImmediate' | 'colliders' | 'weaponAnchors' | 'isHeavy'>,
  pose: OperativePose
): void {
  rig.pelvis.position.y = pose.pelvisY;
  rig.pelvis.rotation.set(pose.pelvisRot.x, pose.pelvisRot.y, pose.pelvisRot.z);
  rig.spine.rotation.set(pose.spineRot.x, pose.spineRot.y, pose.spineRot.z);
  rig.chest.rotation.set(pose.chestRot.x, pose.chestRot.y, pose.chestRot.z);
  rig.neck.rotation.set(pose.neckRot.x, pose.neckRot.y, pose.neckRot.z);
  rig.head.rotation.set(pose.headRot.x, pose.headRot.y, pose.headRot.z);

  rig.leftShoulder.rotation.set(pose.leftShoulder.x, pose.leftShoulder.y, pose.leftShoulder.z);
  rig.leftElbow.rotation.set(pose.leftElbow.x, pose.leftElbow.y, pose.leftElbow.z);
  rig.leftWrist.rotation.set(pose.leftWrist.x, pose.leftWrist.y, pose.leftWrist.z);

  rig.rightShoulder.rotation.set(pose.rightShoulder.x, pose.rightShoulder.y, pose.rightShoulder.z);
  rig.rightElbow.rotation.set(pose.rightElbow.x, pose.rightElbow.y, pose.rightElbow.z);
  rig.rightWrist.rotation.set(pose.rightWrist.x, pose.rightWrist.y, pose.rightWrist.z);

  rig.leftHip.rotation.set(pose.leftHip.x, pose.leftHip.y, pose.leftHip.z);
  rig.leftKnee.rotation.set(pose.leftKnee.x, pose.leftKnee.y, pose.leftKnee.z);
  rig.leftAnkle.rotation.set(pose.leftAnkle.x, pose.leftAnkle.y, pose.leftAnkle.z);

  rig.rightHip.rotation.set(pose.rightHip.x, pose.rightHip.y, pose.rightHip.z);
  rig.rightKnee.rotation.set(pose.rightKnee.x, pose.rightKnee.y, pose.rightKnee.z);
  rig.rightAnkle.rotation.set(pose.rightAnkle.x, pose.rightAnkle.y, pose.rightAnkle.z);

  rig.weaponAnchor.visible = pose.weaponVisible;
  rig.weaponAnchor.position.set(...pose.weaponPos);
  rig.weaponAnchor.rotation.set(...pose.weaponRot);
}
