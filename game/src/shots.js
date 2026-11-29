// The screenshot scenes behind ?shot=title|grow|bloom|win. Each one starts the same clean world
// from the seed, builds a real piece of garden with the game's own blocks and wakes real blooms,
// then leaves the camera where the shot wants it. No image is ever drawn by hand.

import { CRYSTAL, LANTERN, LOAM, LUMEN } from './blocks.js';
import { MODE_TITLE } from './game.js';
import { mote, petal } from './particles.js';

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

/** The main island's eastmost ground column at a z, or a safe fallback. */
function eastRim(world, z) {
  for (let x = 100; x >= 80; x -= 1) {
    if (world.topAt(x, z) >= 0) return x;
  }
  return 92;
}

/** The far isle's westmost ground column at a z, or a safe fallback. */
function farShore(world, z, fromX) {
  for (let x = fromX + 1; x < world.size.x; x += 1) {
    if (world.topAt(x, z) >= 0) return x;
  }
  return fromX + 10;
}

/** Light exactly the blooms whose ids are listed, as a run's HUD would show them. */
function lightBlooms(game, ids) {
  const wanted = new Set(ids);
  game.world.blooms.forEach((bloom, i) => {
    bloom.awake = wanted.has(i);
  });
  game.state.blooms = wanted.size;
}

/** Aim the walker from an eye point at a target. */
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

/** The game's own bridge: crystal grown from the east rim until it reaches the far shore. */
function growBridge(world, z, fraction = 1, lanterns = true) {
  const rimX = eastRim(world, z);
  const rimY = world.topAt(rimX, z);
  const shoreX = farShore(world, z, rimX);
  const span = Math.max(4, shoreX - rimX - 1);
  const length = Math.max(1, Math.round(span * fraction));
  growLine(world, rimX + 1, rimY, z, 1, 0, 0, length, CRYSTAL);
  // A grown lantern every few blocks makes the bridge a path home after dusk.
  if (lanterns) for (let i = 4; i < length; i += 5) world.set(rimX + 1 + i, rimY + 1, z, LANTERN);
  return { rimX, rimY, shoreX, span, length, tipX: rimX + 1 + length };
}

const TITLE_CAMERAS = [
  { eye: [78, 48, 94], target: [104, 36, 64] },
  { eye: [86, 44, 104], target: [110, 35, 62] },
  { eye: [70, 50, 88], target: [104, 37, 66] },
];

