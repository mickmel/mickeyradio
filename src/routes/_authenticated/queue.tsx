import { createFileRoute, Link } from "@tanstack/react-router";
import { ListMusic, Play, Trash2, ArrowUp, ArrowDown, GripVertical, CheckCircle2 } from "lucide-react";
import { useRef, useState } from "react";
import { reorderQueue } from "@/lib/podcast-player";
import { useRadio } from "@/components/radio-context";
import { radioHead, stationFor, timeLabel } from "@/lib/radio";
import { EpisodeAudioStatus } from "@/components/episode-audio-status";
export const Route = createFileRoute("/_authenticated/queue")({
  head: () => radioHead("Your queue"),
  component: Queue,
});
function Queue() {
  const r = useRadio();
  const [dragging, setDragging] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const drag = useRef<{ source: string; target: string } | null>(null);
  function move(source: string, destination: string) {
    const q = reorderQueue(r.queue, source, destination);
    if (q !== r.queue) { r.setQueue(q); setAnnouncement(`Moved ${q.find(e => e.id === source)?.title} to position ${q.findIndex(e => e.id === source) + 1}.`); }
  }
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
          <p className="queue-drag-hint">Drag the grip to reorder, or use the up and down buttons. Your order is saved.</p>
          <p className="queue-drag-hint">Queued audio downloads automatically while this app is open. Played downloads expire after 7 days; clipped episodes are kept. Downloads stay on this browser and are cleared when you sign out.</p>
          <p className="sr-only" role="status">{announcement}</p>
          <div className="queue-list">
            {r.queue.map((e, i) => (
              <article
                className={r.current?.id === e.id ? "queue-row is-current" : "queue-row"}
                key={e.id}
                data-queue-id={e.id}
                data-dragging={dragging === e.id || undefined}
                data-drop-target={target === e.id || undefined}
              >
                <button className="queue-drag-handle" aria-label={`Drag to reorder ${e.title}`} onPointerDown={event => { if (event.button !== 0) return; drag.current = { source: e.id, target: e.id }; setDragging(e.id); event.currentTarget.setPointerCapture(event.pointerId); }} onPointerMove={event => { if (!drag.current) return; const row = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-queue-id]"); const id = row?.getAttribute("data-queue-id"); if (id) { drag.current.target = id; setTarget(id); } }} onPointerUp={event => { if (drag.current) move(drag.current.source, drag.current.target); drag.current = null; setDragging(null); setTarget(null); if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }} onPointerCancel={() => { drag.current = null; setDragging(null); setTarget(null); }}><GripVertical size={20} /></button>
                <span className="queue-number">{i + 1}</span>
                <img src={e.artwork ?? stationFor(e.stationId).art} width={64} height={64} alt="" loading="lazy" />
                <div>
                  <span className={`eyebrow tone-${stationFor(e.stationId).accent}`}>
                    {e.publisher ?? stationFor(e.stationId).name}
                  </span>
                  <h3>{e.title}</h3>
                  <EpisodeAudioStatus episode={e} />
                  {e.audio && <p aria-live="polite">{r.downloads[e.id] === "saved" ? "Downloaded on this device" : r.downloads[e.id] === "downloading" ? "Downloading audio…" : r.downloads[e.id] === "streaming" ? "Streaming only · download unavailable or storage full" : r.downloads[e.id] === "expired" ? "Played download removed · streaming available" : "Waiting to download"}</p>}
                  <p>
                    {e.publisher ? "Publisher audio" : e.sample ? "Sample edition" : "Original audio"} · {e.duration ? timeLabel(e.duration) : "Duration on playback"}
                  </p>
                  <p>
                    {(() => {
                      const value = e.publishedAt ?? (e.publisher ? undefined : e.createdAt);
                      const date = value ? new Date(value) : null;
                      return date && Number.isFinite(date.getTime())
                        ? <>{e.publishedAt ? "Released" : "Created"} <time dateTime={value}>{date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</time></>
                        : e.publisher ? "Release date unavailable" : "Date unavailable";
                    })()}
                  </p>
                </div>
                <div className="queue-row-actions">
                  <button
                    aria-label={`Move ${e.title} up`}
                    disabled={i === 0}
                    onClick={() => {
                      if (r.queue[i - 1]) move(e.id, r.queue[i - 1]!.id);
                    }}
                  >
                    <ArrowUp size={16} />
                  </button>
                  <button
                    aria-label={`Move ${e.title} down`}
                    disabled={i === r.queue.length - 1}
                    onClick={() => {
                      if (r.queue[i + 1]) move(e.id, r.queue[i + 1]!.id);
                    }}
                  >
                    <ArrowDown size={16} />
                  </button>
                  <button aria-label={`Play ${e.title}`} onClick={() => r.play(e)}>
                    <Play size={18} />
                  </button>
                  <button aria-label={`Mark ${e.title} as listened`} title="Mark as listened" onClick={() => r.markListened(e)}>
                    <CheckCircle2 size={17} />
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
      {r.recent.length > 0 && (
        <section className="settings-panel" aria-labelledby="recent-heading">
          <h2 id="recent-heading">Recently listened</h2>
          <div className="queue-list">
            {r.recent.map((e) => (
              <article className="queue-row" key={e.id}>
                <span />
                <span />
                <img src={e.artwork ?? stationFor(e.stationId).art} width={64} height={64} alt="" loading="lazy" />
                <div>
                  <span className={`eyebrow tone-${stationFor(e.stationId).accent}`}>{e.publisher ?? stationFor(e.stationId).name}</span>
                  <h3>{e.title}</h3>
                  <p>{e.duration ? timeLabel(e.duration) : "Duration on playback"}</p>
                </div>
                <div className="queue-row-actions">
                  <button aria-label={`Play ${e.title} again`} onClick={() => r.play(e)}><Play size={18} /></button>
                  <button aria-label={`Add ${e.title} back to queue`} onClick={() => r.addToQueue(e)}><ListMusic size={17} /></button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
