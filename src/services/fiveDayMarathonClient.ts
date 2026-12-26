import { canonicalJson } from "../domain/materialCommands/contract";
import { developmentWeekPlanIds } from "../domain/training/developmentWeekIds";
import type { PublishedWeek } from "../training/usePublishedWeek";
import { decodeRace, fiveDayRaceOutings, type SavedFiveDayRace, type FiveDayRaceAction, type FourToFiveStart, type RaceReview } from "../domain/training/fiveDayPersonalCalendar";
import { firebaseTrainingWeekTransport } from "./firebaseWeekTransport";

export function publishedFiveDayRace(plan: SavedFiveDayRace): PublishedWeek {
  return {
    planId: developmentWeekPlanIds.fiveDayMarathon, phase: "marathon_training",
    outings: fiveDayRaceOutings(plan).map(run => ({
      date: run.date, originalDate: run.originalDate, skipped: run.skipped, kind: run.kind, meters: run.targetDistance, notes: run.notes,
    })),
  };
}

const transport = firebaseTrainingWeekTransport<object>("fiveMarathon");

const splitTransport = firebaseTrainingWeekTransport<object>("fourToFive");

async function request(ownerId: string, data: object, client = transport) {
  const check = () => {
    if (!ownerId || client.currentOwner() !== ownerId) throw new Error("Your account changed.");
  };
  check();
  const result = await client.call({ ...data, expectedOwnerId: ownerId });
  check();
  if (!result || typeof result !== "object" || !("plan" in result)) throw new Error("Missing calendar response.");
  return { plan: result.plan === null ? null : decodeRace(result.plan), facts: "facts" in result ? result.facts : null };
}

export async function loadFiveDayRace(ownerId: string): Promise<RaceReview> {
  const { plan, facts } = await request(ownerId, { action: "load" });
  if (!facts || typeof facts !== "object" || !("digest" in facts) || typeof facts.digest !== "string" ||
      !("targets" in facts) || !Array.isArray(facts.targets) || (plan ? facts.targets.length < 1 || facts.targets.length > 5 : facts.targets.length !== 5)) throw new Error("Missing training week.");
  return { plan, facts: facts as RaceReview["facts"] };
}

export async function saveFiveDayRace(ownerId: string, expectedRevision: number, mutation: FiveDayRaceAction | FourToFiveStart, requestId: string) {
  const { plan } = await request(ownerId, { action: "save", expectedRevision, mutation, requestId },
    mutation.kind === "split" ? splitTransport : transport);
  if (!plan || plan.revision !== expectedRevision + 1 ||
      ((mutation.kind === "accept" || mutation.kind === "split") && canonicalJson(plan.accepted) !== canonicalJson(mutation)) ||
      (mutation.kind === "date" && canonicalJson(plan.dateChanges?.at(-1)) !== canonicalJson(mutation.change)) ||
      (mutation.kind === "raceResult" && plan.raceOutcome !== mutation.outcome) ||
      (mutation.kind === "report" && canonicalJson(plan.reports.at(-1)) !== canonicalJson(mutation)) ||
      (mutation.kind === "choice" && plan.pickups !== mutation.pickups)) throw new Error("Could not confirm the calendar change.");
  return plan;
}
