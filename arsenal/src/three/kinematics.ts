export type AssetId =
  | 'all'
  | 'rpg'
  | 'minigun'
  | 'medkit'
  | 'largeMedkit'
  | 'jerrycan';

export interface AssetMeta {
  id: AssetId;
  title: string;
  subtitle: string;
  partsLabel: string;
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
  worldPos: [number, number, number];
  worldRotY: number;
}

export const ASSET_LIST: AssetMeta[] = [
  {
    id: 'all',
    title: 'Все модели',
    subtitle: 'Полный набор снаряжения и тяжёлого вооружения',
    partsLabel: '5 моделей',
    cameraPos: [0.0, 2.35, 5.45],
    cameraTarget: [-0.05, 0.55, 0.25],
    worldPos: [0, 0, 0],
    worldRotY: 0,
  },
  {
    id: 'rpg',
    title: 'РПГ-7',
    subtitle: 'Противотанковый гранатомёт с реактивной гранатой',
    partsLabel: '11 узлов',
    cameraPos: [-1.45, 1.25, 1.85],
    cameraTarget: [-2.0, 0.72, -0.55],
    worldPos: [-2.05, 0, -0.55],
    worldRotY: 0.36,
  },
  {
    id: 'minigun',
    title: 'Большой миниган',
    subtitle: 'Шестиствольный ручной пулемёт с ленточным питанием',
    partsLabel: '11 узлов',
    cameraPos: [2.75, 1.08, 1.75],
    cameraTarget: [1.85, 0.34, -0.35],
    worldPos: [1.55, 0, -0.45],
    worldRotY: -0.32,
  },
  {
    id: 'medkit',
    title: 'Аптечка',
    subtitle: 'Полевая индивидуальная аптечка первой помощи',
    partsLabel: '9 узлов',
    cameraPos: [-1.2, 0.85, 2.35],
    cameraTarget: [-1.65, 0.16, 1.15],
    worldPos: [-1.65, 0, 1.15],
    worldRotY: 0.28,
  },
  {
    id: 'largeMedkit',
    title: 'Большая аптечка',
    subtitle: 'Усиленный реанимационный контейнер с травм-набором',
    partsLabel: '12 узлов',
    cameraPos: [0.45, 1.05, 2.65],
    cameraTarget: [-0.05, 0.28, 1.1],
    worldPos: [-0.05, 0, 1.1],
    worldRotY: -0.1,
  },
  {
    id: 'jerrycan',
    title: 'Канистра бензина',
    subtitle: 'Стальная 20-литровая топливная канистра АИ-95',
    partsLabel: '8 узлов',
    cameraPos: [2.15, 1.0, 2.55],
    cameraTarget: [1.55, 0.36, 1.15],
    worldPos: [1.55, 0, 1.15],
    worldRotY: -0.38,
  },
];

export function getAssetMeta(id: AssetId): AssetMeta {
  return ASSET_LIST.find((item) => item.id === id) ?? ASSET_LIST[0];
}

