import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { morningWindow } from "./morning-programming";
import { prepareDailyMix } from "./daily-mix.server";
export async function prepareScheduledMorning(db: SupabaseClient<Database>, now = new Date()) {
  const window = morningWindow(now);
  if (!window.due) return { ok: true, skipped: true };
  // Cron identifies its service caller, not an app user. Resolve only the already-pinned owner.
  const owner = await db.from("user_roles").select("user_id").eq("role", "source_owner").single();
  if (owner.error || !owner.data) throw new Error("The morning preparation owner is unavailable.");
  const userId = owner.data.user_id;
  const results = await Promise.all((["calendar", "weather", "technology"] as const).map(async source => {
    const lease = crypto.randomUUID();
    const claim = await db.rpc("morning_claim", { p_owner: userId, p_day: window.day, p_source: source, p_lease: lease });
    if (claim.error) throw new Error("Morning preparation could not be claimed.");
    if (!claim.data) return "skipped";
    let episode: string | null = null;
    try {
      const result = await prepareDailyMix(db, userId, false, { source, day: window.day });
      episode = result.episodeIds[0] ?? null;
    } catch {
      // Source bodies, guest names and database details are never written to callback logs.
      console.error("Scheduled morning source unavailable", { source });
    }
    const finished = await db.rpc("morning_finish", { p_owner: userId, p_day: window.day, p_source: source, p_lease: lease, ...(episode ? { p_episode: episode } : {}) });
    if (finished.error) throw new Error("Morning preparation could not be saved.");
    return episode ? "prepared" : "failed";
  }));
  return { ok: !results.includes("failed"), skipped: false };
}
