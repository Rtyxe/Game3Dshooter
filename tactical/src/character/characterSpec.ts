export type OperativeId = 'sas' | 'phoenix';
export type BodyBuildId = 'standard' | 'heavy';
export type PoseId = 'apose' | 'idle' | 'walk' | 'run' | 'crouch' | 'aim' | 'reload';
export type CameraPresetId = 'full' | 'head' | 'torso' | 'side' | 'back';
export type LightingPresetId = 'studio' | 'dust' | 'hangar';

export interface JointEuler {
  x: number;
  y: number;
  z: number;
}

export interface OperativePose {
  id: PoseId;
  label: string;
  pelvisY: number;
  pelvisRot: JointEuler;
  spineRot: JointEuler;
  chestRot: JointEuler;
  neckRot: JointEuler;
  headRot: JointEuler;
  leftShoulder: JointEuler;
  leftElbow: JointEuler;
  leftWrist: JointEuler;
  rightShoulder: JointEuler;
  rightElbow: JointEuler;
  rightWrist: JointEuler;
  leftHip: JointEuler;
  leftKnee: JointEuler;
  leftAnkle: JointEuler;
  rightHip: JointEuler;
  rightKnee: JointEuler;
  rightAnkle: JointEuler;
  weaponVisible: boolean;
  weaponPos: [number, number, number];
  weaponRot: [number, number, number];
}

export interface WeaponRigPoseParams {
  ikEnabled: boolean;
  /** Offset from shoulderAnchor in chest coordinates */
  stockOffset: [number, number, number];
  /** Rifle orientation Euler (XYZ) in chest coordinates */
  aimEuler: [number, number, number];
  /** Left elbow pole target in chest coordinates (down & forward) */
  poleL: [number, number, number];
  /** Right elbow pole target in chest coordinates (down & outward) */
  poleR: [number, number, number];
  /** Subtle anatomical scapula protraction for long-arm aiming reach */
  leftShoulderProtractionZ: number;
  leftShoulderInwardX: number;
  /** Normalized reload phase in [0, 1), or -1 when inactive */
  reloadPhase: number;
  /** True while magazine is removed from magwell and physically carried by the left hand */
  reloadMagDetached: boolean;
  /** Vertical magazine extraction/insertion travel along magwell axis (gun local Y) */
  reloadMagDropY: number;
  /** Blend [0..1] for left hand detaching from gripL -> magGrip */
  reloadLeftBlend: number;
  /** Blend [0..1] for left hand moving between magwell approach and chest pouch */
  reloadPouchBlend: number;
  /** Smooth [0..1] downward dip inside chest pouch during magazine swap */
  reloadPouchDip: number;
  /** Smooth [0..1] bolt-release / receiver tap after fresh mag is seated */
  reloadBoltBlend: number;
}

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export interface LightingPreset {
  id: LightingPresetId;
  label: string;
  backgroundHex: number;
  fogHex: number;
  fogDensity: number;
  keyColor: number;
  keyIntensity: number;
  keyPosition: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  rimIntensity: number;
  floorColor: number;
  gridColor: number;
}

export interface PartMetadata {
  id: string;
  title: string;
  category: string;
  materialNote: string;
  explodeDir: [number, number, number];
}

export interface OperativeProfile {
  id: OperativeId;
  name: string;
  faction: string;
  weaponName: string;
  summary: string;
  partCount: number;
}

export interface BodyBuildSpec {
  id: BodyBuildId;
  label: string;
  shoulderX: number;
  hipX: number;
  weaponForwardOffsetZ: number;
}

export const BODY_BUILDS: Record<BodyBuildId, BodyBuildSpec> = {
  standard: {
    id: 'standard',
    label: 'Standard',
    shoulderX: 0.192,
    hipX: 0.098,
    weaponForwardOffsetZ: 0,
  },
  heavy: {
    id: 'heavy',
    label: 'Heavy',
    shoulderX: 0.228,
    hipX: 0.120,
    weaponForwardOffsetZ: 0.075,
  },
};

export function getAdjustedPoseForBuild(
  pose: OperativePose,
  buildId: BodyBuildId
): OperativePose {
  if (buildId === 'standard' || !pose.weaponVisible) {
    return pose;
  }
  const spec = BODY_BUILDS[buildId];
  return {
    ...pose,
    weaponPos: [
      pose.weaponPos[0],
      pose.weaponPos[1],
      Number((pose.weaponPos[2] + spec.weaponForwardOffsetZ).toFixed(4)),
    ],
  };
}

// Anatomical constants (meters)
export const ANATOMY = {
  ankleToSole: 0.11,
  thighLength: 0.43,
  shinLength: 0.40,
  hipOffsetY: -0.02, // hip pivot relative to pelvis root
} as const;

export function computeGroundedPelvisY(
  leftHipRx: number,
  leftKneeRx: number,
  rightHipRx: number,
  rightKneeRx: number
): number {
  const leftDrop =
    ANATOMY.thighLength * Math.cos(leftHipRx) +
    ANATOMY.shinLength * Math.cos(leftHipRx + leftKneeRx);
  const rightDrop =
    ANATOMY.thighLength * Math.cos(rightHipRx) +
    ANATOMY.shinLength * Math.cos(rightHipRx + rightKneeRx);
  const lowestDrop = Math.min(leftDrop, rightDrop);
  return Number((ANATOMY.ankleToSole + lowestDrop - ANATOMY.hipOffsetY).toFixed(4));
}

