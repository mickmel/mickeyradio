import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { Episode } from "./radio";
import { absoluteHttps } from "./listener";
import { dailyMixDay } from "./daily-mix";
import { driveInput, selectOwnerDrive, type DriveInput } from "./drive";

// Mirror the account list's newest 500, followed by older queue/current references.
const episodeFields = "id,title,description,station_id,publisher,artwork_url,duration_seconds,created_at,published_at,audio_status,audio_url,audio_path,is_sample,privacy,inbox_state";
export async function buildOwnerDrive(db: SupabaseClient<Database>, owner: string, input: DriveInput) {
  const validated = driveInput.parse(input);
  const [profile, rows, state, program] = await Promise.all([
    db.from("profiles").select("playback_speed").eq("id", owner).single(),
    db.from("episodes").select(episodeFields).eq("user_id", owner).eq("is_sample", false).order("created_at", { ascending: false }).limit(500),
    db.from("listening_states").select("queue_ids,episode_id").eq("user_id", owner).maybeSingle(),
    db.from("morning_programs").select("drive_ids").eq("user_id", owner).eq("day", dailyMixDay()).maybeSingle(),
  ]);
  if (profile.error || rows.error || state.error || program.error) throw new Error("Drive unavailable.");
  const speed = Number(profile.data.playback_speed);
  if (!Number.isFinite(speed) || speed < 0.5 || speed > 3) throw new Error("Drive unavailable.");
  const referenced = [...new Set([...(state.data?.queue_ids ?? []).slice(0, 500), ...(state.data?.episode_id ? [state.data.episode_id] : [])])].filter(id => !rows.data.some(e => e.id === id));
  if (referenced.length) {
    const extra = await db.from("episodes").select(episodeFields).eq("user_id", owner).eq("is_sample", false).in("id", referenced);
    if (extra.error) throw new Error("Drive unavailable.");
    rows.data.push(...extra.data);
  }
  // Prepared IDs can be older than the account window. They never change fallback ordering.
  const missingPrepared = validated.minutes === 20 ? (program.data?.drive_ids ?? []).filter(id => !rows.data.some(e => e.id === id)) : [];
  const preparedRows = missingPrepared.length ? await db.from("episodes").select(episodeFields).eq("user_id", owner).eq("is_sample", false).in("id", missingPrepared) : { data: [], error: null };
  if (preparedRows.error) throw new Error("Drive unavailable.");
  const map = (e: (typeof rows.data)[number]): Episode => ({
    id: e.id, title: e.title, description: e.description, stationId: e.station_id, duration: e.duration_seconds,
    audio: e.audio_path?.startsWith(`${owner}/`) ? e.audio_path : absoluteHttps(e.audio_url),
    audioVersion: e.audio_path ?? e.audio_url ?? "", transcript: "", sample: e.is_sample,
    privacy: e.privacy === "general" ? "general" : e.privacy === "confidential" ? "confidential" : "personal",
    inboxState: e.inbox_state, createdAt: e.created_at,
    ...(e.publisher ? { publisher: e.publisher } : {}), ...(e.artwork_url ? { artwork: e.artwork_url } : {}),
    ...(e.published_at ? { publishedAt: e.published_at } : {}),
  });
  const episodes = rows.data.map(map);
  const preparedEpisodes = [...episodes, ...preparedRows.data.map(map)];
  const result = selectOwnerDrive(preparedEpisodes, validated, speed, program.data?.drive_ids ?? []);
  // Missing prepared rows must not enter an ordinary buildDrive fallback.
  const selection = result.prepared ? result : selectOwnerDrive(episodes, validated, speed, []);
  const drive_ids = selection.selected.map(e => e.id);
  const updated = await db.rpc("drive_queue_prepend", { p_owner: owner, p_ids: drive_ids });
  if (updated.error) throw new Error("Drive unavailable.");
  return { drive_ids, prepared: selection.prepared, drive_seconds: selection.drive_seconds };
}

// Web playback needs resolved audio, but selection itself never depends on signed URL expiry.
export async function readWebDriveQueue(db: SupabaseClient<Database>, owner: string) {
  const state = await db.from("listening_states").select("queue_ids").eq("user_id", owner).maybeSingle();
  if (state.error) throw new Error("Drive unavailable.");
  const ids = state.data?.queue_ids ?? [];
  if (!ids.length) return [];
  const rows = await db.from("episodes").select(episodeFields).eq("user_id", owner).eq("is_sample", false).in("id", ids);
  if (rows.error) throw new Error("Drive unavailable.");
  const paths = [...new Set(rows.data.flatMap(e => e.audio_path ? [e.audio_path] : []))];
  if (paths.some(path => !path.startsWith(`${owner}/`))) throw new Error("Audio unavailable.");
  const signed = paths.length ? await db.storage.from("radio-audio").createSignedUrls(paths, 21600) : null;
  if (signed && (signed.error || !signed.data || signed.data.some(e => e.error || !absoluteHttps(e.signedUrl)) || paths.some(path => !signed.data?.some(e => e.path === path)))) throw new Error("Audio unavailable.");
  return ids.flatMap(id => {
    const e = rows.data.find(row => row.id === id);
    if (!e) return [];
    const episode: Episode = {
      id: e.id, title: e.title, description: e.description, stationId: e.station_id, duration: e.duration_seconds,
      audio: e.audio_path ? signed?.data?.find(s => s.path === e.audio_path)?.signedUrl ?? null : absoluteHttps(e.audio_url),
      audioVersion: e.audio_path ?? e.audio_url ?? "", transcript: "", sample: false,
      privacy: e.privacy === "general" ? "general" : e.privacy === "confidential" ? "confidential" : "personal",
      inboxState: e.inbox_state, createdAt: e.created_at,
      ...(e.publisher ? { publisher: e.publisher } : {}), ...(e.artwork_url ? { artwork: e.artwork_url } : {}),
      ...(e.published_at ? { publishedAt: e.published_at } : {}),
    };
    return [episode];
  });
}