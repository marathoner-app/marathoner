import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createDateOnly, type DateOnly } from "../domain/training/dates";
import {
  evaluateReturnWeek,
  type ReturnWeekAction,
  type SavedReturnWeek,
} from "../domain/training/returnWeek";
import type { ReturnWeekClient } from "../services/returnWeekClient";
import { TrainingCheckContext } from "./trainingCheckContext";
import ReturnWeekRehearsal from "./ReturnWeekRehearsal";

const firstDate = createDateOnly("2026-12-07");
const firstFriday = createDateOnly("2026-12-11");
const opening: ReturnWeekAction = {
  kind: "start",
  days: ["monday", "wednesday", "friday"],
  firstRunDate: firstDate,
  confirmedScenario: true,
  mode: { kind: "run_walk", runSeconds: 90, walkSeconds: 30 },
  shorterMinutes: 18,
  safety: "clear",
  repeatable: true,
};
function accepted(current: SavedReturnWeek | null, action: ReturnWeekAction, date: DateOnly) {
  const result = evaluateReturnWeek(current, action, date);
  if (result.kind === "hold") throw new Error(result.reason);
  return result.plan;
}
const firstWeek = accepted(null, opening, firstDate);
function weekAfter(current: SavedReturnWeek, choice: "build" | "repeat") {
  const { workouts } = current.week;
  return accepted(
    current,
    {
      kind: "check",
      choice: { kind: choice },
      safety: "clear",
      repeatable: true,
      feeling: "comfortable",
      results: workouts
        .filter((w) => !w.credited)
        .map(({ date }) => ({ date, status: "completed" })),
    },
    workouts[2].date,
  );
}
function account(initial: SavedReturnWeek | null = null) {
  let saved = initial;
  return {
    load: vi.fn(async () => saved),
    save: vi.fn<ReturnWeekClient["save"]>(async (_revision, action, date) => {
      saved = accepted(saved, action, date);
      return saved;
    }),
  };
}
const button = (name: string) => screen.getByRole("button", { name });
const combo = (name: string | RegExp) => screen.getByRole("combobox", { name });
const region = (name: string) => screen.getByRole("region", { name });
type User = ReturnType<typeof userEvent.setup>;
async function completeOutings(user: User, saved: SavedReturnWeek) {
  await user.click(await screen.findByRole("button", { name: "Check in on this week" }));
  for (const { date } of saved.week.workouts.filter((w) => !w.credited)) {
    const display = new Intl.DateTimeFormat("en-US", {
      timeZone: "UTC",
      weekday: "long",
      month: "short",
      day: "numeric",
    }).format(new Date(date + "T00:00:00Z"));
    await user.selectOptions(combo(new RegExp(display)), "completed");
  }
  await user.selectOptions(combo(/How did .* outings feel/), "comfortable");
  await user.selectOptions(combo(/unusual pain/), "clear");
}