export function computeFootGroundError(
  pelvisY: number,
  hipRx: number,
  kneeRx: number
): number {
  const hipWorldY = pelvisY + ANATOMY.hipOffsetY;
  const ankleWorldY =
    hipWorldY -
    ANATOMY.thighLength * Math.cos(hipRx) -
    ANATOMY.shinLength * Math.cos(hipRx + kneeRx);
  return ankleWorldY - ANATOMY.ankleToSole;
}

export const OPERATIVE_PROFILES: Record<OperativeId, OperativeProfile> = {
  sas: {
    id: 'sas',
    name: 'SAS Tactical Operative',
    faction: 'Counter-Terrorist Unit',
    weaponName: 'M4A1 Carbine',
    summary: 'S10 respirator with blue-ring filter, navy ripstop field jacket, olive MOLLE plate carrier, drop-leg holster, riveted knee pads.',
    partCount: 42,
  },
  phoenix: {
    id: 'phoenix',
    name: 'Phoenix Field Operative',
    faction: 'Insurgent Cell',
    weaponName: 'AK-47 Rifle',
    summary: 'Ribbed 3-hole knit balaclava, rolled-sleeve plaid shirt, tan Kevlar plate carrier, brass claw belt, olive cargo pants.',
    partCount: 38,
  },
};

export const WALK_CYCLE_CADENCE_RAD_PER_SEC = 6.2;
export const RUN_CYCLE_CADENCE_RAD_PER_SEC = 11.4;
export const RELOAD_CYCLE_SECONDS = 3.0;

function computeLegWalkKinematics(theta: number): {
  hipRx: number;
  kneeRx: number;
  ankleRx: number;
} {
  const hipRx = -0.02 - 0.28 * Math.cos(theta);
  const stanceBend = 0.06 * Math.pow(Math.max(0, Math.sin(theta + 0.2)), 1.1);
  const swingBend = 0.44 * Math.pow(Math.max(0, -Math.sin(theta - 0.15)), 1.3);
  const kneeRx = 0.12 + stanceBend + swingBend;
  const pushOff = 0.18 * Math.pow(Math.max(0, Math.sin(theta - Math.PI * 0.45)), 1.3);
  const ankleRx = -0.05 - 0.06 * Math.sin(theta) + pushOff;
  return { hipRx, kneeRx, ankleRx };
}

function computeLegRunKinematics(theta: number): {
  hipRx: number;
  kneeRx: number;
  ankleRx: number;
} {
  // High-knee forward drive (~ -0.74 rad) -> active paw-back strike (-0.56 rad at theta=0)
  // -> vertical mid-stance (~ 0.45*PI) -> forceful rear push-off (+0.44 rad at theta=PI)
  const hipRx =
    -0.14 -
    0.50 * Math.cos(theta) +
    0.20 * Math.sin(theta) +
    0.08 * Math.cos(2 * theta) +
    0.05 * Math.sin(2 * theta);
  // Cushioned mid-stance knee absorption + crisp post-toe-off heel-kick fold (~1.54 rad)
  const stanceCushion = Math.pow(Math.max(0, Math.sin(theta + 0.35)), 1.35);
  const swingBump = Math.pow(Math.max(0, -Math.sin(theta + 0.28)), 1.45);
  const kneeRx = 0.24 + 0.36 * stanceCushion + 1.30 * swingBump;
  // Stance dorsiflexion rolling into plantarflexed push-off, slight dorsiflexion in swing
  const stanceDorsi = Math.pow(Math.max(0, Math.sin(theta + 0.15)), 1.2);
  const pushOff = Math.pow(Math.max(0, Math.sin(theta - Math.PI * 0.45)), 1.4);
  const swingDorsi = Math.max(0, -Math.sin(theta));
  const ankleRx = 0.02 - 0.34 * stanceDorsi + 0.36 * pushOff - 0.14 * swingDorsi;
  return { hipRx, kneeRx, ankleRx };
}

export function evaluateWalkPose(
  phaseRad: number,
  buildId: BodyBuildId = 'standard'
): OperativePose {
  const leftLeg = computeLegWalkKinematics(phaseRad);
  const rightLeg = computeLegWalkKinematics(phaseRad + Math.PI);
  const pelvisY = computeGroundedPelvisY(
    leftLeg.hipRx,
    leftLeg.kneeRx,
    rightLeg.hipRx,
    rightLeg.kneeRx
  );

  const stride = Math.cos(phaseRad);
  const doubleCos = Math.cos(2 * phaseRad);
  const isHeavy = buildId === 'heavy';
  const weaponZOffset = isHeavy ? BODY_BUILDS.heavy.weaponForwardOffsetZ : 0;

  return {
    id: 'walk',
    label: 'Walk',
    pelvisY: Number((pelvisY + 0.008 * Math.max(0, -doubleCos)).toFixed(4)),
    pelvisRot: { x: 0.04, y: 0.18 - 0.06 * stride, z: 0.015 * Math.sin(phaseRad) },
    spineRot: { x: 0.06 + 0.01 * doubleCos, y: -0.06 + 0.03 * stride, z: -0.01 * Math.sin(phaseRad) },
    chestRot: { x: 0.06, y: -0.09 + 0.04 * stride, z: -0.01 * Math.sin(phaseRad) },
    neckRot: { x: -0.06, y: -0.02 * stride, z: 0 },
    headRot: { x: -0.05, y: -0.02 * stride, z: 0 },
    leftShoulder: { x: -0.70, y: -0.40, z: 0.25 },
    leftElbow: { x: -1.55, y: 0.25, z: 0 },
    leftWrist: { x: 0.05, y: 0.18, z: -0.32 },
    rightShoulder: { x: 0.10, y: 0.65, z: -0.20 },
    rightElbow: { x: -2.10, y: 0, z: 0 },
    rightWrist: { x: -0.08, y: -0.10, z: 0.16 },
    leftHip: { x: leftLeg.hipRx, y: 0.06, z: 0.05 },
    leftKnee: { x: leftLeg.kneeRx, y: 0, z: 0 },
    leftAnkle: { x: leftLeg.ankleRx, y: 0, z: -0.05 },
    rightHip: { x: rightLeg.hipRx, y: -0.06, z: -0.05 },
    rightKnee: { x: rightLeg.kneeRx, y: 0, z: 0 },
    rightAnkle: { x: rightLeg.ankleRx, y: 0, z: 0.05 },
    weaponVisible: true,
    weaponPos: [0.0, Number((pelvisY + 0.34).toFixed(4)), Number((0.28 + weaponZOffset).toFixed(4))],
    weaponRot: [0.14, 0.56, -0.05],
  };
}

