import { isDateOnly, type DateOnly } from "./dates.js";
import { addDays } from "./rehearsalWeekCalendar.js";

interface Observation {
  date: string;
  pace: string;
}

// Manual observations only. Never infer effort from a whole-run average,
// a finish goal, an import, or a race at a different effort.
export interface PaceContext {
  version: 1;
  goal: string;
  first: Observation;
  second: Observation;
  race: Observation;
  comparable: boolean;
}

export const emptyPaceContext: PaceContext = {
  version: 1, goal: "", comparable: false,
  first: { date: "", pace: "" }, second: { date: "", pace: "" }, race: { date: "", pace: "" },
};

function observation(value: unknown): value is Observation {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 2 ||
      !("date" in value && "pace" in value)) return false;
  return (value.date === "" && value.pace === "") || (isDateOnly(value.date) &&
    typeof value.pace === "string" && /^(?:[1-9]|[1-5]\d):[0-5]\d$/.test(value.pace));
}

export function isPaceContext(input: unknown): input is PaceContext {
  if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).length !== 6) return false;
  const v = input as Partial<PaceContext>;
  return v.version === 1 && typeof v.goal === "string" && (v.goal === "" || /^(?:[1-9]|1\d|2[0-3]):[0-5]\d$/.test(v.goal)) &&
    observation(v.first) && observation(v.second) && observation(v.race) && typeof v.comparable === "boolean" &&
    (!v.first.date || v.first.date !== v.second.date) && (!v.comparable || !!(v.first.date && v.second.date));
}

export function validPacingToday(context: PaceContext, today: DateOnly) {
  return isPaceContext(context) && [context.first, context.second, context.race].every(item => item.date <= today);
}

export function savedPacing(reports: readonly { pacing?: PaceContext }[]) {
  return [...reports].reverse().find(report => report.pacing)?.pacing ?? emptyPaceContext;
}

function seconds(pace: string) {
  const [minutes, remainder] = pace.split(":").map(Number);
  return minutes * 60 + remainder;
}

export function pickupReference(context: PaceContext, date: DateOnly) {
  const earliest = addDays(date, -56);
  const recent = (item: Observation) => item.date >= earliest && item.date <= date;
  if (!validPacingToday(context, date) || !context.comparable || !recent(context.first) || !recent(context.second)) return "";
  const [fast, slow] = [context.first, context.second].sort((a, b) => seconds(a.pace) - seconds(b.pace));
  const range = fast.pace === slow.pace ? fast.pace : fast.pace + "–" + slow.pace;
  return `Your controlled 20-second stretches on ${fast.date} and ${slow.date} were ${range}/mi. Use that only as a reference for the pickups. Go by feel.`;
}

export function raceContext(context: PaceContext, today: DateOnly) {
  return validPacingToday(context, today) && context.race.date >= addDays(today, -56)
    ? `Race on ${context.race.date} · ${context.race.pace}/mi. For comparison only.` : "";
}
