// The screenshot scenes behind ?shot=title|grow|bloom|fall. Each one starts the same clean world
// from the seed, builds a real piece of garden with the game's own blocks and wakes real blooms,
// then leaves the camera where the shot wants it. No image is ever drawn by hand.

import { CRYSTAL, LOAM, LUMEN } from './blocks.js';
import { MODE_LOST, MODE_TITLE } from './game.js';
import { burst, mote } from './particles.js';

/** Height of the first air cell above the block ground at a column. */
function footing(world, x, z) {
  return world.topAt(Math.floor(x), Math.floor(z)) + 1;
}

/** Put a line of blocks into the world, the way a settled stalk would leave them. */
function growLine(world, x, y, z, dx, dy, dz, length, kind) {
  for (let i = 0; i < length; i += 1) {
    const bx = x + dx * i;
    const by = y + dy * i;
    const bz = z + dz * i;
    if (!world.isSolid(bx, by, bz)) world.set(bx, by, bz, kind);
  }
}

/** Light the first `count` blooms, as a run's HUD would show them. */
function lightBlooms(game, count) {
  game.world.blooms.forEach((bloom, i) => {
    bloom.awake = i < count;
  });
  game.state.blooms = count;
}

/** Aim the walker from (x, y, z) at (tx, ty, tz). */
function aimAt(player, eye, target) {
  const dx = target[0] - eye[0];
  const dy = target[1] - eye[1];
  const dz = target[2] - eye[2];
  player.yaw = Math.atan2(-dx, -dz);
  player.pitch = Math.atan2(dy, Math.hypot(dx, dz));
}

/** A handful of sparks left hanging where a bloom just woke. */
function bloomSparks(particles, bloom, count = 16) {
  for (let i = 0; i < count; i += 1) mote(particles.list, bloom.x, bloom.y, bloom.z, [1.0, 0.92, 0.66], 2.2, 0.4);
}

const TITLE_CAMERAS = [
  { eye: [84, 44, 84], target: [106, 41, 70] },
  { eye: [80, 42.5, 90], target: [107, 41, 68] },
  { eye: [72, 45, 95], target: [107, 40, 66] },
];

function titleScene({ game, world, variant }) {
  game.startRun();
  game.state.mode = MODE_TITLE;

  // A garden worth the cover: the east rim, a crystal bridge reaching into the void, three blooms lit.
  const rimZ = 66;
  const rimY = footing(world, 90, rimZ);
  growLine(world, 91, rimY, rimZ, 1, 0, 0, 16, CRYSTAL);
  // The stalk turns up at the bridge's end and climbs to the bloom over the shard.
  growLine(world, 106, rimY + 1, rimZ, 0, 1, 0, Math.max(4, Math.floor(world.blooms[2].y) - rimY - 1), CRYSTAL);
  const spireBase = footing(world, 86, rimZ + 5);
  growLine(world, 86, spireBase, rimZ + 5, 0, 1, 0, 8, CRYSTAL);
  growLine(world, 88, spireBase, rimZ + 8, 0, 1, 0, 5, CRYSTAL);
  world.set(85, spireBase, rimZ + 5, LUMEN);
  world.set(87, spireBase, rimZ + 9, LUMEN);
  growLine(world, 83, footing(world, 83, rimZ + 2), rimZ + 2, 0, 1, 0, 4, LOAM);
  lightBlooms(game, 3);
  for (const bloom of world.blooms) bloomSparks(game.particles, bloom, bloom.awake ? 10 : 4);

  game.player.teleport(86.5, footing(world, 86, rimZ) + 0.05, rimZ + 0.5);
  const pick = TITLE_CAMERAS[Math.max(0, Math.min(TITLE_CAMERAS.length - 1, Number(variant) || 0))];
  const eye = pick.eye;
  const target = pick.target;
  return {
    title: true,
    camera: {
      eye,
      yaw: Math.atan2(-(target[0] - eye[0]), -(target[2] - eye[2])),
      pitch: Math.atan2(target[1] - eye[1], Math.hypot(target[0] - eye[0], target[2] - eye[2])),
    },
  };
}

