import { describe, expect, it } from "vitest";
import {
  calendarLine,
  formatDraft,
  parseTechnology,
  verifiedMailboxOwner,
} from "@/lib/content-sources";
import { acceptsForwarding, forwardingSecret, telegramUpdate } from "@/lib/telegram.server";
describe("Personal content rules", () => {
  it("rejects an unconfirmed mailbox owner", () =>
    expect(verifiedMailboxOwner("owner@example.com", undefined, "owner@example.com")).toBe(false));
  it("rejects another mailbox", () =>
    expect(verifiedMailboxOwner("other@example.com", "2026-01-01", "owner@example.com")).toBe(
      false,
    ));
  it("accepts only the confirmed connected mailbox", () =>
    expect(verifiedMailboxOwner("Owner@example.com", "2026-01-01", "owner@example.com")).toBe(
      true,
    ));
  it("keeps Gmail content personal", () =>
    expect(formatDraft("gmail", ["A subject"]).privacy).toBe("personal"));
  it("keeps calendar content personal", () =>
    expect(formatDraft("calendar", ["An event"]).privacy).toBe("personal"));
  it("uses exclusive all-day end dates", () =>
    expect(
      calendarLine({ summary: "Trip", start: { date: "2026-10-21" }, end: { date: "2026-10-24" } }),
    ).toBe("Trip. All day, 2026-10-21 through 2026-10-23."));
  it("rejects feeds with entity declarations", () =>
    expect(() => parseTechnology("<!DOCTYPE rss>")).toThrow());
  it("rejects nonpublisher news links", () =>
    expect(
      parseTechnology(
        "<rss><channel><item><title>Private</title><link>https://example.com/</link></item></channel></rss>",
      ),
    ).toEqual([]));
  it("rejects unsigned Telegram forwarding", () =>
    expect(acceptsForwarding("", "test-key")).toBe(false));
  it("accepts only the shared forwarding secret", () =>
    expect(acceptsForwarding(forwardingSecret("test-key"), "test-key")).toBe(true));
  it("rejects oversized Telegram content", () =>
    expect(
      telegramUpdate.safeParse({
        update_id: 1,
        message: { text: "a".repeat(4097), chat: { id: 1, type: "private" } },
      }).success,
    ).toBe(false));
});
