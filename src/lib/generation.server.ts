import { generateSpeech, GatewayError } from "@lovable.dev/ai-gateway";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { wavDuration } from "./audio";
export async function createNarration(
  db: SupabaseClient<Database>,
  userId: string,
  input: {
    title: string;
    script: string;
    stationId: string;
    privacy: "general" | "personal" | "confidential";
  },
) {
  const count = await db
    .from("generation_jobs")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", new Date(Date.now() - 3600000).toISOString());
  if (count.error) throw new Error("Could not check your generation budget.");
  if ((count.count ?? 0) >= 5)
    return {
      ok: false,
      message: "You have reached the five-episode hourly limit. Come back in a little while.",
    };
  const { data: job, error } = await db
    .from("generation_jobs")
    .insert({
      user_id: userId,
      station_id: input.stationId,
      title: input.title,
      script: input.script,
      status: "running",
    })
    .select("id")
    .single();
  if (error || !job) throw new Error("Could not start your episode.");
  try {
    const result = await generateSpeech({
      model: "google/gemini-3.1-flash-tts-preview",
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `Read in English as a warm, thoughtful personal radio host, with natural pauses. Read only the following script verbatim.\n\nScript:\n${input.script}`,
            },
          ],
        },
      ],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } },
      },
    });
    const bytes = await result.arrayBuffer();
    if (bytes.byteLength > 10 * 1024 * 1024)
      throw new Error("Your audio exceeded the storage limit.");
    const duration = wavDuration(bytes);
    if (!duration) throw new Error("The provider did not return a supported WAV file.");
    const path = `${userId}/${job.id}.wav`;
    const uploaded = await db.storage
      .from("radio-audio")
      .upload(path, bytes, { contentType: "audio/wav", upsert: false });
    if (uploaded.error) throw uploaded.error;
    const episode = await db
      .from("episodes")
      .insert({
        user_id: userId,
        station_id: input.stationId,
        title: input.title,
        description: "Your original narrated episode.",
        duration_seconds: Math.ceil(duration),
        transcript: input.script,
        audio_path: path,
        privacy: input.privacy,
        is_sample: false,
      })
      .select("id")
      .single();
    if (episode.error) throw episode.error;
    const done = await db
      .from("generation_jobs")
      .update({
        status: "completed",
        episode_id: episode.data.id,
        updated_at: new Date().toISOString(),
      })
      .eq("id", job.id);
    if (done.error) throw done.error;
    return { ok: true, message: "Your original episode is ready in your library." };
  } catch (error) {
    const uncertain = error instanceof GatewayError && error.outcome === "unknown";
    const message = uncertain
      ? "Generation may have started. No automatic retry was made. Check this job before trying again."
      : "Your episode could not be completed. No automatic regeneration was attempted.";
    console.error("Narration job failed", {
      jobId: job.id,
      error: error instanceof GatewayError ? error.toJSON() : String(error),
    });
    await db
      .from("generation_jobs")
      .update({
        status: uncertain ? "unknown" : "failed",
        error_message: message,
        updated_at: new Date().toISOString(),
      })
      .eq("id", job.id);
    return { ok: false, message };
  }
}
