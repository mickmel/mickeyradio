import { createServerFn } from "@tanstack/react-start";
import { requireRadioOwner } from "./radio-access-middleware";
import {
  remakeEpisodeId,
  feedbackDimension,
  feedbackInput,
  preparationInput,
  remakeInput,
} from "./radio-editorial";
export const saveContentFeedback = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .inputValidator(feedbackInput)
  .handler(async ({ data, context }) => {
    const episode = await context.supabase
      .from("episodes")
      .select("id,station_id")
      .eq("id", data.episodeId)
      .eq("user_id", context.userId)
      .eq("is_sample", false)
      .is("publisher", null)
      .single();
    if (episode.error) throw new Error("This recording cannot receive feedback.");
    const result = await context.supabase
      .from("radio_content_feedback")
      .upsert({
        user_id: context.userId,
        episode_id: episode.data.id,
        station_id: episode.data.station_id,
        dimension: feedbackDimension(data.value),
        value: data.value,
        updated_at: new Date().toISOString(),
      });
    if (result.error) throw new Error("Feedback could not be saved.");
    return { ok: true };
  });
export const savePreparationPreferences = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .inputValidator(preparationInput)
  .handler(async ({ data, context }) => {
    const result = await context.supabase
      .from("radio_preparation_preferences")
      .upsert({
        user_id: context.userId,
        minutes: [...new Set(data.minutes)].sort((a, b) => a - b),
        updated_at: new Date().toISOString(),
      });
    if (result.error) throw new Error("Preparation choices could not be saved.");
    return { ok: true };
  });
export const remakeStationEdition = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .inputValidator(remakeInput)
  .handler(async ({ data, context }) => {
    const episode = await context.supabase
      .from("episodes")
      .select("station_id")
      .eq("id", data.episodeId)
      .eq("user_id", context.userId)
      .eq("is_sample", false)
      .is("publisher", null)
      .single();
    const station = episode.data?.station_id;
    if (
      episode.error ||
      (station !== "brain" &&
        station !== "spanish" &&
        station !== "curiosity" &&
        station !== "people" &&
        station !== "technology")
    )
      throw new Error(
        "Only generated station editions can be rewritten. Chapter Walk keeps its original recordings.",
      );
    const { prepareStationProgram } = await import("./station-programs.server");
    return prepareStationProgram(
      context.supabase,
      context.userId,
      station,
      false,
      "now",
      await remakeEpisodeId(context.userId, data.episodeId, data.requestId),
    );
  });
