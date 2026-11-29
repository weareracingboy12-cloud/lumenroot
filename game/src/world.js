// The garden itself: a floating island of loam and shalestone hung over the deep, a far isle
// across a gap no jump can cross, two broken shards adrift around them, crystal veins to mine and
// five bloom sites to grow toward. Two of the blooms wait on the far isle; the only way over is a
// stalk grown from the main island's east rim. The same seed always grows the same world, so a
// screenshot and a run agree.

import {
  AIR,
  BELL,
  CRYSTAL,
  DEEPSTONE,
  FLOWER,
  LOAM,
  LUMEN,
  MOSS,
  STONE,
  isSolid,
} from './blocks.js';
import { WORLD } from './config.js';
import { makeNoise2, makeNoise3, makeRandom } from './random.js';

const ISLAND = { cx: 60, cz: 60, radius: 34 };
/** The far isle sits across a gap wider than any jump: only a grown bridge crosses it. */
const FAR_ISLE = { cx: 118, cz: 62, r: 11, top: 32 };
const SHARDS = [
  { cx: 24, cz: 100, cy: 40, r: 7 },
  { cx: 84, cz: 108, cy: 44, r: 6 },
];

/** Where the five blooms hang, how far above the ground under them, and which isle holds them. */
const BLOOM_SITES = [
  { x: 60, z: 47, up: 9, isle: 'main' },
  { x: 80, z: 76, up: 10, isle: 'main' },
  { x: 42, z: 70, up: 9, isle: 'main' },
  { x: 113, z: 56, up: 8, isle: 'far' },
  { x: 122, z: 68, up: 9, isle: 'far' },
];

