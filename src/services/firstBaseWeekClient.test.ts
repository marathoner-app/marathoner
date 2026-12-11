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

  it("keeps the personal calendar and its credited weeks separate from a practice week", async () => {
    const source = { starterRevision: 3, weeks: [
      { start: createDateOnly("2026-11-13"), end: createDateOnly("2026-11-19"), outcome: "comfortable_full" },
      { start: createDateOnly("2026-11-20"), end: createDateOnly("2026-11-26"), outcome: "comfortable_full" },
    ] } as const;
    const confirmed = { ...input, weeks: source.weeks.map(week => week.outcome) };
    const personal = acceptedFirstBaseWeek({ ...acceptance, input: confirmed, source }, 1);
    const call = vi.fn().mockResolvedValue({ plan: personal });
    const client = createFirstBaseWeekClient("owner", { currentOwner: () => "owner", call }, deviceTimeZone, true);
    expect(await client.load()).toEqual(personal);
    expect(call).toHaveBeenLastCalledWith({ action: "load", expectedOwnerId: "owner", trainingWeek: true });
    expect(await client.save(0, confirmed, reviewDate, weekStart, "personal", source)).toEqual(personal);
    expect(call).toHaveBeenLastCalledWith(expect.objectContaining({ trainingWeek: true,
      mutation: { acceptance: { ...acceptance, input: confirmed, source }, deviceTimeZone } }));
    call.mockResolvedValueOnce({ plan: { ...personal, source: { ...source, starterRevision: 2 } } });
    await expect(client.save(0, confirmed, reviewDate, weekStart, "personal", source)).rejects.toThrow(/could not be confirmed/);
    call.mockResolvedValueOnce({ plan: saved });
    await expect(client.load()).rejects.toThrow(/another calendar/);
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

  it("confirms the reviewed dates and choice on a repeat visit to the saved base week", async () => {
    const firstCheck: BaseWeekCheckAction = {
      results: saved.week.workouts.map(({ date }) => ({ date, outcome: "comfortable" })),
      safety: "clear", repeatable: true, choice: "build",
    };
    const initial = acceptedFirstBaseWeekCheck(saved, firstCheck, saved.week.workouts[2].date);
    const workouts = initial.followUp!.week.workouts;
    const review = workouts[2].date;
    const nextCheck: BaseWeekCheckAction = {
      ...firstCheck, results: workouts.map(({ date }) => ({ date, outcome: "comfortable" })), choice: "repeat",
    };
    const next = acceptedFirstBaseWeekCheck(initial, nextCheck, review);
    const call = vi.fn().mockResolvedValue({ plan: next });
    const client = createFirstBaseWeekClient("owner", { currentOwner: () => "owner", call }, deviceTimeZone);
    expect(await client.saveCheck(2, nextCheck, review, "request-3")).toEqual(next);
    await expect(client.saveCheck(2, { ...nextCheck, choice: "ease" }, review, "other-request")).rejects.toThrow(/could not be confirmed/);
    call.mockResolvedValue({ plan: { ...initial, revision: 3 } });
    await expect(client.saveCheck(2, nextCheck, review, "request-3")).rejects.toThrow(/could not be confirmed/);
    call.mockResolvedValue({ plan: { ...next, revision: 2 } });
    await expect(client.load()).rejects.toThrow(/revision needs review/);
    call.mockResolvedValue({ plan: { ...next, followUp: undefined } });
    await expect(client.load()).rejects.toThrow(/needs review/);
  });
});
