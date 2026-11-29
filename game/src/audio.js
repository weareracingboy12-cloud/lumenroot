// The garden's voice, synthesised on the spot: no audio files, no samples, just oscillators and a
// noise buffer. Every action has a sound so the player can hear the world answer.

export function createAudio() {
  let ctx = null;
  let master = null;
  let noise = null;

  function ensure() {
    if (ctx) return ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
    master = ctx.createGain();
    // Fade the bus in: the first sound after unlock otherwise starts on a click.
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.exponentialRampToValueAtTime(0.42, ctx.currentTime + 0.08);
    master.connect(ctx.destination);
    const frames = Math.floor(ctx.sampleRate * 0.5);
    noise = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < frames; i += 1) data[i] = Math.random() * 2 - 1;
    return ctx;
  }

  function ready(action) {
    const audio = ensure();
    if (!audio) return null;
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    const start = audio.currentTime;
    action(audio, start);
    return audio;
  }

  function tone(freq, duration, type, volume, slideTo = null, delay = 0) {
    ready((audio, now) => {
      const at = now + delay;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, at);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), at + duration);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(volume, at + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
      osc.connect(gain).connect(master);
      osc.start(at);
      osc.stop(at + duration + 0.05);
    });
  }

  function crunch(duration, volume, frequency, type = 'lowpass', slideTo = null) {
    ready((audio, now) => {
      const src = audio.createBufferSource();
      src.buffer = noise;
      const filter = audio.createBiquadFilter();
      filter.type = type;
      filter.frequency.setValueAtTime(frequency, now);
      if (slideTo) filter.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
      filter.Q.value = 1.2;
      const gain = audio.createGain();
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      src.connect(filter).connect(gain).connect(master);
      src.start(now);
      src.stop(now + duration + 0.02);
    });
  }

  return {
    unlock() {
      ready(() => {});
    },
    dig() {
      crunch(0.07, 0.18, 900, 'bandpass', 600);
    },
    breakLoam() {
      crunch(0.18, 0.35, 1400, 'lowpass', 260);
    },
    breakStone() {
      crunch(0.22, 0.4, 2400, 'lowpass', 420);
      tone(120, 0.12, 'square', 0.06, 70);
    },
    breakCrystal() {
      crunch(0.16, 0.22, 5200, 'bandpass', 1800);
      tone(1180, 0.28, 'triangle', 0.16, 1560);
      tone(1760, 0.22, 'sine', 0.09, 2100, 0.03);
    },
    breakLumen() {
      tone(760, 0.3, 'sine', 0.12, 1180);
      crunch(0.12, 0.15, 3000, 'bandpass', 1200);
    },
    plant() {
      tone(240, 0.16, 'sine', 0.2, 130);
      tone(360, 0.08, 'triangle', 0.06, 300, 0.02);
    },
    grow() {
      tone(420 + Math.random() * 220, 0.1, 'triangle', 0.09, 660);
    },
    bloom() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => tone(freq, 1.5 - i * 0.15, 'sine', 0.12, freq * 1.002, i * 0.09));
      tone(261.6, 1.9, 'sine', 0.1, 260);
    },
    smash() {
      crunch(0.24, 0.28, 1800, 'lowpass', 300);
      tone(90, 0.2, 'sine', 0.1, 50);
    },
    step() {
      crunch(0.05, 0.07, 420 + Math.random() * 160, 'lowpass', 200);
    },
    fall() {
      tone(520, 1.5, 'sine', 0.16, 55);
      crunch(1.2, 0.12, 900, 'lowpass', 120);
    },
    win() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
        tone(freq, 1.6, 'triangle', 0.11, freq, i * 0.14);
        tone(freq / 2, 1.2, 'sine', 0.07, freq / 2, i * 0.14);
      });
    },
    warn() {
      tone(180, 0.18, 'square', 0.07, 140);
    },
    ui() {
      tone(620, 0.07, 'triangle', 0.08, 780);
    },
  };
}
