import { z } from "zod";
export const VOICE_NOTE_MAX_BYTES = 4 * 1024 * 1024;
export const VOICE_NOTE_MAX_SECONDS = 120;
export const voiceNoteInput = z.object({ id: z.string().uuid(), transcript: z.string().trim().min(1).max(8000) });
export function validateVoiceRecording(value: unknown): File {
  if (!(value instanceof File) || !value.size || value.size > VOICE_NOTE_MAX_BYTES || !["audio/webm", "audio/mp4", "audio/ogg", "audio/wav", "audio/mpeg"].includes(value.type.split(";")[0] ?? "")) {
    throw new Error("Use a non-empty audio recording smaller than 4 MB.");
  }
  return value;
}