import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireRadioOwner } from "./radio-access-middleware";
import { likedSongsInput, likedSongsImportInput } from "./music-library";
import {
  candidateInput,
  candidateKey,
  musicConfigSchema,
  feedbackInput,
  stationInput,
  generateInput,
  commandInput,
} from "./music";
const listInput = z.object({
  q: z.string().max(100).default(""),
  page: z.number().int().min(1).max(10000).default(1),
  filter: z.string().max(30).default("all"),
  mix: z.string().uuid().optional(),
});
export const getMusic = createServerFn({ method: "GET" })
  .middleware([requireRadioOwner])
  .inputValidator((d) => listInput.parse(d))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    return (await import("./music.server")).readMusic(context.supabase, context.userId, data);
  });
export const startMusicConnect = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .inputValidator((d) => z.object({ origin: z.string().url() }).parse(d))
  .handler(async ({ context, data }) =>
    (await import("./music-spotify.server")).startSpotify(context.userId, data.origin),
  );
export const finishMusicConnect = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .inputValidator((d) => z.object({ state: z.string().regex(/^[\w-]{43}$/) }).parse(d))
  .handler(async ({ context, data }) =>
    (await import("./music-spotify.server")).finishSpotify(context.userId, data.state),
  );
export const disconnectMusic = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .handler(async ({ context }) =>
    (await import("./music-spotify.server")).disconnectSpotify(context.userId),
  );
export const initializeMusic = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .handler(async ({ context }) =>
    (await import("./music.server")).initializeMusic(context.supabase, context.userId),
  );
export const saveMusicPreferences = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .inputValidator((d) => musicConfigSchema.parse(d))
  .handler(async ({ context, data }) => {
    const result = await context.supabase
      .from("music_preferences")
      .upsert({ user_id: context.userId, config: data, updated_at: new Date().toISOString() });
    if (result.error) throw new Error("Music preferences could not be saved.");
    const dirty = await context.supabase.rpc("music_radio_dirty", { p_user: context.userId });
    if (dirty.error) return { saved: true, radio_status: "needs_attention" };
    const refreshed = await (await import("./music-live.server")).refreshLiveMusic(context.supabase, context.userId);
    return { saved: true, radio_status: refreshed.status };
  });
export const addMusicCandidate = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .inputValidator((d) => candidateInput.parse(d))
  .handler(async ({ context, data }) =>
    (await import("./music.server")).addMusic(context.supabase, context.userId, {
      ...data,
      source: "user_input",
      source_id: null,
    }),
  );
export const addMusicBrainz = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const r = await (await import("./music-metadata.server")).musicBrainzRecording(data.id);
    return (await import("./music.server")).addMusic(
      context.supabase,
      context.userId,
      candidateInput.parse({ ...r, category: "discovery" }),
    );
  });
export const searchIndependentMusic = createServerFn({ method: "GET" })
  .middleware([requireRadioOwner])
  .inputValidator((d) => z.object({ q: z.string().trim().min(2).max(200) }).parse(d))
  .handler(async ({ data }) => (await import("./music-metadata.server")).musicBrainzSearch(data.q));
export const searchSpotifyMusic = createServerFn({ method: "GET" })
  .middleware([requireRadioOwner])
  .inputValidator((d) =>
    z
      .object({
        q: z.string().trim().min(2).max(200),
        type: z.enum(["track", "artist", "album"]).default("track"),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) =>
    (await import("./music-spotify.server")).spotifyCatalogSearch(
      context.userId,
      data.q,
      data.type,
    ),
  );
export const resolveMusicCandidate = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid(),
        spotify_id: z
          .string()
          .regex(/^[a-zA-Z0-9]{22}$/)
          .optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const s = await import("./music-spotify.server");
    return data.spotify_id
      ? {
          status: "matched",
          matches: [
            await s.confirmRecording(context.supabase, context.userId, data.id, data.spotify_id),
          ],
        }
      : s.resolveCandidate(context.supabase, context.userId, data.id);
  });
export const generateMusicMix = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .inputValidator((d) => generateInput.parse(d))
  .handler(async ({ context, data }) =>
    (await import("./music.server")).generateMusic(context.supabase, context.userId, data),
  );
