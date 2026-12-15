import type { DocumentReference } from "firebase-admin/firestore";
import { savedBaseBlock } from "../../src/domain/training/baseWeekProgress";
import { createDateOnly } from "../../src/domain/training/dates";
import { developmentWeekPlanIds } from "../../src/domain/training/developmentWeekIds";
import { addDays } from "../../src/domain/training/rehearsalWeekCalendar";
import { createDurationSeconds } from "../../src/domain/training/units";
import { RETURN_WEEK_VERSION } from "../../src/domain/training/returnWeek";
import { earliestThreeDayCalendarStart } from "../../src/domain/training/threeDayCalendarAccount";
import { readyThreeDayBase } from "../../src/test/threeDayCalendarBase";
import { baseWeekCalendar, publishDevelopmentWeek } from "../../functions/src/publishDevelopmentWeek";

export type PersonalBase = "trainingFirstBaseWeek" | "trainingReturnWeek";

// Begin at the last base Sunday. Generate the prior decisions with the actual progression rules.
export async function preparePersonalBase(owner: DocumentReference, source: PersonalBase) {
  if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST ?? "")) throw new Error("Local demo only");
  const base = readyThreeDayBase(createDateOnly("2025-03-05"));
  const block = savedBaseBlock(base.week, base)!;
  const today = block.week.workouts[2].date;
  const start = earliestThreeDayCalendarStart(block, today);
  const returning = source === "trainingReturnWeek";
  const plan = returning ? {
    version: RETURN_WEEK_VERSION, revision: base.revision + 3,
    history: ["shorter", "comfortable_full", "comfortable_full"], mode: base.week.mode,
    followUp: base.followUp, baseReviews: base.baseReviews,
    week: { kind: "base", start: base.weekStart, workouts: base.week.workouts.map(({date, day, minutes}) =>
      ({ date, day, minutes, credited: false })) },
  } : { ...base, source: { starterRevision: 4, weeks: base.input.weeks.map(outcome => ({ start: null, end: null, outcome })) } };
  const week = baseWeekCalendar(base);
  // Only the learn-to-run source includes a walking warm-up and cool-down.
  const outings = returning ? block.week.workouts.map(({ date, minutes }) => ({
    date, kind: "walk_run" as const, targetDuration: createDurationSeconds(minutes * 60),
    notes: "Keep your intervals of 180 seconds running and 60 seconds walking.",
  })) : week.outings;
  const planId = returning ? developmentWeekPlanIds.returning : developmentWeekPlanIds.learnToRun;
  const now = new Date(today + "T18:00:00Z");
  await owner.firestore.runTransaction(async tx => {
    await publishDevelopmentWeek(tx, owner, { ...week, planId, outings }, now);
    tx.create(owner.collection("internalRehearsals").doc(source), { ownerId: owner.id, plan,
      lastReceipt: { revision: plan.revision, digest: "a".repeat(64), requestId: "fixture-base" } });
  });
  return { start, today, race: addDays(start, 139), planId, revision: plan.revision };
}
