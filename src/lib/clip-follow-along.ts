/** Existing transcripts have no forced alignment: these word times are estimates only. */
export function estimateClipWords(text: string, marker: number, duration: number, script = "") {
  const normalized = text.replace(/\s+/g, " ").trim();
  const full = script.replace(/\s+/g, " ").trim();
  const excerpt = normalized.replace(/^…|…$/g, "").trim();
  const offset = full && excerpt ? full.indexOf(excerpt) : -1;
  let start = Math.max(0, marker - 20), end = duration > marker ? Math.min(duration, marker + 25) : marker + 25;
  if (offset >= 0 && duration > 0) {
    start = offset / full.length * duration;
    end = (offset + excerpt.length) / full.length * duration;
  }
  const words = [...normalized.matchAll(/\S+/g)].map(match => ({
    text: match[0],
    start: start + match.index / normalized.length * (end - start),
    end: start + (match.index + match[0].length + 1) / normalized.length * (end - start),
  }));
  return { words, start, end };
}

export function clipWordAt(words: { start: number; end: number }[], position: number) {
  return words.findIndex(word => position >= word.start && position < word.end);
}

export function exactClipTime(seconds: number) {
  const ms = Math.round(Math.max(0, seconds) * 1000);
  return `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}.${String(ms % 1000).padStart(3, "0")}`;
}