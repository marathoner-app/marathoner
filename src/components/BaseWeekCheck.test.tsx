import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createDateOnly } from "../domain/training/dates";
import type { BaseWeekCheckAction } from "../domain/training/baseWeekCheck";
import { savedBaseBlock } from "../domain/training/baseWeekProgress";
import { FIRST_BASE_WEEK_VERSION } from "../domain/training/firstBaseWeek";
import { acceptedFirstBaseWeek, acceptedFirstBaseWeekCheck } from "../domain/training/firstBaseWeekAccount";
import { evaluateReturnWeek, RETURN_WEEK_VERSION, type SavedReturnWeek } from "../domain/training/returnWeek";
import type { FirstBaseWeekClient } from "../services/firstBaseWeekClient";
import type { ReturnWeekClient } from "../services/returnWeekClient";
import FirstBaseWeekRehearsal from "./FirstBaseWeekRehearsal";
import ReturnWeekRehearsal from "./ReturnWeekRehearsal";

const firstDate = createDateOnly("2026-12-07");
const friday = createDateOnly("2026-12-11");
const secondFriday = createDateOnly("2026-12-18");
const opening = acceptedFirstBaseWeek(
  {
    version: FIRST_BASE_WEEK_VERSION,
    reviewDate: firstDate,
    weekStart: firstDate,
    input: {
      outings: [
        { day: "monday", minutes: 20 },
        { day: "wednesday", minutes: 20 },
        { day: "friday", minutes: 20 },
      ],
      longerDay: "wednesday",
      mode: { kind: "run_walk", runSeconds: 120, walkSeconds: 45 },
      weeks: ["comfortable_full", "travel_miss", "comfortable_full"],
      ready: true,
      repeatable: true,
      safety: "clear",
    },
  },
  1,
);

function directAccount(initial = opening) {
  let record = initial;
  return {
    load: vi.fn(async () => record),
    save: vi.fn(),
    saveCheck: vi.fn<FirstBaseWeekClient["saveCheck"]>(async (_revision, action, date) => {
      record = acceptedFirstBaseWeekCheck(record, action, date);
      return record;
    }),
  };
}
const button = (name: string) => screen.getByRole("button", { name });
const select = (name: string | RegExp) => screen.getByRole("combobox", { name });
type User = ReturnType<typeof userEvent.setup>;
async function report(user: User, longer: string, dates = [7, 9, 11]) {
  await user.click(await screen.findByRole("button", { name: "Check in on this week" }));
  await user.selectOptions(select(new RegExp(`^Monday, Dec ${dates[0]} ·`)), "comfortable");
  await user.selectOptions(select(new RegExp(`^Wednesday, Dec ${dates[1]} ·`)), longer);
  await user.selectOptions(select(new RegExp(`^Friday, Dec ${dates[2]} ·`)), "comfortable");
  await user.selectOptions(select(/Any unusual pain/), "clear");
}
async function reportCurrentWeek(user: User) {
  await user.click(await screen.findByRole("button", { name: "Check in on this week" }));
  const outings = screen.getByRole("group", { name: "Your three outings" });
  for (const field of within(outings).getAllByRole("combobox")) await user.selectOptions(field, "comfortable");
  await user.selectOptions(select(/Any unusual pain/), "clear");
}
async function preview(user: User, choice: string) {
  await user.selectOptions(select("Longer outing next week"), choice);
  await user.selectOptions(select(/Could you comfortably repeat/), "yes");
  await user.click(button("Preview next week"));
}

function comfortableHistory(choices: BaseWeekCheckAction["choice"][]) {
  let saved = opening;
  for (const choice of choices) {
    const week = savedBaseBlock(saved.week, saved)?.week ?? saved.week;
    saved = acceptedFirstBaseWeekCheck(saved, {
      results: week.workouts.map(({ date }) => ({ date, outcome: "comfortable" })),
      choice, safety: "clear", repeatable: true,
    }, week.workouts[2].date);
  }
  return saved;
}

function comfortableSecondDayHistory(continued: BaseWeekCheckAction["choice"][] = []) {
  let saved = comfortableHistory(["build", "build", "repeat", "build", "build"]);
  const choices: BaseWeekCheckAction["choice"][] = ["build_second", ...continued];
  for (const choice of choices) {
    const week = savedBaseBlock(saved.week, saved)!.week;
    saved = acceptedFirstBaseWeekCheck(saved, {
      choice, ...(choice === "build_second" ? { secondDay: "monday" as const } : {}),
      results: week.workouts.map(({ date }) => ({ date, outcome: "comfortable" })),
      safety: "clear", repeatable: true,
    }, week.workouts[2].date);
  }
  return saved;
}

