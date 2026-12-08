// Registered only by mounted browser effects. No server or account state is stored here.
let stopMusic: (() => Promise<void> | null) | null = null;
export function registerMusicStop(stop: () => Promise<void> | null) {
  stopMusic = stop;
  return () => {
    if (stopMusic === stop) stopMusic = null;
  };
}
export function beforeSpokenPlayback() {
  return stopMusic?.() ?? null;
}
