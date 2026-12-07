import { createServerFn } from "@tanstack/react-start";
import { requireRadioOwner } from "./radio-access-middleware";
export const importPlanetMoney = createServerFn({ method: "POST" })
  .middleware([requireRadioOwner])
  .handler(async ({ context }) => {
    const { importPodcast } = await import("./podcasts.server");
    return importPodcast(context.supabase, context.userId);
  });
