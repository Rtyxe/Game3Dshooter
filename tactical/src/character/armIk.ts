import * as THREE from 'three';

export interface WeaponAnchors {
  gripR: THREE.Object3D;
  gripL: THREE.Object3D;
  stock: THREE.Object3D;
  muzzle: THREE.Object3D;
  magGrip?: THREE.Object3D;
  boltTap?: THREE.Object3D;
}

export interface GearCollider {
  id: string;
  parent: THREE.Object3D;
  /** Capsule endpoints in parent's local coordinates */
  localA: THREE.Vector3;
  localB: THREE.Vector3;
  radius: number;
  /** Used to distinguish vest/torso/pouch colliders in debug visualization */
  kind: 'torso' | 'vest' | 'pouch' | 'pelvis';
}

export interface ArmIKResult {
  shoulderPos: THREE.Vector3;
  elbowPos: THREE.Vector3;
  wristPos: THREE.Vector3;
  polePos: THREE.Vector3;
  collidingIds: string[];
  clamped: boolean;
}

export interface WeaponCollisionReport {
  collidingIds: string[];
  contactPoints: THREE.Vector3[];
}

// Pre-allocated scratch math helpers (never allocate inside render loop)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _dirST = new THREE.Vector3();
const _bendDir = new THREE.Vector3();
const _dirSE = new THREE.Vector3();
const _dirET = new THREE.Vector3();
const _xAxis = new THREE.Vector3();
const _yAxis = new THREE.Vector3();
const _zAxis = new THREE.Vector3();
const _basisMat = new THREE.Matrix4();
const _qParent = new THREE.Quaternion();
const _qElbowWorld = new THREE.Quaternion();
const _qShoulderWorld = new THREE.Quaternion();
const _qInv = new THREE.Quaternion();
const _pushAccum = new THREE.Vector3();
const _poleAdj = new THREE.Vector3();
const _cA = new THREE.Vector3();
const _cB = new THREE.Vector3();
const _segP = new THREE.Vector3();
const _colQ = new THREE.Vector3();
const _outDir = new THREE.Vector3();
const _stockOff = new THREE.Vector3();

export const HAND_PALM_GRIP_LOCAL = {
  right: new THREE.Vector3(0.036, -0.064, 0.008),
  left: new THREE.Vector3(-0.024, -0.056, 0.004),
  leftMag: new THREE.Vector3(-0.031, -0.067, 0.004),
} as const;

export type HandGripMode =
  | 'relaxed'
  | 'grip_handguard'
  | 'grip_magazine'
  | 'bolt_tap'
  | 'grip_pistol'
  | 'aim_trigger';

interface FingerRigData {
  sign: number;
  fingers: Array<{
    prox: THREE.Group;
    mid: THREE.Group;
    dist: THREE.Group;
    baseCurl: number;
    index: number;
  }>;
  thumbProx: THREE.Group;
  thumbDist: THREE.Group;
}

/**
 * Curls articulated hand fingers and thumb around the rifle handguard, magazine,
 * or pistol grip (or returns them to relaxed open pose in A-Pose).
 */
