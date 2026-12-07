// Client-safe helpers for the daily Brain Gym and Curiosity Radio editions.
export type ProgramStation = "brain" | "curiosity";

export async function stationEpisodeId(userId: string, day: string, station: ProgramStation) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`station-program:v1:${station}:${userId}:${day}`));
  const hex = Array.from(new Uint8Array(hash)).map(n => n.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const clean = (v: string, max: number) => v.replace(/<[^>]*>/g, " ").replace(/https?:\/\/\S+/g, "").replace(/\[\[|\]\]/g, "").replace(/\s+/g, " ").trim().slice(0, max);

// Due prompts are read aloud with a pause before the answer; listening never grades them.
export function recallSegment(items: { prompt: string | null; answer: string | null; deck_name: string }[]) {
  const usable = items.map(i => ({ prompt: clean(i.prompt ?? "", 400), answer: clean(i.answer ?? "", 400), deck: clean(i.deck_name, 80) })).filter(i => i.prompt && i.answer).slice(0, 8);
  if (!usable.length) return "";
  return [
    `First, ${usable.length === 1 ? "one prompt" : `${usable.length} prompts`} due in Ripple Recall. Try to answer each before I do.`,
    ...usable.map((i, n) => `Number ${n + 1}, from ${i.deck}. ${i.prompt} ... Take a moment. ... ... The answer: ${i.answer}.`),
    "Remember to mark these off in Ripple Recall; listening here doesn't count as a review.",
  ].join("\n\n");
}

// Owner questions: recent messages that end in a question mark.
export function pickQuestions(texts: string[], limit = 2) {
  const seen = new Set<string>();
  return texts.map(t => clean(t, 300)).filter(t => t.length >= 8 && t.endsWith("?")).filter(t => { const k = t.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, limit);
}

export function interestTopics(interests: string) {
  return interests.split(/[,\n;]+/).map(t => clean(t, 80)).filter(Boolean).slice(0, 20);
}
