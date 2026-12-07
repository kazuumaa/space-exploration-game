// Stellar Drift — sound: tiny WebAudio synth. No audio files, no network:
// every beep is an oscillator shaped in code. Created on the first user
// gesture, so browsers allow it.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.16;
    master.connect(ctx.destination);
    return true;
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol || 0.5, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  const sounds = {
    click() { tone(700, 0.06, 'square', 0.25); },
    'scan-start'() { tone(520, 0.16, 'sine', 0.4, 880); },
    'scan-done'() { tone(660, 0.12, 'sine', 0.45); tone(990, 0.18, 'sine', 0.45, null, 0.1); },
    discover() { tone(523, 0.12, 'triangle', 0.4); tone(659, 0.12, 'triangle', 0.4, null, 0.1); tone(784, 0.2, 'triangle', 0.4, null, 0.2); },
    mine() { tone(240, 0.07, 'square', 0.3, 180); },
    dock() { tone(392, 0.14, 'sine', 0.4); tone(523, 0.2, 'sine', 0.4, null, 0.12); },
    refine() { tone(440, 0.1, 'triangle', 0.35, 660); },
    warn() { tone(196, 0.22, 'square', 0.35); tone(196, 0.22, 'square', 0.35, null, 0.28); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.45, null, i * 0.13)); },
    lose() { tone(392, 0.3, 'sawtooth', 0.3, 130); tone(262, 0.5, 'sawtooth', 0.3, 98, 0.3); },
  };

  return {
    ensure,
    play(name) {
      const fn = sounds[name];
      if (fn) fn();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
