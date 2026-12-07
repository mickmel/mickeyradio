import type { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { Episode } from "./radio";
import { chapterWalkRequest, chapterWalkBooks, chapterWalkBook, chapterWalkChapter, chapterWalkAudio, chapterWalkSave, chapterWalkEpisodeId, chapterWalkLineup } from "./chapter-walk";
import { boundedText } from "./content-sources.server";
import { fetchSourceResponse } from "./source-fetch.server";
const base = "https://chapterwalk.com/api/public/mickeyradio";
export async function readChapterWalk(input: z.infer<typeof chapterWalkRequest>) {
  const data = chapterWalkRequest.parse(input);
  const key = process.env["CHAPTER_WALK_SHARE_KEY"];
  if (!key) throw new Error("Chapter Walk’s sharing key is not configured.");
  const path = data.kind === "lineup" ? "recommendations" : data.kind === "books" ? "books" : data.kind === "book" ? `books/${data.slug}` : data.kind === "chapter" ? `chapters/${data.id}` : `chapters/${data.id}/audio?mode=${data.mode}`;
  const response = await fetchSourceResponse(`${base}/${path}`, { method: "GET", headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15000) });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(response.status === 401 ? "Chapter Walk did not accept the saved sharing key." : response.status === 404 ? "This Chapter Walk item is not shared or no longer exists." : `Chapter Walk could not complete this read (${response.status}). Try again.`);
  }
  const value: unknown = JSON.parse(await boundedText(response, 750000));
  if (data.kind === "lineup") return { kind: "lineup" as const, lineup: chapterWalkLineup.parse(value) };
  if (data.kind === "books") return { kind: "books" as const, page: chapterWalkBooks.parse(value) };
  if (data.kind === "book") return { kind: "book" as const, page: chapterWalkBook.parse(value) };
  if (data.kind === "chapter") {
    const detail = chapterWalkChapter.parse(value);
    if (detail.chapter.id !== data.id) throw new Error("Chapter Walk returned a different chapter.");
    return { kind: "chapter" as const, detail };
  }
  const audio = chapterWalkAudio.parse(value);
  if (audio.chapterId !== data.id || audio.mode !== data.mode) throw new Error("Chapter Walk returned a different recording.");
  return { kind: "audio" as const, audio };
}
export async function saveChapterWalkRecording(db: SupabaseClient<Database>, owner: string, input: z.infer<typeof chapterWalkSave>): Promise<Episode> {
  const data = chapterWalkSave.parse(input);
  // Re-read both resources: clients supply only identity, mode, and measured duration.
  const [chapter, recording] = await Promise.all([readChapterWalk({ kind: "chapter", id: data.id }), readChapterWalk({ kind: "audio", id: data.id, mode: data.mode })]);
  if (chapter.kind !== "chapter" || recording.kind !== "audio" || !recording.audio.available) throw new Error("No existing recording is available. Nothing was generated.");
  const detail = chapter.detail;
  const episode: Episode = {
    id: await chapterWalkEpisodeId(owner, data.id, data.mode), stationId: "chapter",
    title: `${detail.chapter.book.name} ${detail.chapter.number}${data.mode === "deep" ? " · Deep walk" : " · Chapter walk"}`,
    description: detail.summary, duration: Math.ceil(data.duration), audio: recording.audio.url,
    transcript: recording.audio.script ?? "", privacy: "personal", sample: false, scriptFinal: false,
    audioStatus: "ready", sourceUrl: `https://chapterwalk.com/walk/${detail.chapter.book.slug}`,
  };
  const saved = await db.from("episodes").upsert({
    id: episode.id, user_id: owner, station_id: "chapter", title: episode.title, description: episode.description,
    duration_seconds: episode.duration, audio_url: episode.audio, audio_path: null, audio_status: "ready", script_final: false,
    transcript: episode.transcript, privacy: "personal", is_sample: false, source_url: episode.sourceUrl ?? null,
  }, { onConflict: "id" });
  if (saved.error) throw new Error("The recording could not be added to your private station. Try again.");
  return episode;
}
