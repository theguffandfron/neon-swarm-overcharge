// Sound, synthesised at run time with the Web Audio API: no audio file is loaded, nothing goes
// over the network, and the whole soundtrack is a handful of oscillators. Each event has one
// voice: a shot is a short square blip, a kill a falling saw, a chain a rising arpeggio, a hit on
// the ship a low thud, and a wave banner a two-note call. Muting is one boolean.
export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;

  /** The context is made on the first user gesture, as browsers require. */
  function ensure() {
    if (ctx !== null) return ctx;
    const Ctor = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.22;
    master.connect(ctx.destination);
    return ctx;
  }

  /** One shaped oscillator note: frequency ramp, gain envelope, optional detuned second voice. */
  function tone({ from, to, type = 'square', attack = 0.004, decay = 0.12, gain = 0.5, detune = 0 }) {
    if (muted) return;
    const ac = ensure();
    if (ac === null) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const env = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, now);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), now + decay);
    if (detune !== 0) osc.detune.value = detune;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, now + decay);
    osc.connect(env);
    env.connect(master);
    osc.start(now);
    osc.stop(now + decay + 0.02);
  }

  /** Filtered noise, for the impact of a hit and the sizzle of a bolt. */
  function noise({ decay = 0.2, gain = 0.3, cutoff = 1200 }) {
    if (muted) return;
    const ac = ensure();
    if (ac === null) return;
    const now = ac.currentTime;
    const frames = Math.floor(ac.sampleRate * decay);
    const buffer = ac.createBuffer(1, frames, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = cutoff;
    filter.Q.value = 0.8;
    const env = ac.createGain();
    env.gain.value = gain;
    src.connect(filter);
    filter.connect(env);
    env.connect(master);
    src.start(now);
  }

  return {
    /** Resume after a gesture; a no-op when there is no audio support. */
    unlock() {
      const ac = ensure();
      if (ac !== null && ac.state === 'suspended') ac.resume();
    },
    get muted() {
      return muted;
    },
    setMuted(value) {
      muted = value;
      if (master !== null) master.gain.value = muted ? 0 : 0.22;
    },
    toggleMute() {
      this.setMuted(!muted);
      return muted;
    },
    shot() {
      tone({ from: 880, to: 520, type: 'square', decay: 0.05, gain: 0.12 });
    },
    kill() {
      tone({ from: 300, to: 90, type: 'sawtooth', decay: 0.1, gain: 0.16 });
    },
    chargeFull() {
      tone({ from: 420, to: 900, type: 'triangle', decay: 0.18, gain: 0.22 });
      tone({ from: 630, to: 1350, type: 'sine', decay: 0.2, gain: 0.14, detune: 8 });
    },
    /** A chain bolt: a rising arpeggio whose length follows how many enemies it linked. */
    chain(links) {
      const steps = [523, 659, 784, 988, 1175];
      for (let i = 0; i < Math.min(links, steps.length); i++) {
        setTimeout(() => tone({ from: steps[i], to: steps[i] * 1.01, type: 'sawtooth', decay: 0.09, gain: 0.2 }), i * 45);
      }
      noise({ decay: 0.22, gain: 0.2, cutoff: 2600 });
    },
    hit() {
      tone({ from: 160, to: 48, type: 'square', decay: 0.3, gain: 0.3 });
      noise({ decay: 0.24, gain: 0.22, cutoff: 420 });
    },
    wave() {
      tone({ from: 392, to: 392, type: 'triangle', decay: 0.16, gain: 0.2 });
      setTimeout(() => tone({ from: 587, to: 587, type: 'triangle', decay: 0.24, gain: 0.2 }), 130);
    },
    over() {
      tone({ from: 330, to: 60, type: 'sawtooth', decay: 0.9, gain: 0.26 });
      setTimeout(() => tone({ from: 220, to: 40, type: 'square', decay: 0.9, gain: 0.2 }), 140);
    },
  };
}
