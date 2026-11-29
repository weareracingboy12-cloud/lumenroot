// Sparks and crumbs: a tiny pooled particle list the renderer draws as soft points. Blocks throw
// dust when broken, blooms trail light, and falling crystal leaves a streak.

const MAX_PARTICLES = 420;

export function createParticles() {
  const list = [];
  return { list };
}

function add(list, p) {
  if (list.length >= MAX_PARTICLES) list.splice(0, 12);
  list.push(p);
}

/** A puff of coloured crumbs at a block. */
export function burst(list, x, y, z, color, count = 14, speed = 3.2, size = 0.13) {
  for (let i = 0; i < count; i += 1) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI - Math.PI / 2;
    const s = speed * (0.3 + Math.random() * 0.8);
    add(list, {
      x: x + (Math.random() - 0.5) * 0.7,
      y: y + (Math.random() - 0.5) * 0.7,
      z: z + (Math.random() - 0.5) * 0.7,
      vx: Math.cos(theta) * Math.cos(phi) * s,
      vy: Math.sin(phi) * s + 1.6,
      vz: Math.sin(theta) * Math.cos(phi) * s,
      life: 0.45 + Math.random() * 0.55,
      maxLife: 1,
      color,
      size: size * (0.6 + Math.random() * 0.9),
      gravity: 12,
    });
  }
}

/**
 * One petal let go by an awakened bloom: a slow, side-slipping fall, bright enough to read against
 * the dark. Used for the win celebration, where the whole garden is shedding light.
 */
export function petal(list, x, y, z, color) {
  add(list, {
    x: x + (Math.random() - 0.5) * 1.4,
    y: y + (Math.random() - 0.5) * 1.2,
    z: z + (Math.random() - 0.5) * 1.4,
    vx: (Math.random() - 0.5) * 0.42,
    vy: -0.1 - Math.random() * 0.32,
    vz: (Math.random() - 0.5) * 0.42,
    life: 3.4 + Math.random() * 3.2,
    maxLife: 6.6,
    color,
    size: 0.08 + Math.random() * 0.08,
    gravity: 0.28,
  });
}

/** One mote of light, drifting up: used for bloom auras and growing stalks. */
export function mote(list, x, y, z, color, spread = 0.6, rise = 0.5) {
  add(list, {
    x: x + (Math.random() - 0.5) * spread,
    y: y + (Math.random() - 0.5) * spread,
    z: z + (Math.random() - 0.5) * spread,
    vx: (Math.random() - 0.5) * 0.3,
    vy: rise * (0.4 + Math.random() * 0.9),
    vz: (Math.random() - 0.5) * 0.3,
    life: 0.8 + Math.random() * 1.1,
    maxLife: 1.9,
    color,
    size: 0.07 + Math.random() * 0.09,
    gravity: -0.6,
  });
}

export function stepParticles(list, dt) {
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const p = list[i];
    p.life -= dt;
    if (p.life <= 0) {
      list.splice(i, 1);
      continue;
    }
    p.vy -= (p.gravity ?? 10) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    // Air drag per second, not per frame, so crumbs look the same at 8 fps and at 100.
    const drag = Math.pow(0.4, dt);
    p.vx *= drag;
    p.vz *= drag;
  }
}
