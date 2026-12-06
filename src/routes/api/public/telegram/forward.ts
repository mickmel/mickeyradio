import { createFileRoute } from "@tanstack/react-router";
export const Route = createFileRoute("/api/public/telegram/forward")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { acceptsForwarding, receiveForwardedUpdate } = await import("@/lib/telegram.server");
        const key = process.env["TELEGRAM_API_KEY"];
        if (
          !key ||
          !acceptsForwarding(request.headers.get("X-MickeyRadio-Forwarding-Secret") ?? "", key)
        )
          return new Response("Unauthorized", { status: 401 });
        const { boundedText } = await import("@/lib/content-sources.server");
        try {
          await receiveForwardedUpdate(
            JSON.parse(await boundedText(new Response(request.body), 20000)),
          );
          return Response.json({ ok: true });
        } catch (error) {
          console.error(
            "Telegram forwarding failed",
            error instanceof Error ? error.message : "Invalid update",
          );
          return Response.json({ ok: false }, { status: 400 });
        }
      },
    },
  },
});
