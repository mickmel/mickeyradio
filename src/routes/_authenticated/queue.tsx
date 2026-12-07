import { createFileRoute, Link } from "@tanstack/react-router";
import { ListMusic, Play, Trash2, ArrowUp, ArrowDown } from "lucide-react";
import { useRadio } from "@/components/radio-context";
import { radioHead, stationFor, timeLabel } from "@/lib/radio";
import { EpisodeAudioStatus } from "@/components/episode-audio-status";
export const Route = createFileRoute("/_authenticated/queue")({
  head: () => radioHead("Your queue"),
  component: Queue,
});
function Queue() {
  const r = useRadio();
  return (
    <main className="page-content">
      <div className="page-heading">
        <div className="eyebrow">GOOD LISTENS, LINED UP</div>
        <h1>Your queue</h1>
        <p>
          {r.queue.length} episodes ·{" "}
          {timeLabel(r.queue.reduce((n, e) => n + e.duration / r.speed, 0))} at {r.speed}× speed
        </p>
      </div>
      {r.queue.length ? (
        <>
          <div className="queue-toolbar">
            <button className="button-primary" onClick={() => r.queue[0] && r.play(r.queue[0])}>
              <Play size={16} fill="currentColor" />
              Play queue
            </button>
            <button className="button-secondary" onClick={() => r.setQueue([])}>
              Clear queue
            </button>
          </div>
          <div className="queue-list">
            {r.queue.map((e, i) => (
              <article
                className={r.current?.id === e.id ? "queue-row is-current" : "queue-row"}
                key={e.id}
              >
                <span className="queue-number">{i + 1}</span>
                <img src={stationFor(e.stationId).art} width={64} height={64} alt="" />
                <div>
                  <span className={`eyebrow tone-${stationFor(e.stationId).accent}`}>
                    {stationFor(e.stationId).name}
                  </span>
                  <h3>{e.title}</h3>
                  <EpisodeAudioStatus episode={e} />
                  <p>
                    {e.sample ? "Sample edition" : "Original audio"} · {timeLabel(e.duration)}
                  </p>
                </div>
                <div className="queue-row-actions">
                  <button
                    aria-label={`Move ${e.title} up`}
                    disabled={i === 0}
                    onClick={() => {
                      const q = [...r.queue];
                      [q[i - 1], q[i]] = [q[i]!, q[i - 1]!];
                      r.setQueue(q);
                    }}
                  >
                    <ArrowUp size={16} />
                  </button>
                  <button
                    aria-label={`Move ${e.title} down`}
                    disabled={i === r.queue.length - 1}
                    onClick={() => {
                      const q = [...r.queue];
                      [q[i + 1], q[i]] = [q[i]!, q[i + 1]!];
                      r.setQueue(q);
                    }}
                  >
                    <ArrowDown size={16} />
                  </button>
                  <button aria-label={`Play ${e.title}`} onClick={() => r.play(e)}>
                    <Play size={18} />
                  </button>
                  <button
                    aria-label={`Remove ${e.title}`}
                    onClick={() => r.setQueue(r.queue.filter((x) => x.id !== e.id))}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </>
      ) : (
        <div className="empty-state">
          <ListMusic size={36} />
          <h2>A little space for your next good listen</h2>
          <p>Build a drive from Home or add episodes from your library.</p>
          <Link to="/" className="button-primary">
            Build My Drive
          </Link>
        </div>
      )}
    </main>
  );
}
