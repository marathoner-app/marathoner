import { decodePersonalFourDay, type FourDayFacts, type PersonalDecision, type PersonalFourDay } from "../domain/training/fourDayPersonal";
import { isDateOnly } from "../domain/training/dates";
import { firebaseTrainingWeekTransport } from "./firebaseWeekTransport";

const transport = firebaseTrainingWeekTransport<object>("fourDay");
export type FourDayReview = { facts: FourDayFacts; plan: PersonalFourDay | null };

async function request(ownerId: string, data: object) {
  function check() {
    if (!ownerId || transport.currentOwner() !== ownerId) throw new Error("Your account changed.");
  }
  check();
  const result = await transport.call({ ...data, expectedOwnerId: ownerId });
  check();
  if (!result || typeof result !== "object" || !("plan" in result)) throw new Error("Missing calendar.");
  return { plan: result.plan === null ? null : decodePersonalFourDay(result.plan), facts: "facts" in result ? result.facts : null };
}

export async function loadFourDayTraining(ownerId: string): Promise<FourDayReview> {
  const { plan, facts } = await request(ownerId, { action: "load" });
  if (!facts || typeof facts !== "object" || !("digest" in facts) || typeof facts.digest !== "string" ||
      !("today" in facts) || !isDateOnly(facts.today) || !("available" in facts) || !Array.isArray(facts.available) ||
      !("history" in facts) || !Array.isArray(facts.history) || facts.history.length !== 4) throw new Error("Missing routine.");
  return { plan, facts: facts as FourDayFacts };
}

export async function saveFourDayTraining(ownerId: string, review: FourDayReview, decision: PersonalDecision) {
  const expectedRevision = review.plan?.revision ?? 0;
  if (decision.kind === "race" && decision.choice.fit.elapsedSecondsPerMile === undefined) {
    const fit = { ...decision.choice.fit };
    delete fit.elapsedSecondsPerMile;
    decision = { ...decision, choice: { ...decision.choice, fit } };
  }
  const { plan } = await request(ownerId, { action: "save", expectedRevision, requestId: crypto.randomUUID(),
    mutation: { decision, digest: review.facts.digest } });
  if (!plan || plan.revision !== expectedRevision + 1 ||
      (decision.kind === "raceResult" && plan.raceOutcome !== decision.outcome) || (decision.kind === "base" ? !plan.base || plan.race : !plan.race)) {
    throw new Error("Could not confirm the approval.");
  }
  return plan;
}
