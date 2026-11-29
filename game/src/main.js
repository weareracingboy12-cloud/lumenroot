// Boot and the one loop: build the world, draw it, read the keyboard, advance the game in fixed
// steps. ?seed=N fixes the garden; ?shot=title|grow|bloom|fall stages a scene for a screenshot and
// sets window.__shotReady when the frame is painted.

import { BEST_KEY, MAX_FRAME, STEP, VICTORY } from './config.js';
import { createAudio } from './audio.js';
import { createGame, MODE_LOST, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { createHud, formatTime } from './hud.js';
import { createInput } from './input.js';
import { createRenderer } from './renderer.js';
import { stageShot } from './shots.js';
import { createWorld } from './world.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const variant = params.get('cam') ?? '0';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('view');
const hud = createHud();
// A screenshot page is not a play session: staged scenes should not try to open the audio device.
const audio = shot ? {} : createAudio();
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const game = createGame(world, { audio, hud });

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function writeBest(seconds) {
  try {
    window.localStorage.setItem(BEST_KEY, String(Math.floor(seconds)));
  } catch {
    // Private windows refuse storage; the best is then just this visit's.
  }
}

game.state.best = readBest();
// A handle for the development playtest and the screenshot tool; the game itself never reads it.
window.__lumenroot = { game, world, renderer, seed };

const TITLE_BODY = `
  A garden of loam and dewcrystal, hanging over a starry deep.<br>
  You cannot place blocks here — you plant seeds, and they <b>grow</b>.<br>
  Wake all <b>five bloom lights</b> without falling off the island: two of them wait on the far
  isle, across a gap only a grown bridge can cross.
  <div class="keys">
    <span><i>WASD</i> walk · <i>Space</i> jump</span><span><i>Hold left</i> break · <i>Right</i> plant</span>
    <span><i>1 2 3 4</i> seeds</span><span><i>Wheel</i> cycles seeds</span>
  </div>`;

hud.showOverlay('title', 'Lumenroot', TITLE_BODY, 'Click or press Enter to plant your first seed');

function titleCamera() {
  const t = performance.now() / 1000;
  const angle = -1.05 + Math.sin(t * 0.05) * 0.2;
  const radius = 78;
  const eye = [60 + Math.cos(angle) * radius, 52 + Math.sin(t * 0.07) * 2.5, 60 + Math.sin(angle) * radius];
  const target = [86, 34, 60];
  const dx = target[0] - eye[0];
  const dy = target[1] - eye[1];
  const dz = target[2] - eye[2];
  const flat = Math.hypot(dx, dz);
  return { eye, yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, flat) };
}