/**
 * Evaluates a full biomechanical tactical sprint/run frame at stride phase (radians).
 * Guarantees grounded stance support without floor penetration and build-aware weapon clearance.
 */
export function evaluateRunPose(
  phaseRad: number,
  buildId: BodyBuildId = 'standard'
): OperativePose {
  const leftLeg = computeLegRunKinematics(phaseRad);
  const rightLeg = computeLegRunKinematics(phaseRad + Math.PI);

  const leftDrop =
    ANATOMY.thighLength * Math.cos(leftLeg.hipRx) +
    ANATOMY.shinLength * Math.cos(leftLeg.hipRx + leftLeg.kneeRx);
  const rightDrop =
    ANATOMY.thighLength * Math.cos(rightLeg.hipRx) +
    ANATOMY.shinLength * Math.cos(rightLeg.hipRx + rightLeg.kneeRx);
  const groundedY = ANATOMY.ankleToSole + Math.max(leftDrop, rightDrop) - ANATOMY.hipOffsetY;
  // Double-frequency flight lift peaking during push-off -> strike transition (~0.82*PI)
  const flightLift = 0.030 * Math.pow(Math.max(0, Math.cos(2 * phaseRad + 1.13)), 1.25);
  const pelvisY = Number((groundedY + flightLift).toFixed(4));

  const stride = Math.cos(phaseRad); // +1 when left leg is forward, -1 when right leg is forward
  const doubleBounce = Math.sin(2 * phaseRad + 0.4);
  const doubleCos = Math.cos(2 * phaseRad + 1.13);
  const isHeavy = buildId === 'heavy';
  const armSpread = isHeavy ? 0.06 : 0;
  const weaponZOffset = isHeavy ? BODY_BUILDS.heavy.weaponForwardOffsetZ : 0;

  return {
    id: 'run',
    label: 'Run',
    pelvisY,
    pelvisRot: {
      x: 0.10 + 0.02 * doubleCos,
      y: 0.08 - 0.16 * stride,
      z: 0.045 * Math.sin(phaseRad),
    },
    spineRot: {
      x: 0.14 + 0.025 * doubleCos,
      y: -0.04 + 0.07 * stride,
      z: -0.025 * Math.sin(phaseRad),
    },
    chestRot: {
      x: 0.10 + 0.02 * doubleCos,
      y: -0.05 + 0.09 * stride,
      z: -0.025 * Math.sin(phaseRad),
    },
    neckRot: {
      x: -0.18,
      y: -0.03 * stride,
      z: 0,
    },
    headRot: {
      x: -0.15 - 0.025 * doubleCos,
      y: -0.03 * stride,
      z: 0,
    },
    leftShoulder: {
      x: -0.74 + 0.10 * stride,
      y: -0.38 + 0.05 * stride,
      z: 0.24 + armSpread,
    },
    leftElbow: {
      x: -1.56 - 0.10 * stride,
      y: 0.24,
      z: 0,
    },
    leftWrist: {
      x: 0.06,
      y: 0.16,
      z: -0.28,
    },
    rightShoulder: {
      x: 0.06 - 0.10 * stride,
      y: 0.62 + 0.05 * stride,
      z: -0.20 - armSpread,
    },
    rightElbow: {
      x: -2.08 + 0.10 * stride,
      y: 0,
      z: 0,
    },
    rightWrist: {
      x: -0.08,
      y: -0.10,
      z: 0.14,
    },
    leftHip: {
      x: leftLeg.hipRx,
      y: 0.06,
      z: 0.05,
    },
    leftKnee: {
      x: leftLeg.kneeRx,
      y: 0,
      z: 0,
    },
    leftAnkle: {
      x: leftLeg.ankleRx,
      y: 0,
      z: -0.05,
    },
    rightHip: {
      x: rightLeg.hipRx,
      y: -0.06,
      z: -0.05,
    },
    rightKnee: {
      x: rightLeg.kneeRx,
      y: 0,
      z: 0,
    },
    rightAnkle: {
      x: rightLeg.ankleRx,
      y: 0,
      z: 0.05,
    },
    weaponVisible: true,
    weaponPos: [
      Number((0.005 + 0.018 * stride).toFixed(4)),
      Number((pelvisY + 0.305 + 0.014 * doubleBounce).toFixed(4)),
      Number((0.33 + weaponZOffset + 0.014 * doubleCos).toFixed(4)),
    ],
    weaponRot: [
      Number((0.11 + 0.03 * doubleBounce).toFixed(4)),
      Number((0.64 - 0.04 * stride).toFixed(4)),
      Number((-0.14 + 0.045 * stride).toFixed(4)),
    ],
  };
}

