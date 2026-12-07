import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { dailyMixDay, dailyMixEpisodeId, dailyMixSources } from "./daily-mix";
import { fetchSource, requireSourceOwner } from "./content-sources.server";
import { sourceNames } from "./content-sources";
import type { ContentSource } from "./content-sources";

export async function prepareDailyMix(db: SupabaseClient<Database>, userId: string, passengerSafe: boolean, scheduled?: { source: ContentSource; day: string }) {
  const day = scheduled?.day ?? dailyMixDay();
  const episodeIds: string[] = [];
  const warnings: string[] = [];
  if (!passengerSafe) await requireSourceOwner(db, userId);
  // Calendar-matched people are the owner's explicit auto-narration exception; unrelated notes remain review-first.
  for (const source of scheduled ? [scheduled.source] : dailyMixSources(passengerSafe)) {
    let stage = "edition-id";
    try {
      const id = await dailyMixEpisodeId(userId, day, source);
      stage = "existing-edition";
      const existing = await db.from("episodes").select("id,audio_status,audio_path,audio_url").eq("id", id).eq("user_id", userId).maybeSingle();
      if (existing.error) throw existing.error;
      if (!existing.data) {
        stage = "source-read";
        const draft = await fetchSource(source, { headlineLimit: 1, ...(source === "calendar" ? { meetingContext: true } : {}) });
        stage = "save-script";
        const saved = await db.from("episodes").upsert({
          id, user_id: userId, title: `Daily Mix · ${day} · ${sourceNames[source]}`,
          station_id: draft.stationId, description: "A real source briefing, narrated by your home PC. Source facts only; no invented details.",
          transcript: draft.script, privacy: draft.privacy, script_final: true,
          is_sample: false, audio_status: "waiting", duration_seconds: 0,
          source_url: draft.links[0] ?? null,
        }, { onConflict: "id", ignoreDuplicates: true });
        if (saved.error) throw saved.error;
      }
      stage = "enqueue-audio";
      if (!existing.data?.audio_path && !existing.data?.audio_url) {
        const args = { p_episode: id, p_priority: scheduled ? "preload" : episodeIds.length === 0 ? "now" : "preload", p_remake: existing.data?.audio_status === "failed" };
        const queued = scheduled
          ? await db.rpc("worker_enqueue_internal", { u: userId, eid: id, p_priority: args.p_priority, p_remake: args.p_remake })
          : await db.rpc("worker_enqueue", args);
        if (queued.error) throw queued.error;
      }
      episodeIds.push(id);
    } catch (error) {
      // Do not log or expose upstream private content. A retry recovers saved-but-unqueued scripts.
      const code = typeof error === "object" && error && "code" in error && typeof error.code === "string" && /^[A-Z0-9]{5}$/.test(error.code) ? error.code : error instanceof Error ? error.name : "unknown";
      console.error("Daily mix preparation failed", { source, stage, code, ...(stage === "edition-id" && error instanceof Error ? { reason: error.message.slice(0, 200) } : {}) });
      warnings.push(`${sourceNames[source]} could not be prepared. Try building the mix again.`);
    }
  }
  return { episodeIds, warnings, day };
}