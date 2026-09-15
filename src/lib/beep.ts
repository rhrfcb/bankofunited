let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(ctx: AudioContext, freq: number, start: number, duration: number, volume: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, ctx.currentTime + start);
  gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + start);
  osc.stop(ctx.currentTime + start + duration);
}

function playSequence(beeps: { freq: number; duration: number; gap: number }[], volume = 0.3) {
  const ctx = getCtx();
  if (!ctx) return;
  let offset = 0;
  for (const b of beeps) {
    playTone(ctx, b.freq, offset, b.duration, volume);
    offset += b.duration + b.gap;
  }
}

export function playLoginBeep() {
  playSequence([
    { freq: 880, duration: 0.15, gap: 0.05 },
    { freq: 1100, duration: 0.15, gap: 0.05 },
    { freq: 1320, duration: 0.2, gap: 0 },
  ]);
}

export function playLogoutBeep() {
  playSequence([
    { freq: 1320, duration: 0.15, gap: 0.05 },
    { freq: 880, duration: 0.15, gap: 0.05 },
    { freq: 660, duration: 0.2, gap: 0 },
  ]);
}
