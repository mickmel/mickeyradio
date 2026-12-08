export type BrowserSpotifyPlayer = {
  connect: () => Promise<boolean>;
  disconnect: () => void;
  pause: () => Promise<void>;
  activateElement: () => Promise<void>;
  addListener: (name: string, fn: (data: { device_id?: string; message?: string }) => void) => void;
};
type Device = { id: string | null; is_restricted: boolean };

/** SDK readiness and Connect registration are different; both must precede playback. */
export class MusicBrowserPlayer {
  private player: BrowserSpotifyPlayer | null = null;
  private device = "";
  private pending: Promise<string> | null = null;
  private epoch = 0;
  private lost = false;
  /** Called when Spotify re-registers the browser after a temporary drop, e.g. returning to the tab. */
  onRecovered: ((id: string) => void) | null = null;
  constructor(private create: () => Promise<BrowserSpotifyPlayer>, private devices: () => Promise<Device[]>, private status: (message: string, id: string) => void, private wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))) {}

  disconnect() {
    this.epoch++;
    this.player?.disconnect(); this.player = null; this.device = "";
    this.status("Browser player disconnected", "");
  }
  pause() { return this.player?.pause(); }
  activate() { return this.player?.activateElement(); }
  start() {
    if (this.pending) return this.pending;
    const work = this.startReady(); this.pending = work;
    void work.finally(() => { if (this.pending === work) this.pending = null; }).catch(() => {});
    return work;
  }
  private async registered(id: string) {
    for (let attempt = 0; attempt < 6; attempt++) {
      if ((await this.devices()).some(d => d.id === id && !d.is_restricted)) return true;
      if (attempt < 5) await this.wait(750);
    }
    return false;
  }
  private async startReady() {
    if (this.player && !this.device) this.disconnect();
    if (this.player && this.device) {
      await this.player.activateElement();
      const id = this.device;
      if (await this.registered(id) && this.device === id) return id;
      this.disconnect();
    }
    const epoch = ++this.epoch;
    this.status("Starting browser player…", "");
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const player = await this.create();
      if (this.epoch !== epoch) { player.disconnect(); throw new Error("Browser player startup was cancelled."); }
      this.player = player;
      const ready = new Promise<string>((resolve, reject) => {
        timer = setTimeout(() => reject(new Error("Spotify browser player did not become ready. Try Play again.")), 15000);
        player.addListener("ready", ({ device_id }) => {
          if (this.player !== player || this.epoch !== epoch || !device_id) return;
          this.device = device_id;
          this.status("Browser player ready", device_id);
          if (this.lost) { this.lost = false; this.onRecovered?.(device_id); }
          resolve(device_id);
        });
        player.addListener("not_ready", () => {
          if (this.player !== player || this.epoch !== epoch) return;
          // Spotify briefly reports not_ready when the tab is backgrounded; keep the player so it
          // reconnects itself and fires ready again instead of stopping the music.
          this.device = "";
          this.lost = true;
          this.status("Reconnecting browser player…", "");
          reject(new Error("Spotify browser player disconnected. Press Play to reconnect."));
        });
        for (const name of ["initialization_error", "authentication_error", "account_error", "playback_error"]) {
          player.addListener(name, ({ message }) => {
            if (this.player !== player) return;
            this.device = "";
            const error = new Error(message || "Spotify browser playback is unavailable. Try Play again.");
            this.status(error.message, ""); reject(error);
          });
        }
      });
      void ready.catch(() => {});
      await player.activateElement();
      if (!(await player.connect())) throw new Error("Spotify could not connect the browser player.");
      const id = await ready;
      this.status("Registering browser with Spotify…", "");
      if (!(await this.registered(id)) || this.device !== id || this.epoch !== epoch)
        throw new Error("Spotify has not registered this browser yet. Press Play again to reconnect.");
      this.status("Browser player ready", id);
      return id;
    } catch (error) {
      if (this.epoch === epoch) { this.disconnect(); this.status(error instanceof Error ? error.message : "Browser playback unavailable.", ""); }
      throw error;
    } finally { if (timer) clearTimeout(timer); }
  }
}