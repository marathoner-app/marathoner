import { describe, expect, it, vi } from "vitest";
import { createDateOnly, createIanaTimeZone } from "../domain/training/dates";
import { FIRST_BASE_WEEK_VERSION, type FirstBaseWeekInput } from "../domain/training/firstBaseWeek";
import { BASE_WEEK_CHECK_VERSION, type BaseWeekCheckAction } from "../domain/training/baseWeekCheck";
import { acceptedFirstBaseWeek, acceptedFirstBaseWeekCheck } from "../domain/training/firstBaseWeekAccount";
import { createFirstBaseWeekClient } from "./firstBaseWeekClient";

const input: FirstBaseWeekInput = {
  outings: [
    { day: "monday", minutes: 19 }, { day: "wednesday", minutes: 20 }, { day: "sunday", minutes: 21 },
  ],
  longerDay: "wednesday",
  mode: { kind: "continuous" },
  weeks: ["comfortable_full", "travel_miss", "comfortable_full"],
  repeatable: true, ready: true, safety: "clear",
};
const deviceTimeZone = createIanaTimeZone("America/New_York");
const reviewDate = createDateOnly("2026-12-02");
const weekStart = createDateOnly("2026-12-07");
const acceptance = { version: FIRST_BASE_WEEK_VERSION, input, reviewDate, weekStart } as const;
const saved = acceptedFirstBaseWeek(acceptance, 1);

describe("first base week account client", () => {
  it("sends the reviewed inputs and their dates on explicit acceptance", async () => {
    const call = vi.fn().mockResolvedValue({ plan: saved });
    const client = createFirstBaseWeekClient("owner", { currentOwner: () => "owner", call }, deviceTimeZone);
    expect(await client.save(0, input, reviewDate, weekStart, "request-1")).toEqual(saved);
    expect(call).toHaveBeenCalledWith({
      action: "save", expectedOwnerId: "owner", expectedRevision: 0, mutation: { acceptance, deviceTimeZone }, requestId: "request-1",
    });
    expect(await client.load()).toEqual(saved);
    expect(call).toHaveBeenLastCalledWith({ action: "load", expectedOwnerId: "owner" });
  });

  it("checks the owner on both sides of a pending request", async () => {
    let uid: string | null = null;
    const call = vi.fn(async () => { uid = "other"; return { plan: saved }; });
    const client = createFirstBaseWeekClient("owner", { currentOwner: () => uid, call }, deviceTimeZone);
    await expect(client.load()).rejects.toThrow(/account changed/);
    expect(call).not.toHaveBeenCalled();
    uid = "owner";
    await expect(client.load()).rejects.toThrow(/account changed/);
    expect(call).toHaveBeenCalledOnce();
  });

  it("sends feedback for the original dates and restores the server's accepted follow-up", async () => {
    const review = saved.week.workouts[2].date;
    const check: BaseWeekCheckAction = {
      results: saved.week.workouts.map(({ date }) => ({ date, outcome: "comfortable" })),
      safety: "clear", repeatable: true, choice: "repeat",
    };
    const accepted = acceptedFirstBaseWeekCheck(saved, check, review);
    const call = vi.fn().mockResolvedValue({ plan: accepted });
    const client = createFirstBaseWeekClient("owner", { currentOwner: () => "owner", call }, deviceTimeZone);
    expect(await client.saveCheck(1, check, review, "request-2")).toEqual(accepted);
    expect(call).toHaveBeenCalledWith({
      action: "save", expectedOwnerId: "owner", expectedRevision: 1, requestId: "request-2",
      mutation: { version: BASE_WEEK_CHECK_VERSION, deviceTimeZone, reviewDate: review, check },
    });
    expect(await client.load()).toEqual(accepted);
    call.mockResolvedValue({ plan: { ...saved, revision: 2 } });
    await expect(client.saveCheck(1, check, review, "request-2")).rejects.toThrow(/could not be confirmed/);
  });

  it("rejects an unknown version, corrupt workouts or an unconfirmed revision", async () => {
    const call = vi.fn()
      .mockResolvedValueOnce({ plan: { ...saved, version: "unsupported" } })
      .mockResolvedValueOnce({ plan: { ...saved, week: { ...saved.week, workouts: [] } } })
      .mockResolvedValueOnce({ plan: { ...saved, revision: 2 } });
    const client = createFirstBaseWeekClient("owner", { currentOwner: () => "owner", call }, deviceTimeZone);
    await expect(client.load()).rejects.toThrow(/version needs review/);
    await expect(client.load()).rejects.toThrow(/stored workouts differ/);
    await expect(client.save(0, input, reviewDate, weekStart, "request-1")).rejects.toThrow(/could not be confirmed/);
  });
});
