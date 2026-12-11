import type { BaseWeekCheckAction } from "../domain/training/baseWeekCheck";
import { savedBaseBlock } from "../domain/training/baseWeekProgress";
import type { DateOnly } from "../domain/training/dates";
import { FIRST_BASE_WEEK_VERSION, firstBaseWeekStart } from "../domain/training/firstBaseWeek";
import { acceptedFirstBaseWeek, acceptedFirstBaseWeekCheck } from "../domain/training/firstBaseWeekAccount";

/** All six outings in the opening pair are reported through the existing versioned base rules. */
export function readyThreeDayBase(reviewDate: DateOnly, initialSundayMinutes = 20) {
  let saved = acceptedFirstBaseWeek({
    version: FIRST_BASE_WEEK_VERSION, reviewDate, weekStart: firstBaseWeekStart(reviewDate),
    input: {
      outings: (["tuesday", "thursday", "sunday"] as const).map(day => ({ day, minutes: day === "sunday" ? initialSundayMinutes : 20 })),
      longerDay: "sunday", mode: { kind: "run_walk", runSeconds: 180, walkSeconds: 60 },
      weeks: ["comfortable_full", "travel_miss", "comfortable_full"], ready: true, repeatable: true, safety: "clear",
    },
  }, 1);
  const state = () => savedBaseBlock(saved.week, saved);
  function check(choice: BaseWeekCheckAction["choice"]) {
    const week = state()?.week ?? saved.week;
    saved = acceptedFirstBaseWeekCheck(saved, {
      choice, safety: "clear", repeatable: true, ...(choice === "build_second" && { secondDay: "thursday" as const }),
      results: week.workouts.map(({ date }) => ({ date, outcome: "comfortable" })),
    }, week.workouts[2].date);
  }
  for (const choice of ["build", "build", "repeat", "build", "build", "build_second", "build_second_toward_30",
    "build_second_toward_30", "repeat", "build_second_toward_30", "build_second_toward_30"] as const) check(choice);
  for (let easy = 22; easy <= 30; easy += 2) {
    if (state()!.completionBridge!.suggestEasierWeek) check("repeat");
    check("build_bridge_easy");
  }
  for (let longer = initialSundayMinutes + 10; longer < 60; longer += 2) {
    if (state()!.completionBridge!.suggestEasierWeek) {
      check("repeat_bridge_long");
      check("return_bridge_familiar");
    }
    check("build_bridge_long");
    check("return_bridge_familiar");
  }
  check("repeat_bridge_long");
  return saved;
}
