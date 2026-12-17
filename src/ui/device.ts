let audio: AudioContext | null = null;

/** Call inside a user gesture (e.g. confirming a set) so Android lets us play sound later. */
export function primeAudio(): void {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    audio ??= new Ctx();
    if (audio.state === 'suspended') void audio.resume();
  } catch {
    /* no audio */
  }
}

function beep(at: number) {
  if (!audio) return;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.frequency.value = 880;
  gain.gain.value = 0.25;
  osc.connect(gain).connect(audio.destination);
  osc.start(audio.currentTime + at);
  osc.stop(audio.currentTime + at + 0.2);
}

/** End of rest: two beeps + vibration. */
export function restEndAlert(): void {
  try {
    beep(0);
    beep(0.35);
  } catch {
    /* ignore */
  }
  navigator.vibrate?.([300, 100, 300]);
}

/** Keeps the screen on while training. Returns a release function. */
export async function acquireWakeLock(): Promise<() => void> {
  const wl = (navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock;
  if (!wl) return () => {};
  let sentinel: { release(): Promise<void> } | null = null;
  const request = async () => {
    try {
      sentinel = await wl.request('screen');
    } catch {
      sentinel = null;
    }
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible') void request();
  };
  await request();
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    document.removeEventListener('visibilitychange', onVisible);
    void sentinel?.release();
  };
}
