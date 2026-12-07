import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/public/listener/v1/clips")({
  server: { handlers: { POST: async ({ request }) => {
    const { handleListener } = await import("@/lib/listener.server");
    return handleListener(request, "clips");
  } } },
});