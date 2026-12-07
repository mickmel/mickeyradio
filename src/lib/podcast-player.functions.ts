import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireRadioOwner } from "./radio-access-middleware";
import { addFeedWithReaderInput, refreshFeedInput, feedIdInput, inboxInput, podcastActionInput } from "./podcast-player";

export const listPodcastFeeds = createServerFn({ method: "GET" }).middleware([requireRadioOwner]).handler(async ({ context }) => {
  setResponseHeader("Cache-Control", "private, no-store");
  const result = await context.supabase.from("podcast_feeds").select("id,url,title,last_refreshed_at,episodes(artwork_url)").eq("user_id", context.userId).not("episodes.artwork_url", "is", null).order("created_at", { ascending: false }).limit(200).limit(1, { referencedTable: "episodes" });
  if (result.error) throw new Error("Your subscribed feeds could not be loaded.");
  return result.data.map(({ episodes, ...feed }) => ({ ...feed, artwork: episodes[0]?.artwork_url ?? null }));
});
export const addPodcastFeed = createServerFn({ method: "POST" }).middleware([requireRadioOwner]).inputValidator(addFeedWithReaderInput).handler(async ({ data, context }) => {
  const { readPodcastForImport, syncPodcastFeed } = await import("./podcast-player.server");
  const content = await readPodcastForImport(data.url, data.readerResponse);
  if (!content) return { requiresBrowserRead: true as const, url: data.url };
  if (!content.episodes.length) throw new Error("No playable episodes were found in this feed.");
  const existing = await context.supabase.from("podcast_feeds").select("id,url").eq("user_id", context.userId).eq("url", data.url).maybeSingle();
  if (existing.error) throw new Error("Your subscriptions could not be checked.");
  let feed = existing.data;
  if (!feed) {
    const created = await context.supabase.from("podcast_feeds").insert({ user_id: context.userId, url: data.url, title: content.title }).select("id,url").single();
    if (created.error) throw new Error("This feed could not be subscribed. Try again; duplicate subscriptions are prevented."); feed = created.data;
  }
  return syncPodcastFeed(context.supabase, context.userId, feed, content);
});
export const refreshPodcastFeed = createServerFn({ method: "POST" }).middleware([requireRadioOwner]).inputValidator(refreshFeedInput).handler(async ({ data, context }) => {
  const feed = await context.supabase.from("podcast_feeds").select("id,url").eq("id", data.id).eq("user_id", context.userId).single();
  if (feed.error) throw new Error("This subscription could not be found.");
  const { readPodcastForImport, syncPodcastFeed } = await import("./podcast-player.server");
  const content = await readPodcastForImport(feed.data.url, data.readerResponse);
  if (!content) return { requiresBrowserRead: true as const, url: feed.data.url };
  return syncPodcastFeed(context.supabase, context.userId, feed.data, content);
});
export const removePodcastFeed = createServerFn({ method: "POST" }).middleware([requireRadioOwner]).inputValidator(feedIdInput).handler(async ({ data, context }) => {
  const result = await context.supabase.from("podcast_feeds").delete().eq("id", data.id).eq("user_id", context.userId);
  if (result.error) throw new Error("The feed could not be removed."); return { message: "Subscription removed. Your existing episodes and clips are kept." };
});
export const listPodcastInbox = createServerFn({ method: "GET" }).middleware([requireRadioOwner]).inputValidator(inboxInput).handler(async ({ data, context }) => {
  setResponseHeader("Cache-Control", "private, no-store");
  const result = await context.supabase.from("episodes").select("*", { count: "exact" }).eq("user_id", context.userId).not("publisher", "is", null).eq("inbox_state", data.state)
    .order("published_at", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false }).range(data.page * 30, data.page * 30 + 29);
  if (result.error) throw new Error("Your podcast inbox could not be loaded.");
  const { episodeForPlayback } = await import("./episode-mapping.server");
  const episodes = []; for (const row of result.data) episodes.push(await episodeForPlayback(context.supabase, row));
  return { episodes, count: result.count ?? 0 };
});
export const curatePodcastEpisode = createServerFn({ method: "POST" }).middleware([requireRadioOwner]).inputValidator(podcastActionInput).handler(async ({ data, context }) => {
  const result = await context.supabase.rpc("curate_podcast_episode", { _episode_id: data.id, _action: data.action });
  if (result.error) throw new Error("Your episode could not be updated. Try again."); return { id: data.id, state: data.action };
});