// The rules, all of them: a run starts on the title screen, grows a garden out of five blooms,
// ends when the fifth wakes or when the walker falls past the island's edge, and restarts clean.
// It owns the world's changes and puts it back exactly as it found it on a new run.

import { AIR, BELL, CRYSTAL, LANTERN, LOAM, LUMEN, blockOf, hardnessOf, isSolid, sapOf } from './blocks.js';
import { BLOOM, PLAYER, SAP, SEEDS, VICTORY, VOID_FALL_Y } from './config.js';
import { createGrowth } from './growth.js';
import { burst, createParticles, mote, petal, stepParticles } from './particles.js';
import { createPlayer, plantCell, raycast, stepPlayer } from './player.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

const PARTICLE_COLORS = {
  [CRYSTAL]: [0.42, 0.95, 0.88],
  [LOAM]: [0.42, 0.55, 0.28],
  [LUMEN]: [1.0, 0.85, 0.5],
  [LANTERN]: [1.0, 0.74, 0.36],
  [BELL]: [0.74, 0.68, 1.0],
};

/** Petals shed by the blooms once the whole garden is awake: rose, amber, dew and moonbell. */
const PETAL_COLORS = [
  [1.0, 0.7, 0.82],
  [1.0, 0.88, 0.56],
  [0.6, 0.95, 0.86],
  [0.8, 0.72, 1.0],
];

