import { useRouter } from "@tanstack/react-router";
import { resolveRadioOwner } from "@/lib/radio-access";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { stationFor, type Episode } from "@/lib/radio";
import { sampleEpisodes } from "@/lib/samples";
import { useServerFn } from "@tanstack/react-start";
import { enqueueWorkerEpisode } from "@/lib/worker.functions";

type Progress = Record<string, number>;
type RadioState = {
  episodes: Episode[];
  user: User | null;
  current: Episode | null;
  playing: boolean;
  position: number;
  duration: number;
  queue: Episode[];
  speed: number;
  volume: number;
  progress: Progress;
  saved: string[];
  theme: string;
  ready: boolean;
  play: (e: Episode) => void;
  toggle: () => void;
  seek: (n: number) => void;
  next: () => void;
  previous: () => void;
  setSpeed: (n: number) => void;
  setVolume: (n: number) => void;
  setQueue: (e: Episode[]) => void;
  save: (id: string) => void;
  setTheme: (s: string) => void;
  signOut: () => Promise<void>;
  refresh: () => void;
  waitingForAudio: string | null;
  cancelWaiting: () => void;
  remakeAudio: (e: Episode) => void;
};
const RadioContext = createContext<RadioState | null>(null);
export function useRadio() {
  const state = useContext(RadioContext);
  if (!state) throw new Error("Radio provider missing");
  return state;
}
export function RadioProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [current, setCurrent] = useState<Episode | null>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [queue, setQueueState] = useState<Episode[]>([]);
  const [speed, setSpeedState] = useState(1);
  const [volume, setVolumeState] = useState(0.8);
  const [progress, setProgress] = useState<Progress>({});
  const [saved, setSaved] = useState<string[]>([]);
  const [theme, setThemeState] = useState("dark");
  const [waitingForAudio, setWaitingForAudio] = useState<string | null>(null);
  const enqueue = useServerFn(enqueueWorkerEpisode);
  const workerMutation = useMutation({ mutationFn: enqueue, retry: false,
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["radio-account"] }); },
    onError: () => { setWaitingForAudio(null); toast.error("Your episode could not be queued for your home PC."); },
  });
  const audio = useRef<HTMLAudioElement | null>(null);
  const lastSaved = useRef(0);
  const stateRef = useRef({ current, position, queue, user });
  stateRef.current = { current, position, queue, user };
  useEffect(() => {
    let active = true;
    resolveRadioOwner().then((owner) => {
      if (active) {
        setUser(owner);
        setReady(true);
      }
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (["SIGNED_IN", "SIGNED_OUT", "USER_UPDATED"].includes(event)) {
        setUser(null);
        if (event !== "SIGNED_OUT") void resolveRadioOwner().then(owner => { setUser(owner); void router.invalidate(); });
        else void router.invalidate();
        if (event === "SIGNED_OUT") {
          queryClient.clear();
          setProgress({});
          setSaved([]);
          setCurrent(null);
          setWaitingForAudio(null);
          setQueueState([]);
          audio.current?.pause();
        } else queryClient.invalidateQueries();
      }
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [queryClient, router]);
  const data = useQuery({
    queryKey: ["radio-account", user?.id],
    enabled: !!user,
    refetchInterval: (query) => waitingForAudio || query.state.data?.episodes.some(e => e.audioStatus === "waiting" || e.audioStatus === "making") ? 5000 : false,
    queryFn: async () => {
      const preload = await supabase.rpc("worker_preload");
      if (preload.error) throw preload.error;
      const [profile, episodes, history, savedRows, state, jobs] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", user!.id).single(),
        supabase.from("episodes").select("*").order("created_at", { ascending: false }).limit(100),
        supabase.from("playback_progress").select("*"),
        supabase.from("saved_episodes").select("episode_id"),
        supabase.from("listening_states").select("*").eq("user_id", user!.id).maybeSingle(),
        supabase.from("audio_jobs").select("episode_id,priority,queued_at,state,created_at").order("created_at", { ascending: false }).limit(200),
      ]);
      for (const result of [profile, episodes, history, savedRows, state, jobs])
        if (result.error) throw result.error;
      const paths = (episodes.data ?? []).flatMap(e => e.audio_path ? [e.audio_path] : []);
      const signed = paths.length ? await supabase.storage.from("radio-audio").createSignedUrls(paths, 3600) : null;
      if (signed?.error) throw signed.error;
      const mapped: Episode[] = await Promise.all(
        (episodes.data ?? []).map(async (e) => {
          let url: null | string = e.audio_url;
          if (e.audio_path) {
            url = signed?.data?.find(s => s.path === e.audio_path)?.signedUrl ?? null;
          }
          return {
            id: e.id,
            stationId: e.station_id,
            title: e.title,
            description: e.description,
            duration: e.duration_seconds,
            audio: url,
            transcript: e.transcript,
            sample: e.is_sample,
            audioStatus: e.audio_status === "waiting" || e.audio_status === "making" || e.audio_status === "failed" ? e.audio_status : "ready",
            scriptFinal: e.script_final,
            ...(e.audio_error ? { audioError: e.audio_error } : {}),
            ...(() => {
              const j = jobs.data?.find(j => j.episode_id === e.id);
              return j ? { jobPriority: j.priority === "now" ? "now" as const : "preload" as const, jobQueuedAt: j.queued_at } : {};
            })(),
            ...(e.publisher ? { publisher: e.publisher } : {}),
            ...(e.artwork_url ? { artwork: e.artwork_url } : {}),
            ...(e.source_url ? { sourceUrl: e.source_url } : {}),
            privacy:
              e.privacy === "general"
                ? "general"
                : e.privacy === "confidential"
                  ? "confidential"
                  : "personal",
          };
        }),
      );
      return {
        profile: profile.data,
        episodes: mapped,
        progress: history.data ?? [],
        saved: savedRows.data ?? [],
        state: state.data,
      };
    },
  });
  const episodes = [...sampleEpisodes, ...(data.data?.episodes ?? [])];
  useEffect(() => {
    if (!data.data) return;
    const all = [...sampleEpisodes, ...data.data.episodes];
    setQueueState(q => q.map(e => all.find(x => x.id === e.id) ?? e));
    if (waitingForAudio) {
      const finished = all.find(e => e.id === waitingForAudio);
      if (finished?.audioStatus === "failed") {
        setWaitingForAudio(null);
        toast.error("Your home PC could not make this audio. See the episode for the last error.");
      } else if (finished?.audio && finished.audioStatus === "ready") {
        setWaitingForAudio(null);
        play(finished);
      }
    }
  }, [data.data]);
  useEffect(() => {
    const d = data.data;
    if (!d) return;
    setProgress(
      Object.fromEntries(d.progress.map((p) => [p.episode_id, Number(p.position_seconds)])),
    );
    setSaved(d.saved.map((s) => s.episode_id));
    if (d.profile) {
      setSpeedState(Number(d.profile.playback_speed));
      setThemeState(d.profile.theme);
    }
    if (d.state && !current) {
      const all = [...sampleEpisodes, ...d.episodes];
      setQueueState(d.state.queue_ids.flatMap((id) => all.filter((e) => e.id === id)));
      const restored = all.find((e) => e.id === d.state?.episode_id);
      if (restored) {
        setCurrent(restored);
        setPosition(
          Number(d.progress.find((p) => p.episode_id === restored.id)?.position_seconds ?? 0),
        );
      }
    }
  }, [data.data]);
  useEffect(() => {
    document.documentElement.dataset["theme"] = theme;
  }, [theme]);
  async function persist() {
    const s = stateRef.current;
    if (!s.user) return;
    const [p, q] = await Promise.all([
      s.current ? supabase
        .from("playback_progress")
        .upsert({
          user_id: s.user.id,
          episode_id: s.current.id,
          position_seconds: s.position,
          completed: s.current.duration > 0 && s.position >= s.current.duration * 0.95,
          updated_at: new Date().toISOString(),
        }) : Promise.resolve({ error: null }),
      supabase
        .from("listening_states")
        .upsert({
          user_id: s.user.id,
          episode_id: s.current?.id ?? null,
          queue_ids: s.queue.map((e) => e.id),
          updated_at: new Date().toISOString(),
        }),
    ]);
    if (p.error || q.error) toast.error("Listening progress could not be saved.");
  }
  useEffect(() => {
    if (!audio.current) return;
    audio.current.playbackRate = speed;
  }, [speed]);
  useEffect(() => {
    if (audio.current) audio.current.volume = volume;
  }, [volume]);
  useEffect(() => {
    if (!audio.current || !current) return;
    if (!current.audio) { audio.current.pause(); audio.current.removeAttribute("src"); return; }
    audio.current.src = current.audio;
    audio.current.load();
    if ("mediaSession" in navigator) {
      const station = stationFor(current.stationId);
      navigator.mediaSession.metadata = new MediaMetadata({
        title: current.title,
        artist: current.publisher ?? station.name,
        album: "MickeyRadio",
        artwork: [{ src: current.artwork ?? station.art, sizes: "512x512", type: "image/webp" }],
      });
      navigator.mediaSession.setActionHandler("play", () => void audio.current?.play());
      navigator.mediaSession.setActionHandler("pause", () => audio.current?.pause());
      navigator.mediaSession.setActionHandler("seekbackward", () =>
        seek((audio.current?.currentTime ?? 0) - 15),
      );
      navigator.mediaSession.setActionHandler("seekforward", () =>
        seek((audio.current?.currentTime ?? 0) + 30),
      );
      navigator.mediaSession.setActionHandler("nexttrack", () => {
        const s = stateRef.current;
        const i = s.queue.findIndex((e) => e.id === s.current?.id);
        const target = s.queue[i + 1];
        if (target) play(target);
      });
      navigator.mediaSession.setActionHandler("previoustrack", () => {
        const s = stateRef.current;
        const i = s.queue.findIndex((e) => e.id === s.current?.id);
        const target = s.queue[i - 1];
        if (target) play(target);
        else seek(0);
      });
    }
    if (playing)
      audio.current.play().catch(() => {
        setPlaying(false);
        toast.error("Audio could not start. Try Play again.");
      });
  }, [current?.id, current?.audio]);
  function play(e: Episode) {
    if (!e.audio) {
      if (!user || !e.scriptFinal || !e.transcript || e.sample || e.publisher) {
        toast.info("Sign in and finalize this episode's script before making audio.");
        return;
      }
      void persist();
      audio.current?.pause();
      setCurrent(e);
      setPosition(0);
      setDuration(0);
      setWaitingForAudio(e.id);
      workerMutation.mutate({ data: { episodeId: e.id, priority: "now", remake: false } });
      return;
    }
    setWaitingForAudio(null);
    void persist();
    if (current?.id === e.id && current.audio) {
      audio.current
        ?.play()
        .then(() => setPlaying(true))
        .catch(() => toast.error("Audio could not start."));
      return;
    }
    setPosition(progress[e.id] ?? 0);
    setCurrent(e);
    setDuration(e.duration);
    lastSaved.current = 0;
    setPlaying(true);
  }
  function toggle() {
    if (!current) {
      const first = episodes.find((e) => e.audio);
      if (first) play(first);
      return;
    }
    if (!current.audio) { play(current); return; }
    if (playing) {
      audio.current?.pause();
      void persist();
    } else audio.current?.play().catch(() => toast.error("Audio could not start."));
  }
  function seek(n: number) {
    const value = Math.min(duration || current?.duration || 0, Math.max(0, n));
    if (audio.current) audio.current.currentTime = value;
    setPosition(value);
  }
  function next() {
    const idx = queue.findIndex((e) => e.id === current?.id);
    const target = queue[idx + 1];
    if (target) play(target);
    else {
      audio.current?.pause();
      setPlaying(false);
    }
  }
  function previous() {
    const idx = queue.findIndex((e) => e.id === current?.id);
    const target = queue[idx - 1];
    if (target) play(target);
    else seek(0);
  }
  const savedMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!user) throw new Error("Sign in to keep saved episodes across devices.");
      const exists = saved.includes(id);
      const result = exists
        ? await supabase.from("saved_episodes").delete().eq("user_id", user.id).eq("episode_id", id)
        : await supabase.from("saved_episodes").insert({ user_id: user.id, episode_id: id });
      if (result.error) throw result.error;
      return { id, exists };
    },
    onSuccess: ({ id, exists }) => {
      setSaved((v) => (exists ? v.filter((s) => s !== id) : [...v, id]));
      toast.success(exists ? "Removed from your library" : "Saved to your library");
    },
    onError: (e) => toast.error(e.message),
  });
  async function updatePreference(values: { theme?: string; playback_speed?: number }) {
    if (!user) return;
    const { error } = await supabase.from("profiles").update(values).eq("id", user.id);
    if (error) toast.error("Your preference could not be saved.");
  }
  const value: RadioState = {
    episodes,
    user,
    current,
    playing,
    position,
    duration,
    queue,
    speed,
    volume,
    progress,
    saved,
    theme,
    ready,
    play,
    toggle,
    seek,
    next,
    previous,
    setSpeed: (n) => {
      setSpeedState(n);
      void updatePreference({ playback_speed: n });
    },
    setVolume: setVolumeState,
    setQueue: (e) => {
      setQueueState(e);
      stateRef.current.queue = e;
      void persist();
    },
    save: (id) => savedMutation.mutate(id),
    setTheme: (s) => {
      setThemeState(s);
      void updatePreference({ theme: s });
    },
    signOut: async () => {
      await queryClient.cancelQueries();
      queryClient.clear();
      await supabase.auth.signOut();
      await router.navigate({ to: "/auth", replace: true });
    },
    refresh: () => void queryClient.invalidateQueries({ queryKey: ["radio-account"] }),
    waitingForAudio,
    cancelWaiting: () => setWaitingForAudio(null),
    remakeAudio: e => workerMutation.mutate({ data: { episodeId: e.id, priority: "preload", remake: true } }),
  };
  return (
    <RadioContext.Provider value={value}>
      {children}
      <audio
        ref={audio}
        preload="metadata"
        onLoadedMetadata={() => {
          if (audio.current) {
            setDuration(audio.current.duration);
            audio.current.currentTime = position;
            audio.current.playbackRate = speed;
            audio.current.volume = volume;
          }
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => {
          setPlaying(false);
          void persist();
        }}
        onTimeUpdate={() => {
          const n = audio.current?.currentTime ?? 0;
          setPosition(n);
          stateRef.current.position = n;
          if (current) setProgress((v) => ({ ...v, [current.id]: n }));
          if (n - lastSaved.current >= 15 || n < lastSaved.current) {
            lastSaved.current = n;
            void persist();
          }
        }}
        onEnded={() => {
          void persist();
          next();
        }}
        onError={() => {
          if (current?.audio) {
            setPlaying(false);
            toast.error("This audio is unavailable. Try again or refresh your library.");
          }
        }}
      />
    </RadioContext.Provider>
  );
}