describe("Training Check after the first base week", () => {
  it("shows exact interval minutes and seconds in a check-in and its follow-up week", async () => {
    const user = userEvent.setup();
    const saved = acceptedFirstBaseWeek({
      version: FIRST_BASE_WEEK_VERSION, reviewDate: firstDate, weekStart: firstDate,
      input: {
        ...opening.input,
        outings: opening.input.outings.map(outing => ({ ...outing, minutes: 352 / 60 })),
        mode: { kind: "run_walk", runSeconds: 47, walkSeconds: 41 },
      },
    }, 1);
    render(<FirstBaseWeekRehearsal entryPoint="training-check" today={friday} client={directAccount(saved)} />);
    await report(user, "comfortable");
    expect(select(/^Monday, Dec 7 · 5:52 min/)).toBeVisible();
    expect(screen.getByRole("option", { name: /Wednesday · 9:52 min/ })).toBeVisible();
    await preview(user, "build");
    const proposal = screen.getByRole("region", { name: "Next base week preview" });
    expect(proposal).toHaveTextContent(/Wednesday, Dec 16.*9:52 min.*Previously 7:52 min/);
    expect(proposal).toHaveTextContent("21:36 minutes this week");
  });

  it("offers repeat and growth after a comfortable week, dating only the chosen day at 24 minutes; acceptance reopens from Setup", async () => {
    const user = userEvent.setup(),
      client = directAccount();
    const view = render(
      <FirstBaseWeekRehearsal entryPoint="training-check" today={friday} client={client} />,
    );
    await report(user, "comfortable");
    expect(screen.getByRole("option", { name: /Wednesday · 22 min/ })).toBeVisible();
    await preview(user, "build");
    const proposal = screen.getByRole("region", { name: "Next base week preview" });
    const runs = within(proposal).getAllByRole("listitem");
    expect(runs[0]).toHaveTextContent(/Monday, Dec 14.*20 min/);
    expect(runs[1]).toHaveTextContent(/Wednesday, Dec 16.*24 min.*Previously 22 min/);
    expect(runs[2]).toHaveTextContent(/Friday, Dec 18.*20 min/);
    expect(proposal).toHaveTextContent("64 minutes this week");
    expect(proposal).toHaveTextContent("120 seconds running and 45 seconds walking");
    expect(client.saveCheck).not.toHaveBeenCalled();
    await user.click(button("Keep my saved week"));
    expect(screen.getByRole("region", { name: "Accepted first base week" })).toHaveTextContent("62 minutes");
    await report(user, "comfortable");
    await preview(user, "build");
    await user.click(button("Accept this week"));
    await screen.findByRole("region", { name: "Accepted next base week" });
    expect(client.saveCheck).toHaveBeenCalledOnce();
    expect(client.saveCheck).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ choice: "build" }),
      friday,
      expect.any(String),
    );
    view.unmount();
    render(<FirstBaseWeekRehearsal entryPoint="setup" today={friday} client={client} />);
    const saved = await screen.findByRole("region", { name: "Accepted next base week" });
    expect(saved).toHaveTextContent("64 minutes this week");
    expect(screen.queryByRole("button", { name: "Check in on this week" })).toBeNull();
  });

  it("checks the active dated week when a returning runner reopens Setup, and preserves it on decline", async () => {
    const user = userEvent.setup();
    const client = directAccount(comfortableHistory(["build"]));
    render(<FirstBaseWeekRehearsal entryPoint="setup" today={secondFriday} client={client} />);
    await report(user, "comfortable", [14, 16, 18]);
    expect(screen.getByRole("heading", { name: "How did this base week feel?" })).toBeVisible();
    expect(select(/^Wednesday, Dec 16 · 24 min/)).toBeVisible();
    await preview(user, "build");
    expect(screen.getByRole("region", { name: "Next base week preview" })).toHaveTextContent(
      /Wednesday, Dec 23.*26 min.*Previously 24 min/,
    );
    await user.click(button("Keep my saved week"));
    expect(client.saveCheck).not.toHaveBeenCalled();
    expect(screen.getByRole("region", { name: "Accepted next base week" })).toHaveTextContent("64 minutes this week");
  });

  it("lets a runner leave a later review on hold without reopening or replacing their original week", async () => {
    const user = userEvent.setup();
    const client = directAccount(comfortableHistory(["build"]));
    render(<FirstBaseWeekRehearsal entryPoint="training-check" today={secondFriday} client={client} />);
    await report(user, "partial", [14, 16, 18]);
    expect(screen.getByText(/Runner profile on Home/)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Review my usual routine" })).toBeNull();
    await user.click(button("Back to saved week"));
    expect(screen.getByRole("region", { name: "Accepted next base week" })).toHaveTextContent("64 minutes this week");
    expect(client.save).not.toHaveBeenCalled();
    expect(client.saveCheck).not.toHaveBeenCalled();
  });

  it("offers the familiar shorter outing after a hard longer run and withdraws the offer for symptoms or an unknown outcome", async () => {
    const user = userEvent.setup(),
      client = directAccount();
    render(<FirstBaseWeekRehearsal entryPoint="training-check" today={friday} client={client} />);
    await report(user, "difficult");
    expect(within(select("Longer outing next week")).getAllByRole("option")).toHaveLength(2);
    await preview(user, "ease");
    const proposal = screen.getByRole("region", { name: "Next base week preview" });
    expect(proposal).toHaveTextContent("The longer outing felt unusually hard");
    expect(proposal).toHaveTextContent("60 minutes this week");
    await user.click(button("Edit my answers"));
    await user.selectOptions(select(/Any unusual pain/), "concern");
    expect(screen.getByRole("status")).toHaveTextContent(/pause/i);
    expect(screen.queryByRole("combobox", { name: "Longer outing next week" })).toBeNull();
    await user.selectOptions(select(/Any unusual pain/), "clear");
    await user.selectOptions(select(/^Wednesday, Dec 9/), "unknown");
    expect(screen.getByRole("status")).toHaveTextContent(/confirm what happened/i);
    expect(screen.queryByRole("button", { name: "Preview next week" })).toBeNull();
    await user.click(button("Review my usual routine"));
    expect(await screen.findByLabelText("Wednesday minutes")).toHaveValue(20);
    await user.click(button("Back to saved week"));
    expect(screen.getByRole("region", { name: "Accepted first base week" })).toHaveTextContent("62 minutes");
    expect(client.saveCheck).not.toHaveBeenCalled();
  });

  it("names a missed usual day and explains the two remaining choices before and after preview", async () => {
    const user = userEvent.setup();
    const client = directAccount();
    render(<FirstBaseWeekRehearsal entryPoint="training-check" today={friday} client={client} />);
    await report(user, "comfortable");
    await user.selectOptions(select(/^Monday, Dec 7/), "travel_miss");
    expect(screen.getByText(/You missed Monday for travel/)).toHaveTextContent(
      /repeat 22 minutes.*familiar 20/,
    );
    expect(screen.queryByRole("option", { name: /24 min/ })).toBeNull();
    await preview(user, "repeat");
    const proposal = screen.getByRole("region", { name: "Next base week preview" });
    expect(proposal).toHaveTextContent("Monday stays recorded as missed for travel.");
    expect(proposal).toHaveTextContent("62 minutes this week");
    expect(client.saveCheck).not.toHaveBeenCalled();
  });

  it("reloads the account after an unconfirmed acceptance without reapplying the change", async () => {
    const user = userEvent.setup();
    const client = directAccount();
    client.saveCheck.mockRejectedValueOnce(new Error("Stale revision"));
    render(<FirstBaseWeekRehearsal entryPoint="setup" today={friday} client={client} />);
    await report(user, "comfortable");
    await preview(user, "build");
    await user.click(button("Accept this week"));
    expect(await screen.findByRole("alert")).toHaveTextContent("save could not be confirmed");
    await user.click(button("Reload saved week"));
    const saved = await screen.findByRole("region", { name: "Accepted first base week" });
    expect(saved).toHaveTextContent("62 minutes");
    expect(client.load).toHaveBeenCalledTimes(2);
    expect(client.saveCheck).toHaveBeenCalledOnce();
  });

  it("explains the recovery options after three comfortable increases", async () => {
    const user = userEvent.setup();
    const saved = comfortableHistory(["build", "build"]);
    const block = savedBaseBlock(saved.week, saved)!;
    render(<FirstBaseWeekRehearsal entryPoint="training-check" today={block.week.workouts[2].date} client={directAccount(saved)} />);
    await reportCurrentWeek(user);
    expect(screen.getByText(/increased your Wednesday outing three times/i)).toBeVisible();
    const options = within(select("Longer outing next week"));
    expect(options.getByRole("option", { name: /Wednesday · 26 min/ })).toBeVisible();
    expect(options.getByRole("option", { name: /Wednesday · 24 min/ })).toBeVisible();
    expect(options.queryByRole("option", { name: /Add two easy minutes/ })).toBeNull();
  });

  it("compares both ordinary weekdays and lets the runner decline the extra time", async () => {
    const user = userEvent.setup();
    const saved = comfortableHistory(["build", "build", "repeat", "build", "build"]);
    const block = savedBaseBlock(saved.week, saved)!;
    const client = directAccount(saved);
    render(<FirstBaseWeekRehearsal entryPoint="setup" today={block.week.workouts[2].date} client={client} />);
    await reportCurrentWeek(user);
    const comparison = within(screen.getByRole("table", { name: "Compare next week" }));
    expect(comparison.getByRole("rowheader", { name: /Monday, Jan 18/ })).toBeVisible();
    expect(comparison.getByRole("row", { name: /Monday, Jan 18/ })).toHaveTextContent(/20 min22 min/);
    expect(comparison.getByRole("row", { name: /Wednesday, Jan 20/ })).toHaveTextContent(/30 min30 min/);
    expect(comparison.getByRole("row", { name: /Weekly total/ })).toHaveTextContent(/70 min72 min/);
    const schedule = select("Schedule for next week");
    expect(schedule).toHaveValue("");
    expect(within(schedule).getByRole("option", { name: /Keep this week · 70 min/ })).toBeVisible();
    expect(within(schedule).getByRole("option", { name: /Wednesday · 28 min/ })).toBeVisible();
    await user.selectOptions(schedule, "build_second");
    await user.selectOptions(select(/Could you comfortably repeat/), "yes");
    await user.selectOptions(select("Compare adding time on"), "friday");
    expect(schedule).toHaveValue("");
    expect(screen.queryByRole("button", { name: "Preview next week" })).toBeNull();
    expect(comparison.getByRole("row", { name: /Monday, Jan 18/ })).toHaveTextContent(/20 min20 min/);
    expect(comparison.getByRole("row", { name: /Friday, Jan 22/ })).toHaveTextContent(/20 min22 min/);
    await user.selectOptions(schedule, "build_second");
    await user.selectOptions(select(/Could you comfortably repeat/), "yes");
    await user.click(button("Preview next week"));
    const proposed = screen.getByRole("region", { name: "Next base week preview" });
    expect(proposed).toHaveTextContent(/Friday, Jan 22.*22 min.*Previously 20 min/);
    expect(proposed).toHaveTextContent("72 minutes this week");
    await user.click(button("Keep my saved week"));
    expect(client.saveCheck).not.toHaveBeenCalled();
    expect(screen.getByRole("region", { name: "Accepted next base week" })).toHaveTextContent("70 minutes this week");
  });

  it("reopens the extended day and offers its former duration after travel or difficulty", async () => {
    const user = userEvent.setup();
    const source = comfortableHistory(["build", "build", "repeat", "build", "build"]);
    const block = savedBaseBlock(source.week, source)!;
    const client = directAccount(source);
    const view = render(<FirstBaseWeekRehearsal entryPoint="training-check" today={block.week.workouts[2].date} client={client} />);
    await reportCurrentWeek(user);
    await user.selectOptions(select("Schedule for next week"), "build_second");
    await user.selectOptions(select(/Could you comfortably repeat/), "yes");
    await user.click(button("Preview next week"));
    await user.click(button("Accept this week"));
    await screen.findByRole("region", { name: "Accepted next base week" });
    expect(client.saveCheck).toHaveBeenCalledWith(
      source.revision, expect.objectContaining({ choice: "build_second", secondDay: "monday" }), block.week.workouts[2].date, expect.any(String),
    );
    view.unmount();
    render(<FirstBaseWeekRehearsal entryPoint="setup" today={createDateOnly("2027-01-22")} client={client} />);
    expect(await screen.findByRole("list", { name: "Your next three outings" })).toHaveTextContent(/Monday, Jan 18.*22 min/);
    await reportCurrentWeek(user);
    const extendedDay = select(/^Monday, .*22 min · Extended outing/);
    await user.selectOptions(extendedDay, "difficult");
    expect(screen.getByText(/The extended outing felt unusually hard/)).toHaveTextContent("familiar 20 minutes on Monday");
    await user.selectOptions(extendedDay, "travel_miss");
    expect(screen.getByText(/You missed the extended outing for travel/)).toHaveTextContent("familiar 20 minutes on Monday");
    expect(within(select("Schedule for next week")).getAllByRole("option")).toHaveLength(2);
    await user.selectOptions(select("Schedule for next week"), "ease_second");
    await user.selectOptions(select(/Could you comfortably repeat/), "yes");
    await user.click(button("Preview next week"));
    const proposed = screen.getByRole("region", { name: "Next base week preview" });
    expect(proposed).toHaveTextContent("Monday stays recorded as missed for travel");
    expect(proposed).toHaveTextContent("Your next Monday returns to 20 easy minutes");
    expect(proposed).toHaveTextContent("70 minutes this week");
  });

  it("compares a second step only when the runner chooses the completion-plan goal", async () => {
    const user = userEvent.setup();
    const source = comfortableSecondDayHistory();
    const block = savedBaseBlock(source.week, source)!;
    const client = directAccount(source);
    render(<FirstBaseWeekRehearsal entryPoint="training-check" today={block.week.workouts[2].date} client={client} />);
    await reportCurrentWeek(user);
    const options = within(select("Schedule for next week"));
    const goal = screen.getByRole("checkbox", { name: /Work toward the three-day completion plan/ });
    expect(goal).not.toBeChecked();
    expect(options.queryByRole("option", { name: /Work toward/ })).toBeNull();
    await user.click(goal);
    const comparison = within(screen.getByRole("table", { name: "Compare next week" }));
    expect(comparison.getByRole("row", { name: /^Monday,/ })).toHaveTextContent(/22 min24 min/);
    expect(comparison.getByRole("row", { name: /Weekly total/ })).toHaveTextContent(/72 min74 min/);
    await user.selectOptions(select("Schedule for next week"), "build_second_toward_30");
    await user.selectOptions(select(/Could you comfortably repeat/), "yes");
    await user.click(button("Preview next week"));
    const proposed = screen.getByRole("region", { name: "Next base week preview" });
    expect(proposed).toHaveTextContent(/24 easy minutes on Monday toward the completion plan/);
    expect(client.saveCheck).not.toHaveBeenCalled();
    await user.click(button("Accept this week"));
    await screen.findByRole("region", { name: "Accepted next base week" });
    expect(client.saveCheck).toHaveBeenCalledWith(source.revision,
      expect.objectContaining({ choice: "build_second_toward_30" }), block.week.workouts[2].date, expect.any(String));
  });

  it("suggests a lighter ordinary outing after three increases and uses the same duration after a hard run", async () => {
    const user = userEvent.setup();
    const saved = comfortableSecondDayHistory(["build_second_toward_30", "build_second_toward_30"]);
    const block = savedBaseBlock(saved.week, saved)!;
    render(<FirstBaseWeekRehearsal entryPoint="setup" today={block.week.workouts[2].date} client={directAccount(saved)} />);
    await reportCurrentWeek(user);
    expect(screen.getByText(/After three comfortable increases on Monday/)).toHaveTextContent(/24 minutes or repeat 26/);
    expect(within(select("Schedule for next week")).queryByRole("option", { name: /Work toward/ })).toBeNull();
    await user.selectOptions(select(/^Monday, .*26 min/), "difficult");
    expect(screen.getByText(/extended outing felt unusually hard/)).toHaveTextContent(/24 minutes on Monday/);
  });

  it("recognizes one attained opening workout after the runner confirms a comfortable 30", async () => {
    const user = userEvent.setup();
    const step = "build_second_toward_30";
    const saved = comfortableSecondDayHistory([step, step, "repeat", step, step]);
    const block = savedBaseBlock(saved.week, saved)!;
    render(<FirstBaseWeekRehearsal entryPoint="setup" today={block.week.workouts[2].date} client={directAccount(saved)} />);
    expect(screen.queryByText(/comfortably completed the three-day plan/)).toBeNull();
    await reportCurrentWeek(user);
    expect(screen.getByText(/comfortably completed the three-day plan/)).toHaveTextContent(/30-minute easy outing on Monday/);
    const options = within(select("Schedule for next week"));
    expect(options.getByRole("option", { name: /Keep this week · 80 min total/ })).toBeVisible();
    expect(options.queryByRole("option", { name: /Work toward/ })).toBeNull();
  });

  it("compares reported comfort with both opening weeks before scheduling either next step", async () => {
    const user = userEvent.setup();
    const step = "build_second_toward_30";
    const saved = comfortableSecondDayHistory([step, step, "repeat", step, step]);
    const block = savedBaseBlock(saved.week, saved)!;
    const client = directAccount(saved);
    render(<FirstBaseWeekRehearsal entryPoint="training-check" today={block.week.workouts[2].date} client={client} />);
    await user.click(await screen.findByRole("button", { name: "Check in on this week" }));
    const openingWeeks = within(screen.getByRole("table", { name: "Your week and the draft three-day opening" }));
    expect(openingWeeks.getByRole("row", { name: /^Monday/ })).toHaveTextContent(/30 min scheduled.*28 min reported comfortable.*2 min to build/);
    expect(openingWeeks.getByRole("row", { name: /^Friday/ })).toHaveTextContent(/20 min reported comfortable.*10 min to build/);
    expect(openingWeeks.getByRole("row", { name: /^Total/ })).toHaveTextContent(/80 min scheduled.*120 min.*60 min \+ your shorter outing/);

    const shorter = screen.getByRole("textbox", { name: "Usual shorter Wednesday (minutes or m:ss)" });
    await user.type(shorter, "60");
    expect(shorter).toBeInvalid();
    await user.clear(shorter);
    await user.type(shorter, "35:52");
    expect(openingWeeks.getByRole("row", { name: /^Total/ })).toHaveTextContent("95:52 min");
    await user.clear(shorter);
    await user.type(shorter, "20");
    expect(screen.getByText(/The draft comparison uses 20 minutes/)).toHaveTextContent(/following base week returns to 30 minutes/);
    await user.clear(shorter);
    await user.type(shorter, "30");
    expect(openingWeeks.getByRole("row", { name: /^Total/ })).toHaveTextContent(/80 min scheduled.*120 min.*90 min/);

    const reports = within(screen.getByRole("group", { name: "Your three outings" })).getAllByRole("combobox");
    for (const field of reports) await user.selectOptions(field, "comfortable");
    await user.selectOptions(select(/Any unusual pain/), "clear");
    expect(openingWeeks.getByRole("row", { name: /^Monday/ })).toHaveTextContent(/30 min reported comfortable.*Duration covered/);
    expect(screen.getByText(/We suggest building Friday first/)).toBeVisible();
    const schedule = select("Schedule for next week");
    expect(schedule).toHaveValue("");
    expect(within(schedule).getByRole("option", { name: /Keep this week · 80 min/ })).toBeVisible();
    await user.selectOptions(schedule, "build_bridge_easy");
    const proposed = within(screen.getByRole("table", { name: "Compare next week" }));
    expect(proposed.getByRole("row", { name: /^Friday/ })).toHaveTextContent(/20 min22 min/);
    expect(proposed.getByRole("row", { name: /^Wednesday/ })).toHaveTextContent(/30 min30 min/);
    expect(proposed.getByRole("row", { name: /^Weekly total/ })).toHaveTextContent(/80 min82 min/);
    await user.selectOptions(schedule, "build_bridge_long");
    expect(proposed.getByRole("row", { name: /^Friday/ })).toHaveTextContent(/20 min20 min/);
    expect(proposed.getByRole("row", { name: /^Wednesday/ })).toHaveTextContent(/30 min32 min/);
    const familiar = screen.getByRole("list", { name: "Following familiar week" });
    expect(familiar).toHaveTextContent(/Wednesday, .*30 min/);
    expect(screen.getByText("80 minutes in the familiar week")).toBeVisible();
    await user.selectOptions(select(/Could you comfortably repeat/), "yes");
    await user.click(button("Preview next week"));
    expect(client.saveCheck).not.toHaveBeenCalled();
    const previewRegion = screen.getByRole("region", { name: "Next base week preview" });
    expect(previewRegion).toHaveTextContent(/Your longer Wednesday is scheduled for 32 easy minutes/);
    expect(previewRegion).toHaveTextContent("80 minutes in the familiar week");
    await user.click(button("Keep my saved week"));
    expect(screen.getByRole("region", { name: "Accepted next base week" })).toHaveTextContent("80 minutes this week");
    expect(client.saveCheck).not.toHaveBeenCalled();
  });

  it("returns the longer outing to its familiar slot and preserves the runner’s actual report", async () => {
    const user = userEvent.setup();
    const step = "build_second_toward_30";
    const saved = comfortableSecondDayHistory([step, step, "repeat", step, step, "build_bridge_long"]);
    const block = savedBaseBlock(saved.week, saved)!;
    const client = directAccount(saved);
    render(<FirstBaseWeekRehearsal entryPoint="training-check" today={block.week.workouts[2].date} client={client} />);
    await reportCurrentWeek(user);
    const input = select(/^Wednesday, .*32 min/);
    await user.selectOptions(input, "travel_miss");
    const schedule = select("Schedule for next week");
    expect(within(schedule).getAllByRole("option")).toHaveLength(2);
    expect(screen.getByText(/Your next Wednesday is the familiar 30-minute outing/)).toBeVisible();
    await user.selectOptions(schedule, "return_bridge_familiar");
    await user.selectOptions(select(/Could you comfortably repeat/), "yes");
    await user.click(button("Preview next week"));
    await user.click(button("Accept this week"));
    const week = await screen.findByRole("region", { name: "Accepted next base week" });
    expect(week).toHaveTextContent("This is your familiar week. Your Wednesday is 30 easy minutes.");
    expect(week).toHaveTextContent(/80 minutes this week/);
    await user.click(within(week).getByText("Your reported outings"));
    expect(within(week).getByText(/Missed for travel/)).toBeVisible();
    expect(client.saveCheck).toHaveBeenCalledOnce();
  });

  it("offers 32 again or 34 after the comfortable familiar week and shows the following 30 in both previews", async () => {
    const user = userEvent.setup();
    const step = "build_second_toward_30";
    const saved = comfortableSecondDayHistory([step, step, "repeat", step, step, "build_bridge_long", "return_bridge_familiar"]);
    const block = savedBaseBlock(saved.week, saved)!;
    render(<FirstBaseWeekRehearsal entryPoint="training-check" today={block.week.workouts[2].date} client={directAccount(saved)} />);
    await reportCurrentWeek(user);
    const schedule = select("Schedule for next week");
    const choices = within(schedule);
    expect(choices.getByRole("option", { name: /Wednesday · 32 min · Repeat/ })).toBeVisible();
    expect(choices.getByRole("option", { name: /Wednesday · 34 min · Build/ })).toBeVisible();
    for (const choice of ["repeat_bridge_long", "build_bridge_long"]) {
      await user.selectOptions(schedule, choice);
      expect(screen.getByRole("list", { name: "Following familiar week" })).toHaveTextContent(/Wednesday, .*30 min/);
    }
    const openingWeeks = within(screen.getByRole("table", { name: "Your week and the draft three-day opening" }));
    expect(openingWeeks.getByRole("row", { name: /^Total/ })).toHaveTextContent(/80 min scheduled.*120 min.*90 min/);
    expect(openingWeeks.getByRole("row", { name: /^Wednesday/ })).toHaveTextContent(
      /30 min scheduled.*30 min reported comfortable.*32 min on your last comfortable longer outing.*28 min to build/,
    );
    expect(screen.queryByRole("textbox", { name: /Usual shorter/ })).toBeNull();
  });

  it("uses a new comfortable longer outing as evidence and keeps the earlier one if the new outing was missed", async () => {
    const user = userEvent.setup();
    const step = "build_second_toward_30";
    const saved = comfortableSecondDayHistory([step, step, "repeat", step, step, "build_bridge_long", "return_bridge_familiar", "build_bridge_long"]);
    const block = savedBaseBlock(saved.week, saved)!;
    render(<FirstBaseWeekRehearsal entryPoint="training-check" today={block.week.workouts[2].date} client={directAccount(saved)} />);
    await reportCurrentWeek(user);
    const longerRow = () => within(screen.getByRole("table", { name: "Your week and the draft three-day opening" }))
      .getByRole("row", { name: /^Wednesday/ });
    expect(longerRow()).toHaveTextContent(/34 min on your last comfortable longer outing.*26 min to build/);
    await user.selectOptions(select(/^Wednesday, .*34 min/), "travel_miss");
    expect(longerRow()).toHaveTextContent(/34 min scheduled.*32 min on your last comfortable longer outing.*28 min to build/);
    await user.selectOptions(select("Schedule for next week"), "return_bridge_familiar");
    await user.selectOptions(select(/Could you comfortably repeat/), "yes");
    await user.click(button("Preview next week"));
    await user.click(button("Accept this week"));
    const accepted = await screen.findByRole("region", { name: "Accepted next base week" });
    await user.click(within(accepted).getByText("Compare with the three-day opening"));
    expect(longerRow()).toHaveTextContent(/30 min scheduled.*32 min on your last comfortable longer outing.*28 min to build/);
  });

  it("continues from the return record after a travel miss and restores the accepted choice with its original intervals", async () => {
    const user = userEvent.setup();
    let record: SavedReturnWeek = {
      version: RETURN_WEEK_VERSION,
      revision: 4,
      mode: opening.week.mode,
      history: ["shorter", "comfortable_full", "comfortable_full"],
      week: {
        kind: "base",
        start: firstDate,
        workouts: opening.week.workouts.map(({ date, day, minutes }) => ({
          date,
          day,
          minutes,
          credited: false,
        })),
      },
    };
    const client = {
      load: vi.fn(async () => record),
      save: vi.fn<ReturnWeekClient["save"]>(async (_revision, action, date) => {
        const result = evaluateReturnWeek(record, action, date);
        if (result.kind !== "preview") throw new Error(result.reason);
        return (record = result.plan);
      }),
    };
    const view = render(<ReturnWeekRehearsal today={friday} client={client} />);
    await report(user, "travel_miss");
    await preview(user, "ease");
    expect(screen.getByRole("region", { name: "Return week preview" })).toHaveTextContent(
      /missed Wednesday for travel/i,
    );
    await user.click(button("Save practice week"));
    await screen.findByRole("region", { name: "Saved return week" });
    expect(client.save).toHaveBeenCalledWith(
      4,
      expect.objectContaining({ kind: "base_check" }),
      friday,
      expect.any(String),
    );
    view.unmount();
    const reopened = render(<ReturnWeekRehearsal today={friday} client={client} />);
    const saved = await screen.findByRole("region", { name: "Saved return week" });
    expect(saved).toHaveTextContent("60 minutes this week");
    expect(saved).toHaveTextContent("120 seconds running and 45 seconds walking");
    expect(screen.queryByRole("button", { name: "Check in on this week" })).toBeNull();
    reopened.rerender(<ReturnWeekRehearsal today={secondFriday} client={client} />);
    await report(user, "comfortable", [14, 16, 18]);
    await preview(user, "build");
    await user.click(button("Save practice week"));
    const continued = await screen.findByRole("region", { name: "Saved return week" });
    expect(continued).toHaveTextContent(/Wednesday, Dec 23.*22 min.*Previously 20 min/);
    expect(continued).toHaveTextContent("120 seconds running and 45 seconds walking");
    expect(client.save).toHaveBeenCalledTimes(2);
  });
});