export const POSES: Record<PoseId, OperativePose> = {
  apose: {
    id: 'apose',
    label: 'A-Pose',
    pelvisY: computeGroundedPelvisY(0, 0, 0, 0),
    pelvisRot: { x: 0, y: 0, z: 0 },
    spineRot: { x: 0.02, y: 0, z: 0 },
    chestRot: { x: -0.02, y: 0, z: 0 },
    neckRot: { x: 0, y: 0, z: 0 },
    headRot: { x: 0, y: 0, z: 0 },
    leftShoulder: { x: 0.03, y: 0, z: 0.56 },
    leftElbow: { x: -0.14, y: 0, z: 0 },
    leftWrist: { x: 0, y: 0, z: -0.08 },
    rightShoulder: { x: 0.03, y: 0, z: -0.56 },
    rightElbow: { x: -0.14, y: 0, z: 0 },
    rightWrist: { x: 0, y: 0, z: 0.08 },
    leftHip: { x: 0, y: 0.04, z: 0.08 },
    leftKnee: { x: 0.02, y: 0, z: 0 },
    leftAnkle: { x: -0.02, y: 0, z: -0.08 },
    rightHip: { x: 0, y: -0.04, z: -0.08 },
    rightKnee: { x: 0.02, y: 0, z: 0 },
    rightAnkle: { x: -0.02, y: 0, z: 0.08 },
    weaponVisible: false,
    weaponPos: [0, 0, 0],
    weaponRot: [0, 0, 0],
  },
  idle: {
    id: 'idle',
    label: 'Idle',
    pelvisY: computeGroundedPelvisY(-0.14, 0.24, 0.10, 0.12),
    pelvisRot: { x: 0.03, y: 0.22, z: 0 },
    spineRot: { x: 0.06, y: -0.08, z: 0 },
    chestRot: { x: 0.06, y: -0.14, z: 0 },
    neckRot: { x: -0.06, y: 0.05, z: 0 },
    headRot: { x: -0.05, y: -0.04, z: 0 },
    leftShoulder: { x: -0.70, y: -0.40, z: 0.25 },
    leftElbow: { x: -1.55, y: 0.25, z: 0 },
    leftWrist: { x: 0.05, y: 0.18, z: -0.32 },
    rightShoulder: { x: 0.10, y: 0.65, z: -0.20 },
    rightElbow: { x: -2.10, y: 0, z: 0 },
    rightWrist: { x: -0.08, y: -0.10, z: 0.16 },
    leftHip: { x: -0.14, y: 0.10, z: 0.08 },
    leftKnee: { x: 0.24, y: 0, z: 0 },
    leftAnkle: { x: -0.10, y: 0, z: -0.08 },
    rightHip: { x: 0.10, y: -0.10, z: -0.06 },
    rightKnee: { x: 0.12, y: 0, z: 0 },
    rightAnkle: { x: -0.22, y: 0, z: 0.06 },
    weaponVisible: true,
    weaponPos: [0.0, 1.31, 0.28],
    weaponRot: [0.16, 0.56, -0.05],
  },
  walk: evaluateWalkPose(0, 'standard'),
  run: evaluateRunPose(0, 'standard'),
  crouch: {
    id: 'crouch',
    label: 'Crouch',
    pelvisY: computeGroundedPelvisY(-0.78, 1.28, -0.46, 0.96),
    pelvisRot: { x: 0.10, y: 0.24, z: 0 },
    spineRot: { x: 0.16, y: -0.10, z: 0 },
    chestRot: { x: 0.12, y: -0.16, z: 0 },
    neckRot: { x: -0.14, y: 0.06, z: 0 },
    headRot: { x: -0.12, y: -0.04, z: 0 },
    leftShoulder: { x: -0.85, y: -0.40, z: 0.05 },
    leftElbow: { x: -1.25, y: 0.25, z: 0 },
    leftWrist: { x: 0.05, y: 0.16, z: -0.28 },
    rightShoulder: { x: -0.05, y: 0.50, z: -0.10 },
    rightElbow: { x: -1.80, y: 0, z: 0 },
    rightWrist: { x: -0.08, y: -0.10, z: 0.14 },
    leftHip: { x: -0.78, y: 0.15, z: 0.12 },
    leftKnee: { x: 1.28, y: 0, z: 0 },
    leftAnkle: { x: -0.50, y: 0, z: -0.10 },
    rightHip: { x: -0.46, y: -0.14, z: -0.10 },
    rightKnee: { x: 0.96, y: 0, z: 0 },
    rightAnkle: { x: -0.50, y: 0, z: 0.08 },
    weaponVisible: true,
    weaponPos: [0.01, 1.00, 0.36],
    weaponRot: [0.05, 0.48, -0.03],
  },
  aim: {
    id: 'aim',
    label: 'Aim',
    pelvisY: computeGroundedPelvisY(-0.20, 0.32, 0.12, 0.14),
    pelvisRot: { x: 0.04, y: 0.16, z: 0 },
    spineRot: { x: 0.06, y: -0.18, z: 0 },
    chestRot: { x: 0.05, y: -0.34, z: 0 },
    neckRot: { x: -0.04, y: 0.14, z: 0 },
    headRot: { x: 0.04, y: 0.28, z: -0.09 },
    leftShoulder: { x: -1.05, y: -0.30, z: 0.15 },
    leftElbow: { x: -1.35, y: 0.20, z: 0 },
    leftWrist: { x: 0.04, y: 0.12, z: -0.20 },
    rightShoulder: { x: -0.25, y: 0.45, z: -0.25 },
    rightElbow: { x: -1.95, y: 0, z: 0 },
    rightWrist: { x: -0.06, y: -0.08, z: 0.12 },
    leftHip: { x: -0.20, y: 0.12, z: 0.08 },
    leftKnee: { x: 0.32, y: 0, z: 0 },
    leftAnkle: { x: -0.12, y: 0, z: -0.08 },
    rightHip: { x: 0.12, y: -0.10, z: -0.06 },
    rightKnee: { x: 0.14, y: 0, z: 0 },
    rightAnkle: { x: -0.26, y: 0, z: 0.06 },
    weaponVisible: true,
    weaponPos: [-0.08, 1.38, 0.28],
    weaponRot: [-0.035, 0.44, 0.0],
  },
  reload: {
    id: 'reload',
    label: 'Reload',
    pelvisY: computeGroundedPelvisY(-0.16, 0.26, 0.10, 0.12),
    pelvisRot: { x: 0.04, y: 0.20, z: 0 },
    spineRot: { x: 0.08, y: -0.10, z: 0 },
    chestRot: { x: 0.08, y: -0.16, z: 0 },
    neckRot: { x: 0.04, y: 0.06, z: 0 },
    headRot: { x: 0.14, y: 0.02, z: -0.05 },
    leftShoulder: { x: -0.60, y: -0.25, z: 0.22 },
    leftElbow: { x: -1.55, y: 0.20, z: 0 },
    leftWrist: { x: 0.05, y: 0.14, z: -0.20 },
    rightShoulder: { x: 0.08, y: 0.62, z: -0.20 },
    rightElbow: { x: -2.05, y: 0, z: 0 },
    rightWrist: { x: -0.08, y: -0.10, z: 0.16 },
    leftHip: { x: -0.16, y: 0.10, z: 0.08 },
    leftKnee: { x: 0.26, y: 0, z: 0 },
    leftAnkle: { x: -0.10, y: 0, z: -0.08 },
    rightHip: { x: 0.10, y: -0.10, z: -0.06 },
    rightKnee: { x: 0.12, y: 0, z: 0 },
    rightAnkle: { x: -0.22, y: 0, z: 0.06 },
    weaponVisible: true,
    weaponPos: [0.0, 1.32, 0.28],
    weaponRot: [-0.14, 0.64, 0.34],
  },
};

