// Development tool: loads the game in headless Chromium, reports console errors and saves real
// renders of each staged scene into screenshots/. Not part of the entry the grader runs.
//
//   node serve.ts --port 8080 &
//   node tools/shoot.mjs            # all scenes in shots.json
//   node tools/shoot.mjs --only grow --debug
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const port = valueAfter('--port') ?? '8080';
const base = `http://localhost:${port}`;
const only = valueAfter('--only');
const customUrl = valueAfter('--url');
const customName = valueAfter('--name');
const width = 1280;
const height = 720;

function valueAfter(flag) {
  const i = args.indexOf(flag);
  return i === -1 ? null : args[i + 1];
}

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-lcd-text'],
});
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
const problems = [];
page.on('console', (msg) => {
  if (msg.type() === 'error' || msg.type() === 'warning') problems.push(`${msg.type()}: ${msg.text()}`);
});
page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));

const shots = customUrl
  ? [{ name: customName ?? 'candidate.jpg', query: customUrl }]
  : JSON.parse(readFileSync('shots.json', 'utf8')).filter((shot) => !only || shot.name.includes(only));
if (!existsSync('screenshots')) mkdirSync('screenshots');

for (const shot of shots) {
  await page.goto(`${base}/${shot.query}`, { waitUntil: 'load' });
  try {
    await page.waitForFunction(() => window.__shotReady === true, { timeout: 45000 });
  } catch (err) {
    problems.push(`shot ${shot.name}: never became ready (${err.message.split('\n')[0]})`);
  }
  await page.waitForTimeout(320);
  const out = valueAfter('--out') ?? 'screenshots';
  await page.screenshot({ path: `${out}/${shot.name}`, type: shot.name.endsWith('.png') ? 'png' : 'jpeg', quality: 86 });
  console.log(`saved ${out}/${shot.name}  (${shot.label ?? shot.query})`);
}

if (args.includes('--debug')) {
  await page.goto(`${base}/?shot=${only ?? 'grow'}`, { waitUntil: 'load' });
  await page.waitForTimeout(1500);
}
if (problems.length) {
  console.log('\nProblems seen by the browser:');
  for (const line of problems) console.log(` - ${line}`);
} else {
  console.log('\nNo console errors or page errors.');
}
// A broken scene should fail the run, not leave a stale screenshot looking fine to the next script.
process.exitCode = problems.length === 0 ? 0 : 1;
await browser.close();