export const submitMusicFeedback = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .inputValidator((d) => feedbackInput.parse(d))
  .handler(async ({ context, data }) =>
    (await import("./music-live.server")).applyLiveFeedback(context.supabase, context.userId, data),
  );

export const refreshMusicRadio = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .handler(async ({ context }) =>
    (await import("./music-live.server")).refreshLiveMusic(context.supabase, context.userId),
  );
export const saveMusicStation = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .inputValidator((d) => stationInput.parse(d))
  .handler(async ({ context, data }) => {
    const { id, ...fields } = data;
    if (data.refresh_days) {
      if (!id) throw new Error("Save and publish the station first, then enable refresh.");
      const mapped = await context.supabase
        .from("music_playlist_mappings")
        .select("id")
        .eq("user_id", context.userId)
        .eq("station_id", id)
        .eq("sync_status", "ready")
        .not("spotify_playlist_id", "is", null)
        .maybeSingle();
      if (mapped.error || !mapped.data)
        throw new Error(
          "Publish this station’s private Spotify playlist before enabling automatic refresh.",
        );
    }
    const schedule = {
      next_refresh_at: data.refresh_days
        ? new Date(Date.now() + data.refresh_days * 86400000).toISOString()
        : null,
      refresh_status: data.refresh_days ? "scheduled" : "manual",
      refresh_error: null,
    };
    const r = id
      ? await context.supabase
          .from("music_stations")
          .update({ ...fields, ...schedule })
          .eq("user_id", context.userId)
          .eq("id", id)
          .select("id")
          .single()
      : await context.supabase
          .from("music_stations")
          .insert({ ...fields, ...schedule, user_id: context.userId })
          .select("id")
          .single();
    if (r.error) throw new Error("Station could not be saved.");
    return { id: r.data.id };
  });
export const deleteMusicStation = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const r = await context.supabase
      .from("music_stations")
      .delete()
      .eq("user_id", context.userId)
      .eq("id", data.id);
    if (r.error) throw new Error("Station could not be deleted.");
    return { deleted: true };
  });
export const syncMusicMix = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .inputValidator((d) =>
    z.object({ mix_id: z.string().uuid(), separate: z.boolean().default(false) }).parse(d),
  )
  .handler(async ({ context, data }) =>
    (await import("./music.server")).syncMusic(context.supabase, context.userId, data),
  );
export const getMusicPlayback = createServerFn({ method: "GET" })
  .middleware([requireRadioOwner])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    return (await import("./music.server")).musicPlayback(context.userId);
  });

export const getMusicDevices = createServerFn({ method: "GET" })
  .middleware([requireRadioOwner])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    const { spotifyCall } = await import("./music-spotify.server");
    return z.object({ devices: z.array(z.object({ id: z.string().nullable(), is_restricted: z.boolean(), is_active: z.boolean() })) })
      .parse(await spotifyCall(context.userId, "/me/player/devices")).devices;
  });
export const controlMusicPlayback = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .inputValidator((d) => commandInput.parse(d))
  .handler(async ({ context, data }) =>
    (await import("./music.server")).controlMusic(context.supabase, context.userId, data),
  );
// Only the browser SDK receives the short-lived token; never persist it client-side.
export const getMusicSDKToken = createServerFn({ method: "GET" })
  .middleware([requireRadioOwner])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    return {
      access_token: await (await import("./music-spotify.server")).spotifyAccess(context.userId),
    };
  });
export const exportIndependentMusic = createServerFn({ method: "GET" })
  .middleware([requireRadioOwner])
  .inputValidator((d) => z.object({ page: z.number().int().min(0).max(10000) }).parse(d))
  .handler(async ({ context, data }) =>
    (await import("./music.server")).exportMusicPage(context.supabase, context.userId, data.page),
  );
