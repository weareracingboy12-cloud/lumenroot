// Development tool: drives the real game in headless Chromium and checks the rules that make it a
// game — the walker lands, walks, mines, grows a stalk, wakes a bloom, falls, restarts and wins.
// Run with the dev server up: node tools/playtest.mjs
import { chromium } from 'playwright';

const base = `http://localhost:${process.argv[2] ?? '8080'}`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const problems = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') problems.push(`console: ${msg.text()}`);
});
page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};

await page.goto(`${base}/?seed=7`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__lumenroot !== undefined, { timeout: 30000 });
await page.evaluate(() => window.__lumenroot.game.startRun());
await page.waitForTimeout(900);

const start = await page.evaluate(() => {
  const { game, world } = window.__lumenroot;
  return {
    mode: game.state.mode,
    y: game.player.pos[1],
    onGround: game.player.onGround,
    spawnY: world.spawn.y,
    blocks: world.data.reduce((n, v) => n + (v ? 1 : 0), 0),
  };
});
check('startRun enters play', start.mode === 'play', start.mode);
check('walker stands on the ground', start.onGround && start.y > start.spawnY - 2, `y=${start.y.toFixed(2)} onGround=${start.onGround}`);

// Walking: hold W through the real keyboard path.
const before = await page.evaluate(() => window.__lumenroot.game.player.pos.slice());
await page.keyboard.down('KeyW');
await page.waitForTimeout(700);
await page.keyboard.up('KeyW');
await page.waitForTimeout(120);
const after = await page.evaluate(() => window.__lumenroot.game.player.pos.slice());
const moved = Math.hypot(after[0] - before[0], after[2] - before[2]);
check('W walks the walker', moved > 0.8, `moved ${moved.toFixed(2)} blocks`);

// Jumping clears a block.
await page.keyboard.down('Space');
await page.waitForTimeout(220);
const jump = await page.evaluate(() => window.__lumenroot.game.player.pos[1] - window.__lumenroot.game.player.onGround);
await page.keyboard.up('Space');
check('Space jumps', jump > 0.2, `rise ${jump.toFixed(2)}`);

// Mining: aim straight down and hold the dig button through the input state.
const dug = await page.evaluate(async () => {
  const { game } = window.__lumenroot;
  const p = game.player;
  p.pitch = -1.5;
  game.state.target = null;
  const before = game.world.data.reduce((n, v) => n + (v ? 1 : 0), 0);
  for (let i = 0; i < 200; i += 1) {
    game.step(1 / 60, { move: { forward: 0, strafe: 0, jump: false, sprint: false }, dig: true });
  }
  const after = game.world.data.reduce((n, v) => n + (v ? 1 : 0), 0);
  return { before, after, sap: game.state.sap, mode: game.state.mode };
});
check('digging breaks a block', dug.after < dug.before, `${dug.before} → ${dug.after} blocks, sap ${dug.sap.toFixed(1)}`);

// Planting: aim at the block under the walker and plant a crystal seed.
const planted = await page.evaluate(() => {
  const { game, world } = window.__lumenroot;
  const p = game.player;
  p.pitch = -1.2;
  game.state.seedIndex = 1;
  game.state.target = null;
  game.step(1 / 60, { move: { forward: 0, strafe: 0, jump: false, sprint: false }, dig: false });
  const target = game.state.target;
  const before = world.data.reduce((n, v) => n + (v === 4 ? 1 : 0), 0);
  const ok = game.tryPlant();
  for (let i = 0; i < 240; i += 1) game.step(1 / 60, { move: { forward: 0, strafe: 0, jump: false, sprint: false }, dig: false });
  const after = world.data.reduce((n, v) => n + (v === 4 ? 1 : 0), 0);
  return { ok, before, after, target: target && `${target.x},${target.y},${target.z}` };
});
check('a seed is planted', planted.ok, `target ${planted.target}`);
check('the stalk grows blocks', planted.after > planted.before, `crystal ${planted.before} → ${planted.after}`);

// The fourth seed: lanterns grow the garden's own light, block by block.
const lantern = await page.evaluate(() => {
  const { game, world } = window.__lumenroot;
  game.player.teleport(world.spawn.x, world.spawn.y, world.spawn.z);
  game.player.pitch = -1.2;
  game.state.seedIndex = 3;
  game.state.sap = 46;
  game.state.target = null;
  game.step(1 / 60, { move: { forward: 0, strafe: 0, jump: false, sprint: false }, dig: false });
  const before = world.data.reduce((n, v) => n + (v === 8 ? 1 : 0), 0);
  const ok = game.tryPlant();
  game.settle();
  const after = world.data.reduce((n, v) => n + (v === 8 ? 1 : 0), 0);
  return { ok, before, after };
});
check('a lantern seed grows glowing lanterns', lantern.ok && lantern.after > lantern.before, `lanterns ${lantern.before} → ${lantern.after}`);