/** The win camera: a slow, wide orbit of both islands, so the whole garden in bloom is in frame. */
function winCamera(seconds) {
  const angle = -1.15 + seconds * VICTORY.orbitSpeed;
  const eye = [
    90 + Math.cos(angle) * VICTORY.orbitRadius,
    VICTORY.orbitHeight + Math.sin(seconds * 0.3) * 1.8,
    62 + Math.sin(angle) * VICTORY.orbitRadius,
  ];
  const target = [88, 34, 62];
  const dx = target[0] - eye[0];
  const dy = target[1] - eye[1];
  const dz = target[2] - eye[2];
  return { eye, yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
}

let shotCamera = null;

function overlayFor(kind, state) {
  if (kind === MODE_WON) {
    const best = state.best > 0 ? formatTime(state.best) : formatTime(state.time);
    hud.showOverlay('won', 'Garden Complete', `
      All five blooms are awake, the far isle is lit, and the air is full of petals.
      <div class="scoreline">time <b>${formatTime(state.time)}</b> · best <b>${best}</b></div>`,
    'Press R to grow another garden', 'garden');
  } else {
    hud.showOverlay('lost', 'You fell into the deep', `
      The island kept its blooms. The walker did not.
      <div class="scoreline">blooms <b>${state.blooms}/5</b> · time <b>${formatTime(state.time)}</b></div>`,
    'Press R to try again');
  }
}

function runShot(name) {
  const staged = stageShot(name, { game, world, hud, seed, variant });
  shotCamera = staged?.camera ?? null;
  if (staged?.overlay) {
    hud.showOverlay(
      staged.overlay.kind,
      staged.overlay.title,
      staged.overlay.body,
      staged.overlay.foot,
      staged.overlay.extra ?? '',
    );
  }
  else if (staged?.title) hud.showOverlay('title', 'Lumenroot', TITLE_BODY, 'Click or press Enter to plant your first seed', 'cover');
  else hud.hideOverlay();
  hud.setPlaying(!staged?.overlay && !staged?.title);
  renderer.sync(world);
  let painted = 0;
  function paint() {
    const state = game.state;
    hud.update(state, 0.016);
    renderer.draw({
      world,
      camera: shotCamera ?? game.camera(),
      target: state.target,
      particles: state.particles,
      falling: game.growth.falling,
      time: performance.now() / 1000,
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runLoop() {
  const input = createInput(canvas);
  let accumulator = 0;
  let last = performance.now();
  let lastMode = game.state.mode;
  hud.setPlaying(false);

  // A hidden tab stops rAF; on return, drop the lost gap instead of replaying it as one huge step.
  document.addEventListener('visibilitychange', () => {
    last = performance.now();
    accumulator = 0;
  });

  canvas.addEventListener('click', () => {
    audio.unlock();
    if (game.state.mode === MODE_TITLE) beginRun();
    else if (game.state.mode === MODE_PLAY) input.requestLock(canvas);
  });

  function beginRun() {
    game.startRun();
    hud.hideOverlay();
    input.requestLock(canvas);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const delta = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const state = game.state;

    const look = input.takeLook();
    if (state.mode === MODE_PLAY && input.status()) game.player.turn(look.x, look.y);

    const wheel = input.takeWheel();
    if (wheel !== 0 && state.mode === MODE_PLAY) game.cycleSeed(wheel);
    if (state.mode === MODE_PLAY) {
      if (input.takePressed('Digit1')) game.selectSeed(0);
      if (input.takePressed('Digit2')) game.selectSeed(1);
      if (input.takePressed('Digit3')) game.selectSeed(2);
      if (input.takePressed('Digit4')) game.selectSeed(3);
      if (input.takePlace()) game.tryPlant();
    }

    const enter = input.takePressed('Enter');
    const escape = input.takePressed('Escape');
    const restart = input.takePressed('KeyR');
    if (state.mode === MODE_TITLE && enter) beginRun();
    if ((state.mode === MODE_WON || state.mode === MODE_LOST) && (restart || enter)) beginRun();
    if (escape && state.mode === MODE_PLAY) input.release();
    input.takeAnyPressed();

    if (state.mode === MODE_PLAY) {
      accumulator += delta;
      const move = input.move();
      while (accumulator >= STEP) {
        game.step(STEP, { move, dig: input.state.dig });
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }

    if (state.mode === MODE_WON && lastMode !== MODE_WON) {
      writeBest(state.time);
      overlayFor(MODE_WON, state);
      input.release();
    } else if (state.mode === MODE_LOST && lastMode !== MODE_LOST) {
      overlayFor(MODE_LOST, state);
      input.release();
    }
    if (state.mode !== lastMode) lastMode = state.mode;

    if (state.mode === MODE_WON) game.celebrate(delta);

    renderer.sync(world);
    hud.update(state, delta);
    const seconds = now / 1000;
    const camera =
      state.mode === MODE_TITLE ? titleCamera() : state.mode === MODE_WON ? winCamera(seconds) : game.camera();
    renderer.draw({
      world,
      camera,
      target: state.mode === MODE_PLAY ? state.target : null,
      particles: state.particles,
      falling: game.growth.falling,
      time: seconds,
    });
    input.endFrame();
  }

  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runLoop();
