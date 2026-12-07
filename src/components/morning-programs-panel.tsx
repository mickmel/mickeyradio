import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getMorningPrograms } from "@/lib/morning-programming.functions";
import { useRadio } from "./radio-context";
import { timeLabel } from "@/lib/radio";
export function MorningProgramsPanel() {
  const r = useRadio();
  const read = useServerFn(getMorningPrograms);
  const result = useQuery({ queryKey: ["morning-programs", r.user?.id], enabled: !!r.user, queryFn: () => read(), retry: false,
    refetchInterval: query => query.state.data?.program && (query.state.data.sources.length < 3 || query.state.data.sources.some(s => s.state === "working" || s.state === "pending") || query.state.data.audio.some(a => !a.ready && !a.failed)) ? 5000 : false });
  const program = result.data?.program;
  const dailyIds = [...new Set(program?.daily_ids ?? [])];
  const daily = dailyIds.flatMap(id => r.episodes.filter(e => e.id === id));
  const drive = (program?.drive_ids ?? []).flatMap(id => r.episodes.filter(e => e.id === id));
  const ready = result.data?.audio.filter(a => a.ready).length ?? 0;
  const failed = result.data?.sources.filter(s => s.state === "failed").length ?? 0;
  const preparing = !!program && ((result.data?.sources.length ?? 0) < 3 || result.data?.sources.some(s => s.state === "working" || s.state === "pending"));
  const play = (kind: "daily" | "drive") => { const episodes = kind === "daily" ? daily : drive; if (episodes[0]) { const ids = new Set(episodes.map(e => e.id)); r.setQueue([...episodes, ...r.queue.filter(e => !ids.has(e.id))]); r.play(episodes[0]); } };
  return <section className="source-draft-section" aria-label="Automatic morning programming">
    <h2>Your 4 a.m. preparations</h2>
    <p>Starts around 4 a.m. Eastern every day, with one follow-up at 4:15. Your home PC must be online to finish narration. Choosing Play puts that program ahead of your current queue without removing anything.</p>
    {result.isError && <p role="alert">Your morning preparation status could not be loaded.</p>}
    {!program && !result.isFetching && !result.isError && <p>No automatic preparation saved for today yet.</p>}
    {program && <>
      <p>Daily Mix: {ready} of {dailyIds.length} Daily Mix files have audio.{failed ? ` ${failed} sources could not be prepared.` : ""}</p>
      <p>20-minute drive: about {timeLabel(Math.round(program.drive_seconds * program.playback_speed / (r.speed || 1)))} at your current {r.speed}× speed. Starts with the Daily Mix, then Brain Gym, Curiosity Radio and your Chapter Walk lineup, then fills leftover time with recordings and queued podcasts.</p>
      <div className="worker-actions">
        <button className="button-primary" disabled={preparing || daily.length !== dailyIds.length || !daily.length || ready !== dailyIds.length} onClick={() => play("daily")}>Play prepared Daily Mix</button>
        <button className="button-secondary" disabled={!drive.length} onClick={() => play("drive")}>Play prepared 20-minute drive</button>
      </div>
      {preparing && <p role="status">Preparing today’s source briefings…</p>}
      {result.data?.audio.some(a => !a.ready && !a.failed) && <p role="status">Waiting for Relay Worker audio…</p>}
      {result.data?.audio.some(a => a.failed) && <p role="status">Some narration failed. Check your home-worker jobs.</p>}
    </>}
    <button className="button-secondary" disabled={result.isFetching} onClick={() => { r.refresh(); void result.refetch(); }}>Refresh morning preparations</button>
  </section>;
}
