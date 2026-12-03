import { describe, expect, it, vi } from "vitest";
import { createDateOnly, createIanaTimeZone } from "../domain/training/dates";
import { evaluateLearnToRun, LEARN_TO_RUN_VERSION, type LearnToRunAction } from "../domain/training/learnToRun";
import { createLearnToRunClient } from "./learnToRunClient";

const deviceTimeZone = createIanaTimeZone("America/Los_Angeles");
const reviewDate = createDateOnly("2026-12-02");
const action: LearnToRunAction = {
  kind: "start",
  input: {
    days: ["monday", "wednesday", "saturday"], startingPoint: "no_recent_runs",
    comfortableWalking: true, safety: "clear", rhythm: null,
  },
};

describe("learn-to-run account client", () => {
  it("sends the reviewed action only on save and verifies the returned revision", async () => {
    const preview = evaluateLearnToRun(null, action, reviewDate);
    if (preview.kind !== "preview") throw new Error("Expected a learn-to-run fixture.");
    const call = vi.fn()
      .mockResolvedValueOnce({ plan: null })
      .mockResolvedValueOnce({ plan: preview.plan })
      .mockResolvedValueOnce({ plan: preview.plan });
    const client = createLearnToRunClient("runner", { currentOwner: () => "runner", call }, deviceTimeZone);
    expect(await client.load()).toBeNull();
    expect(call).toHaveBeenNthCalledWith(1, { action: "load", expectedOwnerId: "runner" });
    expect(await client.save(0, action, reviewDate, "accepted-start")).toEqual(preview.plan);
    expect(call).toHaveBeenNthCalledWith(2, {
      action: "save", expectedOwnerId: "runner", expectedRevision: 0, requestId: "accepted-start",
      mutation: { action, version: LEARN_TO_RUN_VERSION, reviewDate, deviceTimeZone },
    });
    await expect(client.save(1, action, reviewDate, "second-device")).rejects.toThrow(/could not be confirmed/);
  });

  it("rejects a changed owner before sending and after a pending response", async () => {
    let uid: string | null = null;
    const call = vi.fn(async () => { uid = "another"; return { plan: null }; });
    const client = createLearnToRunClient("runner", { currentOwner: () => uid, call }, deviceTimeZone);
    await expect(client.load()).rejects.toThrow(/account changed/);
    expect(call).not.toHaveBeenCalled();
    uid = "runner";
    await expect(client.load()).rejects.toThrow(/account changed/);
    expect(call).toHaveBeenCalledOnce();
  });
});