export const importIndependentMusic = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .inputValidator((d) =>
    z
      .object({
        candidates: z
          .array(
            candidateInput.extend({
              loved: z.boolean().default(false),
              excluded: z.boolean().default(false),
              snoozed_until: z.string().datetime().nullable().default(null),
            }),
          )
          .max(300),
        preferences: musicConfigSchema.optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const rows = data.candidates.map((c) => ({
      ...c,
      source: "csv_import" as const,
      source_id: null,
      user_id: context.userId,
      normalized_key: candidateKey(c.title, c.artist),
    }));
    const unique = [...new Map(rows.map((r) => [r.normalized_key, r])).values()];
    if (unique.length) {
      const r = await context.supabase
        .from("music_candidates")
        .upsert(unique, { onConflict: "user_id,normalized_key", ignoreDuplicates: true });
      if (r.error) throw new Error("Music import could not be saved.");
    }
    if (data.preferences) {
      const r = await context.supabase
        .from("music_preferences")
        .upsert({ user_id: context.userId, config: data.preferences });
      if (r.error) throw new Error("Imported music was saved, but preferences could not be saved.");
    }
    return { imported: unique.length };
  });

export const getMusicConnection = createServerFn({ method: "GET" })
  .middleware([requireRadioOwner])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    return (await import("./music-spotify.server")).musicConnection(context.userId);
  });

export const getSpotifyLikedSongs = createServerFn({ method: "GET" })
  .middleware([requireRadioOwner])
  .inputValidator((d) => likedSongsInput.parse(d))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "private, no-store");
    return (await import("./music-library.server")).readLikedSongs(context.userId, data.offset);
  });

export const importSpotifyLikedSongs = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .inputValidator((d) => likedSongsImportInput.parse(d))
  .handler(async ({ context, data }) =>
    (await import("./music-library.server")).importLikedSongs(context.supabase, context.userId, data),
  );

export const dismissMusicDiscovery = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .inputValidator((d) =>
    z.object({ id: z.string().uuid(), restore: z.boolean().default(false) }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const result = data.restore
      ? await context.supabase
          .from("music_discovery_decisions")
          .delete()
          .eq("user_id", context.userId)
          .eq("source_id", data.id)
      : await context.supabase
          .from("music_discovery_decisions")
          .upsert({ user_id: context.userId, source_id: data.id, decision: "dismissed" });
    if (result.error) throw new Error("Discovery choice could not be saved.");
    return { saved: true };
  });
export const editMusicCandidate = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .inputValidator((d) => candidateInput.extend({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { id, source, source_id, ...fields } = data;
    const original = await context.supabase.from("music_candidates")
      .select("source,source_id").eq("id", id).eq("user_id", context.userId).single();
    if (original.error) throw new Error("Music entry could not be found.");
    const result = await context.supabase
      .from("music_candidates")
      .update({
        ...fields,
        source: original.data.source === "spotify_library" ? "spotify_library" : "user_input",
        source_id: original.data.source === "spotify_library" ? original.data.source_id : null,
        normalized_key: candidateKey(fields.title, fields.artist),
        spotify_id: null,
        spotify_duration_ms: null,
        spotify_explicit: null,
        resolved_at: null,
        resolution_status: "unresolved",
      })
      .eq("id", id)
      .eq("user_id", context.userId)
      .select("id")
      .single();
    if (result.error)
      throw new Error("Music entry could not be edited; check for a duplicate song.");
    return { saved: true };
  });
export const editMusicArtistPreference = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .inputValidator((d) =>
    z.object({ id: z.string().uuid(), action: z.enum(["block", "prefer"]) }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const candidate = await context.supabase
      .from("music_candidates")
      .select("artist")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .single();
    if (candidate.error) throw new Error("Music entry could not be found.");
    const preferences = await (
      await import("./music.server")
    ).readMusicPreferences(context.supabase, context.userId);
    const key = data.action === "block" ? "blocked_artists" : "favorite_artists";
    const config = musicConfigSchema.parse({
      ...preferences,
      [key]: [...new Set([...preferences[key], candidate.data.artist])],
    });
    const result = await context.supabase
      .from("music_preferences")
      .upsert({ user_id: context.userId, config });
    if (result.error) throw new Error("Artist preference could not be saved.");
    const live = await import("./music-live.server");
    const dirty = await context.supabase.rpc("music_radio_dirty", { p_user: context.userId });
    if (dirty.error) return { saved: true, radio_status: "needs_attention" };
    const updated = await live.refreshLiveMusic(context.supabase, context.userId);
    return { saved: true, radio_status: updated.status };
  });
