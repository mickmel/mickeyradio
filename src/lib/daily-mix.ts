import type { ContentSource } from "./content-sources";

export function dailyMixSources(passengerSafe: boolean): ContentSource[] {
  return passengerSafe ? ["weather", "technology"] : ["calendar", "weather", "technology"];
}

export function dailyMixDay(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

// Stable primary keys make simultaneous builds and retries converge on one edition.
export async function dailyMixEpisodeId(userId: string, day: string, source: ContentSource) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`daily-mix:${source === "calendar" ? "filtered-calendar-v4" : "day-first-v2"}:${userId}:${day}:${source}`));
  const hex = Array.from(new Uint8Array(hash)).map(n => n.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}