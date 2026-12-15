import { canonicalJson } from "../domain/materialCommands/contract";
import { decodeRace, type FiveDayRaceAction, type RaceReview } from "../domain/training/fiveDayPersonalCalendar";
import { firebaseTrainingWeekTransport } from "./firebaseWeekTransport";

const transport = firebaseTrainingWeekTransport<object>("internalFiveDayMarathon");

async function request(ownerId: string, data: object) {
  const check = () => {
    if (!ownerId || transport.currentOwner() !== ownerId) throw new Error("Your account changed.");
  };
  check();
  const result = await transport.call({ ...data, expectedOwnerId: ownerId });
  check();
  if (!result || typeof result !== "object" || !("plan" in result)) throw new Error("Missing calendar response.");
  return { plan: result.plan === null ? null : decodeRace(result.plan), facts: "facts" in result ? result.facts : null };
}

export async function loadFiveDayRace(ownerId: string): Promise<RaceReview> {
  const { plan, facts } = await request(ownerId, { action: "load" });
  if (!facts || typeof facts !== "object" || !("digest" in facts) || typeof facts.digest !== "string" ||
      !("targets" in facts) || !Array.isArray(facts.targets) || facts.targets.length !== 5) throw new Error("Missing training week.");
  return { plan, facts: facts as RaceReview["facts"] };
}

export async function saveFiveDayRace(ownerId: string, expectedRevision: number, mutation: FiveDayRaceAction, requestId: string) {
  const { plan } = await request(ownerId, { action: "save", expectedRevision, mutation, requestId });
  if (!plan || plan.revision !== expectedRevision + 1 ||
      (mutation.kind === "accept" && canonicalJson(plan.accepted) !== canonicalJson(mutation)) ||
      (mutation.kind === "report" && canonicalJson(plan.reports.at(-1)) !== canonicalJson(mutation)) ||
      (mutation.kind === "choice" && plan.pickups !== mutation.pickups)) throw new Error("Could not confirm the calendar change.");
  return plan;
}
