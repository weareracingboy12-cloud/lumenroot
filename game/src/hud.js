// The screen furniture: crosshair with its mining ring, sap meter, bloom tally, timer, the three
// seed slots, transient messages, and the title, win and fall overlays. It reads state; it never
// changes the game.

import { BLOOM, SAP, SEEDS } from './config.js';

function el(id) {
  return document.getElementById(id);
}

export function createHud() {
  const nodes = {
    hud: el('hud'),
    overlay: el('overlay'),
    overlayKind: el('overlay-kind'),
    overlayTitle: el('overlay-title'),
    overlayBody: el('overlay-body'),
    overlayFoot: el('overlay-foot'),
    sapFill: el('sap-fill'),
    sapText: el('sap-text'),
    blooms: el('blooms'),
    timer: el('timer'),
    toast: el('toast'),
    ring: el('ring'),
    seedSlots: [...document.querySelectorAll('.seed-slot')],
    bloomPips: [...document.querySelectorAll('.bloom-pip')],
  };

  let lastToastId = -1;
  let toastAge = 99;
  // Messages change gameplay feedback (sap gained, a bloom waking), so announce them, not just paint them.
  nodes.toast.setAttribute('aria-live', 'polite');

  return {
    showOverlay(kind, title, body, foot, extra = '') {
      nodes.overlay.className = `overlay visible ${kind} ${extra}`.trim();
      nodes.overlayKind.textContent = kind === 'won' ? 'garden awake' : kind === 'lost' ? 'run ended' : 'a voxel garden';
      nodes.overlayTitle.textContent = title;
      nodes.overlayBody.innerHTML = body;
      nodes.overlayFoot.textContent = foot;
    },
    hideOverlay() {
      nodes.overlay.className = 'overlay';
    },
    setPlaying(playing) {
      nodes.hud.classList.toggle('dim', !playing);
    },
    update(state, dt) {
      const sapPercent = Math.max(0, Math.min(1, state.sap / SAP.max)) * 100;
      nodes.sapFill.style.width = `${sapPercent}%`;
      nodes.sapText.textContent = `${Math.floor(state.sap)} sap`;
      nodes.timer.textContent = formatTime(state.time);
      for (let i = 0; i < nodes.bloomPips.length; i += 1) {
        nodes.bloomPips[i].classList.toggle('awake', i < state.blooms);
      }
      nodes.blooms.dataset.count = `${state.blooms}/${BLOOM.count}`;
      nodes.seedSlots.forEach((slot, i) => {
        slot.classList.toggle('active', i === state.seedIndex);
      });
      const ringPercent = state.target ? Math.min(1, state.mining / state.mineTime) * 100 : 0;
      nodes.ring.style.background = `conic-gradient(#ffe9ad ${ringPercent}%, rgba(255, 240, 205, 0.16) 0)`;
      nodes.ring.style.opacity = state.target ? '1' : '0.35';

      if (state.messageId !== lastToastId && state.message) {
        lastToastId = state.messageId;
        toastAge = 0;
        nodes.toast.textContent = state.message;
        nodes.toast.classList.add('visible');
      }
      if (toastAge < 90) {
        toastAge += dt;
        if (toastAge > 3.6) nodes.toast.classList.remove('visible');
      }
    },
    seedLabel(index) {
      return SEEDS[index]?.name ?? '';
    },
  };
}

export function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}