export function poseHandGrip(wrist: THREE.Group, mode: HandGripMode): void {
  for (let i = 0; i < wrist.children.length; i++) {
    const rig = wrist.children[i]?.userData?.fingerRig as FingerRigData | undefined;
    if (!rig) continue;
    const { sign, fingers, thumbProx, thumbDist } = rig;

    if (mode === 'relaxed') {
      for (const f of fingers) {
        f.prox.rotation.z = -sign * f.baseCurl;
        f.mid.rotation.z = -sign * 0.34;
        f.dist.rotation.z = -sign * 0.28;
      }
      thumbProx.rotation.set(-0.62, sign * 0.14, -sign * 0.16);
      thumbDist.rotation.set(0.12, 0, -sign * 0.18);
      return;
    }

    if (mode === 'grip_handguard') {
      for (const f of fingers) {
        // Wrap all 4 fingers smoothly along the right flank of the handguard
        f.prox.rotation.z = -sign * (0.84 + f.index * 0.03);
        f.mid.rotation.z = -sign * (1.02 + f.index * 0.02);
        f.dist.rotation.z = -sign * (0.80 + f.index * 0.02);
      }
      // Thumb rides upward along the exterior left flank without piercing the handguard
      thumbProx.rotation.set(-0.42, sign * 0.08, -sign * 0.48);
      thumbDist.rotation.set(0.06, 0, -sign * 0.34);
      return;
    }

    if (mode === 'grip_magazine') {
      for (const f of fingers) {
        // Firm clamp across the front face and far flank of the 30-round magazine
        f.prox.rotation.z = -sign * (1.02 + f.index * 0.03);
        f.mid.rotation.z = -sign * (1.22 + f.index * 0.02);
        f.dist.rotation.z = -sign * (0.90 + f.index * 0.02);
      }
      // Thumb rides firmly along the left flank pointing up toward the magwell
      thumbProx.rotation.set(-0.28, sign * 0.08, -sign * 0.44);
      thumbDist.rotation.set(0.06, 0, -sign * 0.28);
      return;
    }

    if (mode === 'bolt_tap') {
      for (const f of fingers) {
        f.prox.rotation.z = -sign * (0.56 + f.index * 0.04);
        f.mid.rotation.z = -sign * 0.78;
        f.dist.rotation.z = -sign * 0.56;
      }
      thumbProx.rotation.set(-0.44, sign * 0.10, -sign * 0.34);
      thumbDist.rotation.set(0.08, 0, -sign * 0.24);
      return;
    }

    // 'grip_pistol' or 'aim_trigger'
    for (const f of fingers) {
      if (f.index === 0) {
        if (mode === 'aim_trigger') {
          f.prox.rotation.z = -sign * 0.68;
          f.mid.rotation.z = -sign * 0.86;
          f.dist.rotation.z = -sign * 0.66;
        } else {
          // Index finger indexed cleanly forward along lower receiver / trigger guard frame
          f.prox.rotation.z = -sign * 0.36;
          f.mid.rotation.z = -sign * 0.44;
          f.dist.rotation.z = -sign * 0.30;
        }
      } else {
        f.prox.rotation.z = -sign * (0.90 + f.index * 0.03);
        f.mid.rotation.z = -sign * (1.06 + f.index * 0.02);
        f.dist.rotation.z = -sign * (0.84 + f.index * 0.02);
      }
    }
    // Right thumb rests firmly on the outer right flank of the grip below the receiver
    thumbProx.rotation.set(-0.34, sign * 0.06, -sign * 0.42);
    thumbDist.rotation.set(0.08, 0, -sign * 0.30);
  }
}

const _localOffset = new THREE.Vector3();

/**
 * Computes orthonormal local grip orientation quaternion so that a character's
 * articulated hand (`buildArticulatedHand` in anatomy.ts) wraps around the rifle:
 * - Right hand (palm +X_hand, fingers -Y_hand curl +X_hand, thumb +Z_hand):
 *   +X_hand points +X_gun (inward against right flank of pistol grip),
 *   +Z_hand points up-back along swept pistol grip tang (rotation.x = -0.34),
 *   -Y_hand points forward-up along trigger & frontstrap.
 * - Left hand (palm -X_hand, fingers -Y_hand curl -X_hand, thumb +Z_hand):
 *   -X_hand points upward (+Y_gun/+X_gun) cradling underside of handguard,
 *   -Y_hand wraps across underside & curls up around right side (-X_gun) of handguard,
 *   +Z_hand points forward (+Z_gun) along barrel.
 */
export function createHandGripQuaternion(
  side: 'left' | 'right',
  cantX = 0
): THREE.Quaternion {
  const mat = new THREE.Matrix4();
  if (side === 'right') {
    const s = Math.sin(0.35 + cantX);
    const c = Math.cos(0.35 + cantX);
    const xAx = new THREE.Vector3(1, 0, 0);
    const zAx = new THREE.Vector3(0, c, -s).normalize();
    const yAx = new THREE.Vector3().crossVectors(zAx, xAx).normalize();
    mat.makeBasis(xAx, yAx, zAx);
  } else {
    const xAx = new THREE.Vector3(-0.20, -0.98, 0).normalize();
    const zAx = new THREE.Vector3(0, 0, 1);
    const yAx = new THREE.Vector3().crossVectors(zAx, xAx).normalize();
    mat.makeBasis(xAx, yAx, zAx);
  }
  return new THREE.Quaternion().setFromRotationMatrix(mat);
}

/**
 * Beer-can magazine grip quaternion for the left hand in gun local space:
 * - Palm (-X_hand) presses against the left side (+X_gun) of the magazine
 * - Thumb (+Z_hand) points up-back along the magazine spine toward the magwell
 * - Fingers (-Y_hand) extend forward (+Z_gun) and curl around the front/right flank
 */
