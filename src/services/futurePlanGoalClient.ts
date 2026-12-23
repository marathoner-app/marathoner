import { canonicalJson } from "../domain/materialCommands/contract";
import { decodeGoal, type FuturePlanGoal } from "../domain/training/futurePlanGoal";
import { firebaseTrainingWeekTransport } from "./firebaseWeekTransport";

const transport = firebaseTrainingWeekTransport<object>("internalFuturePlanGoal");

export async function requestGoal(ownerId: string, change?: { expectedRevision: number; mutation: FuturePlanGoal }) {
  function checkOwner() {
    if (!ownerId || transport.currentOwner() !== ownerId) throw new Error("The signed-in runner changed.");
  }
  checkOwner();
  const response = await transport.call(change
    ? { action: "save", expectedOwnerId: ownerId, requestId: crypto.randomUUID(), ...change }
    : { action: "load", expectedOwnerId: ownerId });
  checkOwner();
  if (!response || typeof response !== "object" || !("goal" in response)) throw new Error("Missing goal.");
  const goal = response.goal === null ? null : decodeGoal(response.goal);
  if (change && canonicalJson(goal) !== canonicalJson({ ...change.mutation, revision: change.expectedRevision + 1 })) {
    throw new Error("Could not confirm the goal.");
  }
  return goal;
}
