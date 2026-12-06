import { describe, expect, it } from "vitest";
import { audioStatusLabel, completionItem, spokenSegments, workerRequests } from "@/lib/worker";
import { handleWorker, handleWorkerUpload, mintWorkerToken, tokenHash, uploadSignature, validSignature } from "@/lib/worker.server";
import type { Episode } from "@/lib/radio";

const e: Episode = { id: "test", stationId: "curiosity", title: "Test", description: "", duration: 0, audio: null, transcript: "A final script for our test.", sample: false, privacy: "personal" };
describe("Home worker spoken scripts", () => {
  it("splits sections and removes markdown and stage directions", () => {
    expect(spokenSegments("# First\nHello **friend**. [music]\n\n---\n## Next\nRead [this](https://example.com). (pause)\n```js\nsecret()\n```"))
      .toEqual([{ text: "First Hello friend.", pause_after_ms: 600 }, { text: "Next Read this.", pause_after_ms: 0 }]);
  });
  it("does not send stage-only content as spoken text", () => expect(spokenSegments("[music]\n\n(pause)")).toEqual([]));
  it("bounds sections without losing their text", () => {
    const parts = spokenSegments(Array.from({ length: 140 }, (_, n) => `Section ${n}`).join("\n\n"));
    expect(parts).toHaveLength(128);
    expect(parts.at(-1)?.text).toContain("Section 139");
  });
});
describe("Home worker credentials", () => {
  it("mints random rmw tokens and stores only SHA-256 hashes", () => {
    const a = mintWorkerToken(), b = mintWorkerToken();
    expect(a).toMatch(/^rmw_[a-f0-9]{64}$/);
    expect(a).not.toBe(b);
    expect(tokenHash(a)).toHaveLength(64);
    expect(tokenHash(a)).not.toContain("rmw_");
  });
  it("binds upload signatures to owner, job, attempt and expiration", () => {
    const signature = uploadSignature("test-secret", "owner", "job", "attempt", 123);
    expect(validSignature(signature, uploadSignature("test-secret", "owner", "job", "attempt", 123))).toBe(true);
    expect(validSignature(signature, uploadSignature("test-secret", "other", "job", "attempt", 123))).toBe(false);
    expect(validSignature(signature, uploadSignature("test-secret", "owner", "job", "new", 123))).toBe(false);
    expect(validSignature(signature, uploadSignature("test-secret", "owner", "job", "attempt", 124))).toBe(false);
    expect(validSignature("", signature)).toBe(false);
  });
  for (const action of ["heartbeat", "claim", "renew", "release", "complete", "fail"] as const) {
    it(`rejects unauthenticated ${action} before reading data`, async () => {
      const response = await handleWorker(new Request("http://localhost/api", { method: "POST", body: "{}" }), action);
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ version: "v1", ok: false });
    });
  }
  it("rejects unauthenticated uploads", async () => {
    expect((await handleWorkerUpload(new Request("http://localhost/upload", { method: "PUT" }), "bad", "bad")).status).toBe(401);
  });
});
describe("Worker request bounds", () => {
  it("allows fast and slow lanes but rejects duplicate or unknown priorities", () => {
    expect(workerRequests.claim.safeParse({ version: "v1", max: 2, kinds: ["tts"], priorities: ["now", "preload"] }).success).toBe(true);
    expect(workerRequests.claim.safeParse({ version: "v1", max: 2, kinds: ["tts"], priorities: ["now", "now"] }).success).toBe(false);
    expect(workerRequests.claim.safeParse({ version: "v1", max: 11, kinds: ["tts"], priorities: ["now"] }).success).toBe(false);
  });
  it("rejects undersized files and invalid audio measurements", () => {
    const item = { job_id: "00000000-0000-4000-8000-000000000001", lease_token: "a".repeat(64), idempotency_key: "one", storage_path: "owner/file.mp3", duration_seconds: 10, bytes: 1024, voice: "af_heart" };
    expect(completionItem.safeParse(item).success).toBe(true);
    expect(completionItem.safeParse({ ...item, bytes: 1023 }).success).toBe(false);
    expect(completionItem.safeParse({ ...item, duration_seconds: 0 }).success).toBe(false);
    expect(completionItem.safeParse({ ...item, voice: "Kore" }).success).toBe(false);
  });
});
describe("Home PC waiting notices", () => {
  const start = "2026-12-06T12:00:00Z", now = Date.parse(start);
  it("warns for unclaimed now audio after exactly two minutes", () => {
    const episode = { ...e, audioStatus: "waiting" as const, jobPriority: "now" as const, jobQueuedAt: start };
    expect(audioStatusLabel(episode, now + 119999)).toBe("Waiting for home PC");
    expect(audioStatusLabel(episode, now + 120000)).toBe("Home PC hasn't picked this up");
  });
  it("warns for preload after twelve hours, not two minutes", () => {
    const episode = { ...e, audioStatus: "waiting" as const, jobPriority: "preload" as const, jobQueuedAt: start };
    expect(audioStatusLabel(episode, now + 120000)).toBe("Waiting for home PC");
    expect(audioStatusLabel(episode, now + 12 * 3600000)).toBe("Home PC hasn't picked this up");
  });
  it("distinguishes making, ready and failed audio", () => {
    expect(audioStatusLabel({ ...e, audioStatus: "making" })).toBe("Making audio…");
    expect(audioStatusLabel({ ...e, audioStatus: "ready", audio: "file" })).toBe("Ready");
    expect(audioStatusLabel({ ...e, audioStatus: "failed" })).toBe("Audio failed");
  });
});