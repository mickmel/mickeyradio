import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/public/listener/v1/music/$action")({
  server: {
    handlers: {
      GET: async ({ request, params }) =>
        (await import("@/lib/music-listener.server")).handleMusicListener(request, params.action),
      POST: async ({ request, params }) =>
        (await import("@/lib/music-listener.server")).handleMusicListener(request, params.action),
    },
  },
});
