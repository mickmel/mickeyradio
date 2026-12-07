import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { parsePlanetMoney } from "./podcasts";
import { fetchSourceResponse } from "./source-fetch.server";
export async function importPodcast(db: SupabaseClient<Database>, userId: string) {
  const response = await fetchSourceResponse("https://feeds.npr.org/510289/podcast.xml", {
    headers: { Accept: "application/rss+xml, application/xml" },
  });
  if (!response.ok || !response.body) throw new Error("The publisher feed is unavailable.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let xml = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 3000000) {
      await reader.cancel();
      throw new Error("Publisher feed is too large.");
    }
    xml += decoder.decode(value, { stream: true });
  }
  xml += decoder.decode();
  const episodes = parsePlanetMoney(xml);
  if (!episodes.length) throw new Error("No playable episodes were found in the publisher feed.");
  let added = 0;
  for (const e of episodes) {
    const exists = await db.from("episodes").select("id").eq("source_guid", e.guid).maybeSingle();
    if (exists.error) throw exists.error;
    if (exists.data) continue;
    const result = await db
      .from("episodes")
      .insert({
        user_id: userId,
        station_id: "curiosity",
        title: e.title,
        description: e.description,
        duration_seconds: e.duration,
        privacy: "general",
        is_sample: false,
        source_guid: e.guid,
        audio_url: e.audioUrl,
        source_url: e.sourceUrl,
        publisher: "NPR · Planet Money",
        artwork_url:
          "https://media.npr.org/assets/img/2022/10/24/pm_new_tile_2022_sq-e543deddd0a46a98be481b46e6a72efa6b52236f.jpg?s=1400&c=66&f=jpg",
      });
    if (result.error && result.error.code !== "23505") throw result.error;
    if (!result.error) added++;
  }
  return {
    added,
    message: added
      ? `${added} real podcast episodes added to your library.`
      : "Your Planet Money episodes are already up to date.",
  };
}
