import { expect, it, vi } from "vitest";
import { createDateOnly, createIanaTimeZone } from "../domain/training/dates";
import {
  TWO_DAY_FOUNDATION_VERSION,
  evaluateTwoDayFoundation,
  type TwoDayFoundationAction,
} from "../domain/training/twoDayFoundation";
import { createTwoDayFoundationClient } from "./twoDayFoundationClient";

it("sends the accepted action with the two-day version and decodes that family's response", async () => {
  const reviewDate = createDateOnly("2026-12-01");
  const deviceTimeZone = createIanaTimeZone("America/Los_Angeles");
  const action: TwoDayFoundationAction = {
    kind: "start",
    outings: [
      { day: "tuesday", minutes: 25 },
      { day: "friday", minutes: 25 },
    ],
    rhythm: { kind: "continuous" },
    baseline: "current",
    repeatable: true,
    safety: "clear",
  };
  const preview = evaluateTwoDayFoundation(null, action, reviewDate);
  if (preview.kind === "hold") throw new Error(preview.reason);
  const call = vi
    .fn()
    .mockResolvedValueOnce({ plan: preview.plan })
    .mockResolvedValueOnce({
      plan: { ...preview.plan, version: "another-plan" },
    });
  const client = createTwoDayFoundationClient(
    "runner",
    { currentOwner: () => "runner", call },
    deviceTimeZone,
  );
  expect(await client.save(0, action, reviewDate, "accepted-week")).toEqual(
    preview.plan,
  );
  expect(call).toHaveBeenCalledWith({
    action: "save",
    expectedOwnerId: "runner",
    expectedRevision: 0,
    requestId: "accepted-week",
    mutation: {
      action,
      deviceTimeZone,
      reviewDate,
      version: TWO_DAY_FOUNDATION_VERSION,
    },
  });
  await expect(client.load()).rejects.toThrow();
});
