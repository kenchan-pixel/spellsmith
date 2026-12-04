/**
 * Deterministic Web Audio API forge sound synthesizer (zero external audio assets).
 */

/** Create a lightweight Web Audio controller with mute toggle. */
export function createForgeAudio() {
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (muted) return null;
    if (!ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, duration, type = 'triangle', gainPeak = 0.08, delay = 0, freqEnd = null) {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.015);
  }

  return {
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    playSelect(index = 0) {
      tone(480 + index * 42, 0.065, 'triangle', 0.06);
    },
    playReturn() {
      tone(340, 0.055, 'triangle', 0.045, 0, 210);
    },
    playShuffle() {
      for (let i = 0; i < 4; i++) {
        tone(280 + i * 55, 0.035, 'square', 0.02, i * 0.032);
      }
    },
    playReforge() {
      tone(190, 0.14, 'sawtooth', 0.04, 0, 120);
      tone(520, 0.08, 'triangle', 0.05, 0.07);
      tone(660, 0.09, 'triangle', 0.05, 0.13);
    },
    playInvalid() {
      tone(150, 0.09, 'sawtooth', 0.05, 0, 95);
      tone(120, 0.09, 'sawtooth', 0.04, 0.07, 80);
    },
    playCast(pierced = false, lethal = false) {
      tone(220, 0.22, 'triangle', 0.12, 0, 65);
      tone(590, 0.19, 'sine', 0.06, 0.01);
      tone(1140, 0.16, 'sine', 0.04, 0.015);
      if (pierced) {
        tone(880, 0.15, 'triangle', 0.06, 0.04, 1320);
      }
      if (lethal) {
        tone(523.25, 0.16, 'triangle', 0.08, 0.09);
        tone(659.25, 0.16, 'triangle', 0.08, 0.16);
        tone(783.99, 0.24, 'triangle', 0.09, 0.23);
      }
    },
    playDraft() {
      tone(440, 0.11, 'triangle', 0.06, 0);
      tone(659.25, 0.16, 'triangle', 0.07, 0.08);
    },
  };
}
