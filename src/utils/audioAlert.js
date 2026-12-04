let sharedAudioCtx = null;
let lastBeepAt = 0;

export function playCriticalBeep() {
  const nowMs = Date.now();
  if (nowMs - lastBeepAt < 3000) return;
  lastBeepAt = nowMs;

  if (typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;

  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }

    const start = sharedAudioCtx.currentTime;
    [880, 1174.66].forEach((freq, idx) => {
      const osc = sharedAudioCtx.createOscillator();
      const gain = sharedAudioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start + idx * 0.13);
      gain.gain.setValueAtTime(0.0001, start + idx * 0.13);
      gain.gain.exponentialRampToValueAtTime(0.08, start + idx * 0.13 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + idx * 0.13 + 0.11);
      osc.connect(gain);
      gain.connect(sharedAudioCtx.destination);
      osc.start(start + idx * 0.13);
      osc.stop(start + idx * 0.13 + 0.12);
    });
  } catch {
    // ignore Web Audio restrictions
  }
}
