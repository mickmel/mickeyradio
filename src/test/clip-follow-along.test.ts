import { describe, expect, it } from "vitest";
import { clipWordAt, estimateClipWords, exactClipTime } from "@/lib/clip-follow-along";

describe("Clip playback reference", () => {
  it("shows the saved source moment to milliseconds including rounding carry", () => {
    expect(exactClipTime(123.456)).toBe("2:03.456");
    expect(exactClipTime(59.9999)).toBe("1:00.000");
  });
  it("follows source position forward and backward without applying playback speed", () => {
    const { words } = estimateClipWords("One two three", 20, 100);
    expect(clipWordAt(words, 1)).toBe(0);
    expect(clipWordAt(words, 20)).toBe(1);
    expect(clipWordAt(words, 30)).toBe(2);
    expect(clipWordAt(words, 1)).toBe(0);
    expect(clipWordAt(words, 50)).toBe(-1);
  });
  it("uses the narrated script excerpt's location instead of treating it as a 45 second podcast", () => {
    const result = estimateClipWords("…three four…", 60, 100, "One two three four five");
    expect(result.start).toBeCloseTo(8 / 23 * 100);
    expect(result.end).toBeCloseTo(18 / 23 * 100);
  });
  it("handles empty text and episode-edge excerpts", () => {
    expect(estimateClipWords("", 0, 100).words).toEqual([]);
    expect(estimateClipWords("hello", 95, 100)).toMatchObject({ start: 75, end: 100 });
    expect(estimateClipWords("hello", 5, 100)).toMatchObject({ start: 0, end: 30 });
  });
});