it("recognizes the opening rhythm after the first confirmed longer/lighter pair", async () => {
  const user = userEvent.setup();
  let saved = acceptedFirstBaseWeek({
    version: FIRST_BASE_WEEK_VERSION, reviewDate: firstDate, weekStart: firstDate,
    input: {
      ...opening.input,
      outings: opening.input.outings.map((run) => ({ ...run, minutes: run.day === "wednesday" ? 56 : 30 })),
    },
  }, 1);
  for (const choice of ["repeat", "build_bridge_long", "return_bridge_familiar"] as const) {
    const week = savedBaseBlock(saved.week, saved)?.week ?? saved.week;
    saved = acceptedFirstBaseWeekCheck(saved, {
      choice, safety: "clear", repeatable: true,
      results: week.workouts.map((run) => ({ date: run.date, outcome: "comfortable" })),
    }, week.workouts[2].date);
  }
  const client = directAccount(saved);
  const currentWeek = savedBaseBlock(saved.week, saved)!.week;
  render(<FirstBaseWeekRehearsal entryPoint="training-check" today={currentWeek.workouts[2].date} client={client} />);
  await user.click(await screen.findByRole("button", { name: "Check in on this week" }));
  await user.click(screen.getByText("Recent training and race timing"));
  expect(screen.getByText(/reports have yet to show/)).toBeVisible();
  for (const field of within(screen.getByRole("group", { name: "Your three outings" })).getAllByRole("combobox")) {
    await user.selectOptions(field, "comfortable");
  }
  await user.selectOptions(select(/Any unusual pain/), "clear");
  expect(screen.getByText(/Your opening rhythm looks familiar/)).toHaveTextContent(/Dec 23, 2026.*Dec 30, 2026/);
  await user.click(screen.getByRole("button", { name: "Explore full three-day calendar" }));
  expect(screen.getByText(/save the check-in/i)).toBeVisible();
  expect(screen.queryByRole("button", { name: "Accept this full schedule" })).toBeNull();
  expect(client.saveCheck).not.toHaveBeenCalled();
});

