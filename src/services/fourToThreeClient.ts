import { canonicalJson } from "../domain/materialCommands/contract";
import type { FourToThreeStart } from "../domain/training/fourToThree";
import { decodeSavedThreeDayCalendar, type SavedThreeDayCalendar } from "../domain/training/threeDayCalendarAccount";
import { firebaseTrainingWeekTransport } from "./firebaseWeekTransport";

const transport = firebaseTrainingWeekTransport<object>("internalThreeDayCalendar");

export async function acceptFinishPlan(ownerId: string, choice: FourToThreeStart, preview: SavedThreeDayCalendar) {
  function checkOwner() {
    if (!ownerId || transport.currentOwner() !== ownerId) throw new Error("Reopen your calendar.");
  }
  checkOwner();
  const result = await transport.call({ action: "save", expectedOwnerId: ownerId, requestId: crypto.randomUUID(),
    expectedRevision: 0, mutation: choice });
  checkOwner();
  if (!result || typeof result !== "object" || !("plan" in result)) throw new Error("Missing calendar.");
  const saved = decodeSavedThreeDayCalendar(result.plan);
  if (canonicalJson(saved) !== canonicalJson(preview)) throw new Error("The accepted calendar changed.");
  return saved;
}
