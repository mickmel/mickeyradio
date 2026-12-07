import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireRadioOwner } from "./radio-access-middleware";

export const buildDailyMix = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .inputValidator(z.object({ passengerSafe: z.boolean() }))
  .handler(async ({ data, context }) => {
    const { prepareDailyMix } = await import("./daily-mix.server");
    return prepareDailyMix(context.supabase, context.userId, data.passengerSafe);
  });