import { expect, it, vi } from "vitest";
import { createDateOnly, createIanaTimeZone } from "../domain/training/dates";
import {
  evaluateReturnWeek,
  RETURN_WEEK_VERSION,
  type ReturnWeekAction,
} from "../domain/training/returnWeek";
import { createReturnWeekClient } from "./returnWeekClient";

it("only accepts a return-week response to the runner's reviewed action", async () => {
  const reviewDate = createDateOnly("2026-12-07");
  const deviceTimeZone = createIanaTimeZone("America/Los_Angeles");
  const action: ReturnWeekAction = {
    kind: "start",
    confirmedScenario: true,
    days: ["monday", "wednesday", "friday"],
    firstRunDate: reviewDate,
    shorterMinutes: 16,
    mode: { kind: "continuous" },
    repeatable: true,
    safety: "clear",
  };
  const preview = evaluateReturnWeek(null, action, reviewDate);
  if (preview.kind === "hold") throw new Error(preview.reason);
  const call = vi
    .fn()
    .mockResolvedValueOnce({ plan: preview.plan })
    .mockResolvedValueOnce({
      plan: { ...preview.plan, version: "other-week" },
    });
  const client = createReturnWeekClient(
    "runner",
    { currentOwner: () => "runner", call },
    deviceTimeZone,
  );
  expect(
    await client.save(0, action, reviewDate, "return-week-preview"),
  ).toEqual(preview.plan);
  expect(call).toHaveBeenCalledWith({
    action: "save",
    expectedOwnerId: "runner",
    expectedRevision: 0,
    requestId: "return-week-preview",
    mutation: {
      version: RETURN_WEEK_VERSION,
      action,
      reviewDate,
      deviceTimeZone,
    },
  });
  await expect(client.load()).rejects.toThrow();
});