function smooth01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Unified pure evaluator returning both body joint Euler targets and
 * Two-Bone IK / shoulder-stock parameters for every pose on both body builds.
 */
export function evaluatePoseAtTime(
  poseId: PoseId,
  timeSec: number,
  buildId: BodyBuildId = 'standard'
): { pose: OperativePose; rigIk: WeaponRigPoseParams } {
  const isHeavy = buildId === 'heavy';
  const heavyLat = isHeavy ? 0.045 : 0;

  if (poseId === 'apose') {
    return {
      pose: POSES.apose,
      rigIk: {
        ikEnabled: false,
        stockOffset: [0, 0, 0],
        aimEuler: [0, 0, 0],
        poleL: [0.28, -0.24, 0.22],
        poleR: [-0.38, -0.22, -0.12],
        leftShoulderProtractionZ: 0,
        leftShoulderInwardX: 0,
        reloadPhase: -1,
        reloadMagDetached: false,
        reloadMagDropY: 0,
        reloadLeftBlend: 0,
        reloadPouchBlend: 0,
        reloadPouchDip: 0,
        reloadBoltBlend: 0,
      },
    };
  }

  if (poseId === 'idle') {
    const breath = Math.sin(timeSec * 1.9);
    const base = POSES.idle;
    const pose: OperativePose = {
      ...base,
      chestRot: { ...base.chestRot, x: base.chestRot.x + 0.012 * breath },
      headRot: { ...base.headRot, x: base.headRot.x - 0.01 * breath },
    };
    return {
      pose: getAdjustedPoseForBuild(pose, buildId),
      rigIk: {
        ikEnabled: true,
        stockOffset: [isHeavy ? -0.008 : -0.004, -0.014 + 0.004 * breath, isHeavy ? 0.050 : 0.042],
        aimEuler: [0.16, 0.53, -0.04],
        poleL: [0.34 + heavyLat, -0.32, 0.34],
        poleR: [-0.44 - heavyLat, -0.28, 0.02],
        leftShoulderProtractionZ: isHeavy ? 0.080 : 0.044,
        leftShoulderInwardX: isHeavy ? 0.026 : 0.012,
        reloadPhase: -1,
        reloadMagDetached: false,
        reloadMagDropY: 0,
        reloadLeftBlend: 0,
        reloadPouchBlend: 0,
        reloadPouchDip: 0,
        reloadBoltBlend: 0,
      },
    };
  }

  if (poseId === 'walk') {
    const phase = timeSec * WALK_CYCLE_CADENCE_RAD_PER_SEC;
    const stride = Math.cos(phase);
    const bounce = Math.sin(2 * phase);
    const pose = evaluateWalkPose(phase, buildId);
    return {
      pose,
      rigIk: {
        ikEnabled: true,
        stockOffset: [isHeavy ? -0.008 : -0.004, -0.014 + 0.005 * bounce, isHeavy ? 0.050 : 0.042],
        aimEuler: [0.15 + 0.02 * bounce, 0.55 + 0.03 * stride, -0.04],
        poleL: [0.35 + heavyLat, -0.32, 0.34],
        poleR: [-0.44 - heavyLat, -0.28, 0.02],
        leftShoulderProtractionZ: isHeavy ? 0.082 : 0.046,
        leftShoulderInwardX: isHeavy ? 0.026 : 0.012,
        reloadPhase: -1,
        reloadMagDetached: false,
        reloadMagDropY: 0,
        reloadLeftBlend: 0,
        reloadPouchBlend: 0,
        reloadPouchDip: 0,
        reloadBoltBlend: 0,
      },
    };
  }

  if (poseId === 'run') {
    const phase = timeSec * RUN_CYCLE_CADENCE_RAD_PER_SEC;
    const stride = Math.cos(phase);
    const bounce = Math.sin(2 * phase + 0.4);
    const pose = evaluateRunPose(phase, buildId);
    return {
      pose,
      rigIk: {
        ikEnabled: true,
        stockOffset: [isHeavy ? -0.008 : -0.004, -0.015 + 0.008 * bounce, isHeavy ? 0.050 : 0.040],
        aimEuler: [0.10 + 0.03 * bounce, 0.63 - 0.04 * stride, -0.14 + 0.045 * stride],
        poleL: [0.35 + heavyLat, -0.30 + 0.02 * stride, 0.34],
        poleR: [-0.45 - heavyLat, -0.26 - 0.02 * stride, 0.02],
        leftShoulderProtractionZ: isHeavy ? 0.078 : 0.044,
        leftShoulderInwardX: isHeavy ? 0.026 : 0.012,
        reloadPhase: -1,
        reloadMagDetached: false,
        reloadMagDropY: 0,
        reloadLeftBlend: 0,
        reloadPouchBlend: 0,
        reloadPouchDip: 0,
        reloadBoltBlend: 0,
      },
    };
  }

  if (poseId === 'crouch') {
    return {
      pose: getAdjustedPoseForBuild(POSES.crouch, buildId),
      rigIk: {
        ikEnabled: true,
        stockOffset: [isHeavy ? -0.008 : -0.004, -0.008, isHeavy ? 0.048 : 0.040],
        aimEuler: [0.05, 0.52, -0.03],
        poleL: [0.34 + heavyLat, -0.30, 0.35],
        poleR: [-0.44 - heavyLat, -0.28, 0.0],
        leftShoulderProtractionZ: isHeavy ? 0.084 : 0.048,
        leftShoulderInwardX: isHeavy ? 0.026 : 0.012,
        reloadPhase: -1,
        reloadMagDetached: false,
        reloadMagDropY: 0,
        reloadLeftBlend: 0,
        reloadPouchBlend: 0,
        reloadPouchDip: 0,
        reloadBoltBlend: 0,
      },
    };
  }

  if (poseId === 'aim') {
    return {
      pose: getAdjustedPoseForBuild(POSES.aim, buildId),
      rigIk: {
        ikEnabled: true,
        stockOffset: [isHeavy ? 0.004 : 0.008, 0.018, isHeavy ? 0.016 : 0.008],
        aimEuler: [-0.035, 0.46, 0.0],
        poleL: [0.31 + heavyLat, -0.26, 0.36],
        poleR: [-0.45 - heavyLat, -0.24, 0.02],
        leftShoulderProtractionZ: isHeavy ? 0.094 : 0.058,
        leftShoulderInwardX: isHeavy ? 0.030 : 0.014,
        reloadPhase: -1,
        reloadMagDetached: false,
        reloadMagDropY: 0,
        reloadLeftBlend: 0,
        reloadPouchBlend: 0,
        reloadPouchDip: 0,
        reloadBoltBlend: 0,
      },
    };
  }

  // 'reload': 5-phase physical tactical reload (3.0s seamless loop)
  // 0.00..0.15: roll rifle into chest workspace & sweep left hand below handguard to magazine
  // 0.15..0.27: pull spent magazine straight down along magwell axis
  // 0.27..0.44: carry spent mag in left palm cleanly out & up to front-left chest mag pouch
  // 0.44..0.58: dip into chest pouch to stow spent mag & draw fresh mag
  // 0.58..0.73: bring fresh mag up to magwell alignment point
  // 0.73..0.83: seat fresh mag straight up into receiver magwell
  // 0.83..0.92: crisp bolt-catch slap / charging-handle rack
  // 0.92..1.00: return left hand cleanly under handguard to gripL & level rifle
  const p = ((timeSec % RELOAD_CYCLE_SECONDS) + RELOAD_CYCLE_SECONDS) % RELOAD_CYCLE_SECONDS / RELOAD_CYCLE_SECONDS;
  let reloadMagDetached = false;
  let reloadLeftBlend = 0;
  let reloadPouchBlend = 0;
  let reloadPouchDip = 0;
  let reloadMagDropY = 0;
  let reloadBoltBlend = 0;
  let cantRoll = 0.14;
  let cantPitch = 0.06;

  if (p < 0.15) {
    const k = smooth01(p / 0.15);
    reloadLeftBlend = k;
    cantRoll = 0.14 + 0.22 * k;
    cantPitch = 0.06 - 0.04 * k;
  } else if (p < 0.27) {
    const k = smooth01((p - 0.15) / 0.12);
    reloadMagDetached = true;
    reloadLeftBlend = 1;
    reloadMagDropY = -0.175 * k;
    cantRoll = 0.36;
    cantPitch = 0.02;
  } else if (p < 0.44) {
    const k = smooth01((p - 0.27) / 0.17);
    reloadMagDetached = true;
    reloadLeftBlend = 1;
    reloadMagDropY = -0.175;
    reloadPouchBlend = k;
    cantRoll = 0.36 - 0.06 * k;
    cantPitch = 0.02 + 0.02 * k;
  } else if (p < 0.58) {
    const k = (p - 0.44) / 0.14;
    reloadMagDetached = true;
    reloadLeftBlend = 1;
    reloadMagDropY = -0.175;
    reloadPouchBlend = 1;
    reloadPouchDip = Math.sin(Math.PI * k);
    cantRoll = 0.30;
    cantPitch = 0.04;
  } else if (p < 0.73) {
    const k = smooth01((p - 0.58) / 0.15);
    reloadMagDetached = true;
    reloadLeftBlend = 1;
    reloadMagDropY = -0.175;
    reloadPouchBlend = 1 - k;
    cantRoll = 0.30 + 0.06 * k;
    cantPitch = 0.04 - 0.02 * k;
  } else if (p < 0.83) {
    const k = smooth01((p - 0.73) / 0.10);
    reloadMagDetached = true;
    reloadLeftBlend = 1;
    reloadMagDropY = -0.175 * (1 - k);
    cantRoll = 0.36;
    cantPitch = 0.02;
  } else if (p < 0.92) {
    const k = (p - 0.83) / 0.09;
    reloadLeftBlend = 1 - smooth01(Math.max(0, k - 0.55) / 0.45) * 0.45;
    reloadBoltBlend = Math.sin(Math.PI * Math.min(1, k * 1.15));
    cantRoll = 0.36 - 0.30 * Math.sin(Math.PI * Math.min(1, k));
    cantPitch = 0.02 + 0.03 * k;
  } else {
    const k = smooth01((p - 0.92) / 0.08);
    reloadLeftBlend = 0.55 * (1 - k);
    cantRoll = 0.36 * (1 - k) + 0.14 * k;
    cantPitch = 0.05 * (1 - k) + 0.06 * k;
  }

  const base = POSES.reload;
  const glance = reloadLeftBlend * 0.05;
  const pose: OperativePose = {
    ...base,
    headRot: {
      ...base.headRot,
      x: 0.08 + glance,
      y: -0.05 * reloadLeftBlend,
      z: -0.04,
    },
  };

  return {
    pose: getAdjustedPoseForBuild(pose, buildId),
    rigIk: {
      ikEnabled: true,
      stockOffset: [
        isHeavy ? -0.008 : -0.004,
        0.012,
        (isHeavy ? 0.056 : 0.044) - (isHeavy ? 0.026 : 0.014) * reloadBoltBlend,
      ],
      aimEuler: [cantPitch, 0.52 + 0.14 * reloadBoltBlend, cantRoll],
      poleL: [0.35 + heavyLat, -0.34, 0.34],
      poleR: [-0.45 - heavyLat, -0.26, 0.02],
      leftShoulderProtractionZ: (isHeavy ? 0.084 : 0.046) + 0.014 * reloadBoltBlend,
      leftShoulderInwardX: isHeavy ? 0.026 : 0.012,
      reloadPhase: p,
      reloadMagDetached,
      reloadMagDropY,
      reloadLeftBlend,
      reloadPouchBlend,
      reloadPouchDip,
      reloadBoltBlend,
    },
  };
}

