import { transcribeAudio, GatewayError } from "@lovable.dev/ai-gateway";
import { z } from "zod";
import { validateVoiceRecording, voiceNoteInput } from "./voice-notes";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
export async function keepVoiceNoteDraft(db: SupabaseClient<Database>, userId: string, input: z.infer<typeof voiceNoteInput>) {
  const data = voiceNoteInput.parse(input);
  const saved = await db.from("voice_note_drafts").upsert({ id: data.id, user_id: userId, transcript: data.transcript }, { onConflict: "id" }).select("id,transcript,created_at").single();
  if (saved.error) throw new Error("Your note could not be kept. Its text is still here; try saving again.");
  return saved.data;
}
export async function transcribeVoiceRecording(file: File) {
  validateVoiceRecording(file);
  try {
    const result = await transcribeAudio({ model: "openai/gpt-transcribe", file, language: "en" });
    const transcript = z.string().trim().min(1).max(8000).safeParse(typeof result === "string" ? result : result.text);
    if (!transcript.success) return { ok: false as const, message: "No usable speech was returned. Keep the recording or type your note below." };
    return { ok: true as const, transcript: transcript.data };
  } catch (error) {
    // No audio, transcript, credentials or upstream bodies in logs.
    console.error("Voice transcription failed", { code: error instanceof GatewayError ? error.code : "application", outcome: error instanceof GatewayError ? error.outcome : "unknown" });
    return { ok: false as const, message: error instanceof GatewayError && error.outcome === "unknown"
      ? "Transcription may have started, but the result is unknown. Your recording remains here; retrying may incur another charge."
      : "Transcription could not finish. Your recording remains here; you can retry or type your note." };
  }
}