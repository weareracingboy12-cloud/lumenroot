// The garden itself: one floating island of loam and shalestone hung over the deep, three broken
// shards around it, crystal veins to mine and five bloom sites to grow toward. The same seed always
// grows the same world, so a screenshot and a run agree.

import { AIR, CRYSTAL, DEEPSTONE, LOAM, LUMEN, STONE, isSolid } from './blocks.js';
import { WORLD } from './config.js';
import { makeNoise2, makeNoise3, makeRandom } from './random.js';

const ISLAND = { cx: 60, cz: 60, radius: 34 };
const SHARDS = [
  { cx: 110, cz: 66, cy: 33, r: 8 },
  { cx: 24, cz: 100, cy: 40, r: 7 },
  { cx: 84, cz: 108, cy: 44, r: 6 },
];

/** Where the five blooms hang, and how far above the ground under them they float. */
const BLOOM_SITES = [
  { x: 60, z: 47, up: 9 },
  { x: 78, z: 74, up: 10 },
  { x: 106, z: 66, up: 9 },
  { x: 24, z: 100, up: 9 },
  { x: 84, z: 108, up: 8 },
];

export function createWorld(seed) {
  const { x: sx, y: sy, z: sz, chunk } = WORLD;
  const lanterns = [];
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
  }

  // The main island: a warped disc with a long tapering underside, so it hangs in the air.
  for (let x = 0; x < sx; x += 1) {
    for (let z = 0; z < sz; z += 1) {
      const dx = x - ISLAND.cx;
      const dz = z - ISLAND.cz;
      const warp = (noise2(x * 0.055 + 3.1, z * 0.055 + 8.7) - 0.5) * 10 + (noise2(x * 0.13, z * 0.13) - 0.5) * 3.5;
      const dist = Math.hypot(dx, dz) + warp;
      if (dist > ISLAND.radius) continue;
      const near = 1 - dist / ISLAND.radius;
      const ridge = noise2(x * 0.022 + 21, z * 0.022 + 9);
      const top = Math.floor(
        28 + (noise2(x * 0.05, z * 0.05) - 0.5) * 8 + Math.pow(ridge, 1.8) * 12 * (0.45 + near * 0.55),
      );
      const thickness = Math.floor(3 + 24 * Math.pow(near, 1.25) * (0.5 + noise2(x * 0.09 + 5, z * 0.09) * 0.9));
      const bottom = Math.max(2, top - thickness);
      fillColumn(x, z, top, bottom);
    }
  }

  // Three broken shards adrift around it, each a small loam cap on a stone hull.
  for (const shard of SHARDS) {
    for (let x = shard.cx - shard.r - 2; x <= shard.cx + shard.r + 2; x += 1) {
      for (let z = shard.cz - shard.r - 2; z <= shard.cz + shard.r + 2; z += 1) {
        const dist = Math.hypot(x - shard.cx, z - shard.cz) + (noise2(x * 0.16 + 11, z * 0.16) - 0.5) * 3;
        if (dist > shard.r) continue;
        const near = 1 - dist / shard.r;
        const top = shard.cy + Math.floor((noise2(x * 0.1 + 4, z * 0.1) - 0.5) * 4 + near * 2);
        const thickness = Math.max(2, Math.floor(1 + 9 * Math.pow(near, 1.4)));
        for (let y = top - thickness; y <= top; y += 1) {
          let id = y === top || y > top - 2 ? LOAM : STONE;
          if (y <= top - thickness + 1) id = DEEPSTONE;
          raw(x, y, z, id);
        }
        if (rand() > 0.9) raw(x, top + 1, z, CRYSTAL);
      }
    }
  }

  // Crystal outcrops and lumen buds, clustered where a walker can find them.
  for (let i = 0; i < 18; i += 1) {
    const angle = rand() * Math.PI * 2;
    const radius = Math.sqrt(rand()) * (ISLAND.radius - 7);
    const cx = Math.round(ISLAND.cx + Math.cos(angle) * radius);
    const cz = Math.round(ISLAND.cz + Math.sin(angle) * radius);
    const height = 2 + Math.floor(rand() * 3);
    for (let ox = -1; ox <= 1; ox += 1) {
      for (let oz = -1; oz <= 1; oz += 1) {
        if (Math.abs(ox) + Math.abs(oz) > 1 || rand() > 0.62) continue;
        const top = sy - 1;
        let surface = top;
        while (surface > 0 && getRaw(cx + ox, surface, cz + oz) === AIR) surface -= 1;
        const tall = height - Math.floor(rand() * 2);
        for (let h = 1; h <= tall; h += 1) raw(cx + ox, surface + h, cz + oz, CRYSTAL);
      }
    }
  }
  for (let i = 0; i < 30; i += 1) {
    const angle = rand() * Math.PI * 2;
    const radius = Math.sqrt(rand()) * (ISLAND.radius - 5);
    const x = Math.round(ISLAND.cx + Math.cos(angle) * radius);
    const z = Math.round(ISLAND.cz + Math.sin(angle) * radius);
    let top = sy - 1;
    while (top > 0 && getRaw(x, top, z) === AIR) top -= 1;
    raw(x, top + 1, z, LUMEN);
    lanterns.push({ x: x + 0.5, y: top + 1.5, z: z + 0.5 });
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
    lanterns,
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
      x: site.x + 0.5,
      y: Math.max(ground + site.up, 12),
      z: site.z + 0.5,
      awake: false,
      phase: rand() * Math.PI * 2,
    };
  });

  // The run starts at the island's middle, facing north up the slope toward the first bloom.
  world.spawn = { x: 60.5, y: 0, z: 60.5, yaw: Math.PI };
  world.spawn.y = world.footingAt(world.spawn.x, world.spawn.z) + 0.05;

  world.markAllDirty();
  return world;
}

export { SHARDS, BLOOM_SITES };
