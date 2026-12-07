import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Scissors, Play, Trash2, Save, Archive, ArchiveRestore } from "lucide-react";
import { listListeningClips, editListeningClip, deleteListeningClip, archiveListeningClip, getClipContext } from "@/lib/listening-clips.functions";
import { clipWindow } from "@/lib/listening-clips";
import { radioHead, stationFor, timeLabel, type Episode } from "@/lib/radio";
import { useRadio } from "@/components/radio-context";
import { localAudioBlob } from "@/lib/audio-downloads";
import { ClipFollowAlong } from "@/components/clip-follow-along";
async function audioExcerpt(owner: string | undefined, e: Episode, position: number): Promise<File | null> {
  if (!(e.duration > 0)) return null;
  const from = Math.max(0, position - 20) / e.duration, to = Math.min(e.duration, position + 25) / e.duration;
  const cached = owner && typeof caches !== "undefined" ? await localAudioBlob(owner, e.id).catch(() => null) : null;
  if (cached) return new File([cached.slice(Math.floor(cached.size * from), Math.ceil(cached.size * to))], "clip.mp3", { type: "audio/mpeg" });
  if (!e.audio || e.audio.startsWith("blob:")) return null;
  const probe = await fetch(e.audio, { headers: { Range: "bytes=0-0" } }).catch(() => null);
  const total = Number(probe?.headers.get("Content-Range")?.split("/")[1]); if (!total) return null;
  const start = Math.floor(total * from), end = Math.min(total - 1, Math.ceil(total * to), start + 4 * 1024 * 1024 - 1);
  const part = await fetch(e.audio, { headers: { Range: `bytes=${start}-${end}` } }).catch(() => null);
  return part?.status === 206 ? new File([await part.blob()], "clip.mp3", { type: "audio/mpeg" }) : null;
}
const options = (page: number, archived: boolean) => queryOptions({ queryKey: ["listening-clips", page, archived], queryFn: () => listListeningClips({ data: { page, archived } }) });
export const Route = createFileRoute("/_authenticated/clips")({
  validateSearch: (s): { page?: number; archived?: boolean } => ({ page: typeof s["page"] === "number" && Number.isFinite(s["page"]) ? s["page"] : 0, archived: s["archived"] === true }),
  loaderDeps: ({ search }) => ({ page: Math.max(0, Math.min(10000, Math.floor(search.page ?? 0))), archived: search.archived === true }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(options(deps.page, deps.archived)),
  head: () => radioHead("Your clips"),
  errorComponent: ({ error }: ErrorComponentProps) => <main className="page-content"><h1>Your clips could not be loaded</h1><p role="alert">{error instanceof Error ? error.message : "Please try again."}</p><Link to="/clips" search={{ page: 0 }}>Try again</Link></main>,
  notFoundComponent: () => <main className="page-content">Clip collection not found.</main>,
  component: Clips,
});
function Clips() {
  const { page, archived } = Route.useLoaderDeps(); const data = useSuspenseQuery(options(page, archived)).data;
  return <main className="page-content"><div className="page-heading"><div className="eyebrow">MOMENTS WORTH RETURNING TO</div><h1>{archived ? "Archived clips" : "Your clips"}</h1><p>Ideas for later. A starting point for your next post.</p><Link to="/clips" search={{ page: 0, archived: !archived }}>{archived ? "Back to your clips" : "View archived clips"}</Link></div><p className="clip-explanation"><Scissors size={18} />Tap Clip in the player to mark the exact moment. Replay starts 15 seconds before it and stops 30 seconds after.</p>{data.clips.length ? <div className="clips-list">{data.clips.map(c => <ClipItem key={c.id} clip={c} archived={archived} />)}</div> : archived ? <div className="empty-state"><Archive size={34} /><h2>No archived clips</h2><p>Archive a clip to tuck it away without deleting it.</p></div> : <div className="empty-state"><Scissors size={34} /><h2>Keep a moment, not just an episode</h2><p>While listening to any podcast or MickeyRadio episode, tap Clip. Your timestamp and notes stay private.</p></div>}<div className="inbox-pagination"><Link to="/clips" search={{ page: Math.max(0, page - 1), archived }} disabled={page === 0}>Previous</Link><span>{data.count} clips · Page {page + 1}</span><Link to="/clips" search={{ page: page + 1, archived }} disabled={(page + 1) * 30 >= data.count}>Next</Link></div></main>;
}
function ClipItem({ clip, archived }: { archived: boolean; clip: { id: string; position_seconds: number; note: string; context_text: string; created_at: string; episode: Episode | null } }) {
  const r = useRadio(), qc = useQueryClient(); const [note, setNote] = useState(clip.note);
  const save = useServerFn(editListeningClip), remove = useServerFn(deleteListeningClip), archive = useServerFn(archiveListeningClip);
  const archiveMutation = useMutation({ mutationFn: archive, onSuccess: () => { void qc.invalidateQueries({ queryKey: ["listening-clips"] }); } });
  const saveMutation = useMutation({ mutationFn: save, onSuccess: () => { void qc.invalidateQueries({ queryKey: ["listening-clips"] }); } });
  const deleteMutation = useMutation({ mutationFn: remove, onSuccess: () => { void qc.invalidateQueries({ queryKey: ["listening-clips"] }); } });
  const context = useServerFn(getClipContext);
  const contextMutation = useMutation({ mutationFn: async () => {
    const form = () => { const f = new FormData(); f.set("id", clip.id); return f; };
    let res = await context({ data: form() });
    if (res.status === "needs-audio" && clip.episode) { const file = await audioExcerpt(r.user?.id, clip.episode, clip.position_seconds); if (!file) return { status: "unavailable" as const, text: "" }; const f = form(); f.set("audio", file); res = await context({ data: f }); }
    return res;
  } });
  const contextText = clip.context_text || (contextMutation.data?.status === "ready" ? contextMutation.data.text : "");
  const e = clip.episode, window = clipWindow(clip.position_seconds, e?.duration ?? 0);
  return <article className="clip-card"><div className="clip-card-heading"><img src={e?.artwork ?? stationFor(e?.stationId ?? "curiosity").art} width={64} height={64} alt="" loading="lazy" /><div><span className="eyebrow tone-teal">{e?.publisher ?? stationFor(e?.stationId ?? "curiosity").name}</span><h2>{e?.title ?? "Episode no longer available"}</h2><small>Clipped at <strong>{timeLabel(clip.position_seconds)}</strong> · {new Date(clip.created_at).toLocaleDateString()}</small></div><span className="clip-timestamp">{timeLabel(clip.position_seconds)}</span></div><div className="clip-actions"><button className="button-primary" aria-label={`Replay clip at ${timeLabel(clip.position_seconds)} from ${e?.title ?? "unavailable episode"}`} disabled={!e?.audio} onClick={() => e && r.playAt(e, window.start, window.end)}><Play size={16} />Replay around clip</button><button className="button-secondary" disabled={!e?.audio} onClick={() => e && r.playAt(e, clip.position_seconds)}>Play from exact moment</button><button className="button-secondary" disabled={archiveMutation.isPending} onClick={() => archiveMutation.mutate({ data: { id: clip.id, archived: !archived } })}>{archived ? <><ArchiveRestore size={15} />Unarchive</> : <><Archive size={15} />Archive</>}</button><button className="button-secondary" aria-label={`Delete clip at ${timeLabel(clip.position_seconds)} from ${e?.title ?? "unavailable episode"}`} disabled={deleteMutation.isPending} onClick={() => confirm("Delete this clip permanently?") && deleteMutation.mutate({ data: { id: clip.id } })}><Trash2 size={15} /></button></div><ClipFollowAlong episode={e} marker={clip.position_seconds} text={contextText} />{!contextText && <div><button className="button-secondary" disabled={contextMutation.isPending} onClick={() => contextMutation.mutate()}>{contextMutation.isPending ? "Listening…" : "Show what was said"}</button>{contextMutation.data && contextMutation.data.status !== "ready" && <small role="status"> {contextMutation.data.status === "failed" ? "Transcription didn't finish; try again later." : "The words around this moment aren't available for this episode."}</small>}{contextMutation.error && <small role="alert"> {contextMutation.error.message}</small>}</div>}<label className="clip-note">Your thought / blog idea<textarea aria-label={`Note for clip ${clip.id}`} value={note} maxLength={4000} onChange={e => setNote(e.target.value)} rows={2} placeholder="What made this moment worth keeping?" /></label><button className="button-secondary" disabled={saveMutation.isPending || note === clip.note} onClick={() => saveMutation.mutate({ data: { id: clip.id, note } })}><Save size={15} />{saveMutation.isPending ? "Saving…" : "Save thought"}</button>{saveMutation.isSuccess && <small role="status">Thought saved.</small>}{(saveMutation.error ?? deleteMutation.error ?? archiveMutation.error) && <p role="alert">{(saveMutation.error ?? deleteMutation.error ?? archiveMutation.error)?.message}</p>}</article>;
}
