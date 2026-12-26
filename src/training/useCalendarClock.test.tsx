import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createIanaTimeZone } from "../domain/training/dates";
import { useCalendarClock } from "./useCalendarClock";

afterEach(() => { vi.useRealTimers(); });

it.each(["focus", "pageshow", "visibilitychange", "timer"])("advances Home across local midnight on %s", event => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-08T07:59:00Z"));
  const { result, unmount } = renderHook(() => useCalendarClock(createIanaTimeZone("America/Los_Angeles")));
  const priorDay = result.current;
  act(() => vi.advanceTimersByTime(30_000));
  expect(result.current).toBe(priorDay);
  act(() => {
    if (event === "timer") vi.advanceTimersByTime(30_000);
    else {
      vi.setSystemTime(new Date("2026-12-08T08:00:00Z"));
      (event === "visibilitychange" ? document : window).dispatchEvent(new Event(event));
    }
  });
  expect(result.current.toISOString()).toBe("2026-12-08T08:00:00.000Z");
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