export const CAMERA_PRESETS: Record<CameraPresetId, CameraPreset> = {
  full: {
    id: 'full',
    label: 'Full Body',
    position: [0.58, 1.12, 3.05],
    target: [0, 0.80, 0],
  },
  head: {
    id: 'head',
    label: 'Head & Mask',
    position: [0.28, 1.66, 0.84],
    target: [0, 1.61, 0.03],
  },
  torso: {
    id: 'torso',
    label: 'Gear & Rig',
    position: [0.42, 1.28, 1.25],
    target: [0, 1.18, 0.02],
  },
  side: {
    id: 'side',
    label: 'Side Profile',
    position: [2.95, 1.08, 0.22],
    target: [0, 0.84, 0],
  },
  back: {
    id: 'back',
    label: 'Rear View',
    position: [-0.25, 1.18, -2.55],
    target: [0, 0.96, 0],
  },
};

export const LIGHTING_PRESETS: Record<LightingPresetId, LightingPreset> = {
  studio: {
    id: 'studio',
    label: 'Studio Neutral',
    backgroundHex: 0x3b414c,
    fogHex: 0x3b414c,
    fogDensity: 0.055,
    keyColor: 0xfff3e0,
    keyIntensity: 2.6,
    keyPosition: [2.8, 4.4, 3.2],
    hemiSky: 0x9bb4d4,
    hemiGround: 0x2b2d32,
    hemiIntensity: 1.05,
    rimColor: 0xc2dcff,
    rimIntensity: 1.65,
    floorColor: 0x2f343e,
    gridColor: 0x4b5362,
  },
  dust: {
    id: 'dust',
    label: 'Desert Sun',
    backgroundHex: 0x877b6a,
    fogHex: 0x877b6a,
    fogDensity: 0.05,
    keyColor: 0xffe4b8,
    keyIntensity: 3.1,
    keyPosition: [3.6, 5.0, 2.4],
    hemiSky: 0xd4e2f4,
    hemiGround: 0x6b5842,
    hemiIntensity: 1.15,
    rimColor: 0xffd7a3,
    rimIntensity: 1.2,
    floorColor: 0x6f6252,
    gridColor: 0x8d7e6c,
  },
  hangar: {
    id: 'hangar',
    label: 'Night Hangar',
    backgroundHex: 0x161b22,
    fogHex: 0x161b22,
    fogDensity: 0.065,
    keyColor: 0xdde8f8,
    keyIntensity: 2.35,
    keyPosition: [2.2, 4.6, 2.8],
    hemiSky: 0x4f6d94,
    hemiGround: 0x15181e,
    hemiIntensity: 0.85,
    rimColor: 0xf5b461,
    rimIntensity: 1.85,
    floorColor: 0x1b2028,
    gridColor: 0x2e3642,
  },
};

