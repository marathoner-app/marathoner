import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createDateOnly } from "../domain/training/dates";
import { FIRST_BASE_WEEK_VERSION, type FirstBaseWeekInput } from "../domain/training/firstBaseWeek";
import { acceptedFirstBaseWeek } from "../domain/training/firstBaseWeekAccount";
import type { FirstBaseWeekClient } from "../services/firstBaseWeekClient";
import FirstBaseWeekRehearsal from "./FirstBaseWeekRehearsal";

const today = createDateOnly("2026-12-02");
const example: FirstBaseWeekInput = {
  outings: [
    { day: "monday", minutes: 20 },
    { day: "wednesday", minutes: 20 },
    { day: "saturday", minutes: 20 },
  ],
  longerDay: "wednesday",
  mode: { kind: "run_walk", runSeconds: 180, walkSeconds: 60 },
  weeks: ["comfortable_full", "travel_miss", "comfortable_full"],
  ready: true,
  repeatable: true,
  safety: "clear",
};
const previewRegion = () => screen.getByRole("region", { name: "First base week preview" });
const acceptedRegion = () => screen.getByRole("region", { name: "Accepted first base week" });

describe("first base week at signup and Training Check", () => {
  it("offers the travel-return check when a break interrupts a three-by-20 routine", async () => {
    const user = userEvent.setup();
    const onOpenReturnWeek = vi.fn();
    render(<FirstBaseWeekRehearsal
      entryPoint="setup"
      today={today}
      initialInput={{ ...example, weeks: ["break", "break", "difficult"] }}
      onOpenReturnWeek={onOpenReturnWeek}
    />);
    await user.click(screen.getByRole("button", { name: "Review first base week" }));
    await user.click(screen.getByRole("button", { name: "Review a return after travel" }));
    expect(onOpenReturnWeek).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Accept this week" })).toBeNull();
  });

  it.each(["setup", "training-check"] as const)(
    "counts travel correctly and shows only the chosen increase at %s",
    async (entryPoint) => {
      const user = userEvent.setup();
      render(<FirstBaseWeekRehearsal entryPoint={entryPoint} today={today} initialInput={example} />);
      await user.click(screen.getByRole("button", { name: "Review first base week" }));
      const preview = within(previewRegion());
      expect(preview.getByText(/2 of your recent weeks count/)).toBeVisible();
      expect(preview.getByText(/Run 3 min, walk 1 min/)).toBeVisible();
      for (const [day, minutes] of [
        ["Monday", 20],
        ["Wednesday", 22],
        ["Saturday", 20],
      ] as const) {
        expect(preview.getByText(day).closest("li")).toHaveTextContent(`${minutes} min`);
      }
      await user.click(preview.getByRole("button", { name: "Accept this week" }));
      expect(acceptedRegion()).toHaveTextContent("Accepted for this preview session.");
    },
  );

  it("collects recent history without assuming comfort, readiness or completed weeks", async () => {
    const user = userEvent.setup();
    render(<FirstBaseWeekRehearsal entryPoint="setup" today={today} />);
    for (const day of ["Monday", "Wednesday", "Saturday"]) {
      await user.click(screen.getByRole("checkbox", { name: day }));
      await user.type(screen.getByLabelText(`${day} minutes`), "20");
    }
    await user.selectOptions(screen.getByLabelText("Longer outing day"), "saturday");
    await user.selectOptions(screen.getByLabelText("How do you usually run?"), "continuous");
    await user.click(screen.getByRole("button", { name: "Review first base week" }));
    expect(screen.getByRole("region", { name: "Readiness result" })).toHaveTextContent(
      "0 of your recent weeks count",
    );
    expect(screen.queryByRole("button", { name: "Accept this week" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Edit answers" }));
    const weeks = screen.getByRole("group", { name: "Your last three completed weeks" });
    const answers = within(weeks).getAllByRole("combobox");
    await user.selectOptions(answers[0], "comfortable_full");
    await user.selectOptions(answers[1], "travel_miss");
    await user.selectOptions(answers[2], "comfortable_full");
    await user.selectOptions(screen.getByLabelText("Could you comfortably repeat your usual week?"), "true");
    await user.selectOptions(screen.getByLabelText("Do you feel ready to build?"), "true");
    await user.selectOptions(
      screen.getByLabelText("Any unusual pain or concerning symptoms affecting running?"),
      "clear",
    );
    await user.click(screen.getByRole("button", { name: "Review first base week" }));
    expect(within(previewRegion()).getByText("Saturday").closest("li")).toHaveTextContent("22 min");
    expect(previewRegion()).toHaveTextContent("Run at an easy effort");
  });

  it("keeps an accepted week across entry points and leaves it intact on decline", async () => {
    const user = userEvent.setup();
    let record: Awaited<ReturnType<FirstBaseWeekClient["load"]>> = null;
    const client = {
      load: vi.fn(async () => record),
      saveCheck: vi.fn(),
      save: vi.fn<FirstBaseWeekClient["save"]>(async (revision, input, reviewDate, weekStart) => {
        record = acceptedFirstBaseWeek(
          { version: FIRST_BASE_WEEK_VERSION, input, reviewDate, weekStart },
          revision + 1,
        );
        return record;
      }),
    };
    const mounted = render(
      <FirstBaseWeekRehearsal entryPoint="setup" today={today} initialInput={example} client={client} />,
    );
    await user.click(await screen.findByRole("button", { name: "Review first base week" }));
    await user.click(screen.getByRole("button", { name: "Keep my current routine" }));
    expect(client.save).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Review another week" }));
    await user.click(await screen.findByRole("button", { name: "Review first base week" }));
    await user.click(screen.getByRole("button", { name: "Accept this week" }));
    const approved = (await screen.findByRole("region", { name: "Accepted first base week" })).textContent;
    mounted.unmount();
    render(<FirstBaseWeekRehearsal entryPoint="training-check" today={today} client={client} />);
    await screen.findByRole("region", { name: "Accepted first base week" });
    expect(acceptedRegion().textContent).toEqual(approved);
    await user.click(screen.getByRole("button", { name: "Review another week" }));
    expect(screen.getByLabelText("Wednesday minutes")).toHaveValue(20);
    expect(screen.getByLabelText("Do you feel ready to build?")).toHaveValue("");
    await user.click(screen.getByRole("button", { name: "Back to saved week" }));
    expect(acceptedRegion().textContent).toEqual(approved);
    expect(client.save).toHaveBeenCalledTimes(1);
  });

  it("reloads the account after an unconfirmed save and clears the pending preview", async () => {
    const user = userEvent.setup();
    const client = {
      load: vi.fn(async () => null),
      saveCheck: vi.fn(),
      save: vi.fn().mockRejectedValue(new Error("stale revision")),
    };
    render(
      <FirstBaseWeekRehearsal entryPoint="setup" today={today} initialInput={example} client={client} />,
    );
    await user.click(await screen.findByRole("button", { name: "Review first base week" }));
    await user.click(screen.getByRole("button", { name: "Accept this week" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("save could not be confirmed");
    expect(screen.queryByRole("button", { name: "Accept this week" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Reload saved week" }));
    await screen.findByRole("button", { name: "Review first base week" });
    expect(client.load).toHaveBeenCalledTimes(2);
    expect(client.save).toHaveBeenCalledTimes(1);
  });

  it("retains the history when moving the longer day and rechecks it for a new rhythm", async () => {
    const user = userEvent.setup();
    render(<FirstBaseWeekRehearsal entryPoint="setup" today={today} initialInput={example} />);
    await user.selectOptions(screen.getByLabelText("Longer outing day"), "saturday");
    await user.click(screen.getByRole("button", { name: "Review first base week" }));
    expect(within(previewRegion()).getByText("Saturday").closest("li")).toHaveTextContent("22 min");
    await user.click(screen.getByRole("button", { name: "Edit answers" }));
    await user.clear(screen.getByLabelText("Run interval (seconds)"));
    await user.type(screen.getByLabelText("Run interval (seconds)"), "90");
    expect(screen.getByRole("status")).toHaveTextContent("Your usual routine changed");
    await user.click(screen.getByRole("button", { name: "Review first base week" }));
    expect(screen.getByRole("region", { name: "Readiness result" })).toHaveTextContent(
      "0 of your recent weeks count",
    );
    expect(screen.queryByRole("button", { name: "Accept this week" })).toBeNull();
  });

  it("only opens the session-only fallback after a deliberate choice when account loading fails", async () => {
    const user = userEvent.setup();
    const client = { load: vi.fn().mockRejectedValue(new Error("offline")), save: vi.fn(), saveCheck: vi.fn() };
    render(
      <FirstBaseWeekRehearsal
        entryPoint="training-check"
        today={today}
        initialInput={example}
        client={client}
      />,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be loaded");
    await user.click(screen.getByRole("button", { name: "Open session-only preview" }));
    await user.click(screen.getByRole("button", { name: "Review first base week" }));
    await user.click(screen.getByRole("button", { name: "Accept this week" }));
    expect(acceptedRegion()).toHaveTextContent("Accepted for this preview session");
    expect(client.save).not.toHaveBeenCalled();
  });
});
