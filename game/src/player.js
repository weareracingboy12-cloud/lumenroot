// The walker: a box that falls, walks and jumps, a camera that turns with the mouse, and a ray
// that finds the block under the crosshair. Collision is per axis, so a wall never traps it.

import { isSolid } from './blocks.js';
import { PLAYER } from './config.js';

const EPS = 0.0005;
/** Looking straight up or down would make the view matrix degenerate; stop a hair short. */
const PITCH_LIMIT = 1.52;

export function createPlayer(spawn) {
  return {
    pos: [spawn.x, spawn.y, spawn.z],
    vel: [0, 0, 0],
    yaw: Math.PI,
    pitch: -0.08,
    onGround: false,
    bob: 0,
    bobPhase: 0,
    eye() {
      return [this.pos[0], this.pos[1] + PLAYER.eye + Math.sin(this.bobPhase) * this.bob, this.pos[2]];
    },
    forward() {
      const cp = Math.cos(this.pitch);
      return [-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp];
    },
    turn(dx, dy, sensitivity = 0.0022) {
      this.yaw -= dx * sensitivity;
      this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.pitch - dy * sensitivity));
    },
    teleport(x, y, z) {
      this.pos[0] = x;
      this.pos[1] = y;
      this.pos[2] = z;
      this.vel[0] = 0;
      this.vel[1] = 0;
      this.vel[2] = 0;
    },
  };
}

/** Does the player's box overlap a solid block at this position? */
export function boxHits(world, x, y, z) {
  const half = PLAYER.width / 2;
  const minX = Math.floor(x - half + EPS);
  const maxX = Math.floor(x + half - EPS);
  const minY = Math.floor(y + EPS);
  const maxY = Math.floor(y + PLAYER.height - EPS);
  const minZ = Math.floor(z - half + EPS);
  const maxZ = Math.floor(z + half - EPS);
  for (let by = minY; by <= maxY; by += 1) {
    for (let bz = minZ; bz <= maxZ; bz += 1) {
      for (let bx = minX; bx <= maxX; bx += 1) {
        if (isSolid(world.get(bx, by, bz))) return true;
      }
    }
  }
  return false;
}

/**
 * Advance the walker by one step. `move` holds forward, strafe (both -1..1), jump and sprint.
 * Returns true when it has just landed from a fall (for the footstep thud).
 */
export function stepPlayer(world, player, dt, move) {
  const speed = move.sprint ? PLAYER.sprint : PLAYER.walk;
  const desiredX = (-Math.sin(player.yaw) * move.forward + Math.cos(player.yaw) * move.strafe) * speed;
  const desiredZ = (-Math.cos(player.yaw) * move.forward - Math.sin(player.yaw) * move.strafe) * speed;
  const accel = player.onGround ? 14 : 4.5;
  player.vel[0] += (desiredX - player.vel[0]) * Math.min(1, accel * dt);
  player.vel[2] += (desiredZ - player.vel[2]) * Math.min(1, accel * dt);
  player.vel[1] -= PLAYER.gravity * dt;

  if (move.jump && player.onGround) {
    player.vel[1] = PLAYER.jump;
    player.onGround = false;
  }

  const fallSpeed = player.vel[1];
  const pos = player.pos;

  /** Move one axis, or stop against a block. */
  const tryAxis = (axis, amount) => {
    if (amount === 0) return true;
    const next = pos.slice();
    next[axis] += amount;
    if (boxHits(world, next[0], next[1], next[2])) return false;
    pos[axis] = next[axis];
    return true;
  };

  if (!tryAxis(0, player.vel[0] * dt)) player.vel[0] = 0;
  if (!tryAxis(2, player.vel[2] * dt)) player.vel[2] = 0;

  const dy = player.vel[1] * dt;
  if (tryAxis(1, dy)) {
    player.onGround = false;
  } else {
    player.onGround = dy < 0;
    player.vel[1] = 0;
  }

  // A block half a hair under the boots counts as ground, so walking off a ledge starts a fall.
  if (player.vel[1] <= 0 && !player.onGround) {
    player.onGround = boxHits(world, pos[0], pos[1] - 0.05, pos[2]);
  }

  const horizontal = Math.hypot(player.vel[0], player.vel[2]);
  player.bob = player.onGround ? Math.min(horizontal / PLAYER.sprint, 1) * 0.045 : 0;
  player.bobPhase += dt * (6 + horizontal * 1.4);
  return fallSpeed < -9 && player.onGround;
}

/**
 * DDA voxel ray. Returns the first solid block along the ray, the face it was entered through and
 * the distance, or null when the ray gets no block within `maxDistance`.
 */
export function raycast(world, origin, dir, maxDistance) {
  let x = Math.floor(origin[0]);
  let y = Math.floor(origin[1]);
  let z = Math.floor(origin[2]);
  const stepX = Math.sign(dir[0]) || 1;
  const stepY = Math.sign(dir[1]) || 1;
  const stepZ = Math.sign(dir[2]) || 1;
  const inv = (v) => (v === 0 ? Infinity : Math.abs(1 / v));
  const tDeltaX = inv(dir[0]);
  const tDeltaY = inv(dir[1]);
  const tDeltaZ = inv(dir[2]);
  const bound = (o, i, s) => (s > 0 ? i + 1 - o : o - i);
  let tMaxX = bound(origin[0], x, stepX) * tDeltaX;
  let tMaxY = bound(origin[1], y, stepY) * tDeltaY;
  let tMaxZ = bound(origin[2], z, stepZ) * tDeltaZ;
  let normal = [0, 0, 0];
  let travelled = 0;
  while (travelled <= maxDistance) {
    if (isSolid(world.get(x, y, z))) {
      return { x, y, z, nx: normal[0], ny: normal[1], nz: normal[2], dist: travelled, id: world.get(x, y, z) };
    }
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      x += stepX;
      travelled = tMaxX;
      tMaxX += tDeltaX;
      normal = [-stepX, 0, 0];
    } else if (tMaxY < tMaxZ) {
      y += stepY;
      travelled = tMaxY;
      tMaxY += tDeltaY;
      normal = [0, -stepY, 0];
    } else {
      z += stepZ;
      travelled = tMaxZ;
      tMaxZ += tDeltaZ;
      normal = [0, 0, -stepZ];
    }
  }
  return null;
}

/** The block a new seed would grow into first: the air cell against the aimed face. */
export function plantCell(target) {
  if (!target) return null;
  return { x: target.x + target.nx, y: target.y + target.ny, z: target.z + target.nz };
}
