import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { Episode } from "./radio";
import { absoluteHttps } from "./listener";
import { dailyMixDay } from "./daily-mix";
import { driveInput, selectOwnerDrive, type DriveInput } from "./drive";
import { composeDriveProgram, driveProgramEpisodeId } from "./drive-program";

// Mirror the account list's newest 500, followed by older queue/current references.
const episodeFields = "id,title,description,station_id,publisher,artwork_url,duration_seconds,created_at,published_at,audio_status,audio_url,audio_path,is_sample,privacy,inbox_state";
export async function buildOwnerDrive(db: SupabaseClient<Database>, owner: string, input: DriveInput, options: { service?: boolean } = {}) {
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
  const segment_ids = selection.selected.map(e => e.id);
  const recording = await prepareDriveProgram(db, owner, validated, speed, selection.selected.filter(e => !e.publisher).map(e => e.id), options.service ?? false);
  // A ready single recording replaces the segment list; until then the segments stay playable.
  const drive_ids = recording.status === "ready" && recording.id ? [recording.id] : segment_ids;
  const drive_seconds = recording.status === "ready" ? Math.ceil(recording.seconds / speed) : selection.drive_seconds;
  // Preparing a drive never changes the owner's manual queue or playback cursor.
  return { drive_ids, segment_ids, prepared: selection.prepared, drive_seconds, program_episode_id: recording.id, program_status: recording.status };
}

// Narrated segments become one new home-PC recording; podcasts stay separate recordings.
async function prepareDriveProgram(db: SupabaseClient<Database>, owner: string, input: DriveInput, speed: number, ids: string[], service: boolean): Promise<{ id: string | null; status: "ready" | "preparing" | "unavailable"; seconds: number }> {
  try {
    if (!ids.length) return { id: null, status: "unavailable", seconds: 0 };
    const day = dailyMixDay();
    const id = await driveProgramEpisodeId(owner, day, input.minutes, input.mode, ids);
    const existing = await db.from("episodes").select("id,audio_status,audio_path,audio_url,duration_seconds").eq("id", id).eq("user_id", owner).maybeSingle();
    if (existing.error) throw existing.error;
    if (existing.data && (existing.data.audio_path || existing.data.audio_url) && existing.data.duration_seconds > 0) return { id, status: "ready", seconds: existing.data.duration_seconds };
    if (!existing.data) {
      const rows = await db.from("episodes").select("id,title,station_id,transcript").eq("user_id", owner).eq("is_sample", false).in("id", ids);
      if (rows.error) throw rows.error;
      const segments = ids.flatMap(sid => { const r = rows.data.find(e => e.id === sid); return r?.transcript?.trim() ? [{ stationId: r.station_id, title: r.title, transcript: r.transcript }] : []; });
      const script = composeDriveProgram(segments, input.minutes, speed);
      if (!script) return { id: null, status: "unavailable", seconds: 0 };
      const saved = await db.from("episodes").upsert({
        id, user_id: owner, title: `${input.minutes}-Minute Drive · ${day}`, station_id: "morning",
        description: "One continuous drive program narrated by your home PC from today's prepared segments.",
        transcript: script, privacy: "personal", script_final: true, is_sample: false, audio_status: "waiting", duration_seconds: 0,
      }, { onConflict: "id", ignoreDuplicates: true });
      if (saved.error) throw saved.error;
    }
    const remake = existing.data?.audio_status === "failed";
    const queued = service
      ? await db.rpc("worker_enqueue_internal", { u: owner, eid: id, p_priority: "now", p_remake: remake })
      : await db.rpc("worker_enqueue", { p_episode: id, p_priority: "now", p_remake: remake });
    if (queued.error) throw queued.error;
    return { id, status: "preparing", seconds: 0 };
  } catch {
    console.error("Drive program preparation failed");
    return { id: null, status: "unavailable", seconds: 0 };
  }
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