export const PART_CATALOG: Record<string, PartMetadata> = {
  gas_mask: {
    id: 'gas_mask',
    title: 'S10 / FM12 Tactical Respirator',
    category: 'Headgear',
    materialNote: 'Vulcanized matte rubber facepiece · beveled polycarbonate lenses · anodized blue filter collar',
    explodeDir: [0, 0.14, 0.34],
  },
  mask_harness: {
    id: 'mask_harness',
    title: '5-Point Head Harness & Balaclava',
    category: 'Headgear',
    materialNote: 'Matte tactical hood weave · tensioned elastomer straps with crown buckle',
    explodeDir: [0, 0.22, -0.18],
  },
  balaclava_knit: {
    id: 'balaclava_knit',
    title: '3-Hole Ribbed Knit Balaclava',
    category: 'Headgear',
    materialNote: 'Heavy olive-charcoal wool rib knit · reinforced eye & mouth stitch bindings',
    explodeDir: [0, 0.22, 0.12],
  },
  plate_carrier: {
    id: 'plate_carrier',
    title: 'MOLLE Ballistic Plate Carrier',
    category: 'Torso Armor',
    materialNote: '1000D Cordura nylon weave · PALS webbing rows · padded shoulder straps',
    explodeDir: [0, 0.08, 0.26],
  },
  chest_pouches: {
    id: 'chest_pouches',
    title: 'Quad Magazine & Utility Pouches',
    category: 'Load Bearing',
    materialNote: 'Heavy canvas-nylon laminate · hook-and-loop flap closures',
    explodeDir: [0, -0.02, 0.42],
  },
  rear_rig: {
    id: 'rear_rig',
    title: 'Rear Hydration & Flashbang Pouches',
    category: 'Load Bearing',
    materialNote: 'MOLLE-mounted twin flashbang pouches · lower utility pack · drag handle',
    explodeDir: [0, 0.04, -0.36],
  },
  comms_radio: {
    id: 'comms_radio',
    title: 'Tactical Comms & PTT Mic',
    category: 'Electronics',
    materialNote: 'Shoulder PTT unit · coiled polyurethane cable · flexible whip antenna',
    explodeDir: [0.24, 0.16, -0.12],
  },
  shoulder_patches: {
    id: 'shoulder_patches',
    title: 'Monochrome Union Jack Patches',
    category: 'Insignia',
    materialNote: 'Woven hook-backed subdued UK flag patches on upper sleeve panels',
    explodeDir: [0.28, 0.06, 0],
  },
  duty_belt: {
    id: 'duty_belt',
    title: 'Tactical Duty Belt & Pouches',
    category: 'Waist Rig',
    materialNote: 'Reinforced nylon webbing · quick-release polymer/brass buckle · hip pouches',
    explodeDir: [0, -0.06, 0.22],
  },
  drop_holster: {
    id: 'drop_holster',
    title: 'Drop-Leg Sidearm Holster',
    category: 'Sidearm',
    materialNote: 'Molded Kydex thigh shroud · dual elastic leg straps · tucked tactical pistol',
    explodeDir: [-0.32, -0.04, 0.08],
  },
  knee_pads: {
    id: 'knee_pads',
    title: 'Hard-Shell Riveted Knee Armor',
    category: 'Lower Armor',
    materialNote: 'Contoured polymer cap with 4 brass rivets · foam Cordura pad · dual straps',
    explodeDir: [0, -0.04, 0.28],
  },
  boots: {
    id: 'boots',
    title: 'Laced Combat Boots',
    category: 'Footwear',
    materialNote: 'Full-grain leather / suede upper · speed-lace eyelets · deep-lug rubber outsole',
    explodeDir: [0, -0.12, 0.14],
  },
  weapon_rifle: {
    id: 'weapon_rifle',
    title: 'Primary Service Carbine / Rifle',
    category: 'Armament',
    materialNote: 'Phosphated steel receiver · ribbed handguard · curved 30-round magazine',
    explodeDir: [0, 0.10, 0.36],
  },
};

export function computeExplodeOffset(
  partId: string,
  explodeFactor: number
): [number, number, number] {
  const clamped = Math.max(0, Math.min(1, explodeFactor));
  const meta = PART_CATALOG[partId];
  if (!meta) return [0, 0, 0];
  return [
    Number((meta.explodeDir[0] * clamped).toFixed(4)),
    Number((meta.explodeDir[1] * clamped).toFixed(4)),
    Number((meta.explodeDir[2] * clamped).toFixed(4)),
  ];
}