export function createMagGripQuaternion(magTiltX = 0.14): THREE.Quaternion {
  const zAx = new THREE.Vector3(0, Math.cos(magTiltX), -Math.sin(magTiltX)).normalize();
  const xAx = new THREE.Vector3(0.94, 0.0, 0.34).normalize();
  const yAx = new THREE.Vector3().crossVectors(zAx, xAx).normalize();
  xAx.crossVectors(yAx, zAx).normalize();
  const mat = new THREE.Matrix4().makeBasis(xAx, yAx, zAx);
  return new THREE.Quaternion().setFromRotationMatrix(mat);
}

/**
 * Left-hand bolt-catch / receiver slap quaternion in gun local space (M4A1 left side).
 */
export function createBoltTapQuaternion(): THREE.Quaternion {
  const xAx = new THREE.Vector3(0.96, -0.18, 0.20).normalize();
  const zAx = new THREE.Vector3(0, 0.65, 0.76).normalize();
  const yAx = new THREE.Vector3().crossVectors(zAx, xAx).normalize();
  xAx.crossVectors(yAx, zAx).normalize();
  const mat = new THREE.Matrix4().makeBasis(xAx, yAx, zAx);
  return new THREE.Quaternion().setFromRotationMatrix(mat);
}

/**
 * Left-hand over-the-top AK charging-handle rack quaternion in gun local space:
 * - Palm (-X_hand) faces down-right toward top-right receiver cover
 * - Fingers (-Y_hand) hook downward (-Y_gun) onto the right-side bolt handle
 */
export function createAkBoltRackQuaternion(): THREE.Quaternion {
  const xAx = new THREE.Vector3(0.54, 0.84, 0.0).normalize();
  const zAx = new THREE.Vector3(0.68, -0.44, 0.58).normalize();
  const yAx = new THREE.Vector3().crossVectors(zAx, xAx).normalize();
  xAx.crossVectors(yAx, zAx).normalize();
  const mat = new THREE.Matrix4().makeBasis(xAx, yAx, zAx);
  return new THREE.Quaternion().setFromRotationMatrix(mat);
}

/**
 * Computes world-space wrist joint position so that the hand's inner palm cradle
 * sits flush against `gripWorldPos` under `desiredWristWorldQuat`.
 */
export function computeWristTargetFromGrip(
  side: 'left' | 'right' | 'left_mag',
  gripWorldPos: THREE.Vector3,
  desiredWristWorldQuat: THREE.Quaternion,
  isHeavy: boolean,
  outWristPos: THREE.Vector3,
  localOverride?: THREE.Vector3
): THREE.Vector3 {
  if (localOverride) {
    _localOffset.copy(localOverride);
  } else {
    const key = side === 'left_mag' ? 'leftMag' : side;
    _localOffset.copy(HAND_PALM_GRIP_LOCAL[key]);
  }
  if (isHeavy) {
    _localOffset.x *= 1.14;
    _localOffset.y *= 1.04;
    _localOffset.z *= 1.14;
  }
  _localOffset.applyQuaternion(desiredWristWorldQuat);
  return outWristPos.copy(gripWorldPos).sub(_localOffset);
}

/**
 * Closest points between two 3D line segments [p0, p1] and [q0, q1].
 * Writes closest points into outP and outQ and returns squared distance.
 */
