import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { savedBaseBlock } from "../domain/training/baseWeekProgress";
import { createDateOnly } from "../domain/training/dates";
import { FIRST_BASE_WEEK_VERSION } from "../domain/training/firstBaseWeek";
import { acceptedFirstBaseWeek, acceptedFirstBaseWeekCheck } from "../domain/training/firstBaseWeekAccount";
import { acceptThreeDayCalendar, type SavedThreeDayCalendar } from "../domain/training/threeDayCalendarAccount";
import { ThreeDayCalendarAccountContext, type ThreeDayCalendarAccount } from "../services/threeDayCalendarClient";
import ThreeDayOpeningReadiness from "./ThreeDayOpeningReadiness";

const date = createDateOnly("2026-12-07");
function fixture(pair = true) {
  let saved = acceptedFirstBaseWeek({
    version: FIRST_BASE_WEEK_VERSION, reviewDate: date, weekStart: date, input: {
      outings: [{ day: "monday", minutes: 30 }, { day: "wednesday", minutes: 56 }, { day: "friday", minutes: 30 }],
      mode: { kind: "run_walk", runSeconds: 120, walkSeconds: 45 }, longerDay: "wednesday",
      weeks: ["comfortable_full", "travel_miss", "comfortable_full"], ready: true, repeatable: true, safety: "clear",
    },
  }, 1);
  for (const choice of ["repeat", "build_bridge_long", "return_bridge_familiar", ...(pair ? ["repeat" as const] : [])] as const) {
    const week = savedBaseBlock(saved.week, saved)?.week ?? saved.week;
    saved = acceptedFirstBaseWeekCheck(saved, {
      choice, safety: "clear", repeatable: true, results: week.workouts.map(({ date }) => ({ date, outcome: "comfortable" })),
    }, week.workouts[2].date);
  }
  const block = savedBaseBlock(saved.week, saved)!;
  const today = block.week.workouts[2].date;
  let calendar: SavedThreeDayCalendar | null = null;
  const account = {
    loadCalendar: vi.fn(async () => calendar),
    saveCheck: vi.fn<ThreeDayCalendarAccount["saveCheck"]>(),
    load: vi.fn(async () => ({ calendar, sourceRevision: saved.revision })),
    accept: vi.fn<ThreeDayCalendarAccount["accept"]>(async (input, revision) => {
      calendar = acceptThreeDayCalendar(input, "firstBaseWeek", revision, block, today);
      return calendar;
    }),
  };
  const view = <ThreeDayCalendarAccountContext.Provider value={account}>
    <ThreeDayOpeningReadiness block={block} today={today} savedRevision={saved.revision}
      familiarLongMinutes={block.completionBridge!.longCycle!.familiarMinutes} />
  </ThreeDayCalendarAccountContext.Provider>;
  return { account, view, saved };
}

async function open() {
  const user = userEvent.setup();
  await user.click(screen.getByText("Recent training and race timing"));
  await user.click(screen.getByRole("button", { name: "Explore full three-day calendar" }));
  return user;
}

const acceptButton = () => screen.queryByRole("button", { name: "Accept this full schedule" });
const setDate = (date: string) => fireEvent.change(screen.getByLabelText(/Compare a race date/), { target: { value: date } });

