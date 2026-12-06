import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
export const importPlanetMoney = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { importPodcast } = await import("./podcasts.server");
    return importPodcast(context.supabase, context.userId);
  });