it("asks again about comfort now and previews the next full dates before resuming a late check-in", async () => {
  const user = userEvent.setup();
  const client = directAccount();
  const today = createDateOnly("2026-12-16");
  render(<FirstBaseWeekRehearsal entryPoint="training-check" today={today} client={client} />);
  await report(user, "comfortable");
  expect(screen.getByRole("list", { name: "Resume on these dates" })).toHaveTextContent(/Dec 21.*Dec 23.*Dec 25/);
  expect(screen.queryByRole("option", { name: /Add two easy minutes/ })).toBeNull();
  await user.selectOptions(select(/Have you kept running/), "no");
  expect(screen.queryByRole("button", { name: "Preview next week" })).toBeNull();
  await user.selectOptions(select(/Have you kept running/), "yes");
  await user.click(button("Preview next week"));
  expect(screen.getByRole("region", { name: "Next base week preview" })).toHaveTextContent(/Dec 21.*Dec 23.*Dec 25/);
  expect(client.saveCheck).not.toHaveBeenCalled();
  await user.click(button("Accept this week"));
  await screen.findByRole("region", { name: "Accepted next base week" });
  expect(client.saveCheck).toHaveBeenCalledWith(1, expect.objectContaining({ choice: "resume" }), today, expect.any(String));
});

it("turns a familiar shorter day into a dated, approved lighter week for an hour-ready runner", async () => {
  const user = userEvent.setup();
  const first = acceptedFirstBaseWeek({
    version: FIRST_BASE_WEEK_VERSION, reviewDate: firstDate, weekStart: firstDate,
    input: { ...opening.input, outings: opening.input.outings.map(run => ({
      ...run, minutes: run.day === "wednesday" ? 60 : 30,
    })) },
  }, 1);
  const client = directAccount(acceptedFirstBaseWeekCheck(first, {
    choice: "ease", repeatable: true, safety: "clear",
    results: first.week.workouts.map(run => ({ date: run.date, outcome: "comfortable" })),
  }, friday));
  render(<FirstBaseWeekRehearsal entryPoint="training-check" today={secondFriday} client={client} />);
  await reportCurrentWeek(user);
  const shorter = screen.getByLabelText(/Usual shorter Wednesday/);
  await user.type(shorter, "60");
  expect(screen.queryByRole("option", { name: /Try a lighter week/ })).toBeNull();
  await user.clear(shorter);
  await user.type(shorter, "35:52");
  await user.selectOptions(select("Schedule for next week"), "start_bridge_familiar");
  await user.selectOptions(select(/Could you comfortably repeat/), "yes");
  await user.click(button("Preview next week"));
  expect(screen.getByRole("region", { name: "Next base week preview" })).toHaveTextContent(/Wednesday, Dec 23.*35:52 min/);
  expect(client.saveCheck).not.toHaveBeenCalled();
  await user.click(button("Accept this week"));
  await screen.findByRole("region", { name: "Accepted next base week" });
  expect(client.saveCheck).toHaveBeenCalledWith(2, expect.objectContaining({
    choice: "start_bridge_familiar", familiarMinutes: (35 * 60 + 52) / 60,
  }), secondFriday, expect.any(String));
});
