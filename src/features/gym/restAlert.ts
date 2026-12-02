/**
 * Vibration and a short beep when a rest ends. iOS only lets audio play after
 * a tap, so `primeRestAlert` runs on "Log set" and unlocks the context early.
 */
let audio: AudioContext | null = null;

function context(): AudioContext | null {
  if (audio) return audio;
  const Ctor =
    globalThis.AudioContext ??
    (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    audio = new Ctor();
  } catch {
    return null;
  }
  return audio;
}

export function primeRestAlert(): void {
  const ctx = context();
  if (ctx?.state === 'suspended') void ctx.resume().catch(() => {});
}

export function playRestAlert(): void {
  if (typeof navigator !== 'undefined') navigator.vibrate?.([200, 100, 200]);
  const ctx = context();
  if (!ctx) return;
  // Two short tones, quiet enough for a gym floor but audible through earbuds.
  [0, 0.25].forEach((offset) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime + offset;
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.2);
  });
}