function growScene({ game, world }) {
  game.startRun();

  // Stand on the east rim, a crystal bridge grown most of the way to the shard ahead.
  const rimZ = 66;
  const rimX = 85;
  const groundY = footing(world, rimX, rimZ);
  const bridgeY = groundY;
  const start = rimX + 4;
  const length = 13;
  growLine(world, start, bridgeY, rimZ, 1, 0, 0, length, CRYSTAL);
  // The stalk is still growing: its next blocks hang in the air as motes at the tip.
  const tip = [start + length, bridgeY, rimZ];
  for (let i = 0; i < 16; i += 1) mote(game.particles.list, tip[0] + 0.5, tip[1] + 0.5, tip[2] + 0.5, [0.55, 0.98, 0.85], 1.1, 0.6);
  growLine(world, rimX - 3, groundY, rimZ + 4, 0, 1, 0, 3, LUMEN);
  growLine(world, 104, 34, 70, 0, 1, 0, 4, CRYSTAL);

  game.player.teleport(start + 0.5, bridgeY + 1.05, rimZ + 0.5);
  aimAt(game.player, [start + 0.5, bridgeY + 1 + 1.55, rimZ + 0.5], [tip[0] + 9, bridgeY + 5, rimZ]);
  game.player.pitch = 0.03;

  lightBlooms(game, 2);
  for (const bloom of world.blooms.slice(0, 2)) bloomSparks(game.particles, bloom, 10);
  game.state.target = null;
  game.state.mining = 0.18;
  game.state.mineTime = 0.7;
  game.state.sap = 31;
  game.state.time = 84;
  game.say('Bridge to the second shard — keep growing east');
  return { camera: game.camera() };
}

function bloomScene({ game, world }) {
  game.startRun();

  // A crystal stalk grown straight up out of the loam into the north bloom.
  const bloom = world.blooms[0];
  const baseX = Math.floor(bloom.x);
  const baseZ = Math.floor(bloom.z);
  const base = footing(world, baseX, baseZ);
  growLine(world, baseX, base, baseZ, 0, 1, 0, Math.max(2, Math.floor(bloom.y) - base), CRYSTAL);
  growLine(world, baseX + 3, base, baseZ + 3, 0, 1, 0, 5, CRYSTAL);
  growLine(world, baseX - 3, base, baseZ + 4, 0, 1, 0, 3, LOAM);
  world.set(baseX - 3, base + 3, baseZ + 4, LUMEN);

  lightBlooms(game, 3);
  for (const b of world.blooms.slice(0, 3)) bloomSparks(game.particles, b, 18);

  // Stand well back so the stalk, its glow and the garden around it all fit in the frame.
  const standX = baseX + 15;
  const standZ = baseZ + 13;
  game.player.teleport(standX + 0.5, footing(world, standX, standZ) + 0.05, standZ + 0.5);
  aimAt(game.player, [standX + 0.5, footing(world, standX, standZ) + 1.6, standZ + 0.5], [bloom.x, bloom.y - 1.2, bloom.z]);
  game.player.pitch = Math.max(game.player.pitch, 0.06);
  game.state.sap = 19;
  game.state.time = 132;
  game.state.target = null;
  game.say('Bloom 3 of 5 awakened · +10 sap');
  return { camera: game.camera() };
}

function fallScene({ game, world }) {
  game.startRun();

  // The walker missed the bridge: the island hangs overhead, stars below, the run over.
  const bloom = world.blooms[2];
  lightBlooms(game, 2);
  bloomSparks(game.particles, bloom, 8);
  game.state.mode = MODE_LOST;
  game.state.time = 97;
  game.state.lastReason = 'fall';
  game.player.teleport(104, 0, 104);
  aimAt(game.player, [104, 1.4, 104], [66, 28, 60]);
  game.player.pitch = Math.max(game.player.pitch, 0.34);
  // Crystal cut loose on the rim above, tumbling into the dark as the run ends: remove it from
  // the world and hand the crumbs to the renderer's falling list, where the run left them.
  for (let i = 0; i < 5; i += 1) {
    const top = world.topAt(84 + i, 70);
    if (top <= 0) continue;
    world.set(84 + i, top, 70, 0);
    game.growth.falling.push({
      x: 84 + i + 0.5,
      y: top + 0.5 - i * 0.35,
      z: 70.5,
      kind: CRYSTAL,
      vy: -2 - i * 0.7,
      life: 0.15 + i * 0.05,
      spin: 1.5 - i * 0.4,
    });
  }
  game.state.sap = 6;
  return {
    camera: game.camera(),
    overlay: {
      kind: 'lost',
      title: 'You fell into the deep',
      body: `The island kept its blooms. The walker did not.<div class="scoreline">blooms <b>2/5</b> · time <b>01:37</b></div>`,
      foot: 'Press R to try again',
    },
  };
}

const SCENES = {
  title: titleScene,
  grow: growScene,
  bloom: bloomScene,
  fall: fallScene,
};

/** Stage the named scene; an unknown name falls back to the title. */
export function stageShot(name, context) {
  const scene = SCENES[name] ?? SCENES.title;
  return scene(context);
}
