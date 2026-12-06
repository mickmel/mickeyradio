import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
export const generateEpisode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      title: z.string().trim().min(1).max(120),
      script: z.string().trim().min(20).max(1800),
      stationId: z.enum(["morning", "chapter", "brain", "curiosity", "people", "technology"]),
      privacy: z.enum(["general", "personal", "confidential"]),
    }),
  )
  .handler(async ({ data, context }) => {
    const { createNarration } = await import("./generation.server");
    return createNarration(context.supabase, context.userId, data);
  });
