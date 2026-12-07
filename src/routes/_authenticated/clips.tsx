import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Scissors, Play, Trash2, Save } from "lucide-react";
import { listListeningClips, editListeningClip, deleteListeningClip } from "@/lib/listening-clips.functions";
import { clipWindow } from "@/lib/listening-clips";
import { radioHead, stationFor, timeLabel, type Episode } from "@/lib/radio";
import { useRadio } from "@/components/radio-context";
const options = (page: number) => queryOptions({ queryKey: ["listening-clips", page], queryFn: () => listListeningClips({ data: { page } }) });
export const Route = createFileRoute("/_authenticated/clips")({
  validateSearch: (s): { page?: number } => ({ page: typeof s["page"] === "number" && Number.isFinite(s["page"]) ? s["page"] : 0 }),
  loaderDeps: ({ search }) => ({ page: Math.max(0, Math.min(10000, Math.floor(search.page ?? 0))) }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(options(deps.page)),
  head: () => radioHead("Your clips"),
  errorComponent: ({ error }: ErrorComponentProps) => <main className="page-content"><h1>Your clips could not be loaded</h1><p role="alert">{error instanceof Error ? error.message : "Please try again."}</p><Link to="/clips" search={{ page: 0 }}>Try again</Link></main>,
  notFoundComponent: () => <main className="page-content">Clip collection not found.</main>,
  component: Clips,
});
function Clips() {
  const { page } = Route.useLoaderDeps(); const data = useSuspenseQuery(options(page)).data;
  return <main className="page-content"><div className="page-heading"><div className="eyebrow">MOMENTS WORTH RETURNING TO</div><h1>Your clips</h1><p>Ideas for later. A starting point for your next post.</p></div><p className="clip-explanation"><Scissors size={18} />Tap Clip in the player to mark the exact moment. Replay starts 15 seconds before it and stops 30 seconds after.</p>{data.clips.length ? <div className="clips-list">{data.clips.map(c => <ClipItem key={c.id} clip={c} />)}</div> : <div className="empty-state"><Scissors size={34} /><h2>Keep a moment, not just an episode</h2><p>While listening to any podcast or MickeyRadio episode, tap Clip. Your timestamp and notes stay private.</p></div>}<div className="inbox-pagination"><Link to="/clips" search={{ page: Math.max(0, page - 1) }} disabled={page === 0}>Previous</Link><span>{data.count} clips · Page {page + 1}</span><Link to="/clips" search={{ page: page + 1 }} disabled={(page + 1) * 30 >= data.count}>Next</Link></div></main>;
}
function ClipItem({ clip }: { clip: { id: string; position_seconds: number; note: string; created_at: string; episode: Episode | null } }) {
  const r = useRadio(), qc = useQueryClient(); const [note, setNote] = useState(clip.note);
  const save = useServerFn(editListeningClip), remove = useServerFn(deleteListeningClip);
  const saveMutation = useMutation({ mutationFn: save, onSuccess: () => { void qc.invalidateQueries({ queryKey: ["listening-clips"] }); } });
  const deleteMutation = useMutation({ mutationFn: remove, onSuccess: () => { void qc.invalidateQueries({ queryKey: ["listening-clips"] }); } });
  const e = clip.episode, window = clipWindow(clip.position_seconds, e?.duration ?? 0);
  return <article className="clip-card"><div className="clip-card-heading"><img src={e?.artwork ?? stationFor(e?.stationId ?? "curiosity").art} width={64} height={64} alt="" loading="lazy" /><div><span className="eyebrow tone-teal">{e?.publisher ?? stationFor(e?.stationId ?? "curiosity").name}</span><h2>{e?.title ?? "Episode no longer available"}</h2><small>Clipped at <strong>{timeLabel(clip.position_seconds)}</strong> · {new Date(clip.created_at).toLocaleDateString()}</small></div><span className="clip-timestamp">{timeLabel(clip.position_seconds)}</span></div><div className="clip-actions"><button className="button-primary" aria-label={`Replay clip at ${timeLabel(clip.position_seconds)} from ${e?.title ?? "unavailable episode"}`} disabled={!e?.audio} onClick={() => e && r.playAt(e, window.start, window.end)}><Play size={16} />Replay around clip</button><button className="button-secondary" disabled={!e?.audio} onClick={() => e && r.playAt(e, clip.position_seconds)}>Play from exact moment</button><button className="button-secondary" aria-label={`Delete clip at ${timeLabel(clip.position_seconds)} from ${e?.title ?? "unavailable episode"}`} disabled={deleteMutation.isPending} onClick={() => deleteMutation.mutate({ data: { id: clip.id } })}><Trash2 size={15} /></button></div><label className="clip-note">Your thought / blog idea<textarea aria-label={`Note for clip ${clip.id}`} value={note} maxLength={4000} onChange={e => setNote(e.target.value)} rows={2} placeholder="What made this moment worth keeping?" /></label><button className="button-secondary" disabled={saveMutation.isPending || note === clip.note} onClick={() => saveMutation.mutate({ data: { id: clip.id, note } })}><Save size={15} />{saveMutation.isPending ? "Saving…" : "Save thought"}</button>{saveMutation.isSuccess && <small role="status">Thought saved.</small>}{(saveMutation.error ?? deleteMutation.error) && <p role="alert">{(saveMutation.error ?? deleteMutation.error)?.message}</p>}</article>;
}
