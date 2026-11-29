// Keyboard and mouse, in one place: held keys, one-frame presses, mouse-look while the pointer is
// locked, and the dig/plant buttons. The rest of the game asks it questions, never the DOM.

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const state = {
    lookX: 0,
    lookY: 0,
    dig: false,
    place: false,
    wheel: 0,
    locked: false,
    lockHandlers: [],
  };

  const captureKeys = new Set([
    'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyQ', 'KeyR', 'Space', 'ShiftLeft', 'ShiftRight',
    'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Enter', 'Escape', 'KeyP',
  ]);

  window.addEventListener('keydown', (event) => {
    if (captureKeys.has(event.code)) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('mousedown', (event) => {
    if (!state.locked) return;
    if (event.button === 0) state.dig = true;
    if (event.button === 2) state.place = true;
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) state.dig = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  // While the pointer is locked the right button is the seed key, so no browser menu anywhere.
  document.addEventListener('contextmenu', (event) => {
    if (state.locked) event.preventDefault();
  });
  canvas.addEventListener('wheel', (event) => {
    if (!state.locked) return;
    event.preventDefault();
    state.wheel += Math.sign(event.deltaY);
  }, { passive: false });

  document.addEventListener('mousemove', (event) => {
    if (!state.locked) return;
    state.lookX += event.movementX;
    state.lookY += event.movementY;
  });

  document.addEventListener('pointerlockchange', () => {
    state.locked = document.pointerLockElement === canvas;
    if (!state.locked) {
      state.dig = false;
      state.place = false;
    }
    for (const handler of state.lockHandlers) handler(state.locked);
  });

  return {
    state,
    held(code) {
      return held.has(code);
    },
    takePressed(code) {
      const had = pressed.has(code);
      pressed.delete(code);
      return had;
    },
    takeAnyPressed() {
      const list = [...pressed];
      pressed.clear();
      return list;
    },
    status() {
      return state.locked;
    },
    takeLook() {
      const out = { x: state.lookX, y: state.lookY };
      state.lookX = 0;
      state.lookY = 0;
      return out;
    },
    takePlace() {
      const had = state.place;
      state.place = false;
      return had;
    },
    takeWheel() {
      const out = state.wheel;
      state.wheel = 0;
      return out;
    },
    move() {
      const forward = (held.has('KeyW') ? 1 : 0) - (held.has('KeyS') ? 1 : 0);
      const strafe = (held.has('KeyD') ? 1 : 0) - (held.has('KeyA') ? 1 : 0);
      return {
        forward,
        strafe,
        jump: held.has('Space'),
        sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
      };
    },
    requestLock(target) {
      const element = target ?? canvas;
      const request = element.requestPointerLock?.();
      if (request?.catch) request.catch(() => {});
    },
    onLockChange(handler) {
      state.lockHandlers.push(handler);
    },
    endFrame() {
      pressed.clear();
    },
    release() {
      state.dig = false;
      state.place = false;
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    },
  };
}
