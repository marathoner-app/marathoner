import { isDateOnly, type DateOnly } from "./dates.js";

// A race result is the runner's report. It never creates or edits a Track run.
export type MarathonOutcome = "finished" | "partial" | "missed";
export type RaceResultDecision = { kind: "raceResult"; raceDate: DateOnly; outcome: MarathonOutcome };

export function isMarathonOutcome(value: unknown): value is MarathonOutcome {
  return value === "finished" || value === "partial" || value === "missed";
}

export function isRaceResultDecision(value: unknown): value is RaceResultDecision {
  return !!value && typeof value === "object" && Object.keys(value).length === 3 &&
    "kind" in value && value.kind === "raceResult" && "raceDate" in value && isDateOnly(value.raceDate) &&
    "outcome" in value && isMarathonOutcome(value.outcome);
}
