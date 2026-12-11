import { expect, it, vi } from "vitest";
import { createDateOnly } from "../domain/training/dates";
import { nextFiveDayAccountWeek } from "../domain/training/fiveDayAccountWeek";
import { summarizeFiveDayWeekEvidence } from "../domain/training/fiveDayWeekEvidence";
import { createFiveDayWeekEvidenceClient } from "./fiveDayWeekEvidenceClient";

it("acknowledges a skip on the selected outing and checks the week's shared revision", async () => {
  const today = createDateOnly("2027-01-18");
  const weekStart = createDateOnly("2027-01-11");
  const tuesday = createDateOnly("2027-01-12");
  const wednesday = createDateOnly("2027-01-13");
  const original = nextFiveDayAccountWeek(null, { kind: "start" }, today);
  const plan = nextFiveDayAccountWeek(original, { kind: "acceptWednesday", reviewedWeekStart: weekStart,
    feel: "manageable", wouldRepeat: true, wednesdayAvailable: true, wednesdayLimitMinutes: null }, today);
  const reports = { [wednesday]: {weekStart, resolution: {kind: "skipped"}, effort: null, recovery: null} } as const;
  const snapshot = { ...summarizeFiveDayWeekEvidence(plan, [], reports), revision: 4 };
  const call = vi.fn(async () => ({ evidence: snapshot }));
  const client = createFiveDayWeekEvidenceClient("runner", { currentOwner: () => "runner", call });

  expect(await client.load()).toEqual(snapshot);
  const mutation = { kind: "skip", weekStart, date: wednesday } as const;
  expect(await client.save(3, mutation, "wed-skip")).toEqual(snapshot);
  expect(call).toHaveBeenLastCalledWith({
    action: "save", expectedOwnerId: "runner", expectedRevision: 3, mutation, requestId: "wed-skip",
  });
  await expect(client.save(3, { ...mutation, date: tuesday }, "other-day")).rejects.toThrow(/could not be confirmed/);
  await expect(client.save(2, mutation, "old-revision")).rejects.toThrow(/could not be confirmed/);
});
