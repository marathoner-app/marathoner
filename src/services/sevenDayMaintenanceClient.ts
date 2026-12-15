import { isDateOnly } from "../domain/training/dates";
import { isWeekday } from "../domain/training/rehearsalWeekCalendar";
import { decodeSevenDayPlan, type SevenDayChoice, type SevenDayReview } from "../domain/training/sevenDayMaintenance";
import { firebaseTrainingWeekTransport } from "./firebaseWeekTransport";

const transport = firebaseTrainingWeekTransport<object>("internalSevenDayMaintenance");

async function request(ownerId: string, data: object) {
  function check() {
    if (!ownerId || ownerId !== transport.currentOwner()) throw new Error("Account changed.");
  }
  check();
  const result = await transport.call({ ...data, expectedOwnerId: ownerId });
  check();
  if (!result || typeof result !== "object" || !("plan" in result)) throw new Error("Missing calendar.");
  return result;
}

export async function loadMaintenance(ownerId: string): Promise<SevenDayReview> {
  const result = await request(ownerId, { action: "load" }) as Partial<SevenDayReview>;
  const { digest, start, available, completed, longest, actualMiles, hold } = result;
  if (!isDateOnly(start) || typeof digest !== "string" || !/^[a-f0-9]{64}$/.test(digest) ||
      !Array.isArray(available) || !available.every(isWeekday) || !Array.isArray(completed) || !completed.every(isWeekday) ||
      typeof longest !== "number" || typeof actualMiles !== "number" || !(hold === null || typeof hold === "string")) {
    throw new Error("Missing training week.");
  }
  return { plan: result.plan === null ? null : decodeSevenDayPlan(result.plan), digest, start, available, completed, longest, actualMiles, hold };
}

export async function saveMaintenance(ownerId: string, expectedRevision: number, mutation: SevenDayChoice) {
  const result = await request(ownerId, { action: "save", requestId: crypto.randomUUID(), expectedRevision, mutation });
  const saved = decodeSevenDayPlan(result.plan);
  if (saved.revision !== expectedRevision + 1 || saved.accepted.start !== mutation.start ||
      saved.accepted.digest !== mutation.digest) throw new Error("Unconfirmed approval.");
  return saved;
}
