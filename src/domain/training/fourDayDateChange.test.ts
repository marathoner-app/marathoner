import { expect, it } from "vitest";
import { createDateOnly } from "./dates";
import { fourDayCalendars } from "./fourDayCalendar";
import { checkDateChange, datePreview, datedWeek, isFourDayDateChange, type FourDayDateChange } from "./fourDayDateChange";
import { addDays } from "./rehearsalWeekCalendar";

const date = (offset: number) => addDays(createDateOnly("2026-01-05"), offset);
const move: FourDayDateChange = { kind: "move", date: date(1), to: date(2), confirmed: true };
const calendars = fourDayCalendars(date(139));

it("keeps a move in its accepted week and protects spacing, blocked dates, Sunday and race week", () => {
  expect(calendars).toHaveLength(8);
  for (const calendar of calendars) {
    const preview = (n: number) => datePreview(calendar, date(n), [], []);
    expect(preview(1)?.replacement).toBe(date(2));
    expect(preview(3)?.replacement).toBeUndefined(); // Friday through Sunday would be three in a row.
    expect(preview(5)?.replacement).toBeUndefined();
    expect(preview(6)).toBeNull();
    expect(preview(113)?.replacement).toBe(date(114));
    expect(preview(120)?.replacement).toBeUndefined();
    expect(preview(134)).toBeNull();
    expect(() => checkDateChange(calendar, move, [], [date(2)])).toThrow();
    expect(() => checkDateChange(calendar, { ...move, to: date(8) }, [], [])).toThrow();
    const week = calendar.weeks[0];
    expect(datedWeek(week, [move])[0]).toMatchObject({ date: date(2), originalDate: date(1), miles: week.miles[0] });
    expect(() => checkDateChange(calendar, move, [move], [])).toThrow();
    expect(datePreview(calendar, date(3), [{ kind: "skip", date: date(1) }], [])?.total)
      .toBe(week.miles[1] + week.miles[2] + week.miles[3]);
  }
});

it("requires confirmation of the replacement and rejects mixed or forged choices", () => {
  expect(isFourDayDateChange(move)).toBe(true);
  expect(isFourDayDateChange({ ...move, confirmed: false })).toBe(false);
  expect(isFourDayDateChange({ ...move, kind: "skip" })).toBe(false);
  expect(isFourDayDateChange({ ...move, miles: 8 })).toBe(false);
  expect(isFourDayDateChange({ kind: "skip", date: "2026-02-30" })).toBe(false);
});