export function damp(
  current: number,
  target: number,
  lambda: number,
  dt: number,
): number {
  if (dt <= 0) return current;
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

// ============================================================================
// RPG Firing State Machine
// ============================================================================

export type RpgPhase = 'idle' | 'firing' | 'reloading';

export interface RpgFireState {
  phase: RpgPhase;
  elapsed: number;
  rocketDistance: number;
  rocketVelocity: number;
  recoilOffset: number;
  recoilPitch: number;
  exhaustIntensity: number;
  backblastIntensity: number;
  reloadProgress: number;
  shotCount: number;
}

export const RPG_FLIGHT_DURATION = 1.25;
export const RPG_RELOAD_DURATION = 0.75;

export function createInitialRpgState(): RpgFireState {
  return {
    phase: 'idle',
    elapsed: 0,
    rocketDistance: 0,
    rocketVelocity: 0,
    recoilOffset: 0,
    recoilPitch: 0,
    exhaustIntensity: 0,
    backblastIntensity: 0,
    reloadProgress: 1,
    shotCount: 0,
  };
}

export function triggerRpgFire(state: RpgFireState): RpgFireState {
  if (state.phase !== 'idle') {
    return state;
  }
  return {
    ...state,
    phase: 'firing',
    elapsed: 0,
    rocketDistance: 0,
    rocketVelocity: 14,
    recoilOffset: -0.24,
    recoilPitch: 0.09,
    exhaustIntensity: 1,
    backblastIntensity: 1,
    reloadProgress: 0,
    shotCount: state.shotCount + 1,
  };
}

export function stepRpgFireState(
  state: RpgFireState,
  dt: number,
): RpgFireState {
  const clampedDt = Math.min(Math.max(dt, 0), 0.1);
  if (clampedDt === 0) return state;

  if (state.phase === 'idle') {
    return {
      ...state,
      recoilOffset: damp(state.recoilOffset, 0, 12, clampedDt),
      recoilPitch: damp(state.recoilPitch, 0, 12, clampedDt),
      exhaustIntensity: 0,
      backblastIntensity: 0,
      reloadProgress: 1,
    };
  }

  if (state.phase === 'firing') {
    const nextElapsed = state.elapsed + clampedDt;
    const accel = 26;
    const nextVelocity = state.rocketVelocity + accel * clampedDt;
    const nextDistance = state.rocketDistance + nextVelocity * clampedDt;
    const recoilOffset = damp(state.recoilOffset, 0, 8.5, clampedDt);
    const recoilPitch = damp(state.recoilPitch, 0, 9.0, clampedDt);
    const backblastIntensity = Math.max(0, 1 - nextElapsed / 0.28);
    const exhaustIntensity = Math.max(0, 1 - nextElapsed / RPG_FLIGHT_DURATION);

    if (nextElapsed >= RPG_FLIGHT_DURATION) {
      return {
        ...state,
        phase: 'reloading',
        elapsed: 0,
        rocketDistance: nextDistance,
        rocketVelocity: nextVelocity,
        recoilOffset,
        recoilPitch,
        exhaustIntensity: 0,
        backblastIntensity: 0,
        reloadProgress: 0,
      };
    }

    return {
      ...state,
      elapsed: nextElapsed,
      rocketDistance: nextDistance,
      rocketVelocity: nextVelocity,
      recoilOffset,
      recoilPitch,
      exhaustIntensity,
      backblastIntensity,
    };
  }

  // reloading phase
  const nextElapsed = state.elapsed + clampedDt;
  const progress = Math.min(1, nextElapsed / RPG_RELOAD_DURATION);
  const recoilOffset = damp(state.recoilOffset, 0, 10, clampedDt);
  const recoilPitch = damp(state.recoilPitch, 0, 10, clampedDt);

  if (progress >= 1) {
    return {
      ...state,
      phase: 'idle',
      elapsed: 0,
      rocketDistance: 0,
      rocketVelocity: 0,
      recoilOffset: 0,
      recoilPitch: 0,
      exhaustIntensity: 0,
      backblastIntensity: 0,
      reloadProgress: 1,
    };
  }

  return {
    ...state,
    elapsed: nextElapsed,
    recoilOffset,
    recoilPitch,
    reloadProgress: progress,
  };
}

// ============================================================================
// Minigun Firing State Machine
// ============================================================================

export interface MinigunFireState {
  isTriggerHeld: boolean;
  spinSpeed: number; // rad/s
  barrelAngle: number; // rad
  muzzleFlash: number; // 0..1
  barrelHeat: number; // 0..1
  recoilJitterX: number;
  recoilJitterY: number;
  recoilPitch: number;
  roundAccumulator: number;
  roundsFiredInStep: number;
  totalRoundsFired: number;
}

export const MINIGUN_MAX_SPIN = 21; // rad/s (avoids 60-deg stroboscopic aliasing)
export const MINIGUN_FIRE_THRESHOLD = 9.5; // rad/s before firing begins

export function createInitialMinigunState(): MinigunFireState {
  return {
    isTriggerHeld: false,
    spinSpeed: 0,
    barrelAngle: 0,
    muzzleFlash: 0,
    barrelHeat: 0,
    recoilJitterX: 0,
    recoilJitterY: 0,
    recoilPitch: 0,
    roundAccumulator: 0,
    roundsFiredInStep: 0,
    totalRoundsFired: 0,
  };
}

export function stepMinigunFireState(
  state: MinigunFireState,
  isTriggerHeld: boolean,
  dt: number,
): MinigunFireState {
  const clampedDt = Math.min(Math.max(dt, 0), 0.1);
  if (clampedDt === 0) {
    return { ...state, isTriggerHeld, roundsFiredInStep: 0 };
  }

  const targetSpeed = isTriggerHeld ? MINIGUN_MAX_SPIN : 0;
  const spinLambda = isTriggerHeld ? 5.8 : 2.6;
  const nextSpin = damp(state.spinSpeed, targetSpeed, spinLambda, clampedDt);
  const cleanSpin = nextSpin < 0.05 && !isTriggerHeld ? 0 : nextSpin;

  const nextAngle =
    (state.barrelAngle + cleanSpin * clampedDt) % (Math.PI * 2);

  const isActuallyShooting =
    isTriggerHeld && cleanSpin >= MINIGUN_FIRE_THRESHOLD;

  let nextAccumulator = state.roundAccumulator;
  let firedNow = 0;

  if (isActuallyShooting) {
    // Rate scales with barrel spin speed (~18 rounds/sec visual shells/tracers)
    const fireRate = 18 * (cleanSpin / MINIGUN_MAX_SPIN);
    nextAccumulator += fireRate * clampedDt;
    firedNow = Math.floor(nextAccumulator);
    nextAccumulator -= firedNow;
  } else {
    nextAccumulator = 0;
  }

  const targetHeat = isActuallyShooting ? 1 : 0;
  const heatLambda = isActuallyShooting ? 0.55 : 0.35;
  const nextHeat = damp(state.barrelHeat, targetHeat, heatLambda, clampedDt);

  const flashTarget = isActuallyShooting
    ? 0.32 + 0.68 * Math.abs(Math.sin(nextAngle * 5.3))
    : 0;
  const nextFlash = isActuallyShooting
    ? flashTarget
    : damp(state.muzzleFlash, 0, 24, clampedDt);

  const jitterAmp = isActuallyShooting ? 0.022 : 0;
  const recoilJitterX = isActuallyShooting
    ? -0.026 - Math.abs(Math.sin(nextAngle * 6)) * jitterAmp
    : damp(state.recoilJitterX, 0, 14, clampedDt);
  const recoilJitterY = isActuallyShooting
    ? 0.008 + Math.cos(nextAngle * 11) * jitterAmp * 0.45
    : damp(state.recoilJitterY, 0, 14, clampedDt);
  const recoilPitch = isActuallyShooting
    ? 0.028 + Math.sin(nextAngle * 7) * 0.012
    : damp(state.recoilPitch, 0, 12, clampedDt);

  return {
    isTriggerHeld,
    spinSpeed: cleanSpin,
    barrelAngle: nextAngle,
    muzzleFlash: nextFlash < 0.01 ? 0 : nextFlash,
    barrelHeat: nextHeat < 0.005 ? 0 : nextHeat,
    recoilJitterX,
    recoilJitterY,
    recoilPitch,
    roundAccumulator: nextAccumulator,
    roundsFiredInStep: firedNow,
    totalRoundsFired: state.totalRoundsFired + firedNow,
  };
}
