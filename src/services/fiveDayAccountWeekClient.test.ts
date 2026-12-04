import { describe, expect, it, vi } from "vitest";
import { createDateOnly } from "../domain/training/dates";
import { nextFiveDayAccountWeek, restoreFiveDayAccountWeek, type FiveDayAccountMutation } from "../domain/training/fiveDayAccountWeek";
import { createFiveDayAccountWeekClient, type FiveDayAccountWeekRequest } from "./fiveDayAccountWeekClient";

const today = createDateOnly("2027-01-11");
const start = { kind: "start" } as const;
const opening = nextFiveDayAccountWeek(null, start, today);
const choice = {
  kind: "acceptWednesday", feel: "manageable", wouldRepeat: true, wednesdayAvailable: true,
  wednesdayLimitMinutes: 45, reviewedWeekStart: restoreFiveDayAccountWeek(opening).startDate,
} as const satisfies FiveDayAccountMutation;
const accepted = nextFiveDayAccountWeek(opening, choice, today);

describe("five-day account client", () => {
  it("loads and saves against the expected account and revision with the caller's retry ID", async () => {
    const call = vi.fn<(request: FiveDayAccountWeekRequest) => Promise<unknown>>()
      .mockResolvedValueOnce({ plan: opening }).mockResolvedValue({ plan: accepted });
    const client = createFiveDayAccountWeekClient("a", { currentOwner: () => "a", call });
    expect(await client.load()).toEqual(opening);
    expect(await client.save(1, choice, "wednesday-id")).toEqual(accepted);
    expect(call.mock.calls.map(([request]) => request)).toEqual([
      { action: "load", expectedOwnerId: "a" },
      { action: "save", expectedOwnerId: "a", expectedRevision: 1, mutation: choice, requestId: "wednesday-id" },
    ]);
    await expect(client.save(1, { ...choice, wednesdayLimitMinutes: null }, "different-choice")).rejects.toThrow(/could not be confirmed/);
    await expect(client.save(0, start, "opening-id")).rejects.toThrow(/could not be confirmed/);
  });

  it("discards an in-flight response when the runner changes and prevents further calls", async () => {
    let owner = "a";
    const call = vi.fn(async () => { owner = "b"; return { plan: accepted }; });
    const client = createFiveDayAccountWeekClient("a", { currentOwner: () => owner, call });
    await expect(client.save(1, choice, "pending-id")).rejects.toThrow(/account changed/);
    await expect(client.load()).rejects.toThrow(/account changed/);
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("distinguishes an empty account from a malformed, missing or failed response", async () => {
    const call = vi.fn().mockResolvedValueOnce({ plan: null }).mockResolvedValueOnce({})
      .mockResolvedValueOnce({ plan: { revision: 1 } }).mockRejectedValueOnce(new Error("offline"));
    const client = createFiveDayAccountWeekClient("a", { currentOwner: () => "a", call });
    expect(await client.load()).toBeNull();
    await expect(client.load()).rejects.toThrow(/unreadable/);
    await expect(client.load()).rejects.toThrow();
    await expect(client.load()).rejects.toThrow("offline");
  });
});
