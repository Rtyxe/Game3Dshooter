import {
  AABBCollider,
  ELEVATED_DECKS,
  MAP_HALF_D,
  MAP_HALF_W,
  RAMPS,
  TUNNELS,
} from '../map/layout';

export interface PlayerPhysicsState {
  x: number;
  y: number; // feet Y
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  grounded: boolean;
  crouching: boolean;
  eyeHeight: number;
  distanceWalked: number;
}

export interface MoveInput {
  forward: number; // -1..1
  right: number;   // -1..1
  sprint: boolean;
  crouch: boolean;
  jumpJustPressed: boolean;
}

export const PLAYER_RADIUS = 0.42;
export const STAND_HEIGHT = 1.75;
export const CROUCH_HEIGHT = 1.1;
export const STAND_EYE = 1.6;
export const CROUCH_EYE = 0.96;
export const STEP_HEIGHT = 0.48;
export const GRAVITY = 22.0;
export const JUMP_SPEED = 7.6;
export const WALK_SPEED = 6.2;
export const SPRINT_SPEED = 9.4;
export const CROUCH_SPEED = 3.4;

/**
 * Computes the walkable ground height beneath (x, feetY, z),
 * supporting multi-level Sewers tunnel, ramps, and elevated podiums/balconies.
 */
export function sampleFloorHeight(x: number, feetY: number, z: number): number {
  let floorY = 0;

  // Check underground Sewers tunnel first when player is below ground surface
  for (const t of TUNNELS) {
    if (x >= t.minX && x <= t.maxX && z >= t.minZ && z <= t.maxZ) {
      if (feetY < -0.45) {
        return t.floorY;
      }
    }
  }

  // Check ramps (stairs, podium ramps, Sewers descent/ascent)
  for (const r of RAMPS) {
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
      const t =
        r.axis === 'x'
          ? (x - r.minX) / Math.max(0.001, r.maxX - r.minX)
          : (z - r.minZ) / Math.max(0.001, r.maxZ - r.minZ);
      const clampedT = Math.max(0, Math.min(1, t));
      const rampY = r.startY + (r.endY - r.startY) * clampedT;
      if (rampY <= feetY + STEP_HEIGHT + 0.35) {
        // For underground ramps, always prefer ramp height when near/below ground
        if (r.startY < 0 || r.endY < 0) {
          return rampY;
        }
        floorY = Math.max(floorY, rampY);
      }
    }
  }

  // Check elevated decks & podiums
  for (const d of ELEVATED_DECKS) {
    if (x >= d.minX && x <= d.maxX && z >= d.minZ && z <= d.maxZ) {
      if (d.oneWayFromAbove) {
        if (feetY >= d.topY - 0.6) {
          floorY = Math.max(floorY, d.topY);
        }
      } else if (feetY + STEP_HEIGHT >= d.topY) {
        floorY = Math.max(floorY, d.topY);
      }
    }
  }

  // Also check tops of climbable AABB colliders (e.g. crates, vehicles if jumped on)
  return floorY;
}

/**
 * Computes lowest ceiling height above (x, feetY, z) if inside a tunnel or under an overhead deck.
 */
export function sampleCeilingHeight(x: number, feetY: number, z: number, colliders: AABBCollider[]): number {
  let ceilingY = 100;

  for (const t of TUNNELS) {
    if (x >= t.minX && x <= t.maxX && z >= t.minZ && z <= t.maxZ && feetY < -0.4) {
      ceilingY = Math.min(ceilingY, t.ceilingY);
    }
  }

  for (const c of colliders) {
    if (
      x + PLAYER_RADIUS * 0.6 > c.minX &&
      x - PLAYER_RADIUS * 0.6 < c.maxX &&
      z + PLAYER_RADIUS * 0.6 > c.minZ &&
      z - PLAYER_RADIUS * 0.6 < c.maxZ
    ) {
      if (c.minY > feetY + 0.5 && c.minY < ceilingY) {
        ceilingY = c.minY;
      }
    }
  }

  return ceilingY;
}

/**
 * Push circle (x, z, PLAYER_RADIUS) out of overlapping AABB colliders in the vertical band [feetY + STEP_HEIGHT, feetY + height].
 */
export function resolveHorizontalCollisions(
  pos: { x: number; z: number },
  feetY: number,
  height: number,
  colliders: AABBCollider[],
): void {
  const minCheckY = feetY + STEP_HEIGHT;
  const maxCheckY = feetY + height - 0.05;

  // Iterative resolution handles corners cleanly without jitter
  for (let iter = 0; iter < 3; iter++) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.maxY <= minCheckY || c.minY >= maxCheckY) continue;

      const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));

      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const overlap = PLAYER_RADIUS - dist;
          pos.x += (dx / dist) * overlap;
          pos.z += (dz / dist) * overlap;
        } else {
          // Center inside AABB: push along shallowest axis
          const penLeft = pos.x - c.minX;
          const penRight = c.maxX - pos.x;
          const penTop = pos.z - c.minZ;
          const penBottom = c.maxZ - pos.z;
          const minPen = Math.min(penLeft, penRight, penTop, penBottom);
          if (minPen === penLeft) pos.x = c.minX - PLAYER_RADIUS;
          else if (minPen === penRight) pos.x = c.maxX + PLAYER_RADIUS;
          else if (minPen === penTop) pos.z = c.minZ - PLAYER_RADIUS;
          else pos.z = c.maxZ + PLAYER_RADIUS;
        }
      }
    }
  }

  // Clamp to outer arena perimeter
  pos.x = Math.max(-MAP_HALF_W + 2, Math.min(MAP_HALF_W - 2, pos.x));
  pos.z = Math.max(-MAP_HALF_D + 2, Math.min(MAP_HALF_D - 2, pos.z));
}

