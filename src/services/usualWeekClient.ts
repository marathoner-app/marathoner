import { isDateOnly } from "../domain/training/dates";
import { isWeekday } from "../domain/training/rehearsalWeekCalendar";
import { decodeUsualWeek, type RoutineChoice, type RoutineReview } from "../domain/training/usualWeek";
import { firebaseTrainingWeekTransport } from "./firebaseWeekTransport";

const transport = firebaseTrainingWeekTransport<object>("base");

async function request(owner: string, data: object) {
  if (!owner || transport.currentOwner() !== owner) throw new Error("Account changed.");
  const response = await transport.call({ ...data, routine: true, expectedOwnerId: owner });
  if (transport.currentOwner() !== owner) throw new Error("Account changed.");
  return response;
}

export async function loadRoutine(owner: string): Promise<RoutineReview> {
  const data = await request(owner, { action: "load" }) as RoutineReview;
  if (!data || !isDateOnly(data.start) || !Array.isArray(data.available) || !data.available.every(isWeekday) ||
      ![data.weekly, data.longest, data.count].every(n => Number.isSafeInteger(n) && n > 0) ||
      !["mile", "kilometer"].includes(data.unit) || !(data.hold === null || typeof data.hold === "string") ||
      typeof data.digest !== "string" || !/^[a-f0-9]{64}$/.test(data.digest)) throw new Error("Invalid routine.");
  return { ...data, previous: data.previous === null ? null : decodeUsualWeek(data.previous) };
}

export async function saveRoutine(owner: string, review: RoutineReview, mutation: RoutineChoice) {
  const expectedRevision = review.previous?.revision ?? 0;
  const plan = decodeUsualWeek(await request(owner, {
    action: "save", expectedRevision, requestId: crypto.randomUUID(), mutation,
  }));
  if (plan.revision !== expectedRevision + 1 || plan.start !== mutation.start ||
      plan.runs.length !== mutation.runs.length || plan.runs.some((run, i) =>
        run.day !== mutation.runs[i].day || run.meters !== mutation.runs[i].meters)) throw new Error("Unconfirmed routine.");
  return plan;
}
