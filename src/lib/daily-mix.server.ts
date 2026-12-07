import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { dailyMixDay, dailyMixEpisodeId, dailyMixSources } from "./daily-mix";
import { fetchSource, requireSourceOwner } from "./content-sources.server";
import { sourceNames } from "./content-sources";

export async function prepareDailyMix(db: SupabaseClient<Database>, userId: string, passengerSafe: boolean) {
  const day = dailyMixDay();
  const episodeIds: string[] = [];
  const warnings: string[] = [];
  if (!passengerSafe) await requireSourceOwner(db, userId);
  // Calendar-matched people are the owner's explicit auto-narration exception; unrelated notes remain review-first.
  for (const source of dailyMixSources(passengerSafe)) {
    try {
      const id = await dailyMixEpisodeId(userId, day, source);
      const existing = await db.from("episodes").select("id,audio_status,audio_path,audio_url").eq("id", id).eq("user_id", userId).maybeSingle();
      if (existing.error) throw existing.error;
      if (!existing.data) {
        const draft = await fetchSource(source, { headlineLimit: 1, ...(source === "calendar" ? { meetingContext: true } : {}) });
        const saved = await db.from("episodes").upsert({
          id, user_id: userId, title: `Daily Mix · ${day} · ${sourceNames[source]}`,
          station_id: draft.stationId, description: "A real source briefing, narrated by your home PC. Source facts only; no invented details.",
          transcript: draft.script, privacy: draft.privacy, script_final: true,
          is_sample: false, audio_status: "waiting", duration_seconds: 0,
          source_url: draft.links[0] ?? null,
        }, { onConflict: "id", ignoreDuplicates: true });
        if (saved.error) throw saved.error;
      }
      const queued = await db.rpc("worker_enqueue", {
        p_episode: id, p_priority: episodeIds.length === 0 ? "now" : "preload",
        p_remake: existing.data?.audio_status === "failed" && !existing.data.audio_path && !existing.data.audio_url,
      });
      if (queued.error) throw queued.error;
      episodeIds.push(id);
    } catch {
      // Do not log or expose upstream private content. A retry recovers saved-but-unqueued scripts.
      warnings.push(`${sourceNames[source]} could not be prepared. Try building the mix again.`);
    }
  }
  return { episodeIds, warnings, day };
}