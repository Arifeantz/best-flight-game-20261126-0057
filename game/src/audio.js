// All sound is synthesised with WebAudio — an engine hum, wind, a ring chime, a
// crash and a landing fanfare — so the game ships no audio files at all. The
// context is created on the first key or pointer gesture; screenshot runs never
// touch it, so headless renders stay silent and deterministic.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let windSource = null;
  let windGain = null;
  let windFilter = null;
  let started = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      ctx = new AudioContext();
    } catch {
      return false;
    }
    return true;
  }

  function startEngine() {
    if (started || !ensure()) return;
    started = true;
    try {
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 62;
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();

      const length = ctx.sampleRate;
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      windSource = ctx.createBufferSource();
      windSource.buffer = buffer;
      windSource.loop = true;
      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 500;
      windFilter.Q.value = 0.6;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSource.connect(windFilter).connect(windGain).connect(ctx.destination);
      windSource.start();
    } catch {
      // Sound is garnish: a failed context never stops the game.
    }
  }

  function tone(freq, when, duration, type, volume) {
    if (!ensure()) return;
    try {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, when);
      gain.gain.linearRampToValueAtTime(volume, when + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start(when);
      osc.stop(when + duration + 0.05);
    } catch {
      // Ignore.
    }
  }

  return {
    unlock() {
      startEngine();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    setEngine(throttle, speed, flying) {
      if (!started || !engineOsc) return;
      try {
        const now = ctx.currentTime;
        const target = flying ? 0.05 + throttle * 0.06 : 0.0;
        engineGain.gain.setTargetAtTime(target, now, 0.1);
        engineOsc.frequency.setTargetAtTime(58 + throttle * 55 + speed * 0.12, now, 0.1);
        engineFilter.frequency.setTargetAtTime(320 + throttle * 700, now, 0.1);
        windGain.gain.setTargetAtTime(flying ? Math.min(0.09, speed * 0.0011) : 0, now, 0.15);
        windFilter.frequency.setTargetAtTime(320 + speed * 9, now, 0.15);
      } catch {
        // Ignore.
      }
    },
    ring() {
      if (!ensure()) return;
      const now = ctx.currentTime;
      tone(880, now, 0.5, 'sine', 0.16);
      tone(1318.5, now + 0.07, 0.5, 'sine', 0.12);
      tone(1760, now + 0.14, 0.6, 'sine', 0.09);
    },
    crash() {
      if (!ensure()) return;
      try {
        const now = ctx.currentTime;
        const length = Math.floor(ctx.sampleRate * 0.5);
        const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 900;
        const gain = ctx.createGain();
        gain.gain.value = 0.5;
        source.connect(filter).connect(gain).connect(ctx.destination);
        source.start(now);
        tone(70, now, 0.5, 'sine', 0.4);
        tone(48, now + 0.08, 0.6, 'sine', 0.3);
      } catch {
        // Ignore.
      }
    },
    land() {
      if (!ensure()) return;
      const now = ctx.currentTime;
      tone(523.25, now, 0.35, 'triangle', 0.14);
      tone(659.25, now + 0.12, 0.35, 'triangle', 0.14);
      tone(783.99, now + 0.24, 0.5, 'triangle', 0.14);
      tone(1046.5, now + 0.38, 0.8, 'triangle', 0.12);
    },
    click() {
      if (!ensure()) return;
      tone(660, ctx.currentTime, 0.08, 'square', 0.05);
    },
    stopEngine() {
      if (engineGain && ctx) {
        try {
          engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
          windGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
        } catch {
          // Ignore.
        }
      }
    },
  };
}
