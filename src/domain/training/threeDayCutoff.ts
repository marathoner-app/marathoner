import { isDateOnly } from "./dates.js";
import { METERS_PER_MILE } from "./units.js";

export interface MeasuredOuting {
  date: string;
  miles: number;
  elapsedMinutes: number;
  effort: "easy" | "representative";
}

// Keep an older observation visible without treating it as current race-effort evidence.
const recentDays = 56;
const marathonMiles = 42_195 / METERS_PER_MILE;

export function cutoffPace(cutoffMinutes: number) {
  return cutoffMinutes * 60 / marathonMiles;
}

export function showElapsedPace(seconds: number) {
  const rounded = Math.round(seconds);
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, "0")}`;
}

export function checkMeasuredOuting(outing: MeasuredOuting, asOf: string) {
  if (!isDateOnly(outing.date) || !isDateOnly(asOf) || outing.date > asOf) {
    return "Choose a real outing date on or before the rehearsal date.";
  }
  if (!Number.isFinite(outing.miles) || outing.miles <= 0 || !Number.isFinite(outing.elapsedMinutes) ||
      outing.elapsedMinutes <= 0 || !Number.isFinite(outing.elapsedMinutes * 60 / outing.miles)) {
    return "Enter the measured distance and the full elapsed time. Both must be greater than zero.";
  }
  return null;
}

export function compareMeasuredOutings(cutoffMinutes: number, outings: readonly MeasuredOuting[], asOf: string) {
  const required = cutoffPace(cutoffMinutes);
  const byDate = new Map<string, MeasuredOuting>();
  for (const outing of outings) {
    if (!checkMeasuredOuting(outing, asOf)) byDate.set(outing.date, outing);
  }
  const rows = [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date)).map(outing => ({
    ...outing, pace: outing.elapsedMinutes * 60 / outing.miles,
    recent: (Date.parse(asOf) - Date.parse(outing.date)) / 86_400_000 <= recentDays,
  }));
  const sample = rows.filter(row => row.effort === "representative" && row.recent).slice(0, 2);
  const repeatedGap = sample.length === 2 && sample.every(row => row.pace > required);
  const gap = repeatedGap
    ? Math.round(sample.reduce((sum, row) => sum + row.elapsedMinutes * 60, 0) /
      sample.reduce((sum, row) => sum + row.miles, 0) - required)
    : null;
  return { rows, required, gap, comparableCount: sample.length };
}
