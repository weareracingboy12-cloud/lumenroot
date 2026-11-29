// The twist, in code: a seed does not build a block, it grows a stalk, one block at a time, away
// from the face it was planted on. A floor grows a tower, a wall grows a bridge, a ceiling grows a
// hanging vine — and cut a stalk at its base and everything above it falls.

import { AIR, CRYSTAL, LANTERN, LOAM, LUMEN, isSolid } from './blocks.js';
import { SEEDS } from './config.js';

const FALLING_KINDS = new Set([CRYSTAL, LOAM, LUMEN, LANTERN]);

export function createGrowth(world) {
  const stalks = [];
  const falling = [];

  /** Plant a stalk that will grow from `cell` along `dir`, at most `max` blocks. */
  function plant(seedId, cell, dir, max, interval, cost) {
    stalks.push({
      tip: [cell.x, cell.y, cell.z],
      dir: [dir[0], dir[1], dir[2]],
      seedId,
      grew: 0,
      max,
      // A non-positive interval would spin the growth loop forever; one block a step at worst.
      interval: Math.max(0.02, interval),
      cost,
      timer: 0,
      growing: true,
    });
  }

  /**
   * Advance every growing stalk and every falling block. `takeSap` is the game's sap purse: it
   * returns how much can be spent, and is called once per new block.
   */
  function update(dt, takeSap) {
    const grown = [];
    const smashed = [];
    for (let i = stalks.length - 1; i >= 0; i -= 1) {
      const stalk = stalks[i];
      if (!stalk.growing) {
        stalks.splice(i, 1);
        continue;
      }
      stalk.timer += dt;
      while (stalk.timer >= stalk.interval && stalk.growing) {
        stalk.timer -= stalk.interval;
        const [tx, ty, tz] = stalk.tip;
        if (stalk.grew >= stalk.max || isSolid(world.get(tx, ty, tz)) || ty < 0 || ty >= world.size.y) {
          stalk.growing = false;
          break;
        }
        if (!takeSap(stalk.cost)) {
          stalk.growing = false;
          break;
        }
        world.set(tx, ty, tz, stalk.seedId);
        grown.push({ x: tx, y: ty, z: tz, kind: stalk.seedId });
        stalk.grew += 1;
        stalk.tip = [tx + stalk.dir[0], ty + stalk.dir[1], tz + stalk.dir[2]];
        if (stalk.grew >= stalk.max) stalk.growing = false;
      }
      if (!stalk.growing) stalks.splice(i, 1);
    }

    for (let i = falling.length - 1; i >= 0; i -= 1) {
      const block = falling[i];
      block.vy -= 24 * dt;
      block.y += block.vy * dt;
      block.life += dt;
      const below = Math.floor(block.y - 0.02);
      const grounded = isSolid(world.get(Math.floor(block.x), below, Math.floor(block.z)));
      if (grounded || block.y < -20 || block.life > 6) {
        smashed.push({ x: block.x, y: block.y, z: block.z, kind: block.kind });
        falling.splice(i, 1);
      }
    }
    return { grown, smashed };
  }

  /**
   * After a block is removed at (x, y, z), the stalk above it loses its root: each block in that
   * column becomes a falling block instead of hanging in mid-air.
   */
  function collapseAbove(x, y, z) {
    const dropped = [];
    for (let by = y + 1; by < world.size.y; by += 1) {
      const id = world.get(x, by, z);
      if (!FALLING_KINDS.has(id)) break;
      world.set(x, by, z, AIR);
      falling.push({
        x: x + 0.5,
        y: by + 0.5,
        z: z + 0.5,
        kind: id,
        vy: 0,
        life: 0,
        spin: (Math.random() - 0.5) * 3,
      });
      dropped.push({ x, y: by, z, kind: id });
    }
    return dropped;
  }

  return {
    stalks,
    falling,
    plant,
    update,
    collapseAbove,
    /** Used by the shot scenes to finish a stalk's growth at once. */
    seedById(id) {
      return SEEDS.find((seed) => seed.id === id) ?? SEEDS[1];
    },
  };
}