// Waking a bloom: grow a crystal right beside one.
const bloom = await page.evaluate(() => {
  const { game, world } = window.__lumenroot;
  const b = world.blooms[0];
  const x = Math.floor(b.x);
  const z = Math.floor(b.z);
  const y = Math.floor(b.y) - 2;
  world.set(x, y, z, 0);
  const before = game.state.blooms;
  game.growth.plant(4, { x, y, z }, [0, 1, 0], 4, 0.05, 0);
  game.state.sap = 40;
  game.settle();
  return { before, after: game.state.blooms, y, bx: b.x, by: b.y };
});
check('growing into a bloom wakes it', bloom.after === bloom.before + 1, `${bloom.before} → ${bloom.after}`);

// Falling off the edge ends the run.
const fell = await page.evaluate(() => {
  const { game } = window.__lumenroot;
  game.player.teleport(60, -30, 60);
  game.step(1 / 60, { move: { forward: 0, strafe: 0, jump: false, sprint: false }, dig: false });
  return game.state.mode;
});
check('falling into the deep ends the run', fell === 'lost', fell);

// Restart puts the world back and starts the clock again.
const restarted = await page.evaluate(() => {
  const { game, world } = window.__lumenroot;
  const broken = world.data.reduce((n, v) => n + (v ? 1 : 0), 0);
  game.startRun();
  const fresh = world.data.reduce((n, v) => n + (v ? 1 : 0), 0);
  return { mode: game.state.mode, blooms: game.state.blooms, time: game.state.time, broken, fresh };
});
check('restart restores the garden', restarted.mode === 'play' && restarted.blooms === 0 && restarted.time === 0, JSON.stringify(restarted));

// The far isle: two blooms on it, an unjumpable gap, and a bridge that can really be grown across.
const far = await page.evaluate(() => {
  const { game, world } = window.__lumenroot;
  const farBlooms = world.blooms.filter((b) => b.isle === 'far').length;
  let rimX = -1;
  for (let x = 100; x >= 80; x -= 1) {
    if (world.topAt(x, 62) >= 0) { rimX = x; break; }
  }
  let shoreX = -1;
  for (let x = rimX + 1; x < world.size.x; x += 1) {
    if (world.topAt(x, 62) >= 0) { shoreX = x; break; }
  }
  let open = 0;
  for (let x = rimX + 1; x < shoreX; x += 1) if (world.topAt(x, 62) < 0) open += 1;
  // Grow a crystal from the rim's east face and let it settle, exactly as a player's seed would.
  const y = world.topAt(rimX, 62);
  game.state.sap = 46;
  game.growth.plant(4, { x: rimX + 1, y, z: 62 }, [1, 0, 0], 16, 0.02, 0);
  game.settle();
  const bridge = world.get(shoreX - 1, y, 62);
  return { farBlooms, gap: open, bridge, rimX, shoreX, y };
});
check('two blooms wait on the far isle', far.farBlooms === 2, `${far.farBlooms} far blooms`);
check('the gap is wider than a jump', far.gap >= 8, `${far.gap} open columns`);
check('a grown bridge reaches the far isle', far.bridge === 4, `block at ${far.shoreX - 1},${far.y},62 is ${far.bridge}`);

// Winning: wake all five blooms.
const won = await page.evaluate(() => {
  const { game } = window.__lumenroot;
  game.wakeAllBlooms();
  game.step(1 / 60, { move: { forward: 0, strafe: 0, jump: false, sprint: false }, dig: false });
  return { mode: game.state.mode, blooms: game.state.blooms, best: game.state.best };
});
check('five blooms win the run', won.mode === 'won', `${won.blooms} blooms, best ${won.best.toFixed(1)}`);

// The HUD reflects the state: the won run shows all five blooms and its overlay.
const hud = await page.evaluate(async () => {
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  return {
    sap: document.getElementById('sap-text').textContent,
    count: document.getElementById('blooms').dataset.count,
    overlay: document.getElementById('overlay').className,
  };
});
check('HUD shows sap and blooms', /sap/.test(hud.sap) && hud.count === '5/5' && /\bwon\b/.test(hud.overlay), JSON.stringify(hud));

await page.screenshot({ path: '/tmp/playtest-end.jpg' });
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} checks passed`);
if (problems.length) {
  console.log('\nBrowser problems:');
  for (const line of problems) console.log(` - ${line}`);
}
await browser.close();
process.exitCode = results.every((r) => r.ok) && problems.length === 0 ? 0 : 1;