export function closestPointsBetweenSegments(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  q0: THREE.Vector3,
  q1: THREE.Vector3,
  outP: THREE.Vector3,
  outQ: THREE.Vector3
): number {
  const d1x = p1.x - p0.x;
  const d1y = p1.y - p0.y;
  const d1z = p1.z - p0.z;
  const d2x = q1.x - q0.x;
  const d2y = q1.y - q0.y;
  const d2z = q1.z - q0.z;
  const rx = p0.x - q0.x;
  const ry = p0.y - q0.y;
  const rz = p0.z - q0.z;

  const a = d1x * d1x + d1y * d1y + d1z * d1z;
  const e = d2x * d2x + d2y * d2y + d2z * d2z;
  const f = d2x * rx + d2y * ry + d2z * rz;

  let s = 0;
  let t = 0;
  const EPS = 1e-8;

  if (a <= EPS && e <= EPS) {
    outP.copy(p0);
    outQ.copy(q0);
    return p0.distanceToSquared(q0);
  }
  if (a <= EPS) {
    s = 0;
    t = THREE.MathUtils.clamp(f / e, 0, 1);
  } else {
    const c = d1x * rx + d1y * ry + d1z * rz;
    if (e <= EPS) {
      t = 0;
      s = THREE.MathUtils.clamp(-c / a, 0, 1);
    } else {
      const b = d1x * d2x + d1y * d2y + d1z * d2z;
      const denom = a * e - b * b;
      if (denom !== 0) {
        s = THREE.MathUtils.clamp((b * f - c * e) / denom, 0, 1);
      } else {
        s = 0;
      }
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = THREE.MathUtils.clamp(-c / a, 0, 1);
      } else if (t > 1) {
        t = 1;
        s = THREE.MathUtils.clamp((b - c) / a, 0, 1);
      }
    }
  }

  outP.set(p0.x + d1x * s, p0.y + d1y * s, p0.z + d1z * s);
  outQ.set(q0.x + d2x * t, q0.y + d2y * t, q0.z + d2z * t);
  return outP.distanceToSquared(outQ);
}

/**
 * Closed-form analytical Two-Bone IK solver in world space.
 * Computes exact elbow position (outElbow) and reachable clamped wrist position (outWrist)
 * given shoulder (S), target wrist (T), pole target (P), upper arm L1, and forearm L2.
 */
export function solveTwoBoneIKWorld(
  shoulderPos: THREE.Vector3,
  wristTargetPos: THREE.Vector3,
  polePos: THREE.Vector3,
  L1: number,
  L2: number,
  outElbow: THREE.Vector3,
  outWrist: THREE.Vector3
): boolean {
  _dirST.subVectors(wristTargetPos, shoulderPos);
  const rawDist = _dirST.length();
  const minDist = Math.abs(L1 - L2) + 0.015;
  const maxDist = L1 + L2 - 0.005;
  const clamped = rawDist < minDist || rawDist > maxDist;
  const d = THREE.MathUtils.clamp(rawDist, minDist, maxDist);

  if (rawDist > 1e-6) {
    _dirST.multiplyScalar(1 / rawDist);
  } else {
    _dirST.set(0, -1, 0);
  }

  outWrist.copy(shoulderPos).addScaledVector(_dirST, d);

  const cosAlpha = THREE.MathUtils.clamp(
    (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d),
    -1,
    1
  );
  const sinAlpha = Math.sqrt(Math.max(0, 1 - cosAlpha * cosAlpha));

  // Project pole direction orthogonal to S -> T
  _vA.subVectors(polePos, shoulderPos);
  const proj = _vA.dot(_dirST);
  _bendDir.copy(_vA).addScaledVector(_dirST, -proj);

  if (_bendDir.lengthSq() < 1e-6) {
    // Safe fallback orthogonal vector if pole is collinear with arm
    _vB.set(0, -1, 0);
    if (Math.abs(_vB.dot(_dirST)) > 0.9) _vB.set(1, 0, 0);
    _bendDir.crossVectors(_dirST, _vB);
  }
  _bendDir.normalize();

  outElbow
    .copy(shoulderPos)
    .addScaledVector(_dirST, L1 * cosAlpha)
    .addScaledVector(_bendDir, L1 * sinAlpha);

  return clamped;
}

/**
 * Resolves arm-vs-gear collider intersections by deflecting the elbow outward
 * through the pole target while keeping shoulder->elbow->wrist lengths exact.
 */
