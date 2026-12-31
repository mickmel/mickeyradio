// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { readDirectPodcast, readPodcastXml, parsePodcastXml } from "@/lib/podcast-rss.server";
import { readPublicPodcast, syncPodcastFeed, PodcastReaderUnavailable } from "@/lib/podcast-player.server";
import { parsePodcastResponse, podcastSourceGuid, podcastCheckStale } from "@/lib/podcast-player";
import { finishPodcastRefresh } from "@/lib/podcast-refresh.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
const url = "https://feed.example.com/rss";
const header = '<rss xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel><title><![CDATA[A & B]]></title><itunes:image href="https://images.example.com/show.jpg"/>';
const item = (n = 1) => `<item><title><![CDATA[Episode ${n}]]></title><guid isPermaLink="false">  guid-${n}  </guid><description><![CDATA[<p>Good &amp; useful</p>]]></description><pubDate>Thu, 31 Dec 2026 10:00:00 -0500</pubDate><itunes:duration>20:18</itunes:duration><enclosure url="https://audio.example.com/${n}.mp3" type="audio/mpeg"/></item>`;
const xml = header + item() + '</channel></rss>';
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
describe("Guarded direct RSS", () => {
  it("handles CDATA, attributed trimmed GUIDs, single items, artwork and actual timezone", () => {
    expect(parsePodcastXml(xml)).toMatchObject({ title: "A & B", episodes: [{ guid: "guid-1", duration: 1218, publishedAt: "2026-12-31T15:00:00.000Z", description: "Good & useful", artwork: "https://images.example.com/show.jpg" }] });
  });
  it("does not count an item close inside CDATA", async () => {
    const text = xml.replace('Good &amp; useful', 'fake </item><item> text');
    expect((await readPodcastXml(new Response(text))).episodes).toHaveLength(1);
  });
  it("follows relative and public redirects with the same timeout and no credentials", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 301, headers: { location: "/new" } })).mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "https://other.example.com/rss" } })).mockResolvedValueOnce(new Response(xml)); vi.stubGlobal("fetch", fetch);
    expect((await readDirectPodcast(url)).episodes).toHaveLength(1);
    expect(fetch.mock.calls.map(c => c[0])).toEqual([url, "https://feed.example.com/new", "https://other.example.com/rss"]);
    const signal = fetch.mock.calls[0]?.[1].signal;
    for (const call of fetch.mock.calls) expect(call[1]).toEqual(expect.objectContaining({ signal, credentials: "omit", redirect: "manual", headers: { "User-Agent": "MickeyRadio/1.0", Accept: "application/rss+xml, application/xml, text/xml" } }));
  });
  it.each(["https://127.0.0.1/rss", "https://[::1]/rss", "https://service.internal/rss", "http://public.example.com/rss", "https://user:password@public.example.com/rss"])("rejects unsafe redirect %s before contacting it", async location => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 302, headers: { location } })); vi.stubGlobal("fetch", fetch);
    await expect(readDirectPodcast(url)).rejects.toMatchObject({ stage: "direct_redirect", status: 302 }); expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("allows five redirects but rejects a sixth", async () => {
    const fetch = vi.fn().mockImplementation(async () => new Response(null, { status: 302, headers: { location: "/again" } })); vi.stubGlobal("fetch", fetch);
    await expect(readDirectPodcast(url)).rejects.toMatchObject({ stage: "direct_redirect" }); expect(fetch).toHaveBeenCalledTimes(6);
  });
  it("cancels a huge declared feed after fifteen complete items, returning latest ten", async () => {
    const cancel = vi.fn(), pull = vi.fn(); let n = 0;
    const stream = new ReadableStream<Uint8Array>({ pull(controller) { pull(); controller.enqueue(new TextEncoder().encode(n++ === 0 ? header + Array.from({ length: 15 }, (_, i) => item(i + 1)).join('') : 'x'.repeat(1000000))); }, cancel }, { highWaterMark: 0 });
    const result = await readPodcastXml(new Response(stream, { headers: { "content-length": "9900000" } }));
    expect(result.episodes).toHaveLength(10); expect(pull).toHaveBeenCalledTimes(1); expect(cancel).toHaveBeenCalledTimes(1);
  });
  it("uses complete items at the byte cap and discards an incomplete trailing item", async () => {
    const cancel = vi.fn(); let n = 0;
    const stream = new ReadableStream<Uint8Array>({ pull(c) { c.enqueue(new TextEncoder().encode(n++ === 0 ? header + item() + '<item><description>' : 'x'.repeat(1000000))); }, cancel }, { highWaterMark: 0 });
    expect((await readPodcastXml(new Response(stream))).episodes).toHaveLength(1); expect(cancel).toHaveBeenCalledTimes(1); expect(n).toBe(4);
  });
  it.each(['<!DOCTYPE rss>', '<!ENTITY x "bad">'])("rejects declarations %s", async declaration => { await expect(readPodcastXml(new Response(declaration + xml))).rejects.toMatchObject({ stage: "direct_declaration" }); });
  it("falls back to rss2json without contacting any enclosure", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 429 })).mockResolvedValueOnce(new Response(JSON.stringify({ status: "ok", feed: { title: "A & B" }, items: [{ title: "Episode 1", guid: "guid-1", enclosure: { link: "https://audio.example.com/1.mp3" } }] }))); vi.stubGlobal("fetch", fetch);
    expect((await readPublicPodcast(url)).episodes[0]?.guid).toBe("guid-1"); expect(fetch).toHaveBeenCalledTimes(2); expect(String(fetch.mock.calls[1]?.[0])).toContain("https://api.rss2json.com/");
  });
  it("does not duplicate episodes imported by rss2json, even after a redirect", async () => {
    const old = parsePodcastResponse({ status: "ok", feed: { title: "A & B" }, items: [{ title: "Episode 1", guid: "guid-1", enclosure: { link: "https://audio.example.com/1.mp3" } }] });
    const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "https://other.example.com/rss" } })).mockResolvedValueOnce(new Response(xml)); vi.stubGlobal("fetch", fetch);
    const chain = { select: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn().mockResolvedValue({ data: { id: "saved", podcast_feed_id: "feed" }, error: null }), insert: vi.fn(), update: vi.fn(), then: (resolve: (v: object) => void) => resolve({ error: null }) };
    chain.select.mockReturnValue(chain); chain.eq.mockReturnValue(chain); chain.update.mockReturnValue(chain);
    const db = { from: vi.fn().mockReturnValue(chain) } as unknown as SupabaseClient<Database>;
    expect(await syncPodcastFeed(db, "owner", { id: "feed", url })).toMatchObject({ added: 0 });
    expect(chain.eq).toHaveBeenCalledWith("source_guid", podcastSourceGuid(url, old.episodes[0]!.guid)); expect(chain.insert).not.toHaveBeenCalled();
  });
  it("stores only safe stage/status failures and retains task lease completion", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => new Response('private provider content', { status: 429 })));
    const rpc = vi.fn().mockResolvedValue({ data: true, error: null });
    const db = { rpc } as unknown as SupabaseClient<Database>;
    expect(await finishPodcastRefresh(db, { id: "task", lease: "lease", owner_id: "owner", feed_id: "feed", feed_url: url })).toEqual({ ok: false });
    expect(rpc).toHaveBeenCalledWith("finish_podcast_refresh_with_reason", { p_id: "task", p_lease: "lease", p_ok: false, p_reason: "direct_response:429;reader_response:429" });
    expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain(url);
    expect(new PodcastReaderUnavailable("safe").reason).toBe("reader_request");
  });
  it("warns only after more than two days since success, or if never checked", () => {
    const now = Date.parse("2026-12-31T12:00:00Z");
    expect(podcastCheckStale("2026-12-29T12:00:00Z", now)).toBe(false); expect(podcastCheckStale("2026-12-29T11:59:59Z", now)).toBe(true); expect(podcastCheckStale(null, now)).toBe(true);
  });
});
