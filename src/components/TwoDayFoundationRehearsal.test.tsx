import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createDateOnly, type DateOnly } from "../domain/training/dates";
import {
  evaluateTwoDayFoundation,
  type SavedTwoDayFoundation,
  type TwoDayFoundationAction,
} from "../domain/training/twoDayFoundation";
import type { TwoDayFoundationClient } from "../services/twoDayFoundationClient";
import TwoDayFoundationRehearsal from "./TwoDayFoundationRehearsal";

const monday = createDateOnly("2026-12-07");
const saturday = createDateOnly("2026-12-12");
const opening: TwoDayFoundationAction = {
  kind: "start",
  outings: [
    { day: "tuesday", minutes: 25 },
    { day: "friday", minutes: 30 },
  ],
  rhythm: { kind: "intervals", runSeconds: 90, walkSeconds: 30 },
  baseline: "current",
  repeatable: true,
  safety: "clear",
};
function approved(current: SavedTwoDayFoundation | null, action: TwoDayFoundationAction, date: DateOnly) {
  const result = evaluateTwoDayFoundation(current, action, date);
  if (result.kind !== "preview") throw new Error(result.reason);
  return result.plan;
}
function account(initial: SavedTwoDayFoundation | null = null) {
  let saved = initial;
  return {
    load: vi.fn(async () => saved),
    save: vi.fn<TwoDayFoundationClient["save"]>(async (_revision, action, date) => {
      saved = approved(saved, action, date);
      return saved;
    }),
  };
}
const button = (name: string) => screen.getByRole("button", { name });
const select = (name: string | RegExp) => screen.getByRole("combobox", { name });
async function check(user: ReturnType<typeof userEvent.setup>, first: string, second: string) {
  await user.click(await screen.findByRole("button", { name: "Check in on this week" }));
  await user.selectOptions(select(/Tuesday, Dec 8/), first);
  await user.selectOptions(select(/Friday, Dec 11/), second);
  await user.selectOptions(select(/comfortably repeat/), "yes");
  await user.selectOptions(select(/concerning symptoms/), "clear");
}