export function createGame(world, { audio, hud } = {}) {
  const player = createPlayer(world.spawn);
  const growth = createGrowth(world);
  const particles = createParticles();
  const pristine = world.data.slice();
  const sound = audio ?? {};
  let petalTimer = 0;
  const say = (text) => {
    state.message = text;
    state.messageId += 1;
  };

  const state = {
    mode: MODE_TITLE,
    time: 0,
    sap: SAP.start,
    blooms: 0,
    best: 0,
    seedIndex: 1,
    target: null,
    mineTime: 1,
    mining: 0,
    lastTarget: '',
    message: '',
    messageId: 0,
    toastUntil: 0,
    bloomMessage: '',
    fallY: VOID_FALL_Y,
    lastReason: '',
    particles: particles.list,
    stepDistance: 0,
    sparkleTimer: 0,
    digSoundTimer: 0,
    runStartBlossoms: 0,
  };

  function resetBloomLights() {
    for (const bloom of world.blooms) bloom.awake = false;
  }

  function startRun() {
    world.data.set(pristine);
    world.markAllDirty();
    resetBloomLights();
    growth.stalks.length = 0;
    growth.falling.length = 0;
    particles.list.length = 0;
    player.teleport(world.spawn.x, world.spawn.y, world.spawn.z);
    player.yaw = world.spawn.yaw ?? Math.PI;
    player.pitch = -0.08;
    player.bobPhase = 0;
    state.mode = MODE_PLAY;
    state.time = 0;
    state.sap = SAP.start;
    state.blooms = 0;
    state.seedIndex = 1;
    state.mining = 0;
    state.lastTarget = '';
    state.target = null;
    state.lastReason = '';
    state.runStartBlossoms = 0;
    say('Grow a crystal into the five bloom lights');
    hud?.hideOverlay?.();
    hud?.setPlaying?.(true);
  }

  function endRun(mode, reason) {
    if (state.mode !== MODE_PLAY) return;
    state.mode = mode;
    state.lastReason = reason;
    if (mode === MODE_WON) {
      if (state.best === 0 || state.time < state.best) state.best = state.time;
      sound.win?.();
      // The garden lets go of a whole sky of petals on the winning frame.
      for (const bloom of world.blooms) {
        for (let i = 0; i < 18; i += 1) petal(particles.list, bloom.x, bloom.y, bloom.z, PETAL_COLORS[i % PETAL_COLORS.length]);
      }
    } else {
      sound.fall?.();
    }
    state.target = null;
    hud?.setPlaying?.(false);
  }

  /** Break the aimed block, give back its sap and let whatever grew on it come down. */
  function breakBlock(target) {
    const block = blockOf(target.id);
    if (!isSolid(target.id)) return;
    world.set(target.x, target.y, target.z, AIR);
    const gain = sapOf(target.id);
    state.sap = Math.min(SAP.max, state.sap + gain);
    const color = PARTICLE_COLORS[target.id] ?? [0.6, 0.6, 0.6];
    burst(particles.list, target.x + 0.5, target.y + 0.5, target.z + 0.5, color, 18, 3.4);
    if (target.id === CRYSTAL) sound.breakCrystal?.();
    else if (target.id === LUMEN) sound.breakLumen?.();
    else if (block.hardness > 0.8) sound.breakStone?.();
    else sound.breakLoam?.();
    const dropped = growth.collapseAbove(target.x, target.y, target.z);
    for (const cell of dropped) burst(particles.list, cell.x + 0.5, cell.y + 0.5, cell.z + 0.5, PARTICLE_COLORS[cell.kind] ?? color, 6, 1.6, 0.1);
    if (gain > 0) say(`+${gain} sap from ${block.name}`);
  }

  /** Plant the chosen seed on the face under the crosshair; the stalk starts growing next step. */
  function plantSeed() {
    if (state.mode !== MODE_PLAY) return false;
    const seed = SEEDS[state.seedIndex];
    const target = state.target;
    if (!target) {
      say('Aim at a block, then plant');
      return false;
    }
    const cell = plantCell(target);
    if (cell.y < 0 || cell.y >= world.size.y) return false;
    if (isSolid(world.get(cell.x, cell.y, cell.z))) {
      say('No room to grow there');
      return false;
    }
    if (state.sap < seed.cost) {
      say('Not enough sap — break dewcrystal to refill it');
      sound.warn?.();
      return false;
    }
    growth.plant(seed.block, cell, [target.nx, target.ny, target.nz], seed.max, seed.interval, seed.cost);
    state.sap -= seed.cost;
    sound.plant?.();
    burst(particles.list, cell.x + 0.5, cell.y + 0.5, cell.z + 0.5, [0.72, 0.95, 0.7], 5, 1.4, 0.08);
    say(`Planted ${seed.name.toLowerCase()} — growing`);
    return true;
  }

  function cycleSeed(direction) {
    const count = SEEDS.length;
    state.seedIndex = ((state.seedIndex + direction) % count + count) % count;
    say(`Seed: ${SEEDS[state.seedIndex].name}`);
  }

  function selectSeed(index) {
    if (index >= 0 && index < SEEDS.length) {
      state.seedIndex = index;
      say(`Seed: ${SEEDS[state.seedIndex].name}`);
    }
  }

  function wakeBloom(bloom) {
    bloom.awake = true;
    state.blooms += 1;
    state.sap = Math.min(SAP.max, state.sap + 10);
    const color = [1.0, 0.92, 0.66];
    burst(particles.list, bloom.x, bloom.y, bloom.z, color, 36, 4.2, 0.16);
    sound.bloom?.();
    say(state.blooms >= BLOOM.count ? 'The garden is awake!' : `Bloom ${state.blooms} of ${BLOOM.count} awakened · +10 sap`);
  }

  /** A grown block near an unlit bloom wakes it. */
  function checkBlooms(x, y, z) {
    const cx = x + 0.5;
    const cy = y + 0.5;
    const cz = z + 0.5;
    for (const bloom of world.blooms) {
      if (bloom.awake) continue;
      const d = Math.hypot(bloom.x - cx, bloom.y - cy, bloom.z - cz);
      if (d <= BLOOM.touch) wakeBloom(bloom);
    }
  }

  function mine(dt, digging) {
    const target = raycast(world, player.eye(), player.forward(), PLAYER.reach);
    state.target = target;
    if (!target) {
      state.mining = 0;
      state.lastTarget = '';
      return;
    }
    const key = `${target.x},${target.y},${target.z}`;
    if (key !== state.lastTarget) {
      state.lastTarget = key;
      state.mining = 0;
      state.mineTime = Math.max(0.12, hardnessOf(target.id));
    }
    if (!digging) {
      state.mining = Math.max(0, state.mining - dt * 2.5);
      return;
    }
    state.mining += dt;
    state.digSoundTimer -= dt;
    if (state.digSoundTimer <= 0) {
      state.digSoundTimer = 0.18;
      sound.dig?.();
    }
    if (state.mining >= state.mineTime) {
      state.mining = 0;
      breakBlock(target);
      state.target = raycast(world, player.eye(), player.forward(), PLAYER.reach);
    }
  }

  function step(dt, intent) {
    if (state.mode !== MODE_PLAY) return;
    state.time += dt;

    const landed = stepPlayer(world, player, dt, intent.move);
    if (landed) sound.step?.();
    const speed = Math.hypot(player.vel[0], player.vel[2]);
    if (player.onGround && speed > 0.6) {
      state.stepDistance += speed * dt;
      if (state.stepDistance > 2.4) {
        state.stepDistance = 0;
        sound.step?.();
      }
    }

    state.sap = Math.min(SAP.max, state.sap + SAP.regen * dt);

    const outcome = growth.update(dt, (cost) => {
      if (state.sap < cost) return false;
      state.sap -= cost;
      return true;
    });
    for (const block of outcome.grown) {
      if (Math.random() > 0.55) {
        mote(particles.list, block.x + 0.5, block.y + 0.5, block.z + 0.5, PARTICLE_COLORS[block.kind] ?? [1, 1, 1], 0.8, 0.6);
      }
      sound.grow?.();
      checkBlooms(block.x, block.y, block.z);
    }
    for (const block of outcome.smashed) {
      burst(particles.list, block.x, block.y, block.z, PARTICLE_COLORS[block.kind] ?? [0.7, 0.7, 0.7], 10, 2.4);
      sound.smash?.();
    }

    mine(dt, intent.dig);

    state.sparkleTimer -= dt;
    if (state.sparkleTimer <= 0) {
      state.sparkleTimer = 0.09;
      for (const bloom of world.blooms) {
        if (bloom.awake) mote(particles.list, bloom.x, bloom.y, bloom.z, [1.0, 0.9, 0.62], 0.9, 0.5);
        else mote(particles.list, bloom.x, bloom.y, bloom.z, [0.55, 0.88, 1.0], 0.75, 0.35);
      }
      if (growth.stalks.length > 0) {
        for (const stalk of growth.stalks) {
          const [x, y, z] = stalk.tip;
          mote(particles.list, x + 0.5, y + 0.5, z + 0.5, [0.55, 0.98, 0.85], 0.7, 0.7);
        }
      }
    }

    stepParticles(particles.list, dt);

    if (player.pos[1] < VOID_FALL_Y) endRun(MODE_LOST, 'fall');
    else if (state.blooms >= BLOOM.count) endRun(MODE_WON, 'blooms');
  }

  /**
   * The win screen keeps the garden alive: petals drift off every bloom and the whole air keeps
   * moving while the player looks at what they grew. The run's clock and rules are already stopped.
   */
  function celebrate(dt) {
    petalTimer -= dt;
    if (petalTimer <= 0) {
      petalTimer = VICTORY.petalEvery;
      for (let i = 0; i < world.blooms.length; i += 1) {
        const bloom = world.blooms[i];
        petal(particles.list, bloom.x, bloom.y, bloom.z, PETAL_COLORS[i % PETAL_COLORS.length]);
      }
    }
    stepParticles(particles.list, dt);
  }

  function camera() {
    return { eye: player.eye(), yaw: player.yaw, pitch: player.pitch };
  }

  return {
    world,
    player,
    growth,
    particles,
    state,
    camera,
    step,
    startRun,
    celebrate,
    tryPlant: plantSeed,
    cycleSeed,
    selectSeed,
    breakAt(target) {
      breakBlock(target);
    },
    /** Finish every growing stalk at once; used by the screenshot scenes. */
    settle() {
      for (let i = 0; i < 400; i += 1) {
        const outcome = growth.update(0.25, (cost) => {
          if (state.sap < cost) {
            state.sap = SAP.max;
          }
          state.sap -= cost;
          return true;
        });
        for (const block of outcome.grown) checkBlooms(block.x, block.y, block.z);
        if (growth.stalks.length === 0) break;
      }
    },
    wakeAllBlooms() {
      for (const bloom of world.blooms) if (!bloom.awake) wakeBloom(bloom);
    },
    say,
  };
}