describe("returning from three weeks away", () => {
  it("offers the three setup days without assuming an outing or confirming the scenario", async () => {
    const user = userEvent.setup();
    const client = account();
    render(
      <TrainingCheckContext.Provider value={{ days: opening.days, linkedMinutes: new Map() }}>
        <ReturnWeekRehearsal client={client} today={firstDate} />
      </TrainingCheckContext.Provider>,
    );
    const group = within(await screen.findByRole("group", { name: "Your three usual running days" }));
    expect(group.getAllByRole("checkbox", { checked: true })).toHaveLength(3);
    for (const name of ["Monday", "Wednesday", "Friday"])
      expect(group.getByRole("checkbox", { name })).toBeChecked();
    expect(screen.getByLabelText(/Date of the 20-minute/)).toHaveValue("");
    expect(screen.getByLabelText("This matches my return to running")).not.toBeChecked();
    await user.click(group.getByRole("checkbox", { name: "Friday" }));
    await user.click(group.getByRole("checkbox", { name: "Saturday" }));
    await user.selectOptions(combo("How do you usually run?"), "continuous");
    expect(group.getByRole("checkbox", { name: "Saturday" })).toBeChecked();
    expect(group.getByRole("checkbox", { name: "Friday" })).not.toBeChecked();
    expect(client.save).not.toHaveBeenCalled();
  });

  it("does not choose three days from a wider availability window", async () => {
    render(
      <TrainingCheckContext.Provider value={{ days: [...opening.days, "sunday"], linkedMinutes: new Map() }}>
        <ReturnWeekRehearsal client={account()} today={firstDate} />
      </TrainingCheckContext.Provider>,
    );
    const group = await screen.findByRole("group", { name: "Your three usual running days" });
    expect(within(group).queryAllByRole("checkbox", { checked: true })).toHaveLength(0);
  });

  it("credits the hard first run on its actual date and saves only after review", async () => {
    const user = userEvent.setup();
    const client = account();
    render(<ReturnWeekRehearsal client={client} today={firstDate} />);
    await user.click(
      await screen.findByRole("checkbox", { name: "This matches my return to running" }),
    );
    fireEvent.change(screen.getByLabelText(/Date of the 20-minute/), {
      target: { value: firstDate },
    });
    for (const day of ["Monday", "Wednesday", "Friday"])
      await user.click(screen.getByRole("checkbox", { name: day }));
    await user.type(screen.getByLabelText("Shorter outing minutes"), "18");
    await user.selectOptions(combo("How do you usually run?"), "run_walk");
    await user.type(screen.getByLabelText("Run interval (seconds)"), "90");
    await user.type(screen.getByLabelText("Walk interval (seconds)"), "30");
    await user.selectOptions(combo(/comfortably repeat/), "yes");
    await user.selectOptions(combo(/unusual pain/), "clear");
    await user.click(button("Preview my return week"));
    const preview = region("Return week preview");
    const workouts = within(preview).getAllByRole("listitem");
    expect(workouts).toHaveLength(3);
    expect(workouts[0]).toHaveTextContent(/Monday, Dec 7.*Already completed.*20 min/);
    expect(workouts[1]).toHaveTextContent(/Wednesday, Dec 9.*18 min/);
    expect(workouts[2]).toHaveTextContent(/Friday, Dec 11.*18 min/);
    expect(preview).toHaveTextContent("56 minutes this week");
    expect(preview).toHaveTextContent("90 seconds running and 30 seconds walking");
    expect(client.save).not.toHaveBeenCalled();
    await user.click(button("Save practice week"));
    expect(await screen.findByRole("region", { name: "Saved return week" })).toHaveTextContent(
      "Already completed",
    );
    expect(client.save).toHaveBeenCalledWith(0, opening, firstDate, expect.any(String));
  });

  it("asks about only the two remaining outings and preserves a saved week when an increase is declined", async () => {
    const user = userEvent.setup(),
      client = account(firstWeek);
    render(<ReturnWeekRehearsal client={client} today={firstFriday} />);
    await completeOutings(user, firstWeek);
    expect(screen.queryByRole("combobox", { name: /Monday, Dec 7/ })).toBeNull();
    await user.selectOptions(combo(/like to preview/), "build");
    await user.selectOptions(combo(/comfortably repeat/), "yes");
    await user.click(button("Preview next week"));
    expect(region("Return week preview")).toHaveTextContent("60 minutes this week");
    expect(region("Return week preview")).toHaveTextContent("0 of 2 comfortable weeks");
    await user.click(button("Keep my saved week"));
    expect(region("Saved return week")).toHaveTextContent("56 minutes this week");
    expect(client.save).not.toHaveBeenCalled();
  });

  it("lets a runner who missed both outings choose a shorter target without rating uncompleted runs", async () => {
    const user = userEvent.setup(),
      client = account(firstWeek);
    render(<ReturnWeekRehearsal client={client} today={firstFriday} />);
    await user.click(await screen.findByRole("button", { name: "Check in on this week" }));
    await user.selectOptions(combo(/Wednesday, Dec 9/), "travel_miss");
    await user.selectOptions(combo(/Friday, Dec 11/), "missed");
    expect(screen.queryByRole("combobox", { name: /outings feel/ })).toBeNull();
    await user.selectOptions(combo(/unusual pain/), "clear");
    expect(screen.queryByRole("option", { name: /Build toward/ })).toBeNull();
    await user.selectOptions(combo(/like to preview/), "ease");
    await user.type(screen.getByLabelText("Shorter outing minutes"), "15");
    await user.selectOptions(combo(/comfortably repeat/), "yes");
    await user.click(button("Preview next week"));
    expect(region("Return week preview")).toHaveTextContent("45 minutes this week");
    await user.click(button("Save practice week"));
    await screen.findByRole("region", { name: "Saved return week" });
    expect(client.save).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ choice: { kind: "ease", minutes: 15 }, feeling: "unknown" }),
      firstFriday,
      expect.any(String),
    );
  });

  it("offers the base preview after the second comfortable full week, pauses for symptoms, and requires the runner's chosen longer day and readiness", async () => {
    const user = userEvent.setup();
    const second20 = weekAfter(weekAfter(firstWeek, "build"), "repeat");
    const client = account(second20);
    render(<ReturnWeekRehearsal client={client} today={second20.week.workouts[2].date} />);
    await completeOutings(user, second20);
    expect(screen.getByRole("option", { name: "Start base building" })).toBeVisible();
    await user.selectOptions(combo(/unusual pain/), "concern");
    expect(screen.queryByText(/You’ve completed two comfortable weeks/)).toBeNull();
    expect(screen.queryByRole("option", { name: "Start base building" })).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent(/pain|symptom/i);
    await user.selectOptions(combo(/unusual pain/), "clear");
    await user.selectOptions(combo(/like to preview/), "base");
    await user.selectOptions(combo(/which day/i), "wednesday");
    await user.selectOptions(combo(/comfortably repeat/), "yes");
    await user.click(button("Preview next week"));
    expect(screen.queryByRole("region", { name: "Return week preview" })).toBeNull();
    await user.click(screen.getByRole("checkbox", { name: "I feel ready to start base building" }));
    await user.click(button("Preview next week"));
    const preview = region("Return week preview");
    expect(within(preview).getByRole("heading", { name: "Your first base week" })).toBeVisible();
    expect(within(preview).getAllByRole("listitem")[1]).toHaveTextContent(/Wednesday.*22 min/);
    expect(preview).toHaveTextContent("62 minutes this week");
    expect(preview).toHaveTextContent("Up from 20 min");
    await user.click(within(preview).getByText("Minutes and miles"));
    expect(within(preview).getByText(/A time target ends/)).toBeVisible();
    expect(client.save).not.toHaveBeenCalled();
    await user.click(button("Save practice week"));
    expect(await screen.findByRole("heading", { name: "Your saved base week" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Check in on this week" })).toBeNull();
  });
});

it("reloads the accepted personal week after a lost response without submitting again", async () => {
  const user = userEvent.setup();
  const client = account(firstWeek);
  const next = weekAfter(firstWeek, "build");
  client.save.mockImplementationOnce(async () => {
    client.load.mockResolvedValue(next);
    throw new Error("Response lost");
  });
  render(<ReturnWeekRehearsal today={firstFriday} client={client} runs={[]} />);
  await completeOutings(user, firstWeek);
  await user.selectOptions(combo(/like to preview/), "build");
  await user.selectOptions(combo(/comfortably repeat/), "yes");
  await user.click(button("Preview next week"));
  await user.click(button("Accept this week"));
  expect(await screen.findByRole("alert")).toHaveTextContent("could not be confirmed");
  await user.click(button("Reload saved week"));
  expect(await screen.findByRole("region", { name: "Saved return week" })).toHaveTextContent("60 minutes this week");
  expect(client.save).toHaveBeenCalledTimes(1);
});
