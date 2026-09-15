import { useState, useCallback, useRef } from 'react';

const SECURITY_STEPS = [
  'Verifying Identity...',
  'Encrypting Transaction...',
  'Checking Device Security...',
  'Validating Account...',
  'Final Security Confirmation...',
];

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

function playBeep(freq = 1000, duration = 0.12, volume = 0.25) {
  const ctx = getCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + duration);
}

export interface SecurityState {
  active: boolean;
  step: number;
  done: boolean;
}

export function useSecurityVerification() {
  const [state, setState] = useState<SecurityState>({ active: false, step: 0, done: false });
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  };

  const verify = useCallback((): Promise<void> => {
    return new Promise((resolve) => {
      clearTimers();
      setState({ active: true, step: 0, done: false });

      for (let i = 0; i < 5; i++) {
        const beepTimer = setTimeout(() => {
          playBeep(880 + i * 110, 0.12, 0.25);
          setState({ active: true, step: i, done: false });
        }, i * 1000);
        timersRef.current.push(beepTimer);
      }

      const doneTimer = setTimeout(() => {
        setState({ active: false, step: 5, done: true });
        resolve();
      }, 5000);
      timersRef.current.push(doneTimer);
    });
  }, []);

  const reset = useCallback(() => {
    clearTimers();
    setState({ active: false, step: 0, done: false });
  }, []);

  return { state, verify, reset, steps: SECURITY_STEPS };
}