describe("two familiar easy runs", () => {
  it("previews the runner’s days, unequal durations and familiar intervals and saves only on acceptance", async () => {
    const user = userEvent.setup();
    const client = account();
    render(<TwoDayFoundationRehearsal today={monday} client={client} />);
    await screen.findByRole("heading", { name: "Your two-run week" });
    expect(select(/comfortably repeat/)).toHaveValue("");
    await user.selectOptions(select("First outing day"), "tuesday");
    await user.type(screen.getByLabelText("First outing minutes"), "25");
    await user.selectOptions(select("Second outing day"), "friday");
    await user.type(screen.getByLabelText("Second outing minutes"), "30");
    await user.selectOptions(select(/did these outings/), "current");
    await user.selectOptions(select(/usually run/), "intervals");
    await user.type(screen.getByLabelText("Run interval (seconds)"), "90");
    await user.type(screen.getByLabelText("Walk interval (seconds)"), "30");
    await user.selectOptions(select(/comfortably repeat/), "yes");
    await user.selectOptions(select(/concerning symptoms/), "clear");
    await user.click(button("Preview my week"));
    const preview = screen.getByRole("region", {
      name: "Two-run week preview",
    });
    expect(preview).toHaveTextContent("Tuesday, Dec 825 min");
    expect(preview).toHaveTextContent("Friday, Dec 1130 min");
    expect(preview).toHaveTextContent("55 minutes this week");
    expect(preview).toHaveTextContent("90 seconds running and 30 seconds walking");
    expect(client.save).not.toHaveBeenCalled();
    await user.click(button("Accept this week"));
    expect(await screen.findByRole("region", { name: "Saved two-run week" })).toHaveTextContent(
      /Check in here on Friday, Dec 11/,
    );
    expect(client.save).toHaveBeenCalledWith(0, opening, monday, expect.any(String));
  });

  it("retains two planned outings after a miss, and allows a shorter week only after explicit review", async () => {
    const user = userEvent.setup();
    const client = account(approved(null, opening, monday));
    render(<TwoDayFoundationRehearsal today={saturday} client={client} />);
    await check(user, "completed", "skipped");
    await user.click(button("Preview next week"));
    const preview = screen.getByRole("region", {
      name: "Two-run week preview",
    });
    expect(preview).toHaveTextContent("1 of 2");
    expect(within(preview).getAllByRole("listitem")).toHaveLength(2);
    expect(preview).toHaveTextContent("Tuesday, Dec 1525 min");
    expect(preview).toHaveTextContent("Friday, Dec 1830 min");
    await user.click(button("Edit my answers"));
    await user.click(screen.getByRole("checkbox", { name: "Choose shorter outings" }));
    expect(select(/comfortably repeat/)).toHaveValue("");
    await user.clear(screen.getByRole("spinbutton", { name: "Friday minutes" }));
    await user.type(screen.getByRole("spinbutton", { name: "Friday minutes" }), "20");
    await user.selectOptions(select(/at these shorter durations/), "yes");
    await user.click(button("Preview next week"));
    expect(screen.getByRole("region", { name: "Two-run week preview" })).toHaveTextContent(
      "Friday, Dec 1820 min",
    );
    await user.click(button("Keep my saved week"));
    expect(screen.getByRole("region", { name: "Saved two-run week" })).toHaveTextContent(
      "Friday, Dec 1130 min",
    );
    expect(client.save).not.toHaveBeenCalled();
  });

  it("counts a shorter outing separately from an outing completed as planned", async () => {
    const user = userEvent.setup();
    const client = account(approved(null, opening, monday));
    render(<TwoDayFoundationRehearsal today={saturday} client={client} />);
    await check(user, "partial", "completed");
    await user.click(button("Preview next week"));
    expect(screen.getByRole("region", { name: "Two-run week preview" })).toHaveTextContent(
      "1 of 2 outings completed as planned",
    );
    await user.click(button("Accept this week"));
    expect(await screen.findByRole("region", { name: "Saved two-run week" })).toHaveTextContent(
      "1 of 2 outings completed as planned",
    );
    expect(client.save).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        results: [
          { date: "2026-12-08", status: "partial" },
          { date: "2026-12-11", status: "completed" },
        ],
      }),
      saturday,
      expect.any(String),
    );
  });

  it("asks for clarification on unknown outcomes and pauses when symptoms are reported", async () => {
    const user = userEvent.setup();
    const client = account(approved(null, opening, monday));
    render(<TwoDayFoundationRehearsal today={saturday} client={client} />);
    await check(user, "completed", "unknown");
    await user.click(button("Preview next week"));
    expect(screen.getByRole("status")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Accept this week" })).toBeNull();
    await user.selectOptions(select(/concerning symptoms/), "concern");
    await user.click(button("Preview next week"));
    expect(screen.getByRole("status")).toHaveTextContent(/pain|symptom/i);
    expect(client.save).not.toHaveBeenCalled();
  });

  it("requires a fresh dated preview after midnight and drops another account's draft before loading", async () => {
    const user = userEvent.setup();
    const original = account(approved(null, opening, monday));
    const next = account();
    const mounted = render(<TwoDayFoundationRehearsal today={saturday} client={original} />);
    await check(user, "completed", "completed");
    await user.click(button("Preview next week"));
    const sunday = createDateOnly("2026-12-13");
    mounted.rerender(<TwoDayFoundationRehearsal today={sunday} client={original} />);
    await user.click(button("Accept this week"));
    expect(screen.getByRole("status")).toHaveTextContent("date changed");
    expect(original.save).not.toHaveBeenCalled();
    await user.click(button("Preview next week"));
    mounted.rerender(<TwoDayFoundationRehearsal today={sunday} client={next} />);
    expect(screen.queryByRole("button", { name: "Accept this week" })).toBeNull();
    await screen.findByRole("heading", { name: "Your two-run week" });
    expect(next.save).not.toHaveBeenCalled();
  });

  it("reads the account again after an uncertain save", async () => {
    const user = userEvent.setup();
    const client = account(approved(null, opening, monday));
    client.save.mockRejectedValueOnce(new Error("revision changed"));
    render(<TwoDayFoundationRehearsal today={saturday} client={client} />);
    await check(user, "completed", "completed");
    await user.click(button("Preview next week"));
    await user.click(button("Accept this week"));
    expect(await screen.findByRole("alert")).toHaveTextContent("save could not be confirmed");
    await user.click(button("Reload saved week"));
    expect(await screen.findByRole("region", { name: "Saved two-run week" })).toHaveTextContent(
      "Friday, Dec 11",
    );
    expect(client.load).toHaveBeenCalledTimes(2);
  });
});
