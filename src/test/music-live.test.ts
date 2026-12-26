import { beforeEach, describe, expect, it, vi } from "vitest";
import { startLiveMusic, refreshLiveMusic, applyLiveFeedback, readLiveMusic } from "@/lib/music-live.server";
import { generateMusic, syncMusic, controlMusic, rememberMusicSource, readMusicPreferences } from "@/lib/music.server";
import { spotifyCall, MusicError } from "@/lib/music-spotify.server";
import { musicConfigSchema } from "@/lib/music";

const mocks = vi.hoisted(() => ({ admin: null as unknown }));
vi.mock("@/integrations/supabase/client.server", () => ({ get supabaseAdmin() { return mocks.admin; } }));
vi.mock("@/lib/music.server", async (original) => ({ ...await original<typeof import("@/lib/music.server")>(), generateMusic: vi.fn(), syncMusic: vi.fn(), controlMusic: vi.fn(), rememberMusicSource: vi.fn(), readMusicPreferences: vi.fn() }));
vi.mock("@/lib/music-spotify.server", async (original) => ({ ...await original<typeof import("@/lib/music-spotify.server")>(), spotifyCall: vi.fn() }));
const owner = "00000000-0000-4000-8000-000000000001";
const station = "00000000-0000-4000-8000-000000000002";
const mixId = "00000000-0000-4000-8000-000000000003";
const candidateId = "00000000-0000-4000-8000-000000000004";
const mappingId = "00000000-0000-4000-8000-000000000005";
const claimId = "00000000-0000-4000-8000-000000000006";
const spotifyId = "a".repeat(22);
const selected = { id: candidateId, title: "Fixture song", artist: "Fixture artist", category: "favorite" as const, reason: "Explicit favorite", relaxed: [], duration_ms: 180000, duration_source: "spotify" as const };
function fixture(tracks = [selected]) {
  const mapping: Record<string, unknown> = { id: mappingId, user_id: owner, station_id: station, mix_id: mixId, spotify_playlist_id: "fixture-playlist", sync_status: "ready", radio_enabled: true, radio_revision: 0, radio_applied_revision: 0, radio_claim_id: claimId, radio_tail_track: null, radio_error: null };
  const candidates = [selected, { ...selected, id: "00000000-0000-4000-8000-000000000007", title: "Another favorite" }].map(t => ({ ...t, user_id: owner, spotify_id: t.id === candidateId ? spotifyId : "b".repeat(22), album: "", genres: [], moods: [], decade: null, loved: false, excluded: false, snoozed_until: null, explicit_content: false, spotify_explicit: false, source: "user_input", source_id: null, resolution_status: "matched", resolved_at: "2020-01-01T00:00:00Z", selected_count: 0, last_selected_at: null }));
  const eq = vi.fn();
  const rpc = vi.fn(async (name: string, args?: Record<string, unknown>) => {
    if (name === "music_radio_claim") { if (mapping["sync_status"] !== "ready") return { data: null, error: null }; mapping["sync_status"] = "syncing"; return { data: { ...mapping }, error: null }; }
    if (name === "music_radio_dirty") mapping["radio_revision"] = Number(mapping["radio_revision"]) + 1;
    if (name === "music_apply_feedback" && args?.["p_action"] === "down") candidates[0]!.excluded = true;
    if (name === "music_save_mix") return { data: mixId, error: null };
    return { data: null, error: null };
  });
  const db = { rpc, from: (table: string) => {
    const row: Record<string, unknown> = table === "music_playlist_mappings" ? mapping : table === "music_candidates" ? candidates[0]! : table === "music_mixes" ? { id: mixId, user_id: owner, tracks } : { id: station, user_id: owner, config: musicConfigSchema.parse({}) };
    const filters: [string, unknown][] = []; let changes: Record<string, unknown> | null = null;
    const run = async () => { const matches = filters.every(([key, value]) => row[key] === value); if (matches && changes) Object.assign(row, changes); return { data: matches ? row : null, error: null }; };
    const q = { order: () => q, in: () => q, select: () => q, eq: (key: string, value: unknown) => { eq(key, value); filters.push([key, value]); return q; }, limit: () => q, upsert: () => q, update: (fields: Record<string, unknown>) => { changes = fields; return q; }, single: run, maybeSingle: run, then: (resolve: (value: unknown) => unknown) => table === "music_candidates" ? Promise.resolve({ data: candidates, error: null }).then(resolve) : run().then(resolve) };
    return q;
  } };
  return { db, rpc, mapping, eq };
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(readMusicPreferences).mockResolvedValue(musicConfigSchema.parse({}));
  vi.mocked(generateMusic).mockResolvedValue({ id: mixId, tracks: [selected], duration_ms: 180000 } as never);
  vi.mocked(syncMusic).mockResolvedValue({ playlist_id: "fixture-playlist", url: "https://open.spotify.com/playlist/fixture-playlist", tracks: 1 });
  vi.mocked(controlMusic).mockResolvedValue({ ok: true });
  vi.mocked(spotifyCall).mockResolvedValue({ context: { uri: "spotify:playlist:fixture-playlist" }, item: { id: spotifyId }, is_playing: true, device: { id: "fixture-device" } });
});
describe("one-step evolving music", () => {
  it("handles generation and delivery before Play, using the stable owner station", async () => {
    const f = fixture(); mocks.admin = f.db;
    await startLiveMusic(f.db as never, owner, {});
    expect(generateMusic).toHaveBeenCalledWith(f.db, owner, { station_id: station, ready_only: true });
    expect(syncMusic).toHaveBeenCalledWith(f.db, owner, { mix_id: mixId, separate: false });
    expect(vi.mocked(syncMusic).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(controlMusic).mock.invocationCallOrder[0]!);
    expect(f.rpc).toHaveBeenCalledWith("music_radio_activate", { p_user: owner, p_mix: mixId });
  });
  it("disables shuffle before starting a freshly prepared radio mix", async () => {
    const f = fixture(); mocks.admin = f.db;
    await startLiveMusic(f.db as never, owner, {});
    expect(spotifyCall).toHaveBeenCalledWith(owner, "/me/player/shuffle?state=false", { method: "PUT" });
    expect(vi.mocked(spotifyCall).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(controlMusic).mock.invocationCallOrder[0]!);
  });
  it("targets the chosen device before fresh radio playback", async () => {
    const f = fixture(); mocks.admin = f.db;
    vi.mocked(spotifyCall).mockResolvedValue({ context: null });
    await startLiveMusic(f.db as never, owner, { station_id: station, device_id: "new-device" });
    expect(spotifyCall).toHaveBeenCalledWith(owner, "/me/player/shuffle?state=false&device_id=new-device", { method: "PUT" });
    expect(vi.mocked(spotifyCall).mock.invocationCallOrder.at(-1)).toBeLessThan(vi.mocked(controlMusic).mock.invocationCallOrder[0]!);
  });
  it.each([false, true])("continues radio playback after shuffle fails (handoff: %s)", async handoff => {
    const f = fixture(); mocks.admin = f.db;
    vi.mocked(spotifyCall).mockImplementation(async (_owner, path) => {
      if (path.startsWith("/me/player/shuffle?")) throw new MusicError(503, "unavailable", "Shuffle unavailable");
      return { context: { uri: "spotify:playlist:fixture-playlist" } };
    });
    expect(await startLiveMusic(f.db as never, owner, { station_id: station, ...(handoff ? { device_id: "new-device" } : {}) })).toEqual({ ok: true, mix_id: mixId });
    if (handoff) expect(spotifyCall).toHaveBeenCalledWith(owner, "/me/player", { method: "PUT", body: JSON.stringify({ device_ids: ["new-device"], play: true }) });
    else expect(controlMusic).toHaveBeenCalled();
  });
  it("records music after handing an already-playing Supermix to another device", async () => {
    const f = fixture(); mocks.admin = f.db;
    await startLiveMusic(f.db as never, owner, { station_id: station, device_id: "new-device" });
    expect(rememberMusicSource).toHaveBeenCalledWith(f.db, owner);
    expect(vi.mocked(spotifyCall).mock.invocationCallOrder.at(-1)).toBeLessThan(vi.mocked(rememberMusicSource).mock.invocationCallOrder[0]!);
    expect(generateMusic).not.toHaveBeenCalled();
    expect(spotifyCall).toHaveBeenNthCalledWith(2, owner, "/me/player/shuffle?state=false&device_id=new-device", { method: "PUT" });
    expect(spotifyCall).toHaveBeenNthCalledWith(3, owner, "/me/player", { method: "PUT", body: JSON.stringify({ device_ids: ["new-device"], play: true }) });
  });
  it.each(["up", "unlike", "down", "love", "snooze", "exclude", "restore", "familiar", "discovery"])("%s feedback saves without generating or rewriting a playlist", async action => {
    const f = fixture(); mocks.admin = f.db;
    expect(await applyLiveFeedback(f.db as never, owner, { id: candidateId, action, days: 30 })).toEqual({ saved: true, radio_status: "saved" });
    expect(f.rpc).toHaveBeenCalledWith("music_apply_feedback", { p_user: owner, p_candidate: candidateId, p_action: action, p_days: 30 });
    expect(f.rpc).toHaveBeenCalledWith("music_radio_dirty", { p_user: owner });
    expect(f.rpc).not.toHaveBeenCalledWith("music_radio_claim", expect.anything());
    expect(generateMusic).not.toHaveBeenCalled();
    expect(syncMusic).not.toHaveBeenCalled();
    expect(f.mapping["sync_status"]).toBe("ready");
  });
  it("can skip a disliked current song only on this app's active playlist and device", async () => {
    const f = fixture(); mocks.admin = f.db;
    await applyLiveFeedback(f.db as never, owner, { id: candidateId, action: "down", days: 30 });
    expect(controlMusic).toHaveBeenCalledExactlyOnceWith(f.db, owner, { command: "next", device_id: "fixture-device" });
  });
  it("finishes the current song when immediate dislike skipping is off", async () => {
    const f = fixture(); mocks.admin = f.db;
    vi.mocked(readMusicPreferences).mockResolvedValue(musicConfigSchema.parse({ skip_disliked: false }));
    await applyLiveFeedback(f.db as never, owner, { id: candidateId, action: "down", days: 30 });
    expect(controlMusic).not.toHaveBeenCalled();
  });
  it("never skips or takes over an unrelated Spotify context", async () => {
    const f = fixture(); mocks.admin = f.db;
    vi.mocked(spotifyCall).mockResolvedValue({ context: { uri: "spotify:playlist:unrelated" }, item: { id: spotifyId }, is_playing: true });
    await applyLiveFeedback(f.db as never, owner, { id: candidateId, action: "down", days: 30 });
    expect(controlMusic).not.toHaveBeenCalled();
    expect(generateMusic).not.toHaveBeenCalled();
  });
  it("does not turn Skip into a preference or live rebuild", async () => {
    const f = fixture(); mocks.admin = f.db;
    await applyLiveFeedback(f.db as never, owner, { id: candidateId, action: "skip", days: 30 });
    expect(f.rpc).toHaveBeenCalledTimes(1);
    expect(generateMusic).not.toHaveBeenCalled();
  });
  it("preserves uncertain delivery and saved feedback without replaying mutations", async () => {
    const f = fixture(); mocks.admin = f.db;
    vi.mocked(syncMusic).mockImplementation(async () => { f.mapping["sync_status"] = "uncertain"; throw new MusicError(503, "provider_uncertain", "Unconfirmed fixture"); });
    expect(await applyLiveFeedback(f.db as never, owner, { id: candidateId, action: "up", days: 30 })).toMatchObject({ saved: true, radio_status: "saved" });
    expect(await refreshLiveMusic(f.db as never, owner)).toEqual({ status: "needs_attention" });
    expect(f.mapping["sync_status"]).toBe("uncertain");
    expect(await refreshLiveMusic(f.db as never, owner)).toEqual({ status: "inactive_or_busy" });
    expect(syncMusic).toHaveBeenCalledTimes(1);
  });
  it("refills near the end only in the active context and does not repeatedly refill the same tail", async () => {
    const f = fixture(); mocks.admin = f.db;
    expect((await readLiveMusic(owner, spotifyId, "spotify:playlist:fixture-playlist", true)).should_refresh).toBe(true);
    expect((await readLiveMusic(owner, spotifyId, "spotify:playlist:unrelated", true)).should_refresh).toBe(false);
    f.mapping["radio_tail_track"] = spotifyId;
    expect((await readLiveMusic(owner, spotifyId, "spotify:playlist:fixture-playlist", true)).should_refresh).toBe(false);
    expect(f.eq).toHaveBeenCalledWith("user_id", owner);
  });
  it("does not refresh mid-lineup after feedback, but refreshes near the end", async () => {
    const f = fixture(Array.from({ length: 6 }, (_, i) => ({ ...selected, id: i === 0 ? candidateId : `00000000-0000-4000-8000-${String(i + 10).padStart(12, "0")}` }))); mocks.admin = f.db;
    await applyLiveFeedback(f.db as never, owner, { id: candidateId, action: "up", days: 30 });
    expect(f.mapping["radio_revision"]).toBe(1);
    expect((await readLiveMusic(owner, spotifyId, "spotify:playlist:fixture-playlist", true)).should_refresh).toBe(false);
    const late = fixture(); mocks.admin = late.db;
    await applyLiveFeedback(late.db as never, owner, { id: candidateId, action: "up", days: 30 });
    expect((await readLiveMusic(owner, spotifyId, "spotify:playlist:fixture-playlist", true)).should_refresh).toBe(true);
    late.mapping["sync_status"] = "syncing";
    expect((await readLiveMusic(owner, spotifyId, "spotify:playlist:fixture-playlist", true)).should_refresh).toBe(false);
  });
  it("claims a near-end refresh even without new feedback", async () => {
    const f = fixture(); mocks.admin = f.db;
    expect(f.mapping["radio_revision"]).toBe(f.mapping["radio_applied_revision"]);
    expect((await readLiveMusic(owner, spotifyId, "spotify:playlist:fixture-playlist", true)).should_refresh).toBe(true);
    expect(await refreshLiveMusic(f.db as never, owner)).toEqual({ status: "updated", mix_id: mixId });
    expect(syncMusic).toHaveBeenCalledOnce();
  });
  it("the next explicit rebuild excludes the disliked song using saved feedback", async () => {
    const f = fixture(); mocks.admin = f.db;
    await applyLiveFeedback(f.db as never, owner, { id: candidateId, action: "down", days: 30 });
    expect(controlMusic).toHaveBeenCalledExactlyOnceWith(f.db, owner, { command: "next", device_id: "fixture-device" });
    expect(syncMusic).not.toHaveBeenCalled();
    const actual = await vi.importActual<typeof import("@/lib/music.server")>("@/lib/music.server");
    vi.mocked(generateMusic).mockImplementation(actual.generateMusic);
    expect(await refreshLiveMusic(f.db as never, owner)).toEqual({ status: "updated", mix_id: mixId });
    const rebuilt = await vi.mocked(generateMusic).mock.results[0]!.value;
    expect(rebuilt.tracks.map((t: { id: string }) => t.id)).toEqual(["00000000-0000-4000-8000-000000000007"]);
    expect(syncMusic).toHaveBeenCalledOnce();
    expect(controlMusic).toHaveBeenCalledTimes(1);
  });
  it("preserves skip_unconfirmed after a failed skip without rebuilding", async () => {
    const f = fixture(); mocks.admin = f.db;
    vi.mocked(controlMusic).mockRejectedValue(new Error("Skip unavailable"));
    expect(await applyLiveFeedback(f.db as never, owner, { id: candidateId, action: "down", days: 30 })).toEqual({ saved: true, radio_status: "skip_unconfirmed" });
    expect(controlMusic).toHaveBeenCalledTimes(1);
    expect(syncMusic).not.toHaveBeenCalled();
  });
  it("preserves needs_attention after bookkeeping fails without rebuilding", async () => {
    const f = fixture(); mocks.admin = f.db;
    f.rpc.mockImplementation(async name => ({ data: null, error: name === "music_radio_dirty" ? { message: "Unavailable" } : null }) as never);
    expect(await applyLiveFeedback(f.db as never, owner, { id: candidateId, action: "up", days: 30 })).toEqual({ saved: true, radio_status: "needs_attention" });
    expect(syncMusic).not.toHaveBeenCalled();
  });
});