/**
 * Find highest climbable surface including colliders whose top is within step/landing reach.
 */
export function resolveSupportHeight(
  x: number,
  feetY: number,
  z: number,
  colliders: AABBCollider[],
): number {
  let supportY = sampleFloorHeight(x, feetY, z);

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (
      x + PLAYER_RADIUS * 0.7 > c.minX &&
      x - PLAYER_RADIUS * 0.7 < c.maxX &&
      z + PLAYER_RADIUS * 0.7 > c.minZ &&
      z - PLAYER_RADIUS * 0.7 < c.maxZ
    ) {
      if (c.maxY <= feetY + STEP_HEIGHT && c.maxY > supportY) {
        // Don't snap onto tall roofs from inside tunnels
        if (feetY < -0.5 && c.maxY > -0.2) continue;
        supportY = c.maxY;
      }
    }
  }
  return supportY;
}

/**
 * Advances FPS player physics for one clamped timestep dt (<= 0.05s).
 */
export function stepPlayerPhysics(
  state: PlayerPhysicsState,
  input: MoveInput,
  colliders: AABBCollider[],
  dt: number,
): void {
  const clampedDt = Math.min(dt, 0.05);

  // Crouch logic with ceiling clearance check when standing up
  const ceilingY = sampleCeilingHeight(state.x, state.y, state.z, colliders);
  const canStand = ceilingY - state.y >= STAND_HEIGHT + 0.05;
  state.crouching = input.crouch || !canStand;
  const playerHeight = state.crouching ? CROUCH_HEIGHT : STAND_HEIGHT;
  const targetEye = state.crouching ? CROUCH_EYE : STAND_EYE;
  state.eyeHeight += (targetEye - state.eyeHeight) * (1 - Math.exp(-14 * clampedDt));

  // Wish direction from yaw (yaw = 0 looks toward -Z, yaw = -PI/2 looks toward +X)
  const sinY = Math.sin(state.yaw);
  const cosY = Math.cos(state.yaw);
  const fwdX = -sinY;
  const fwdZ = -cosY;
  const rightX = cosY;
  const rightZ = -sinY;

  let wishX = fwdX * input.forward + rightX * input.right;
  let wishZ = fwdZ * input.forward + rightZ * input.right;
  const wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 1e-4) {
    wishX /= wishLen;
    wishZ /= wishLen;
  }

  const maxSpeed = state.crouching
    ? CROUCH_SPEED
    : input.sprint
      ? SPRINT_SPEED
      : WALK_SPEED;

  const accel = state.grounded ? 16 : 5;
  const targetVx = wishX * maxSpeed;
  const targetVz = wishZ * maxSpeed;
  const blend = 1 - Math.exp(-accel * clampedDt);
  state.vx += (targetVx - state.vx) * blend;
  state.vz += (targetVz - state.vz) * blend;

  // Jump
  if (input.jumpJustPressed && state.grounded) {
    state.vy = JUMP_SPEED;
    state.grounded = false;
  }

  // Gravity
  state.vy -= GRAVITY * clampedDt;

  // Integrate horizontal & resolve collisions
  const nextPos = {
    x: state.x + state.vx * clampedDt,
    z: state.z + state.vz * clampedDt,
  };
  resolveHorizontalCollisions(nextPos, state.y, playerHeight, colliders);

  const movedDist = Math.hypot(nextPos.x - state.x, nextPos.z - state.z);
  state.x = nextPos.x;
  state.z = nextPos.z;
  if (state.grounded) {
    state.distanceWalked += movedDist;
  }

  // Integrate vertical & resolve floor/ceiling
  state.y += state.vy * clampedDt;
  const newCeiling = sampleCeilingHeight(state.x, state.y, state.z, colliders);
  if (state.y + playerHeight > newCeiling) {
    state.y = newCeiling - playerHeight;
    if (state.vy > 0) state.vy = 0;
  }

  const supportY = resolveSupportHeight(state.x, state.y, state.z, colliders);
  if (state.y <= supportY) {
    state.y = supportY;
    state.vy = 0;
    state.grounded = true;
  } else {
    // Snap down smoothly when walking down ramps/stairs
    if (state.grounded && state.vy <= 0 && state.y - supportY <= 0.35) {
      state.y = supportY;
      state.vy = 0;
      state.grounded = true;
    } else {
      state.grounded = false;
    }
  }
}
