import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRadio } from "./radio-context";
import {
  getMusicPlayback,
  controlMusicPlayback,
  getMusicConnection,
  getMusicSDKToken,
  startMusicConnect,
  finishMusicConnect,
  refreshMusicRadio,
  submitMusicFeedback,
} from "@/lib/music.functions";
import { registerMusicStop } from "@/lib/music-playback-coordination";
import { z } from "zod";
import { commandInput, MUSIC_CALLBACK } from "@/lib/music";
import { toast } from "sonner";
import { Link } from "@tanstack/react-router";
import { Music2, Pause, Play, SkipForward, X, ThumbsUp, ThumbsDown, Loader2 } from "lucide-react";
type Command = z.infer<typeof commandInput>;
type SDKPlayer = {
  connect: () => Promise<boolean>;
  disconnect: () => void;
  pause: () => Promise<void>;
  activateElement: () => Promise<void>;
  addListener: (name: string, fn: (data: any) => void) => void;
};
declare global {
  interface Window {
    Spotify?: {
      Player: new (options: {
        name: string;
        getOAuthToken: (cb: (token: string) => void) => void;
        volume: number;
      }) => SDKPlayer;
    };
    onSpotifyWebPlaybackSDKReady?: () => void;
  }
}
function useMusicController() {
  const r = useRadio();
  const qc = useQueryClient();
  const [active, setActive] = useState(false);
  const [device, setDevice] = useState("");
  const [sdkStatus, setSdkStatus] = useState("Not started");
  const [mixId, setMixId] = useState<string | null>(null);
  const sdk = useRef<SDKPlayer | null>(null);
  const playPending = useRef<Promise<unknown> | null>(null);
  const control = useServerFn(controlMusicPlayback);
  const read = useServerFn(getMusicPlayback);
  const connectionRead = useServerFn(getMusicConnection);
  const token = useServerFn(getMusicSDKToken);
  const start = useServerFn(startMusicConnect);
  const finish = useServerFn(finishMusicConnect);
  const rebuild = useServerFn(refreshMusicRadio);
  const feedbackCall = useServerFn(submitMusicFeedback);
  const connection = useQuery({
    queryKey: ["music-connection", r.user?.id],
    queryFn: () => connectionRead(),
    enabled: !!r.user,
    staleTime: 30000,
    retry: false,
  });
  const playback = useQuery({
    queryKey: ["music-playback", r.user?.id],
    queryFn: () => read(),
    enabled: !!r.user && active && connection.data?.connected === true,
    // Check again right as the song ends so the next song's details appear immediately, and keep showing the last state meanwhile.
    refetchInterval: (q) => {
      if (!active) return false;
      const st = q.state.data?.state;
      const left = st?.is_playing && st.item ? st.item.duration_ms - (st.progress_ms ?? 0) : Infinity;
      return Math.max(1500, Math.min(10000, left + 800));
    },
    placeholderData: (prev) => prev,
    retry: false,
  });
  const art = playback.data?.state?.item?.album.images[0]?.url;
  useEffect(() => { if (art) { const img = new Image(); img.src = art; } }, [art]);
  const latest = useRef({
    active,
    connected: connection.data?.connected,
    playing: playback.data?.state?.is_playing,
  });
  latest.current = {
    active,
    connected: connection.data?.connected,
    playing: playback.data?.state?.is_playing,
  };
  const spokenRef = useRef(r);
  spokenRef.current = r;
  const mutation = useMutation({
    mutationFn: async (data: Command) => {
      const startsPlayback = data.command === "play" || data.command === "radio";
      if (startsPlayback) {
        spokenRef.current.pause();
        latest.current.active = true;
        setActive(true);
      }
      const request = (async () => {
        if (startsPlayback) await sdk.current?.activateElement();
        let destination: string | undefined = data.device_id || device || undefined;
        if (startsPlayback && !destination) {
          // Play where the button was pressed: this browser first, then an open Spotify device.
          try { destination = await startBrowser(); } catch { destination = undefined; }
          if (!destination) {
            const available = await read();
            destination = (available.devices.find((d) => d.is_active && !d.is_restricted) ?? available.devices.find((d) => !d.is_restricted))?.id ?? undefined;
          }
          if (!destination) throw new Error("Spotify couldn't start playing here. Open Spotify once on this device and try again.");
        }
        return control({
          data: { ...data, ...(destination ? { device_id: destination } : {}) },
        });
      })();
      if (startsPlayback) playPending.current = request;
      let result;
      try { result = await request; }
      finally { if (playPending.current === request) playPending.current = null; }
      if (startsPlayback) {
        setActive(true);
        if (data.mix_id) setMixId(data.mix_id);
        if ("mix_id" in result) setMixId(result.mix_id);
      }
      return result;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["music-playback"] });
      void qc.invalidateQueries({ queryKey: ["music"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Spotify action failed."),
    retry: false,
  });
  const liveRefresh = useMutation({
    mutationFn: () => rebuild(),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["music-playback"] }); void qc.invalidateQueries({ queryKey: ["music"] }); },
    onError: () => toast.error("The live lineup needs attention; your current song has not been restarted."),
    retry: false,
  });
  useEffect(() => {
    if (active && playback.data?.radio?.should_refresh && !liveRefresh.isPending) liveRefresh.mutate();
  }, [active, playback.data?.radio?.mix_id, playback.data?.radio?.should_refresh]);
  const feedback = useMutation({
    mutationFn: (data: { id: string; action: "up" | "unlike" | "down" }) => feedbackCall({ data }),
    onSuccess: (result) => {
      void qc.invalidateQueries({ queryKey: ["music"] });
      void qc.invalidateQueries({ queryKey: ["music-playback"] });
      if (["needs_attention", "skip_unconfirmed"].includes(result.radio_status)) toast.info("Preference saved; Spotify delivery needs attention.");
    },
    onError: (error) => toast.error(error.message), retry: false,
  });
  async function stop() {
    // A delayed play response must finish before pause confirmation, not after spoken audio resumes.
    await playPending.current?.catch(() => {});
    if (latest.current.active) {
      await sdk.current?.pause();
      if (connection.data?.connected || connection.data?.last_error === "reconnect_required")
        await control({ data: { command: "pause" } });
    }
    latest.current.active = false;
    setActive(false);
  }
  useEffect(
    () => registerMusicStop(() => (latest.current.active ? stop() : null)),
    [connection.data?.connected, control],
  );
  useEffect(() => {
    if (!r.user) {
      sdk.current?.disconnect();
      sdk.current = null;
      setActive(false);
      setDevice("");
    }
  }, [r.user?.id]);
  useEffect(() => () => sdk.current?.disconnect(), []);
  async function connect() {
    const popup = window.open("", "mickeyradio-spotify", "width=600,height=760");
    if (!popup) {
      toast.error("Allow popups to connect Spotify.");
      return;
    }
    let poll: ReturnType<typeof setInterval> | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let listener: ((e: MessageEvent) => void) | undefined;
    try {
      const result = await start({ data: { origin: window.location.origin } });
      const completed = new Promise<void>((resolve, reject) => {
        listener = (e) => {
          if (
            e.origin !== new URL(MUSIC_CALLBACK).origin ||
            e.source !== popup ||
            e.data?.type !== "mickeyradio-spotify-return" ||
            e.data?.state !== result.state
          )
            return;
          if (e.data.success) resolve();
          else reject(new Error("Spotify permission was not granted."));
        };
        window.addEventListener("message", listener);
        poll = setInterval(() => {
          if (popup.closed) reject(new Error("Spotify connection window was closed."));
        }, 500);
        timeout = setTimeout(
          () => reject(new Error("Spotify connection expired. Try again.")),
          600000,
        );
      });
      popup.location.href = result.authorization_url;
      await completed;
      await finish({ data: { state: result.state } });
      await qc.invalidateQueries({ queryKey: ["music"] });
      await qc.invalidateQueries({ queryKey: ["music-connection"] });
      toast.success("Connected to Spotify.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Spotify connection failed.");
    } finally {
      if (listener) window.removeEventListener("message", listener);
      if (poll) clearInterval(poll);
      if (timeout) clearTimeout(timeout);
      popup.close();
    }
  }
  async function startBrowser() {
    if (sdk.current) {
      await sdk.current.activateElement();
      return device || undefined;
    }
    setSdkStatus("Starting browser player…");
    let readyTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      if (!window.Spotify) {
        await new Promise<void>((resolve, reject) => {
          window.onSpotifyWebPlaybackSDKReady = resolve;
          const script = document.createElement("script");
          script.src = "https://sdk.scdn.co/spotify-player.js";
          script.async = true;
          script.onerror = () =>
            reject(
              new Error("Spotify browser playback is unavailable. Use Spotify Connect instead."),
            );
          document.head.appendChild(script);
        });
      }
      if (!window.Spotify) throw new Error("Browser playback is unsupported.");
      const player = new window.Spotify.Player({
        name: "MickeyRadio",
        getOAuthToken: (cb) => {
          void token()
            .then((t) => cb(t.access_token))
            .catch(() => setSdkStatus("Reconnect Spotify to renew access."));
        },
        volume: 0.8,
      });
      const ready = new Promise<string>((resolve, reject) => {
        readyTimer = setTimeout(() => reject(new Error("Spotify browser player did not become ready. Open Spotify on a device and try Play again.")), 15000);
        player.addListener("ready", ({ device_id }: { device_id: string }) => resolve(device_id));
      });
      void ready.catch(() => {});
      player.addListener("ready", ({ device_id }: { device_id: string }) => {
        setDevice(device_id);
        setSdkStatus("Browser player ready");
      });
      player.addListener("not_ready", () =>
        setSdkStatus("Browser player unavailable; use Spotify Connect."),
      );
      for (const event of [
        "initialization_error",
        "authentication_error",
        "account_error",
        "playback_error",
      ])
        player.addListener(event, () => {
          setSdkStatus(
            "Browser playback unavailable. Open Spotify on a device and refresh devices.",
          );
        });
      sdk.current = player;
      await player.activateElement();
      if (!(await player.connect()))
        throw new Error("Spotify could not start browser playback. Use Spotify Connect.");
      try { return await ready; } finally { if (readyTimer) clearTimeout(readyTimer); }
    } catch (e) {
      if (readyTimer) clearTimeout(readyTimer);
      setSdkStatus(e instanceof Error ? e.message : "Browser playback unavailable.");
      sdk.current?.disconnect();
      sdk.current = null;
      throw e;
    }
  }
  return {
    active,
    connection: connection.data,
    playback: playback.data,
    error: playback.error,
    loading: playback.isFetching,
    device,
    setDevice,
    mixId,
    sdkStatus,
    startBrowser,
    connect,
    stop,
    command: (data: Command) => mutation.mutateAsync(data),
    pending: mutation.isPending,
    feedbackPending: feedback.isPending,
    feedback: (id: string, action: "up" | "unlike" | "down") => feedback.mutateAsync({ id, action }),
    refresh: () => {
      setActive(true);
      void qc.invalidateQueries({ queryKey: ["music-playback"] });
    },
  };
}
type MusicController = ReturnType<typeof useMusicController>;
const MusicContext = createContext<MusicController | null>(null);
export function MusicProvider({ children }: { children: ReactNode }) {
  const controller = useMusicController();
  return <MusicContext.Provider value={controller}>{children}</MusicContext.Provider>;
}
export function useMusic() {
  const value = useContext(MusicContext);
  if (!value) throw new Error("Music provider is missing.");
  return value;
}
export function MusicMiniPlayer() {
  const m = useMusic();
  if (!m.active) return null;
  const item = m.playback?.state?.item;
  return (
    <div className="persistent-player music-mini" role="region" aria-label="Music mini player">
      <Music2 size={24} />
      <div className="min-w-0 grow">
        <Link to="/music/$section" params={{ section: "now-playing" }}>
          <strong>{item?.name ?? "Spotify music"}</strong>
          <span className="block text-muted-foreground">
            {item?.artists.map((a) => a.name).join(" · ") ??
              "Starting Spotify…"}
          </span>
        </Link>
      </div>
      {m.playback?.radio?.candidate_id && (
        <>
          <button aria-label="Like current music song" aria-pressed={!!m.playback.radio.liked} disabled={m.feedbackPending} onClick={() => { const was = !!m.playback!.radio.liked; void m.feedback(m.playback!.radio.candidate_id!, was ? "unlike" : "up").then(() => toast.success(was ? "Thumbs-up removed" : "Liked")).catch(() => {}); }}>{m.feedbackPending ? <Loader2 size={18} className="animate-spin" /> : <ThumbsUp size={18} fill={m.playback.radio.liked ? "currentColor" : "none"} />}</button>
          <button aria-label="Dislike current music song" disabled={m.feedbackPending} onClick={() => void m.feedback(m.playback!.radio.candidate_id!, "down").catch(() => {})}><ThumbsDown size={18} /></button>
        </>
      )}
      <button
        aria-label={m.playback?.state?.is_playing ? "Pause Spotify" : "Resume Spotify"}
        disabled={m.pending}
        onClick={() =>
          void m
            .command({ command: m.playback?.state?.is_playing ? "pause" : "play" })
            .catch(() => {})
        }
      >
        {m.playback?.state?.is_playing ? <Pause /> : <Play />}
      </button>
      <button
        aria-label="Next Spotify track"
        disabled={m.pending}
        onClick={() => void m.command({ command: "next" }).catch(() => {})}
      >
        <SkipForward />
      </button>
      <button
        aria-label="Return to spoken audio"
        onClick={() => void m.stop().catch((e) => toast.error(e.message))}
      >
        <X />
      </button>
    </div>
  );
}
