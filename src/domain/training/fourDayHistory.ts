import { isDateOnly, type DateOnly } from "./dates.js";
import type { FourDayFacts } from "./fourDayPersonal.js";
import { addDays } from "./rehearsalWeekCalendar.js";

// A blank is unknown. In particular, a travel miss is not a zero-mile week.
export interface RecentWeek {
  date: DateOnly;
  miles: number | null;
  longMiles: number | null;
}

export function trackWeeks(facts: FourDayFacts): RecentWeek[] {
  return facts.history.map(({ date, miles, longMiles }) => ({ date, miles: miles || null, longMiles }));
}

function distance(value: unknown): value is number | null {
  return value === null || (typeof value === "number" && Number.isFinite(value) && value >= 0);
}

export function validWeeks(value: unknown): value is RecentWeek[] {
  return Array.isArray(value) && value.length === 4 && Array.from(value).every((week, index) =>
    week && typeof week === "object" && Object.keys(week).length === 3 &&
    isDateOnly(week.date) && new Date(week.date + "T00:00:00Z").getUTCDay() === 0 &&
    (!index || addDays(value[index - 1].date, 7) === week.date) &&
    distance(week.miles) && distance(week.longMiles) &&
    (week.longMiles === null || week.miles === null || week.miles >= week.longMiles));
}

// Keep older reports readable. New comparisons apply the return rule as well.
export function recordedRhythm(answers: readonly string[]) {
  return answers.length === 4 && Array.from(answers).every(a => ["usual", "recovery", "travel"].includes(a)) &&
    answers.filter(a => a === "travel").length <= 1 && answers[3] !== "travel" && answers.includes("usual");
}

export function rhythmEstablished(answers: readonly string[]) {
  return recordedRhythm(answers) && answers.filter(a => a === "recovery").length <= 1 &&
    (!answers.includes("travel") || (answers[2] === "usual" && answers[3] === "usual"));
}

export function weekIssue(facts: FourDayFacts, answers: readonly string[], weeks: RecentWeek[]) {
  if (!rhythmEstablished(answers)) {
    if (answers.includes("travel") && !answers.includes("building") && answers.filter(a => a === "travel").length === 1 &&
        (answers[2] !== "usual" || answers[3] !== "usual")) {
      return "After travel, check back after two comfortable usual long runs in a row. Keep your familiar routine for now.";
    }
    return "Build a comfortable weekly long run first. Keep the same total and shift a mile to Sunday when it fits.";
  }
  if (!weeks.length && !facts.history.length) return null;
  if (!validWeeks(weeks) || weeks.some((week, i) => week.date !== facts.history[i]?.date ||
      (week.miles === null && facts.history[i].miles > 0) ||
      (week.longMiles === null && facts.history[i].longMiles !== null))) {
    return "Check the four week totals and Sunday distances. Each week includes Sunday.";
  }
  if (weeks.some((w, i) => answers[i] !== "travel" && (w.longMiles === 0 || w.miles === 0))) {
    return "Review the zero-mile dates. Count a shorter recovery outing only if you completed it.";
  }
  return null;
}

// With incomplete records the runner's stated repeatable distances still matter.
// For a fully described routine, one unusually long Sunday cannot establish a pattern.
export function recentLoad(weeks: RecentWeek[], answers: readonly string[]) {
  const regular = weeks.filter((_, index) => answers[index] === "usual");
  const longRuns = regular.flatMap(w => w.longMiles === null ? [] : [w.longMiles]).sort((a, b) => a - b);
  const long = longRuns.length === regular.length && longRuns.length >= 2
    ? longRuns[Math.floor((longRuns.length - 1) / 2)] : null;
  const high = regular.length && regular.every(w => w.miles !== null)
    ? Math.max(...regular.map(w => w.miles!)) : null;
  return { long, high };
}
