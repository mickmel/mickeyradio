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
  const result = await context.supabase.from("listening_clips").select("id,episode_id,position_seconds,note,created_at,archived_at", { count: "exact" }).eq("user_id", context.userId).order("created_at", { ascending: false }).filter("archived_at", data.archived ? "not.is" : "is", null).range(data.page * 30, data.page * 30 + 29);
  if (result.error) throw new Error("Your clips could not be loaded.");
  const ids = [...new Set(result.data.map(e => e.episode_id))];
  const episodes = ids.length ? await context.supabase.from("episodes").select("*").eq("user_id", context.userId).in("id", ids) : { data: [], error: null };
  if (episodes.error) throw new Error("Clipped episodes could not be loaded.");
  const { episodeForPlayback } = await import("./episode-mapping.server");
  const mapped: Episode[] = []; for (const e of episodes.data ?? []) mapped.push(await episodeForPlayback(context.supabase, e));
  return { clips: result.data.map(c => ({ ...c, position_seconds: Number(c.position_seconds), episode: mapped.find(e => e.id === c.episode_id) ?? null })), count: result.count ?? 0 };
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
