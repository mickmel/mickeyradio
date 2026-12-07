import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery } from "@tanstack/react-query";
import { buildDailyMix } from "@/lib/daily-mix.functions";
import {
  ArrowRight,
  Play,
  Sparkles,
  Clock,
  ArrowUpRight,
  Headphones,
  Radio,
  Sun,
} from "lucide-react";
import drive from "@/assets/drive.asset.json";
import { useRadio } from "@/components/radio-context";
import { EpisodeCard } from "@/components/episode-card";
import { getMorningPrograms } from "@/lib/morning-programming.functions";
import { stations, radioHead, buildDrive, timeLabel } from "@/lib/radio";
import { toast } from "sonner";
export const Route = createFileRoute("/_authenticated/listen")({
  head: () => ({
    ...radioHead("Home"),
    meta: [
      ...radioHead("Home").meta,
      { property: "og:image", content: drive.url },
      { name: "twitter:image", content: drive.url },
    ],
  }),
  component: Index,
});
function Index() {
  const r = useRadio();
  const [minutes, setMinutes] = useState(20);
  const [mode, setMode] = useState("Daily Mix");
  const [mixIds, setMixIds] = useState<string[]>([]);
  const [mixMessage, setMixMessage] = useState("");
  const buildMix = useServerFn(buildDailyMix);
  const mix = useMutation({
    mutationFn: buildMix,
    retry: false,
    onSuccess: result => {
      setMixIds(result.episodeIds);
      setMixMessage(result.episodeIds.length
        ? `Your Daily Mix for ${result.day} is prepared. Relay Worker makes the audio; playback starts when it is ready.${result.warnings.length ? ` ${result.warnings.join(" ")}` : ""}`
        : `The Daily Mix could not be prepared. ${result.warnings.join(" ")}`);
      r.refresh();
    },
    onError: () => setMixMessage("Your daily mix could not be built. Your existing audio is unchanged; try again."),
  });
  useEffect(() => {
    if (!mixIds.length) return;
    const selected = mixIds.flatMap(id => r.episodes.filter(e => e.id === id && !e.sample));
    if (selected.length !== mixIds.length) return;
    const ids = new Set(selected.map(e => e.id));
    r.setQueue([...selected, ...r.queue.filter(e => !ids.has(e.id))]);
    if (selected[0]) r.play(selected[0]);
    setMixIds([]);
  }, [mixIds, r.episodes]);
  const readMorning = useServerFn(getMorningPrograms);
  const morning = useQuery({ queryKey: ["morning-programs", r.user?.id], enabled: !!r.user, queryFn: () => readMorning(), retry: false, staleTime: 60000 });
  function makeDrive() {
    // 20 minutes uses today's background-prepared drive when one is ready.
    const prepared = minutes === 20 ? (morning.data?.program?.drive_ids ?? []).flatMap(id => r.episodes.filter(e => e.id === id)) : [];
    if (prepared.length) {
      const ids = new Set(prepared.map(e => e.id));
      r.setQueue([...prepared, ...r.queue.filter(e => !ids.has(e.id))]);
      r.play(prepared[0]!);
      toast.success("Your 20-minute drive is ready", { description: `${prepared.length} episodes, prepared this morning.` });
      return;
    }
    const selected = buildDrive(r.episodes, minutes, r.speed, false, mode);
    r.setQueue(selected);
    if (selected[0]) {
      r.play(selected[0]);
      toast.success(`Your ${minutes}-minute drive is ready`, {
        description: `${selected.length} episodes · ${timeLabel(selected.reduce((n, e) => n + e.duration / r.speed, 0))} available. More programming will fill your drive as your library grows.`,
      });
    } else toast.info("No playable episodes fit this drive yet.");
  }
  return (
    <main className="page-content home-page">
      <div className="welcome-row">
        <div>
          <div className="eyebrow muted-eyebrow">
            <span className="live-dot" /> YOUR DAY, ON YOUR FREQUENCY
          </div>
          <h1>
            Good to have you here, Mickey<span className="greeting-dot">.</span>
          </h1>
          <p>A little clarity. A new idea. Something worth listening to.</p>
        </div>
        <div className="today-label">
          <Sun size={17} />
          <span>MAKE TODAY A GOOD LISTEN</span>
        </div>
      </div>
      <section className="drive-hero">
        <img
          src={drive.url}
          alt="A winding mountain road at sunrise"
          width={1792}
          height={1008}
          fetchPriority="high"
          className="drive-image"
        />
        <div className="drive-shade" />
        <div className="drive-content">
          <span className="hero-kicker">
            <Sparkles size={14} /> THE ROAD IS YOURS
          </span>
          <h2>
            Make the most
            <br />
            of your next drive.
          </h2>
          <p>
            A personal mix of what matters, what’s next,
            <br className="desktop-break" /> and what makes you curious.
          </p>
          <div className="duration-label">
            <Clock size={14} /> HOW MUCH TIME DO YOU HAVE?
          </div>
          <div className="duration-presets">
            {[10, 20, 30, 45, 60, 90].map((n) => (
              <button
                key={n}
                onClick={() => setMinutes(n)}
                aria-pressed={minutes === n}
                className={minutes === n ? "selected" : ""}
              >
                {n}
                <span> min</span>
              </button>
            ))}
          </div>
          <div className="drive-actions">
            <button className="button-primary" onClick={makeDrive}>
              <Sparkles size={16} />
              Build My Drive
              <ArrowRight size={17} />
            </button>
            <select
              aria-label="Listening mode"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
            >
              <option>Daily Mix</option>
              <option>Learning Drive</option>
              <option>Morning Drive</option>
              <option>Deep Dive</option>
            </select>
          </div>
        </div>
        <div className="hero-caption">A BETTER JOURNEY STARTS WITH A GOOD LISTEN</div>
      </section>
      <section className="daily-mix">
        <div className="mix-icon">
          <AudioWave />
        </div>
        <div className="daily-mix-copy">
          <div className="mix-title">
            <h3>Your Daily Mix</h3>
            <span>MADE FOR YOU</span>
          </div>
          <p>Your calendar and meeting guests come first in one briefing, followed by Marietta weather and one short news headline.</p>
          <p role="status">{mix.isPending ? "Retrieving real sources and sending scripts to Relay Worker…" : mixMessage}</p>
        </div>
        <button
          disabled={mix.isPending || mixIds.length > 0}
          onClick={() => mix.mutate(undefined)}
        >
          <Play size={15} fill="currentColor" />
          {mix.isPending ? "Building My Daily Mix…" : "Build My Daily Mix"}
          <ArrowRight size={15} />
        </button>
      </section>
      <section className="home-section">
        <div className="section-heading">
          <div>
            <h2>
              Ready for today{" "}
              <span className="section-count">{r.episodes.filter((e) => e.audio).length}</span>
            </h2>
            <p>A fresh start, a sharper mind, and a little wonder.</p>
          </div>
          <Link to="/library">
            View all
            <ArrowRight size={15} />
          </Link>
        </div>
        {!r.episodes.some(e => e.audio) && <p>No real audio is ready yet. Build your daily mix to send fresh scripts to Relay Worker.</p>}
        <div className="episode-grid">
          {r.episodes
            .filter((e) => e.audio)
            .slice(0, 3)
            .map((e) => (
              <EpisodeCard key={e.id} episode={e} />
            ))}
        </div>
      </section>
      {Object.keys(r.progress).length > 0 && (
        <section className="home-section">
          <div className="section-heading">
            <div>
              <h2>Pick up where you left off</h2>
              <p>Good ideas are worth coming back to.</p>
            </div>
            <Link to="/library">
              Your library
              <ArrowRight size={15} />
            </Link>
          </div>
          <div className="continue-grid">
            {r.episodes
              .filter(
                (e) => (r.progress[e.id] ?? 0) > 0 && (r.progress[e.id] ?? 0) < e.duration * 0.95,
              )
              .map((e) => (
                <div className="continue-card" key={e.id}>
                  <EpisodeCard episode={e} compact />
                  <div className="continue-progress">
                    <span
                      style={{
                        width: `${Math.min(100, ((r.progress[e.id] ?? 0) / e.duration) * 100)}%`,
                      }}
                    />
                  </div>
                  <small>{timeLabel(Math.max(0, e.duration - (r.progress[e.id] ?? 0)))} left</small>
                </div>
              ))}
          </div>
        </section>
      )}
      <section className="home-section">
        <div className="section-heading">
          <div>
            <h2>Six stations. One curious you.</h2>
            <p>A whole network, tuned to your life.</p>
          </div>
          <Link to="/stations">
            Explore stations
            <ArrowRight size={15} />
          </Link>
        </div>
        <div className="station-grid">
          {stations.map((s, i) => {
            const available = r.episodes.filter((e) => e.stationId === s.id);
            return (
              <Link
                to="/stations/$stationId"
                params={{ stationId: s.id }}
                key={s.id}
                className="station-card"
              >
                <div className="station-cover">
                  <img src={s.art} alt="" width={512} height={512} loading="lazy" />
                  <span className="station-number">0{i + 1}</span>
                  <div className="station-art-type">
                    <span>MICKEYRADIO ORIGINAL</span>
                    <strong>{s.name}</strong>
                    <span className={`tone-${s.accent}`}>ON YOUR FREQUENCY</span>
                  </div>
                  <ArrowUpRight className="station-arrow" size={21} />
                </div>
                <h3>{s.name}</h3>
                <p>{s.description}</p>
                <div className="station-meta">
                  <span className={`station-meta-dot tone-${s.accent}`} />
                  {available.length
                    ? `${available.length} episode${available.length === 1 ? "" : "s"} · ${timeLabel(available.reduce((n, e) => n + e.duration, 0))}`
                    : "Ready for your sources"}
                </div>
              </Link>
            );
          })}
        </div>
      </section>
      <section className="closing-strip">
        <span className="closing-icon">
          <Headphones size={27} />
        </span>
        <div>
          <h3>Less scrolling. More discovering.</h3>
          <p>Your next favorite idea might be one good listen away.</p>
        </div>
        <Link to="/stations">
          Find your frequency
          <ArrowUpRight size={16} />
        </Link>
      </section>
    </main>
  );
}
function AudioWave() {
  return (
    <div className="audio-wave">
      {[12, 22, 32, 20, 38, 26, 16].map((h, i) => (
        <i key={i} style={{ height: h }} />
      ))}
    </div>
  );
}