export function solveArmWithColliderAvoidance(
  shoulderPos: THREE.Vector3,
  wristTargetPos: THREE.Vector3,
  poleTargetPos: THREE.Vector3,
  L1: number,
  L2: number,
  colliders: GearCollider[],
  armRadius: number,
  outResult: ArmIKResult
): void {
  outResult.shoulderPos.copy(shoulderPos);
  outResult.collidingIds.length = 0;

  _poleAdj.copy(poleTargetPos);
  let clamped = solveTwoBoneIKWorld(
    shoulderPos,
    wristTargetPos,
    _poleAdj,
    L1,
    L2,
    outResult.elbowPos,
    outResult.wristPos
  );

  // Up to 8 push-out iterations deflecting pole target outside any penetrated gear collider
  for (let iter = 0; iter < 8; iter++) {
    _pushAccum.set(0, 0, 0);
    let maxPen = 0;

    for (let c = 0; c < colliders.length; c++) {
      const col = colliders[c];
      _cA.copy(col.localA).applyMatrix4(col.parent.matrixWorld);
      _cB.copy(col.localB).applyMatrix4(col.parent.matrixWorld);

      // Test forearm segment [elbow -> wrist]
      const sqDistFore = closestPointsBetweenSegments(
        outResult.elbowPos,
        outResult.wristPos,
        _cA,
        _cB,
        _segP,
        _colQ
      );
      const minSep = col.radius + armRadius;
      if (sqDistFore < minSep * minSep) {
        const dist = Math.sqrt(sqDistFore);
        const pen = minSep - dist;
        if (pen > maxPen) maxPen = pen;
        _outDir.subVectors(_segP, _colQ);
        if (_outDir.lengthSq() < 1e-8) {
          _outDir.subVectors(outResult.elbowPos, _cA);
        }
        if (_outDir.lengthSq() < 1e-8) {
          _outDir.set(shoulderPos.x < 0 ? -1 : 1, 0, 0.3);
        }
        _outDir.normalize();
        _pushAccum.addScaledVector(_outDir, Math.max(0.035, pen) * 3.4);
      }

      // Also test lower portion of upper arm [mid -> elbow]
      _vC.lerpVectors(shoulderPos, outResult.elbowPos, 0.45);
      const sqDistUpper = closestPointsBetweenSegments(
        _vC,
        outResult.elbowPos,
        _cA,
        _cB,
        _segP,
        _colQ
      );
      if (sqDistUpper < minSep * minSep) {
        const dist = Math.sqrt(sqDistUpper);
        const pen = minSep - dist;
        if (pen > maxPen) maxPen = pen;
        _outDir.subVectors(_segP, _colQ);
        if (_outDir.lengthSq() < 1e-8) {
          _outDir.set(shoulderPos.x < 0 ? -1 : 1, 0, 0.2);
        }
        _outDir.normalize();
        _pushAccum.addScaledVector(_outDir, Math.max(0.035, pen) * 3.0);
      }
    }

    if (maxPen < 0.001) {
      break;
    }

    _poleAdj.copy(outResult.elbowPos).add(_pushAccum);
    clamped = solveTwoBoneIKWorld(
      shoulderPos,
      wristTargetPos,
      _poleAdj,
      L1,
      L2,
      outResult.elbowPos,
      outResult.wristPos
    );
  }

  // Final pass after convergence to report any residual unresolvable collisions
  for (let c = 0; c < colliders.length; c++) {
    const col = colliders[c];
    _cA.copy(col.localA).applyMatrix4(col.parent.matrixWorld);
    _cB.copy(col.localB).applyMatrix4(col.parent.matrixWorld);
    const minSep = col.radius + armRadius - 0.001;

    const sqDistFore = closestPointsBetweenSegments(
      outResult.elbowPos,
      outResult.wristPos,
      _cA,
      _cB,
      _segP,
      _colQ
    );
    _vC.lerpVectors(shoulderPos, outResult.elbowPos, 0.45);
    const sqDistUpper = closestPointsBetweenSegments(
      _vC,
      outResult.elbowPos,
      _cA,
      _cB,
      _segP,
      _colQ
    );
    if (sqDistFore < minSep * minSep || sqDistUpper < minSep * minSep) {
      outResult.collidingIds.push(col.id);
    }
  }

  outResult.polePos.copy(_poleAdj);
  outResult.clamped = clamped;
}

/**
 * Applies solved world-space Two-Bone IK positions & grip wrist quaternion directly
 * to the character's Three.js `shoulder`, `elbow`, and `wrist` bone groups.
 */