describe("full three-day marathon proposal", () => {
  it("offers all twenty sample weeks undated, shows short-date conflicts, and tests limits against later weeks", async () => {
    const { view, account } = fixture();
    render(view);
    const user = await open();
    expect(screen.getByText(/No race date yet/)).toBeVisible();
    expect(within(screen.getByRole("list", { name: "All weeks of the three-day calendar" })).getAllByText(/^Week \d+ ·/)).toHaveLength(20);
    expect(acceptButton()).toBeNull();
    setDate("2027-02-03");
    expect(screen.getByRole("list", { name: "Calendar conflicts" })).toHaveTextContent(/115 days short/);
    expect(screen.getByLabelText(/Compare a race date/)).toHaveValue("2027-02-03");
    expect(acceptButton()).toBeNull();
    await user.click(screen.getByRole("button", { name: "Hide full three-day calendar" }));
    await user.click(screen.getByRole("button", { name: "Explore full three-day calendar" }));
    expect(screen.getByLabelText(/Compare a race date/)).toHaveValue("2027-02-03");

    setDate("2027-06-23");
    expect(screen.getByText(/Keep base building until week 1/)).toBeVisible();
    await user.type(screen.getByLabelText(/Monday training limit/), "45");
    const conflicts = screen.getByRole("list", { name: "Calendar conflicts" });
    expect(conflicts).toHaveTextContent(/Week 17 on monday.*55 minutes/);
    expect(acceptButton()).toBeNull();
    await user.click(screen.getByRole("button", {name: "Compare Friday as my growing day"}));
    expect(screen.queryByRole("list", { name: "Calendar conflicts" })).toBeNull();
    expect(acceptButton()).toBeVisible();
    expect(screen.getByText(/Week 17 · 295 training minutes/)).toHaveTextContent("Wednesday 210 min");
    await user.click(screen.getByText(/^Week 17 · Build ·/));
    const outings = screen.getByRole("list", { name: "Week 17 outings" });
    expect(outings).toHaveTextContent("210 min");
    expect(within(outings).getAllByText(/Required/)).toHaveLength(3);
    expect(within(outings).getAllByText("Run 120 sec / walk 45 sec")).toHaveLength(3);
    expect(account.accept).not.toHaveBeenCalled();
  });

  it("saves only on separate acceptance and reopens the exact dated schedule", async () => {
    const { view, account, saved } = fixture();
    const { unmount } = render(view);
    const user = await open();
    setDate("2027-06-23");
    await user.selectOptions(screen.getByLabelText(/Easy day that can gradually get longer/), "friday");
    await user.type(screen.getByLabelText(/Course cutoff/), "360");
    await user.click(screen.getByText(/^Week 5 · Build ·/));
    expect(screen.getByRole("list", { name: "Week 5 outings" })).toHaveTextContent(/Measured outing/);
    await user.click(screen.getByRole("button", { name: "Accept this full schedule" }));
    expect(await screen.findByRole("heading", { name: "Your accepted three-day calendar" })).toBeVisible();
    expect(account.accept).toHaveBeenCalledWith(expect.objectContaining({
      growingDay: "friday", fixedDay: "monday", raceDate: "2027-06-23", cutoffMinutes: 360,
    }), saved.revision, expect.any(String));
    unmount();
    render(view);
    await open();
    expect(await screen.findByText(/Your race is Wed, Jun 23, 2027/)).toBeVisible();
    expect(screen.queryByLabelText(/Compare a race date/)).toBeNull();
    expect(acceptButton()).toBeNull();
    expect(account.accept).toHaveBeenCalledTimes(1);
  });

  it("offers the two affected weeks first, preserves ordinary weeks and restores accepted swaps by date", async () => {
    const { view, account } = fixture();
    const { unmount } = render(view);
    const user = await open();
    setDate("2027-06-23");
    await user.type(screen.getByLabelText(/Monday training limit/), "50");
    expect(screen.getByText(/longer easy outing can move from Monday to Friday/))
      .toHaveTextContent(/same weekly minutes and protects your Wednesday outing/);
    const localSwap = screen.getByRole("button", { name: "Swap easy outings in weeks 15, 17 only" });
    const recurring = screen.getByRole("button", { name: "Compare Friday as my growing day" });
    expect(localSwap.compareDocumentPosition(recurring) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(localSwap);
    const changes = screen.getByRole("list", { name: "Week-specific changes" });
    expect(within(changes).getAllByRole("listitem")).toHaveLength(2);
    expect(changes).toHaveTextContent(/Fri, May 14, 2027 · 55 min.*Mon, May 17, 2027 · 30 min/);
    expect(changes).toHaveTextContent(/Fri, May 28, 2027 · 55 min.*Mon, May 31, 2027 · 30 min/);
    await user.click(screen.getByText(/^Week 16 ·/));
    expect(screen.getByRole("list", { name: "Week 16 outings" })).toHaveTextContent(/Mon, May 24, 2027Building easy outing · Required40 min/);
    await user.click(screen.getByRole("button", { name: "Accept this full schedule" }));
    expect(await screen.findByRole("heading", { name: "Your accepted three-day calendar" })).toBeVisible();
    expect(account.accept.mock.calls[0][0]).toMatchObject({ ordinarySwapWeeks: [15, 17], growingDay: "monday" });
    unmount();
    render(view);
    await open();
    expect(await screen.findByRole("list", { name: "Week-specific changes" })).toHaveTextContent("Fri, May 28, 2027 · 55 min");
    expect(screen.queryByRole("button", { name: "Remove week-specific swaps" })).toBeNull();
  });

  it("keeps compatible calendars exploratory without a saved opening pair", async () => {
    const { view, account } = fixture(false);
    render(view);
    await open();
    setDate("2027-06-23");
    expect(screen.getByText(/Save a comfortable longer week and its following lighter week/)).toBeVisible();
    expect(acceptButton()).toBeNull();
    expect(account.accept).not.toHaveBeenCalled();
  });

  it("does not accept against a different base revision than the one displayed", async () => {
    const { view, account } = fixture();
    account.load.mockResolvedValueOnce({ calendar: null, sourceRevision: 41 });
    render(view);
    await open();
    setDate("2027-06-23");
    expect(screen.getByText(/Your saved base training has changed/)).toBeVisible();
    expect(acceptButton()).toBeNull();
    expect(account.accept).not.toHaveBeenCalled();
  });
});
