import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { boundedText } from "./content-sources.server";
import { fetchSourceResponse } from "./source-fetch.server";
import { parsePodcastResponse, parsePodcastReaderSnapshot, publicPodcastUrl, podcastSourceGuid } from "./podcast-player";

export class PodcastReaderUnavailable extends Error {}

export async function readPodcastForImport(url: string, snapshot?: string) {
  // Browser snapshots are untrusted public metadata: revalidate size, identity,
  // enclosures and content before any owner-scoped write. Never fetch their URLs.
  if (snapshot !== undefined) return parsePodcastReaderSnapshot(url, snapshot);
  try { return await readPublicPodcast(url); }
  catch (error) {
    if (!(error instanceof PodcastReaderUnavailable)) throw error;
    return null;
  }
}

export async function readPublicPodcast(url: string) {
  // Only contact this fixed public reader. Never server-fetch user-supplied hosts,
  // so DNS rebinding and redirects cannot reach MickeyRadio's private network.
  const endpoint = new URL("https://api.rss2json.com/v1/api.json");
  endpoint.searchParams.set("rss_url", publicPodcastUrl(url));
  let response: Response;
  try { response = await fetchSourceResponse(endpoint, { signal: AbortSignal.timeout(20000) }); }
  catch {
    console.warn("Podcast reader unavailable", { stage: "request" });
    throw new PodcastReaderUnavailable("The public feed reader could not retrieve this podcast. Try again later.");
  }
  if (!response.ok) {
    console.warn("Podcast reader unavailable", { stage: "response", status: response.status });
    await response.body?.cancel();
    throw new PodcastReaderUnavailable("The public feed reader could not retrieve this podcast. Try again later.");
  }
  try { return parsePodcastResponse(JSON.parse(await boundedText(response, 3000000))); }
  catch { throw new Error("No supported public podcast feed was returned. Check the RSS address and try again."); }
}
export async function syncPodcastFeed(db: SupabaseClient<Database>, userId: string, feed: { id: string; url: string }, parsed?: Awaited<ReturnType<typeof readPublicPodcast>>) {
  const content = parsed ?? await readPublicPodcast(feed.url);
  if (!content.episodes.length) throw new Error("This feed has no supported audio episodes.");
  let added = 0;
  for (const e of content.episodes) {
    // The first Planet Money importer used unprefixed GUIDs. Preserve those rows.
    const guid = podcastSourceGuid(feed.url, e.guid);
    const existing = await db.from("episodes").select("id,podcast_feed_id").eq("user_id", userId).eq("source_guid", guid).maybeSingle();
    if (existing.error) throw new Error("Existing podcast episodes could not be checked.");
    if (existing.data) {
      if (existing.data.podcast_feed_id !== feed.id) {
        const relinked = await db.from("episodes").update({ podcast_feed_id: feed.id }).eq("id", existing.data.id).eq("user_id", userId);
        if (relinked.error) throw new Error("The existing episode could not be linked to this subscription.");
      }
      continue;
    }
    if (feed.url === "https://feeds.npr.org/510289/podcast.xml") {
      const legacy = await db.from("episodes").select("id").eq("user_id", userId).eq("source_guid", e.guid).eq("publisher", "NPR · Planet Money").maybeSingle();
      if (legacy.error) throw new Error("Existing podcast episodes could not be checked.");
      if (legacy.data) continue;
    }
    const saved = await db.from("episodes").insert({ user_id: userId, station_id: "curiosity", title: e.title, description: e.description,
      audio_url: e.audio, duration_seconds: e.duration, privacy: "general", publisher: content.title, source_guid: guid, source_url: e.sourceUrl,
      artwork_url: e.artwork, podcast_feed_id: feed.id, published_at: e.publishedAt, inbox_state: "new", is_sample: false });
    if (saved.error && saved.error.code !== "23505") throw new Error("Podcast episodes could not be saved. Retrying will not duplicate episodes.");
    if (!saved.error) added++;
  }
  const updated = await db.from("podcast_feeds").update({ title: content.title, last_refreshed_at: new Date().toISOString() }).eq("id", feed.id).eq("user_id", userId);
  if (updated.error) throw new Error("Episodes were checked, but the refresh time could not be saved.");
  return { added, message: `${added} new episode${added === 1 ? "" : "s"} added to your inbox.` };
}