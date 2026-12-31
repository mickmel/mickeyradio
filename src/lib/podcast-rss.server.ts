import { XMLParser, XMLValidator } from "fast-xml-parser";
import { z } from "zod";
import { parsePodcastResponse, publicPodcastUrl } from "./podcast-player";

export class PodcastRssFailure extends Error {
  constructor(public readonly stage: string, public readonly status?: number) {
    super("The public podcast feed could not be read.");
  }
  get reason() { return this.stage + (this.status === undefined ? "" : `:${this.status}`); }
}
const cap = 3000000;
// Ignore markup-shaped text inside CDATA/comments, including a partial final block.
function completeItems(xml: string) {
  const tokens = /<!\[CDATA\[(?:[\s\S]*?\]\]>|[\s\S]*$)|<!--(?:[\s\S]*?-->|[\s\S]*$)|<item\b[^>]*>|<\/item\s*>/g;
  const items: string[] = []; let start = -1, first = -1, end = 0;
  for (const match of xml.matchAll(tokens)) {
    if (/^<item\b/.test(match[0])) { start = match.index; if (first < 0) first = start; }
    else if (/^<\/item/.test(match[0]) && start >= 0) {
      end = match.index + match[0].length; items.push(xml.slice(start, end)); start = -1;
      if (items.length === 15) break;
    }
  }
  return { items, first, end };
}
export async function readPodcastXml(response: Response) {
  if (!response.body) throw new PodcastRssFailure("direct_body");
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let xml = "", bytes = 0;
  try {
    while (bytes < cap) {
      const next = await reader.read();
      if (next.done) { xml += decoder.decode(); break; }
      const remaining = cap - bytes;
      xml += decoder.decode(next.value.subarray(0, remaining), { stream: true });
      bytes += Math.min(remaining, next.value.byteLength);
      if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new PodcastRssFailure("direct_declaration");
      if (completeItems(xml).items.length === 15) break;
    }
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new PodcastRssFailure("direct_declaration");
  const complete = completeItems(xml);
  if (!complete.items.length) throw new PodcastRssFailure("direct_items");
  const bounded = xml.slice(0, complete.first) + complete.items.join("") + "</channel></rss>";
  return parsePodcastXml(bounded);
}
const record = z.record(z.string(), z.unknown());
function text(value: unknown): string {
  if (typeof value === "string") return value.trim();
  const object = record.safeParse(value);
  return object.success ? text(object.data["#text"]) : "";
}
export function parsePodcastXml(xml: string) {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml) || XMLValidator.validate(xml) !== true) throw new PodcastRssFailure("direct_parse");
  try {
    const raw: unknown = new XMLParser({ ignoreAttributes: false, parseTagValue: false, parseAttributeValue: false,
      isArray: name => name === "item" || name === "enclosure" }).parse(xml);
    const channel = z.object({ rss: z.object({ channel: record }) }).parse(raw).rss.channel;
    const image = record.safeParse(channel["itunes:image"]);
    const normalImage = record.safeParse(channel["image"]);
    const items = z.array(z.unknown()).parse(channel["item"] ?? []).slice(0, 15).flatMap(value => {
      const result = record.safeParse(value); if (!result.success) return [];
      const e = result.data;
      const enclosures = z.array(record).safeParse(e["enclosure"]);
      const audio = enclosures.success ? enclosures.data.find(a => !text(a["@_type"]) || text(a["@_type"]).startsWith("audio/") || text(a["@_type"]) === "application/octet-stream") : undefined;
      if (!audio) return [];
      const artwork = record.safeParse(e["itunes:image"]);
      const date = Date.parse(text(e["pubDate"]));
      return [{ title: text(e["title"]), guid: text(e["guid"]), link: text(e["link"]),
        pubDate: Number.isFinite(date) ? new Date(date).toISOString() : "",
        description: text(e["description"]) || text(e["content:encoded"]), thumbnail: artwork.success ? text(artwork.data["@_href"]) : "",
        enclosure: { link: text(audio["@_url"]), type: text(audio["@_type"]), duration: text(e["itunes:duration"]) } }];
    });
    return parsePodcastResponse({ status: "ok", feed: { title: text(channel["title"]),
      image: image.success ? text(image.data["@_href"]) : normalImage.success ? text(normalImage.data["url"]) : "" }, items });
  } catch (error) { if (error instanceof PodcastRssFailure) throw error; throw new PodcastRssFailure("direct_parse"); }
}
export async function readDirectPodcast(url: string) {
  const signal = AbortSignal.timeout(20000);
  let current = publicPodcastUrl(url);
  for (let hop = 0; hop <= 5; hop++) {
    let response: Response;
    try { response = await fetch(current, { signal, redirect: "manual", credentials: "omit",
      headers: { "User-Agent": "MickeyRadio/1.0", Accept: "application/rss+xml, application/xml, text/xml" } }); }
    catch { throw new PodcastRssFailure("direct_request"); }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location"); await response.body?.cancel();
      if (!location || hop === 5) throw new PodcastRssFailure("direct_redirect", response.status);
      try { current = publicPodcastUrl(new URL(location, current).toString()); }
      catch { throw new PodcastRssFailure("direct_redirect", response.status); }
      continue;
    }
    if (!response.ok) { await response.body?.cancel(); throw new PodcastRssFailure("direct_response", response.status); }
    try {
      const content = await readPodcastXml(response);
      if (!content.episodes.length) throw new PodcastRssFailure("direct_items");
      return content;
    } catch (error) { if (error instanceof PodcastRssFailure) throw error; throw new PodcastRssFailure("direct_body"); }
  }
  throw new PodcastRssFailure("direct_redirect");
}