export function applyArmIKToJoints(
  shoulder: THREE.Group,
  elbow: THREE.Group,
  wrist: THREE.Group,
  ik: ArmIKResult,
  desiredWristWorldQuat: THREE.Quaternion
): void {
  const chestParent = shoulder.parent;
  if (chestParent) {
    chestParent.getWorldQuaternion(_qParent);
  } else {
    _qParent.identity();
  }

  // Upper arm direction (-Y_shoulder)
  _dirSE.subVectors(ik.elbowPos, ik.shoulderPos).normalize();
  // Forearm direction
  _dirET.subVectors(ik.wristPos, ik.elbowPos).normalize();

  // Local -Y points along dirSE -> +Y points along -dirSE
  _yAxis.copy(_dirSE).negate();

  // +Z_shoulder points toward bend direction (component of dirET perpendicular to dirSE)
  const dot = _dirET.dot(_dirSE);
  _zAxis.copy(_dirET).addScaledVector(_dirSE, -dot);
  if (_zAxis.lengthSq() < 1e-6) {
    _zAxis.subVectors(ik.polePos, ik.shoulderPos);
    _zAxis.addScaledVector(_dirSE, -_zAxis.dot(_dirSE));
  }
  if (_zAxis.lengthSq() < 1e-6) {
    _zAxis.set(0, 0, 1);
  }
  _zAxis.normalize();

  // Right-handed basis: X = Y x Z
  _xAxis.crossVectors(_yAxis, _zAxis).normalize();
  _zAxis.crossVectors(_xAxis, _yAxis).normalize();

  _basisMat.makeBasis(_xAxis, _yAxis, _zAxis);
  _qShoulderWorld.setFromRotationMatrix(_basisMat);

  _qInv.copy(_qParent).invert();
  shoulder.quaternion.copy(_qInv).multiply(_qShoulderWorld);

  // Hinge angle at elbow (negative X rotation bends -Y toward +Z)
  const bendCos = THREE.MathUtils.clamp(_dirSE.dot(_dirET), -1, 1);
  const bendAngle = Math.acos(bendCos);
  elbow.rotation.set(-bendAngle, 0, 0);

  // Orient wrist in world space to match weapon grip orientation
  _qElbowWorld.copy(_qShoulderWorld).multiply(elbow.quaternion);
  _qInv.copy(_qElbowWorld).invert();
  wrist.quaternion.copy(_qInv).multiply(desiredWristWorldQuat);
}

/**
 * Places the weapon root in world space so that its `stock` anchor sits
 * flush at `shoulderTargetWorld` under `weaponWorldQuat`.
 */
export function computeWeaponPosFromStock(
  shoulderTargetWorld: THREE.Vector3,
  weaponWorldQuat: THREE.Quaternion,
  stockLocalPos: THREE.Vector3,
  outWeaponPos: THREE.Vector3
): THREE.Vector3 {
  _stockOff.copy(stockLocalPos).applyQuaternion(weaponWorldQuat);
  return outWeaponPos.copy(shoulderTargetWorld).sub(_stockOff);
}

/**
 * Checks weapon stock/receiver/barrel and magazine segments against torso & vest
 * colliders so debug mode can highlight any penetration in red.
 */
export function checkWeaponBodyIntersections(
  stockWorld: THREE.Vector3,
  muzzleWorld: THREE.Vector3,
  gripLWorld: THREE.Vector3,
  magWorld: THREE.Vector3 | null,
  colliders: GearCollider[],
  outReport: WeaponCollisionReport
): void {
  outReport.collidingIds.length = 0;
  outReport.contactPoints.length = 0;

  // Test two rifle body segments: buttstock->receiver-mid and gripL->muzzle (with small 1.8cm core radius)
  // Using a sub-segment inset 2cm ahead of buttpad so shoulder contact surface itself isn't flagged as inside-torso
  _vA.lerpVectors(stockWorld, gripLWorld, 0.08);
  const segments: Array<{ p0: THREE.Vector3; p1: THREE.Vector3; r: number }> = [
    { p0: _vA, p1: muzzleWorld, r: 0.018 },
  ];
  if (magWorld) {
    _vB.lerpVectors(stockWorld, gripLWorld, 0.62);
    segments.push({ p0: _vB, p1: magWorld, r: 0.015 });
  }

  for (let c = 0; c < colliders.length; c++) {
    const col = colliders[c];
    _cA.copy(col.localA).applyMatrix4(col.parent.matrixWorld);
    _cB.copy(col.localB).applyMatrix4(col.parent.matrixWorld);

    for (let s = 0; s < segments.length; s++) {
      const seg = segments[s];
      const sqDist = closestPointsBetweenSegments(
        seg.p0,
        seg.p1,
        _cA,
        _cB,
        _segP,
        _colQ
      );
      const minSep = col.radius + seg.r;
      if (sqDist < minSep * minSep - 1e-5) {
        if (!outReport.collidingIds.includes(col.id)) {
          outReport.collidingIds.push(col.id);
        }
        outReport.contactPoints.push(_segP.clone());
      }
    }
  }
}