function titleScene({ game, world, variant }) {
  game.startRun();
  game.state.mode = MODE_TITLE;

  // A garden worth the cover: the east rim, a crystal bridge grown all the way to the far isle,
  // lights along it, two blooms awake on the main island and one glowing across the gap.
  const bridge = growBridge(world, 62, 1);
  growLine(world, bridge.rimX - 3, bridge.rimY + 1, 58, 0, 1, 0, 7, CRYSTAL);
  growLine(world, bridge.rimX - 6, bridge.rimY + 1, 68, 0, 1, 0, 4, LOAM);
  world.set(bridge.rimX - 3, bridge.rimY + 8, 58, LUMEN);
  world.set(bridge.rimX - 6, bridge.rimY + 5, 68, LUMEN);
  growLine(world, 86, footing(world, 86, 66), 66, 0, 1, 0, 5, LUMEN);
  lightBlooms(game, [0, 1, 3]);
  for (const bloom of world.blooms) bloomSparks(game.particles, bloom, bloom.awake ? 10 : 4);

  game.player.teleport(bridge.rimX + 0.5, bridge.rimY + 1.05, 62.5);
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

  // First person on the east rim: the crystal bridge is half grown across the deep, and the far
  // isle's two blooms hang just beyond its tip.
  const bridge = growBridge(world, 62, 0.55, false);
  const tip = [bridge.tipX, bridge.rimY, 62];
  for (let i = 0; i < 20; i += 1) {
    mote(
      game.particles.list,
      tip[0] + 0.5,
      tip[1] + 0.5 + i * 0.02,
      tip[2] + 0.5,
      [0.55, 0.98, 0.85],
      1.2,
      0.6,
    );
  }
  lightBlooms(game, [1, 3]);
  for (const bloom of world.blooms) bloomSparks(game.particles, bloom, bloom.awake ? 10 : 5);

  // Stand off the bridge line, so it reads as a thin grown span and not a ramp underfoot.
  const standX = bridge.rimX - 1.5;
  const standZ = 65.5;
  game.player.teleport(standX, footing(world, standX, standZ) + 0.05, standZ + 0.5);
  aimAt(
    game.player,
    [standX, footing(world, standX, standZ) + 1.6, standZ + 0.5],
    [world.blooms[3].x, world.blooms[3].y, world.blooms[3].z],
  );
  game.player.pitch = 0.01;
  game.state.target = null;
  game.state.mining = 0.18;
  game.state.mineTime = 0.7;
  game.state.sap = 31;
  game.state.time = 84;
  game.say('The far isle — grow the bridge across the deep');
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
  world.set(baseX + 2, base, baseZ - 2, LANTERN);

  lightBlooms(game, [0, 1, 2]);
  for (const b of world.blooms.slice(0, 3)) bloomSparks(game.particles, b, 18);

  // Stand well back so the stalk, its glow and the garden around it all fit in the frame.
  const standX = baseX + 15;
  const standZ = baseZ + 13;
  game.player.teleport(standX + 0.5, footing(world, standX, standZ) + 0.05, standZ + 0.5);
  aimAt(
    game.player,
    [standX + 0.5, footing(world, standX, standZ) + 1.6, standZ + 0.5],
    [bloom.x, bloom.y - 1.2, bloom.z],
  );
  game.player.pitch = Math.max(game.player.pitch, 0.06);
  game.state.sap = 19;
  game.state.time = 132;
  game.state.target = null;
  game.say('Bloom 3 of 5 awakened · +10 sap');
  return { camera: game.camera() };
}

function winScene({ game, world }) {
  game.startRun();

  // The finished garden: the bridge is grown, all five blooms are awake, and the air is shedding
  // petals over both islands. The run ends here, exactly as it does in play.
  const bridge = growBridge(world, 62, 1);
  growLine(world, bridge.rimX - 3, bridge.rimY + 1, 58, 0, 1, 0, 7, CRYSTAL);
  growLine(world, 86, footing(world, 86, 66), 66, 0, 1, 0, 5, LUMEN);
  game.wakeAllBlooms();
  game.step(1 / 60, { move: { forward: 0, strafe: 0, jump: false, sprint: false }, dig: false });
  for (const bloom of world.blooms) {
    bloomSparks(game.particles, bloom, 14);
    for (let i = 0; i < 26; i += 1) {
      const tint = [
        [1.0, 0.7, 0.82],
        [1.0, 0.88, 0.56],
        [0.6, 0.95, 0.86],
        [0.8, 0.72, 1.0],
      ][i % 4];
      petal(game.particles.list, bloom.x, bloom.y, bloom.z, tint);
    }
  }
  game.state.time = 216;
  game.state.best = 216;

  // A wide, high view from the south: both islands, the grown bridge and every bloom in frame.
  const eye = [98, 55, 116];
  const target = [90, 36, 62];
  const dx = target[0] - eye[0];
  const dy = target[1] - eye[1];
  const dz = target[2] - eye[2];
  return {
    camera: {
      eye,
      yaw: Math.atan2(-dx, -dz),
      pitch: Math.atan2(dy, Math.hypot(dx, dz)),
    },
    overlay: {
      kind: 'won',
      title: 'Garden Complete',
      body: `All five blooms are awake, the far isle is lit, and the air is full of petals.<div class="scoreline">time <b>03:36</b> · best <b>03:36</b></div>`,
      foot: 'Press R to grow another garden',
      extra: 'garden',
    },
  };
}

const SCENES = {
  title: titleScene,
  grow: growScene,
  bloom: bloomScene,
  win: winScene,
};

/** Stage the named scene; an unknown name falls back to the title. */
export function stageShot(name, context) {
  const scene = SCENES[name] ?? SCENES.title;
  return scene(context);
}
