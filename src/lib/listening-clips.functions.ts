import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireRadioOwner } from "./radio-access-middleware";
import { clipInput, clipEditInput, clipIdInput, clipListInput, clipArchiveInput } from "./listening-clips";
import type { Episode } from "./radio";
export const saveListeningClip = createServerFn({ method: "POST" }).middleware([requireRadioOwner]).inputValidator(clipInput).handler(async ({ data, context }) => {
  const result = await context.supabase.from("listening_clips").upsert({ id: data.id, user_id: context.userId, episode_id: data.episodeId, position_seconds: data.position }, { onConflict: "id", ignoreDuplicates: true });
  if (result.error) throw new Error("This moment could not be clipped. Tap Clip again to retry.");
  return { id: data.id, position: data.position };
});
export const listListeningClips = createServerFn({ method: "GET" }).middleware([requireRadioOwner]).inputValidator(clipListInput).handler(async ({ data, context }) => {
  setResponseHeader("Cache-Control", "private, no-store");
  const result = await context.supabase.from("listening_clips").select("id,episode_id,position_seconds,note,context_text,created_at,archived_at", { count: "exact" }).eq("user_id", context.userId).order("created_at", { ascending: false }).filter("archived_at", data.archived ? "not.is" : "is", null).range(data.page * 30, data.page * 30 + 29);
  if (result.error) throw new Error("Your clips could not be loaded.");
  const ids = [...new Set(result.data.map(e => e.episode_id))];
  const episodes = ids.length ? await context.supabase.from("episodes").select("*").eq("user_id", context.userId).in("id", ids) : { data: [], error: null };
  if (episodes.error) throw new Error("Clipped episodes could not be loaded.");
  const { episodeForPlayback } = await import("./episode-mapping.server");
  const mapped: Episode[] = []; for (const e of episodes.data ?? []) mapped.push(await episodeForPlayback(context.supabase, e));
  const { clipAudioVersion } = await import("./clip-timing");
  const versions = new Map(await Promise.all(mapped.map(async e => [e.id, await clipAudioVersion(e.audioVersion ?? "")] as const)));
  const timings = result.data.length && versions.size ? await context.supabase.from("listening_clip_segments").select("clip_id,audio_version,segment_index,text,start_seconds,end_seconds,state").eq("user_id", context.userId).in("clip_id", result.data.map(c => c.id)).in("audio_version", [...new Set(versions.values())]).order("segment_index").limit(360) : { data: [], error: null };
  if (timings.error) throw new Error("Your clip timing could not be loaded.");
  const clips = await Promise.all(result.data.map(async c => {
    const episode = mapped.find(e => e.id === c.episode_id) ?? null;
    const version = episode ? versions.get(episode.id) : null;
    return { ...c, position_seconds: Number(c.position_seconds), episode, phrases: (timings.data ?? []).filter(t => t.clip_id === c.id && t.audio_version === version && t.state === "ready").map(t => ({ text: t.text, start: t.start_seconds, end: t.end_seconds })) };
  }));
  return { clips, count: result.count ?? 0 };
});
export const editListeningClip = createServerFn({ method: "POST" }).middleware([requireRadioOwner]).inputValidator(clipEditInput).handler(async ({ data, context }) => {
  const result = await context.supabase.from("listening_clips").update({ note: data.note }).eq("id", data.id).eq("user_id", context.userId);
  if (result.error) throw new Error("Your clip note could not be saved."); return { ok: true };
});
export const deleteListeningClip = createServerFn({ method: "POST" }).middleware([requireRadioOwner]).inputValidator(clipIdInput).handler(async ({ data, context }) => {
  const result = await context.supabase.from("listening_clips").delete().eq("id", data.id).eq("user_id", context.userId);
  if (result.error) throw new Error("The clip could not be removed."); return { ok: true };
});
export const archiveListeningClip = createServerFn({ method: "POST" }).middleware([requireRadioOwner]).inputValidator(clipArchiveInput).handler(async ({ data, context }) => {
  const result = await context.supabase.from("listening_clips").update({ archived_at: data.archived ? new Date().toISOString() : null }).eq("id", data.id).eq("user_id", context.userId);
  if (result.error) throw new Error("The clip could not be updated."); return { ok: true };
});
export const getClipContext = createServerFn({ method: "POST" }).middleware([requireRadioOwner]).inputValidator((value: unknown) => {
  if (!(value instanceof FormData)) throw new Error("Clip required.");
  const id = clipIdInput.parse({ id: value.get("id") }).id; const audio = value.get("audio");
  if (audio !== null && (!(audio instanceof File) || !audio.size || audio.size > 4 * 1024 * 1024 || audio.type !== "audio/mpeg")) throw new Error("Use a short MP3 excerpt.");
  return { id, audio: audio as File | null };
}).handler(async ({ data, context }) => {
  const clip = await context.supabase.from("listening_clips").select("id,episode_id,position_seconds,context_text").eq("id", data.id).eq("user_id", context.userId).maybeSingle();
  if (clip.error || !clip.data) throw new Error("This clip could not be found.");
  if (clip.data.context_text) return { status: "ready" as const, text: clip.data.context_text };
  const ep = await context.supabase.from("episodes").select("transcript,duration_seconds,publisher,audio_url").eq("id", clip.data.episode_id).eq("user_id", context.userId).maybeSingle();
  if (ep.error || !ep.data) return { status: "unavailable" as const, text: "" };
  const { scriptAroundClip } = await import("./listening-clips");
  let text = !ep.data.publisher ? scriptAroundClip(ep.data.transcript, Number(clip.data.position_seconds), Number(ep.data.duration_seconds)) : "";
  if (!text) {
    let audio = data.audio;
    if (!audio && ep.data.audio_url) { const { fetchEpisodeExcerpt } = await import("./clip-audio.server"); audio = await fetchEpisodeExcerpt(ep.data.audio_url, Number(clip.data.position_seconds), Number(ep.data.duration_seconds)); }
    if (!audio) return { status: "needs-audio" as const, text: "" };
    const { transcribeAudio, GatewayError } = await import("@lovable.dev/ai-gateway");
    try {
      const result = await transcribeAudio({ model: "openai/gpt-transcribe", file: audio });
      text = (typeof result === "string" ? result : result.text).trim().slice(0, 6000);
    } catch (error) {
      console.error("Clip transcription failed", { code: error instanceof GatewayError ? error.code : "application" });
      return { status: "failed" as const, text: "" };
    }
    if (!text) return { status: "unavailable" as const, text: "" };
  }
  await context.supabase.from("listening_clips").update({ context_text: text }).eq("id", data.id).eq("user_id", context.userId);
  return { status: "ready" as const, text };
});
