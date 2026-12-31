// @vitest-environment node
import { expect, it } from "vitest";
import { readPublicPodcast } from "@/lib/podcast-player.server";
const feeds = ["https://feeds.megaphone.fm/david-senra", "https://2bobs.libsyn.com/rss", "https://anchor.fm/s/f39a864/podcast/rss", "https://rss.amperwave.net/v2/feed/audacynetwork/office-ladies"];
for (const url of feeds) it(`reads ${url} in the server runtime`, async () => {
  const feed = await readPublicPodcast(url);
  console.info(JSON.stringify({ url, title: feed.title, episodes: feed.episodes.length, latest: feed.episodes[0]?.publishedAt }));
  expect(feed.episodes).toHaveLength(10);
  expect(feed.episodes.every(e => e.audio.startsWith("https://") && e.guid.trim() === e.guid)).toBe(true);
}, 45000);
