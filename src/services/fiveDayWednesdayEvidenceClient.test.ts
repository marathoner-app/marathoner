import { describe, expect, it, vi } from "vitest";
import { createDateOnly } from "../domain/training/dates";
import { nextFiveDayAccountWeek } from "../domain/training/fiveDayAccountWeek";
import { summarizeFiveDayWednesdayEvidence } from "../domain/training/fiveDayWednesdayEvidence";
import { createFiveDayWednesdayEvidenceClient, type FiveDayWednesdayEvidenceRequest } from "./fiveDayWednesdayEvidenceClient";

const today = createDateOnly("2027-01-18");
const weekStart = createDateOnly("2027-01-11");
const opening = nextFiveDayAccountWeek(null, { kind: "start" }, today);
const accepted = nextFiveDayAccountWeek(opening, { kind: "acceptWednesday", feel: "manageable",
  wouldRepeat: true, wednesdayAvailable: true, wednesdayLimitMinutes: null, reviewedWeekStart: weekStart }, today);
const report = { weekStart, resolution: { kind: "skipped" }, effort: null, recovery: null } as const;
const skipped = { ...summarizeFiveDayWednesdayEvidence(accepted, [], report), revision: 1 };

describe("five-day Wednesday evidence client", () => {
  it("sends only the owner's choice and retry key and decodes the current activity projection", async () => {
    const call = vi.fn<(request: FiveDayWednesdayEvidenceRequest) => Promise<unknown>>()
      .mockResolvedValueOnce({ evidence: null }).mockResolvedValue({ evidence: skipped });
    const client = createFiveDayWednesdayEvidenceClient("a", { currentOwner: () => "a", call });
    const mutation = { kind: "skip", weekStart } as const;
    expect(await client.load()).toBeNull();
    expect(await client.save(0, mutation, "skip-wednesday")).toEqual(skipped);
    expect(call.mock.calls.map(([request]) => request)).toEqual([
      { action: "load", expectedOwnerId: "a" },
      { action: "save", expectedOwnerId: "a", mutation, expectedRevision: 0, requestId: "skip-wednesday" },
    ]);
    await expect(client.save(0, { kind: "clear", weekStart }, "wrong-choice")).rejects.toThrow(/could not be confirmed/);
    await expect(client.save(1, mutation, "another-request")).rejects.toThrow(/could not be confirmed/);
    await expect(client.save(0, { ...mutation, weekStart: createDateOnly("2027-01-18") }, "different-week"))
      .rejects.toThrow(/could not be confirmed/);
  });

  it("rejects unreadable, inconsistent and incomplete responses and propagates a failed load", async () => {
    const call = vi.fn().mockResolvedValueOnce({}).mockResolvedValueOnce({ evidence: {} })
      .mockResolvedValueOnce({ evidence: { ...skipped, revision: -1 } })
      .mockResolvedValueOnce({ evidence: { ...skipped, status: "completed" } })
      .mockRejectedValueOnce(new Error("offline"));
    const client = createFiveDayWednesdayEvidenceClient("a", { currentOwner: () => "a", call });
    await expect(client.load()).rejects.toThrow(/unreadable/);
    await expect(client.load()).rejects.toThrow(/revision is missing/);
    await expect(client.load()).rejects.toThrow(/revision is invalid/);
    await expect(client.load()).rejects.toThrow(/evidence could not be read/);
    await expect(client.load()).rejects.toThrow("offline");
  });

  it("discards in-flight activity or feedback when the account switches", async () => {
    let owner = "a";
    const call = vi.fn(async () => { owner = "b"; return { evidence: skipped }; });
    const client = createFiveDayWednesdayEvidenceClient("a", { currentOwner: () => owner, call });
    await expect(client.load()).rejects.toThrow(/account changed/);
    await expect(client.save(0, { kind: "skip", weekStart }, "skip-wednesday")).rejects.toThrow(/account changed/);
    expect(call).toHaveBeenCalledTimes(1);
  });
});
