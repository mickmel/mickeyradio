import { createServerFn } from "@tanstack/react-start";
import { requireRadioOwner } from "./radio-access-middleware";
import { validateVoiceRecording, voiceNoteInput } from "./voice-notes";

export const transcribeVoiceNote = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .inputValidator((value: unknown) => {
    if (!(value instanceof FormData)) throw new Error("Audio upload required.");
    return validateVoiceRecording(value.get("audio"));
  })
  .handler(async ({ data }) => {
    const { transcribeVoiceRecording } = await import("./voice-notes.server");
    return transcribeVoiceRecording(data);
  });

export const keepVoiceNote = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner]).inputValidator(voiceNoteInput)
  .handler(async ({ data, context }) => {
    const { keepVoiceNoteDraft } = await import("./voice-notes.server");
    return keepVoiceNoteDraft(context.supabase, context.userId, data);
  });

export const listVoiceNotes = createServerFn({ method: "GET" })
  .middleware([requireRadioOwner]).handler(async ({ context }) => {
    const result = await context.supabase.from("voice_note_drafts").select("id,transcript,created_at").eq("user_id", context.userId).order("created_at", { ascending: false }).limit(20);
    if (result.error) throw new Error("Your kept notes could not be loaded.");
    return result.data;
  });