import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { readPublicPodcast, syncPodcastFeed } from "./podcast-player.server";

// Compatibility for the former Planet Money button: use the same subscriptions
// and deduplication as the manual inbox instead of a second import path.
export async function importPodcast(db: SupabaseClient<Database>, userId: string) {
  const url = "https://feeds.npr.org/510289/podcast.xml";
  const content = await readPublicPodcast(url);
  const existing = await db.from("podcast_feeds").select("id,url").eq("user_id", userId).eq("url", url).maybeSingle();
  if (existing.error) throw new Error("Your subscriptions could not be checked.");
  let feed = existing.data;
  if (!feed) {
    const created = await db.from("podcast_feeds").insert({ user_id: userId, url, title: content.title }).select("id,url").single();
    if (created.error) throw new Error("Planet Money could not be subscribed. Try again.");
    feed = created.data;
  }
  return syncPodcastFeed(db, userId, feed, content);
}
