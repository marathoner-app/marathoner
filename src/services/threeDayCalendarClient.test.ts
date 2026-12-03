import { expect, it, vi } from "vitest";
import { readyThreeDayBase } from "../test/threeDayCalendarBase";
import { savedBaseBlock } from "../domain/training/baseWeekProgress";
import { createDateOnly, createIanaTimeZone } from "../domain/training/dates";
import { addDays } from "../domain/training/rehearsalWeekCalendar";
import { evaluateThreeDayCalendar, type ThreeDayCalendarInput } from "../domain/training/threeDayCalendar";
import { acceptThreeDayCalendar, applyThreeDayCalendarCheck, earliestThreeDayCalendarStart } from "../domain/training/threeDayCalendarAccount";
import { createThreeDayCalendarClient } from "./threeDayCalendarClient";

const base = readyThreeDayBase(createDateOnly("2025-09-03"));
const block = savedBaseBlock(base.week, base)!;
const today = block.week.workouts[2].date;
const first = earliestThreeDayCalendarStart(block, today);
const input: ThreeDayCalendarInput = { earliestStartDate: first, raceDate: addDays(first, 139),
  fixedDay: "tuesday", growingDay: "thursday", longDay: "sunday", familiarLongMinutes: 30,
  cutoffMinutes: null, dayLimitsMinutes: {} };
const accepted = acceptThreeDayCalendar(input, "firstBaseWeek", base.revision, block, today);

it("reopens the saved plan and verifies the candidate acknowledged by the service", async () => {
  const call = vi.fn().mockResolvedValue({ plan: accepted });
  const client = createThreeDayCalendarClient("runner", "firstBaseWeek", createIanaTimeZone("UTC"),
    { load: async () => base }, { call, currentOwner: () => "runner" });
  expect(await client.load()).toEqual({ calendar: accepted, sourceRevision: base.revision });
  expect(await client.accept(input, base.revision, "retry-id-1")).toEqual(accepted);
  expect(call).toHaveBeenLastCalledWith(expect.objectContaining({
    expectedRevision: 0, requestId: "retry-id-1", expectedOwnerId: "runner",
    mutation: expect.objectContaining({ sourceRevision: base.revision, input }),
  }));
  await expect(client.accept({ ...input, cutoffMinutes: 360 }, base.revision, "different-id"))
    .rejects.toThrow(/could not be confirmed/);
});

it("drops an in-flight calendar when the signed-in account changes", async () => {
  let owner = "runner";
  const client = createThreeDayCalendarClient(owner, "firstBaseWeek", createIanaTimeZone("UTC"),
    { load: async () => base }, {
      currentOwner: () => owner, call: async () => { owner = "other"; return { plan: accepted }; },
    });
  await expect(client.load()).rejects.toThrow(/account changed/);
  await expect(client.accept(input, base.revision, "retry-id-1")).rejects.toThrow(/account changed/);
});

it("loads the accepted calendar directly and confirms the exact report revision", async () => {
  const week = evaluateThreeDayCalendar(input).weeks[0];
  const action = { kind: "report" as const, report: { week: 1, safety: "clear" as const,
    results: week.workouts.map(run => ({ date: run.date, outcome: "comfortable" as const })) } };
  const checked = applyThreeDayCalendarCheck(accepted, action, week.workouts[2].date);
  const call = vi.fn().mockResolvedValueOnce({ plan: accepted }).mockResolvedValue({ plan: checked });
  const baseLoad = vi.fn().mockRejectedValue(new Error("Source unavailable"));
  const client = createThreeDayCalendarClient("runner", "returnWeek", createIanaTimeZone("UTC"),
    { load: baseLoad }, { call, currentOwner: () => "runner" });
  expect(await client.loadCalendar()).toEqual(accepted);
  expect(baseLoad).not.toHaveBeenCalled();
  expect(await client.saveCheck(1, action, "report-01")).toEqual(checked);
  expect(call).toHaveBeenLastCalledWith(expect.objectContaining({
    expectedOwnerId: "runner", requestId: "report-01", expectedRevision: 1,
    mutation: expect.objectContaining({ action }),
  }));
  await expect(client.saveCheck(2, action, "report-02")).rejects.toThrow(/could not be confirmed/);
  await expect(client.saveCheck(1, {...action, report: {...action.report, safety:"concern"}}, "report-03"))
    .rejects.toThrow(/could not be confirmed/);
});
