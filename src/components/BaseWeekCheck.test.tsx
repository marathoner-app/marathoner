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

describe("Training Check after the first base week", () => {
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

  it.each([
    {
      history: ["build", "build"] as const, current: 26, easier: 24,
      guidance: /increased your Wednesday outing three times/i,
    },
    {
      history: ["build", "build", "repeat", "build", "build"] as const, current: 30, easier: 28,
      guidance: /keep Wednesday at 30 minutes.*Monday \(20 min\).*Friday \(20 min\)/i,
    },
  ])("explains why to hold or ease at $current minutes after the runner's check-in", async ({ history, current, easier, guidance }) => {
    const user = userEvent.setup();
    const saved = comfortableHistory([...history]);
    const block = savedBaseBlock(saved.week, saved)!;
    render(<FirstBaseWeekRehearsal entryPoint="training-check" today={block.week.workouts[2].date} client={directAccount(saved)} />);
    await user.click(await screen.findByRole("button", { name: "Check in on this week" }));
    const outings = screen.getByRole("group", { name: "Your three outings" });
    for (const field of within(outings).getAllByRole("combobox")) await user.selectOptions(field, "comfortable");
    expect(screen.queryByText(guidance)).toBeNull();
    await user.selectOptions(select(/Any unusual pain/), "clear");
    expect(screen.getByText(guidance)).toBeVisible();
    const options = within(select("Longer outing next week"));
    expect(options.getByRole("option", { name: new RegExp(`Wednesday · ${current} min`) })).toBeVisible();
    expect(options.getByRole("option", { name: new RegExp(`Wednesday · ${easier} min`) })).toBeVisible();
    expect(options.queryByRole("option", { name: /Add two easy minutes/ })).toBeNull();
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
    await user.click(button("Accept this week"));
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
    await user.click(button("Accept this week"));
    const continued = await screen.findByRole("region", { name: "Saved return week" });
    expect(continued).toHaveTextContent(/Wednesday, Dec 23.*22 min.*Previously 20 min/);
    expect(continued).toHaveTextContent("120 seconds running and 45 seconds walking");
    expect(client.save).toHaveBeenCalledTimes(2);
  });
});
