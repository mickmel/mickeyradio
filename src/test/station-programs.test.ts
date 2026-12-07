import { describe, expect, it } from "vitest";
import { pickQuestions, recallSegment, stationEpisodeId } from "@/lib/station-programs";

describe("Station programs", () => {
  it("reads due prompts before answers and never claims a review", () => {
    const s = recallSegment([{ prompt: "Capital of Peru?", answer: "Lima", deck_name: "Geo" }]);
    expect(s.indexOf("Capital of Peru?")).toBeLessThan(s.indexOf("Lima"));
    expect(s).toContain("doesn't count as a review");
  });
  it("uses only owner messages that are questions, deduplicated", () => {
    expect(pickQuestions(["Buy milk", "Why is the sky blue?", "why is the sky blue?", "How do tides work?"])).toEqual(["Why is the sky blue?", "How do tides work?"]);
  });
  it("keeps one edition per owner, station and day", async () => {
    const a = await stationEpisodeId("o", "2026-12-07", "brain");
    expect(await stationEpisodeId("o", "2026-12-07", "brain")).toBe(a);
    expect(await stationEpisodeId("o", "2026-12-07", "curiosity")).not.toBe(a);
  });
});

import { spanishLevelGuide } from "@/lib/station-programs";
describe("spanish level", () => {
  it("uses the chosen level and falls back to beginner", () => {
    expect(spanishLevelGuide("intermediate")).toMatch(/^B1/);
    expect(spanishLevelGuide("unknown")).toMatch(/^A1/);
  });
});
