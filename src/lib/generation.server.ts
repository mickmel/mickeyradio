import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { spokenSegments } from "./worker";
export async function createNarration(
  db: SupabaseClient<Database>,
  userId: string,
  input: {
    title: string;
    script: string;
    stationId: string;
    privacy: "general" | "personal" | "confidential";
  },
) {
  if (!spokenSegments(input.script).some(s => s.text.length >= 20))
    return { ok: false, message: "Add at least 20 characters of spoken text to your script." };
  const result = await db.rpc("worker_finalize_script", {
    p_title: input.title, p_script: input.script, p_station: input.stationId, p_privacy: input.privacy,
  });
  if (result.error) throw new Error("Your episode could not be queued. Your script is still here.");
  return { ok: true, episodeId: result.data, message: "Your script is saved and waiting for your home PC. Open your library to Play now." };
}
