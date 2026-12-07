import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { dailyMixDay, dailyMixEpisodeId, dailyMixSources } from "@/lib/daily-mix";

const sources = vi.hoisted(() => ({ fetch: vi.fn(), owner: vi.fn() }));
vi.mock("@/lib/content-sources.server", () => ({ fetchSource: sources.fetch, requireSourceOwner: sources.owner }));
import { prepareDailyMix } from "@/lib/daily-mix.server";

function database() {
  const rows = new Map<string, Record<string, unknown>>();
  const rpc = vi.fn(async (_name: string, _args: Record<string, unknown>) => ({ data: "job", error: null }));
  const db = {
    from: () => ({
      select: () => { let id = ""; const query = { eq: (column: string, value: string) => { if (column === "id") id = value; return query; }, maybeSingle: async () => ({ data: rows.get(id) ?? null, error: null }) }; return query; },
      upsert: async (row: Record<string, unknown>) => { const id = String(row["id"]); if (!rows.has(id)) rows.set(id, row); return { error: null }; },
    }), rpc,
  } as unknown as SupabaseClient<Database>;
  return { db, rows, rpc };
}

beforeEach(() => {
  sources.fetch.mockReset(); sources.owner.mockReset();
  sources.fetch.mockImplementation(async (source: string) => ({ title: source, script: "Real retrieved source facts only.", stationId: "morning", privacy: ["gmail", "calendar"].includes(source) ? "personal" : "general", links: [] }));
});

describe("Real daily mix", () => {
  it("keeps passenger-safe builds off personal sources and review-first notes", () => {
    expect(dailyMixSources(true)).toEqual(["weather", "technology"]);
    expect(dailyMixSources(false)).toEqual(["calendar", "weather", "technology"]);
  });
  it("uses the owner's Eastern calendar date", () => {
    expect(dailyMixDay(new Date("2026-12-07T00:14:00Z"))).toBe("2026-12-06");
  });
  it("deduplicates by owner, source and day, not just title", async () => {
    const id = await dailyMixEpisodeId("owner", "2026-12-06", "weather");
    expect(await dailyMixEpisodeId("owner", "2026-12-06", "weather")).toBe(id);
    expect(await dailyMixEpisodeId("other", "2026-12-06", "weather")).not.toBe(id);
    expect(await dailyMixEpisodeId("owner", "2026-12-07", "weather")).not.toBe(id);
  });
  it("saves real final scripts and queues only the home worker, reusing an existing edition", async () => {
    const { db, rows, rpc } = database();
    const first = await prepareDailyMix(db, "owner", true);
    const second = await prepareDailyMix(db, "owner", true);
    expect(second.episodeIds).toEqual(first.episodeIds);
    expect(rows.size).toBe(2);
    expect(sources.fetch).toHaveBeenCalledTimes(2);
    expect(sources.fetch).toHaveBeenCalledWith("technology", { headlineLimit: 1 });
    expect(sources.owner).not.toHaveBeenCalled();
    expect([...rows.values()].every(row => row["is_sample"] === false && row["script_final"] === true && row["privacy"] === "general" && row["duration_seconds"] === 0)).toBe(true);
    expect(rpc).toHaveBeenCalledWith("worker_enqueue", expect.objectContaining({ p_priority: "now", p_remake: false }));
  });
  it("reports missing sources without inventing substitutes", async () => {
    const { db, rows } = database();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    sources.fetch.mockRejectedValue(new Error("unavailable"));
    try {
      const result = await prepareDailyMix(db, "owner", true);
      expect(result.episodeIds).toEqual([]);
      expect(result.warnings).toHaveLength(2);
      expect(rows.size).toBe(0);
      expect(log).toHaveBeenCalledWith("Daily mix preparation failed", { source: "weather", stage: "source-read", code: "Error" });
      expect(JSON.stringify(log.mock.calls)).not.toContain("unavailable");
    } finally { log.mockRestore(); }
  });
  it("verifies personal-source ownership before retrieving personal facts", async () => {
    const { db } = database();
    sources.owner.mockRejectedValue(new Error("owner denied"));
    await expect(prepareDailyMix(db, "other", false)).rejects.toThrow("owner denied");
    expect(sources.fetch).not.toHaveBeenCalled();
  });
  it("auto-prepares meeting context only in the private calendar briefing", async () => {
    const privateDb = database();
    await prepareDailyMix(privateDb.db, "owner", false);
    expect(sources.fetch).toHaveBeenCalledWith("calendar", { headlineLimit: 1, meetingContext: true });
    expect([...privateDb.rows.values()].filter(r => r["privacy"] === "personal")).toHaveLength(1);
    sources.fetch.mockClear();
    await prepareDailyMix(database().db, "owner", true);
    expect(sources.fetch.mock.calls.every(([, options]) => !options.meetingContext)).toBe(true);
  });
});
it("scheduled source preparation reuses editions and uses only service-scoped preload enqueueing", async () => {
  const { db, rpc, rows } = database();
  await prepareDailyMix(db,"owner",false,{ source:"calendar",day:"2026-12-07" });
  expect(rows.size).toBe(1);
  expect(sources.owner).toHaveBeenCalledWith(db,"owner");
  expect(rpc).toHaveBeenCalledWith("worker_enqueue_internal",expect.objectContaining({ u:"owner",p_priority:"preload",p_remake:false }));
  expect(rpc.mock.calls.some(([name])=>name==="worker_enqueue")).toBe(false);
});