export function createWorld(seed) {
  const { x: sx, y: sy, z: sz, chunk } = WORLD;
  const lanterns = [];
  const fireflies = [];
  const data = new Uint8Array(sx * sy * sz);
  const noise2 = makeNoise2(seed);
  const noise3 = makeNoise3(seed);
  const rand = makeRandom(seed ^ 0x5eed);

  const index = (x, y, z) => (y * sz + z) * sx + x;
  const inside = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < sx && y < sy && z < sz;

  /** Put a block in the raw grid while generating; no chunk bookkeeping yet. */
  function raw(x, y, z, id) {
    if (!inside(x, y, z)) return;
    data[index(x, y, z)] = id;
  }

  function getRaw(x, y, z) {
    if (!inside(x, y, z)) return AIR;
    return data[index(x, y, z)];
  }

  /** Fill a column from `bottom` to `top`, with loam on top and deepstone at the base. */
  function fillColumn(x, z, top, bottom) {
    for (let y = Math.max(0, bottom); y <= top; y += 1) {
      let id = STONE;
      if (y === top || y > top - 2) id = LOAM;
      else if (y < bottom + 2) id = DEEPSTONE;
      if (id === STONE) {
        if (noise3(x * 0.14, y * 0.14, z * 0.14) > 0.755) id = CRYSTAL;
        else if (noise3(x * 0.07 + 40, y * 0.07, z * 0.07) > 0.82) id = DEEPSTONE;
      }
      raw(x, y, z, id);
    }
    return top;
  }

  /** Is (x, z) under a bloom site? Sites stay clear so every bloom hangs over open ground. */
  function nearSite(x, z) {
    for (const site of BLOOM_SITES) {
      if (Math.hypot(x - site.x, z - site.z) < 3.5) return true;
    }
    return false;
  }

  /** Moss patches and two kinds of blossom, so the garden is not one flat green lawn. */
  function decorate(x, z, top) {
    if (getRaw(x, top, z) !== LOAM) return;
    const patch = noise2(x * 0.11 + 50, z * 0.11 + 11);
    if (patch > 0.62) raw(x, top, z, MOSS);
    if (nearSite(x, z) || getRaw(x, top + 1, z) !== AIR) return;
    const tuft = noise2(x * 0.17 + 7, z * 0.17 + 31);
    if (rand() < 0.025 + tuft * 0.055) {
      const cool = noise2(x * 0.05 + 90, z * 0.05 + 3) > 0.52;
      raw(x, top + 1, z, cool ? BELL : FLOWER);
    }
  }

  // The main island: a warped disc with a long tapering underside, so it hangs in the air.
  const mainTop = new Int16Array(sx * sz).fill(-1);
  for (let x = 0; x < sx; x += 1) {
    for (let z = 0; z < sz; z += 1) {
      const dx = x - ISLAND.cx;
      const dz = z - ISLAND.cz;
      const warp =
        (noise2(x * 0.055 + 3.1, z * 0.055 + 8.7) - 0.5) * 10 +
        (noise2(x * 0.13, z * 0.13) - 0.5) * 3.5;
      const dist = Math.hypot(dx, dz) + warp;
      if (dist > ISLAND.radius) continue;
      const near = 1 - dist / ISLAND.radius;
      const ridge = noise2(x * 0.022 + 21, z * 0.022 + 9);
      const top = Math.floor(
        28 + (noise2(x * 0.05, z * 0.05) - 0.5) * 8 + Math.pow(ridge, 1.8) * 12 * (0.45 + near * 0.55),
      );
      const thickness = Math.floor(
        3 + 24 * Math.pow(near, 1.25) * (0.5 + noise2(x * 0.09 + 5, z * 0.09) * 0.9),
      );
      const bottom = Math.max(2, top - thickness);
      fillColumn(x, z, top, bottom);
      decorate(x, z, top);
      mainTop[z * sx + x] = top;
    }
  }

  /** The main island's eastmost ground height at this z, or -1 over open air. */
  function eastRimAt(z) {
    for (let x = 102; x >= 78; x -= 1) {
      const top = mainTop[z * sx + x];
      if (top >= 0) return top;
    }
    return -1;
  }

  // The far isle: the destination. Its west shore is eased down to meet the main island's east rim
  // at the same height, so a bridge grown across the gap arrives on solid, walkable ground. Nothing
  // else joins the two islands.
  const farWest = FAR_ISLE.cx - FAR_ISLE.r;
  for (let x = farWest - 2; x <= FAR_ISLE.cx + FAR_ISLE.r + 2; x += 1) {
    for (let z = FAR_ISLE.cz - FAR_ISLE.r - 2; z <= FAR_ISLE.cz + FAR_ISLE.r + 2; z += 1) {
      const dist =
        Math.hypot(x - FAR_ISLE.cx, z - FAR_ISLE.cz) +
        (noise2(x * 0.14 + 31, z * 0.14 + 7) - 0.5) * 4;
      if (dist > FAR_ISLE.r) continue;
      const near = 1 - dist / FAR_ISLE.r;
      const crown = FAR_ISLE.top + Math.floor((noise2(x * 0.07 + 13, z * 0.07 + 27) - 0.5) * 2 + near * 1.6);
      let top = crown;
      if (x <= farWest + 6) {
        const rim = eastRimAt(z);
        if (rim > 0) {
          // Ease the west shore from the bridge height up to the crown over six columns, so the
          // far isle meets the grown bridge in walkable steps instead of a wall.
          const k = Math.min(1, Math.max(0, (x - (farWest - 1)) / 6));
          top = Math.min(crown, Math.round(rim + (crown - rim) * k));
        }
      }
      const thickness = Math.max(
        3,
        Math.floor(2 + 17 * Math.pow(near, 1.4) * (0.55 + noise2(x * 0.12, z * 0.12) * 0.8)),
      );
      fillColumn(x, z, top, top - thickness);
      decorate(x, z, top);
    }
  }

  // Two broken shards adrift around the main island, each a small loam cap on a stone hull.
  for (const shard of SHARDS) {
    for (let x = shard.cx - shard.r - 2; x <= shard.cx + shard.r + 2; x += 1) {
      for (let z = shard.cz - shard.r - 2; z <= shard.cz + shard.r + 2; z += 1) {
        const dist =
          Math.hypot(x - shard.cx, z - shard.cz) + (noise2(x * 0.16 + 11, z * 0.16) - 0.5) * 3;
        if (dist > shard.r) continue;
        const near = 1 - dist / shard.r;
        const top = shard.cy + Math.floor((noise2(x * 0.1 + 4, z * 0.1) - 0.5) * 4 + near * 2);
        const thickness = Math.max(2, Math.floor(1 + 9 * Math.pow(near, 1.4)));
        for (let y = top - thickness; y <= top; y += 1) {
          let id = y === top || y > top - 2 ? LOAM : STONE;
          if (y <= top - thickness + 1) id = DEEPSTONE;
          raw(x, y, z, id);
        }
        decorate(x, z, top);
        if (rand() > 0.9) raw(x, top + 1, z, CRYSTAL);
      }
    }
  }

  /** A cluster of crystal spikes on the highest ground around a point. */
  function crystalOutcrop(cx, cz) {
    const height = 2 + Math.floor(rand() * 3);
    for (let ox = -1; ox <= 1; ox += 1) {
      for (let oz = -1; oz <= 1; oz += 1) {
        if (Math.abs(ox) + Math.abs(oz) > 1 || rand() > 0.62) continue;
        let surface = sy - 1;
        while (surface > 0 && getRaw(cx + ox, surface, cz + oz) === AIR) surface -= 1;
        const tall = height - Math.floor(rand() * 2);
        for (let h = 1; h <= tall; h += 1) raw(cx + ox, surface + h, cz + oz, CRYSTAL);
      }
    }
  }

  // Crystal outcrops clustered where a walker can find them, on both islands.
  for (let i = 0; i < 17; i += 1) {
    const angle = rand() * Math.PI * 2;
    const radius = Math.sqrt(rand()) * (ISLAND.radius - 7);
    crystalOutcrop(
      Math.round(ISLAND.cx + Math.cos(angle) * radius),
      Math.round(ISLAND.cz + Math.sin(angle) * radius),
    );
  }
  for (let i = 0; i < 6; i += 1) {
    const angle = rand() * Math.PI * 2;
    const radius = Math.sqrt(rand()) * (FAR_ISLE.r - 3);
    crystalOutcrop(
      Math.round(FAR_ISLE.cx + Math.cos(angle) * radius),
      Math.round(FAR_ISLE.cz + Math.sin(angle) * radius),
    );
  }

  /** A warm lumen bud on the first open air cell above whatever ground is at (x, z). */
  function plantLumen(x, z) {
    let top = sy - 1;
    while (top > 0 && getRaw(x, top, z) === AIR) top -= 1;
    if (top <= 0 || getRaw(x, top + 1, z) !== AIR) return;
    raw(x, top + 1, z, LUMEN);
    lanterns.push({ x: x + 0.5, y: top + 1.5, z: z + 0.5 });
  }

  // Lumen buds on both islands: a soft warm light to walk toward, even across the gap.
  for (let i = 0; i < 26; i += 1) {
    const angle = rand() * Math.PI * 2;
    const radius = Math.sqrt(rand()) * (ISLAND.radius - 5);
    plantLumen(Math.round(ISLAND.cx + Math.cos(angle) * radius), Math.round(ISLAND.cz + Math.sin(angle) * radius));
  }
  for (let i = 0; i < 8; i += 1) {
    const angle = rand() * Math.PI * 2;
    const radius = Math.sqrt(rand()) * (FAR_ISLE.r - 3);
    plantLumen(
      Math.round(FAR_ISLE.cx + Math.cos(angle) * radius),
      Math.round(FAR_ISLE.cz + Math.sin(angle) * radius),
    );
  }

  // Chunk bookkeeping and the public world API. A chunk is dirty until its mesh is rebuilt.
  const dirty = new Set();
  const chunkAt = (v) => Math.floor(v / chunk);
  const chunkKey = (cx, cy, cz) => `${cx},${cy},${cz}`;

  function markDirty(x, y, z) {
    for (let cx = chunkAt(x - 1); cx <= chunkAt(x + 1); cx += 1) {
      for (let cy = chunkAt(y - 1); cy <= chunkAt(y + 1); cy += 1) {
        for (let cz = chunkAt(z - 1); cz <= chunkAt(z + 1); cz += 1) {
          dirty.add(chunkKey(cx, cy, cz));
        }
      }
    }
  }

  const world = {
    seed,
    size: { x: sx, y: sy, z: sz },
    chunkSize: chunk,
    data,
    dirty,
    shards: SHARDS,
    farIsle: FAR_ISLE,
    lanterns,
    fireflies,
    index,
    inside,
    get(x, y, z) {
      if (!inside(x, y, z)) return AIR;
      return data[index(x, y, z)];
    },
    set(x, y, z, id) {
      if (!inside(x, y, z)) return false;
      const at = index(x, y, z);
      if (data[at] === id) return false;
      data[at] = id;
      markDirty(x, y, z);
      return true;
    },
    isSolid(x, y, z) {
      return isSolid(world.get(x, y, z));
    },
    /** Highest solid block in a column, or -1 for open air. */
    topAt(x, z) {
      for (let y = sy - 1; y >= 0; y -= 1) if (isSolid(world.get(x, y, z))) return y;
      return -1;
    },
    /** The first air cell above the ground, in whole blocks: where a walker's feet go. */
    footingAt(x, z) {
      return world.topAt(Math.floor(x), Math.floor(z)) + 1;
    },
    markAllDirty() {
      for (let cx = 0; cx < sx / chunk; cx += 1) {
        for (let cy = 0; cy < sy / chunk; cy += 1) {
          for (let cz = 0; cz < sz / chunk; cz += 1) dirty.add(chunkKey(cx, cy, cz));
        }
      }
    },
  };

  // Blooms: hung above the ground of their site, waiting for a crystal to touch them.
  world.blooms = BLOOM_SITES.map((site, i) => {
    const ground = world.topAt(site.x, site.z);
    return {
      id: i,
      isle: site.isle,
      x: site.x + 0.5,
      y: Math.max(ground + site.up, 12),
      z: site.z + 0.5,
      awake: false,
      phase: rand() * Math.PI * 2,
    };
  });

  // Ambient fireflies and spores: a fixed, seeded drift of light over both islands. The renderer
  // only adds the sway of time to them, so a shot and a playthrough see the same garden.
  const SPORE_COLORS = [
    [1.0, 0.84, 0.44],
    [0.56, 1.0, 0.8],
    [0.62, 0.78, 1.0],
    [1.0, 0.66, 0.82],
    [0.78, 0.7, 1.0],
  ];
  for (let i = 0; i < 190; i += 1) {
    const far = i >= 130;
    const isle = far ? FAR_ISLE : ISLAND;
    const radius = far ? FAR_ISLE.r : ISLAND.radius;
    const angle = rand() * Math.PI * 2;
    const dist = Math.sqrt(rand()) * (radius + 5);
    fireflies.push({
      x: isle.cx + Math.cos(angle) * dist,
      y: (far ? 33 : 29) + rand() * 27,
      z: isle.cz + Math.sin(angle) * dist,
      color: SPORE_COLORS[Math.floor(rand() * SPORE_COLORS.length)],
      phase: rand() * Math.PI * 2,
      speed: 0.25 + rand() * 0.7,
      size: 0.18 + rand() * 0.34,
    });
  }

  // The run starts at the island's middle, facing north up the slope toward the first bloom.
  world.spawn = { x: 60.5, y: 0, z: 60.5, yaw: Math.PI };
  world.spawn.y = world.footingAt(world.spawn.x, world.spawn.z) + 0.05;

  world.markAllDirty();
  return world;
}

export { SHARDS, BLOOM_SITES, FAR_ISLE };
