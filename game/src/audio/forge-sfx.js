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

  let noiseBuf = null;
  function noise(duration, filterFreq, gainPeak = 0.08, delay = 0, type = 'highpass') {
    const audio = ensureContext();
    if (!audio) return;
    if (!noiseBuf) {
      noiseBuf = audio.createBuffer(1, audio.sampleRate * 0.5, audio.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const now = audio.currentTime + delay;
    const src = audio.createBufferSource();
    const filt = audio.createBiquadFilter();
    const gain = audio.createGain();
    src.buffer = noiseBuf;
    filt.type = type;
    filt.frequency.value = filterFreq;
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filt).connect(gain).connect(audio.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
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
    playAnvilClang(tier = 1, wordLen = 1) {
      const f = 620 + wordLen * 38 + (tier - 1) * 160;
      tone(f, 0.08, 'square', 0.022);
      tone(f * 2.76, 0.06, 'sine', tier === 3 ? 0.04 : 0.018);
      noise(0.03, 3000, 0.03);
    },
    playPierceShatter() {
      noise(0.18, 2400, 0.09);
      [988, 1319, 1760].forEach((f, i) => tone(f, 0.07, 'square', 0.025, 0.03 + i * 0.045));
    },
    playRelicPing(slotIdx = 0) {
      tone(784 * Math.pow(1.1225, slotIdx), 0.05, 'square', 0.025);
    },
    playHazardWarning() {
      tone(98, 0.3, 'sawtooth', 0.05, 0, 70);
      tone(104, 0.3, 'sawtooth', 0.03, 0.02, 74);
    },
    playShopBuy() {
      tone(988, 0.07, 'square', 0.035);
      tone(1319, 0.14, 'square', 0.035, 0.07);
    },
    playBossDefeat() {
      noise(0.35, 900, 0.1, 0, 'lowpass');
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i === 3 ? 0.3 : 0.11, 'square', 0.04, 0.12 + i * 0.1));
    },
    playDefeat() {
      [392, 311.13, 233.08].forEach((f, i) => tone(f, i === 2 ? 0.4 : 0.16, 'sawtooth', 0.045, i * 0.16, f * 0.94));
    },
    playDraft() {
      tone(440, 0.11, 'triangle', 0.06, 0);
      tone(659.25, 0.16, 'triangle', 0.07, 0.08);
    },
  };
}
