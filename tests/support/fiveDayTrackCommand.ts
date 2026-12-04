import { createRunCompletionCommand } from "../../src/domain/materialCommands/contract.js";
import { createIanaTimeZone, createUtcDateTime, type DateOnly } from "../../src/domain/training/dates.js";
import { createDurationSeconds, milesToMeters } from "../../src/domain/training/units.js";

// Exercise the same command as Track. Generating a run here never establishes
// a match, an effort report or a recovery report for the rehearsal.
export function fiveDayTrackCommand(date: DateOnly, miles: number, commandId: string) {
  return createRunCompletionCommand(commandId, {
    plannedWorkout: null,
    startedAt: createUtcDateTime(date + "T12:00:00.000Z"),
    timeZone: createIanaTimeZone("UTC"),
    distance: milesToMeters(miles),
    duration: createDurationSeconds(miles * 600),
  });
}
