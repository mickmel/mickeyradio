import { XMLParser } from "fast-xml-parser";
import { z } from "zod";
export const sourceNames = {
  gmail: "Gmail",
  calendar: "Google Calendar",
  weather: "Marietta weather",
  technology: "Technology news",
} as const;
export type ContentSource = keyof typeof sourceNames;
export type SourceDraft = {
  title: string;
  script: string;
  stationId: string;
  privacy: "general" | "personal";
  links: string[];
};
export function verifiedMailboxOwner(
  email: string | undefined,
  confirmed: string | undefined,
  mailbox: string,
) {
  return !!confirmed && !!email && email.toLowerCase() === mailbox.toLowerCase();
}
export function calendarLine(event: {
  summary?: string | undefined;
  start?: { date?: string | undefined; dateTime?: string | undefined } | undefined;
  end?: { date?: string | undefined } | undefined;
}) {
  if (event.start?.date) {
    const end = event.end?.date;
    const last = end
      ? new Date(Date.parse(`${end}T12:00:00Z`) - 86400000).toISOString().slice(0, 10)
      : event.start.date;
    return `${event.summary ?? "Untitled event"}. All day, ${event.start.date}${last !== event.start.date ? ` through ${last}` : ""}.`;
  }
  const time = event.start?.dateTime;
  return `${event.summary ?? "Untitled event"}. ${time ? new Date(time).toLocaleString("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" }) : "Time not provided"}.`;
}
export function parseTechnology(xml: string) {
  if (xml.length > 1000000 || /<!DOCTYPE|<!ENTITY/i.test(xml))
    throw new Error("Unsupported technology feed.");
  const raw = new XMLParser({ parseTagValue: false, isArray: (n) => n === "item" }).parse(xml);
  const data = z
    .object({ rss: z.object({ channel: z.object({ item: z.array(z.unknown()) }) }) })
    .parse(raw);
  return data.rss.channel.item
    .slice(0, 20)
    .flatMap((value) => {
      const item = z
        .object({ title: z.string(), link: z.string(), pubDate: z.string().optional() })
        .safeParse(value);
      if (!item.success) return [];
      try {
        const url = new URL(item.data.link);
        if (
          url.protocol !== "https:" ||
          !["arstechnica.com", "www.arstechnica.com"].includes(url.hostname)
        )
          return [];
        return [
          {
            title: item.data.title.replace(/<[^>]*>/g, "").slice(0, 220),
            url: url.toString(),
            date: item.data.pubDate ?? "",
          },
        ];
      } catch {
        return [];
      }
    })
    .slice(0, 5);
}
export function formatDraft(
  source: ContentSource,
  lines: string[],
  links: string[] = [],
): SourceDraft {
  const personal = source === "gmail" || source === "calendar";
  return {
    title: `${sourceNames[source]} briefing`,
    script:
      `${sourceNames[source]}. Retrieved ${new Date().toISOString()}.\n\n${lines.join("\n\n")}`.slice(
        0,
        1800,
      ),
    stationId: source === "technology" ? "technology" : "morning",
    privacy: personal ? "personal" : "general",
    links,
  };
}
