import { describe, expect, it, vi } from "vitest";
import { nextFourDayPlan, type FourDayMutation } from "../domain/training/fourDayAccountPlan";
import {
  createFourDayAccountPlanClient,
  type FourDayAccountPlanRequest,
} from "./fourDayAccountPlanClient";

const mutation = {
  kind: "accept",
  opening: "30/12",
  split: "similar",
  priority: "weeklyMiles",
  raceDate: "2027-05-23",
  fit: {
    usualMiles: [6, 6, 6, 14],
    repeatableWeeklyMiles: 35,
    repeatableLongRunMiles: 14,
    repeatableEasyRunMiles: 7,
    weeklyRhythmConfirmed: true,
    spacingConfirmed: true,
    earliestStartDate: "2027-01-04",
    dayLimitsMinutes: [null, null, null, null],
  },
} as const satisfies FourDayMutation;

const saved = () => nextFourDayPlan(null, mutation, "2027-01-04");

describe("account-bound four-day plan client", () => {
  it("omits an unknown pace on the wire and checks the acknowledged revision", async () => {
    const call = vi
      .fn<(request: FourDayAccountPlanRequest) => Promise<unknown>>()
      .mockResolvedValue({ plan: saved() });
    const client = createFourDayAccountPlanClient("runner-a", {
      currentOwner: () => "runner-a",
      call,
    });
    const input = { ...mutation, fit: { ...mutation.fit, elapsedSecondsPerMile: undefined } };
    expect(await client.save(0, input, "request-a")).toEqual(saved());
    expect(call.mock.calls[0][0]).toStrictEqual({
      action: "save",
      expectedOwnerId: "runner-a",
      expectedRevision: 0,
      requestId: "request-a",
      mutation,
    });
    await expect(client.save(1, mutation, "request-b")).rejects.toThrow(
      /save could not be confirmed/,
    );
  });

  it("checks the owner before dispatch and again before returning a response", async () => {
    let currentOwner = "runner-a";
    const call = vi.fn(async () => {
      currentOwner = "runner-b";
      return { plan: saved() };
    });
    const client = createFourDayAccountPlanClient("runner-a", {
      currentOwner: () => currentOwner,
      call,
    });
    await expect(client.load()).rejects.toThrow(/account changed/);
    await expect(client.save(0, mutation, "request-c")).rejects.toThrow(/account changed/);
    expect(call).toHaveBeenCalledTimes(1);
    expect(call).toHaveBeenCalledWith({ action: "load", expectedOwnerId: "runner-a" });
  });

  it("distinguishes a missing account plan from a failed or unsupported read", async () => {
    const call = vi
      .fn<() => Promise<unknown>>()
      .mockResolvedValueOnce({ plan: null })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ plan: { version: "unknown" } })
      .mockRejectedValueOnce(new Error("offline"));
    const client = createFourDayAccountPlanClient("runner-a", {
      currentOwner: () => "runner-a",
      call,
    });
    expect(await client.load()).toBeNull();
    await expect(client.load()).rejects.toThrow();
    await expect(client.load()).rejects.toThrow();
    await expect(client.load()).rejects.toThrow("offline");
  });
});
