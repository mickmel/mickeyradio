import { describe, expect, it } from "vitest";
import { composeDriveProgram, driveProgramEpisodeId } from "@/lib/drive-program";
const long = Array.from({ length: 2000 }, (_, i) => `Word${i}.`).join(" ");
describe("drive program", () => {
  it("fits the drive length at the saved speed", () => {
    const script = composeDriveProgram([{ stationId: "morning", title: "A", transcript: long }, { stationId: "brain", title: "B", transcript: long }], 10, 1)!;
    expect(script.split(/\s+/).length).toBeLessThanOrEqual(1500);
    expect(script).toContain("That's your drive");
  });
  it("is stable for the same drive", async () => {
    expect(await driveProgramEpisodeId("u", "2026-12-07", 20, "Daily Mix", ["a"])).toBe(await driveProgramEpisodeId("u", "2026-12-07", 20, "Daily Mix", ["a"]));
  });
});
