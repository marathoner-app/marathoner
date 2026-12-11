import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createDateOnly } from "../domain/training/dates";
import { FIRST_BASE_WEEK_VERSION, type FirstBaseWeekInput } from "../domain/training/firstBaseWeek";
import { acceptedFirstBaseWeek } from "../domain/training/firstBaseWeekAccount";
import type { FirstBaseWeekClient } from "../services/firstBaseWeekClient";
import FirstBaseWeekRehearsal, { type FirstBaseWeekEntry } from "./FirstBaseWeekRehearsal";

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
const handoff: FirstBaseWeekEntry = {
  starterRevision: 3,
  routine: {
    revision: 3,
    outings: [{ day: "friday", minutes: 12 }, { day: "sunday", minutes: 12 }, { day: "tuesday", minutes: 12 }],
    mode: { kind: "run_walk", runSeconds: 60, walkSeconds: 120 },
    weeks: [
      { start: createDateOnly("2026-11-27"), end: createDateOnly("2026-12-03"), outcome: "comfortable_full" },
      { start: createDateOnly("2026-12-04"), end: createDateOnly("2026-12-10"), outcome: "comfortable_full" },
    ],
  },
};

describe("first base week at signup and Training Check", () => {
  it("uses both Friday-start check-ins and the existing routine through preview, approval and reopening", async () => {
    const user = userEvent.setup();
    const date = createDateOnly("2026-12-11");
    let record: Awaited<ReturnType<FirstBaseWeekClient["load"]>> = null;
    const client: FirstBaseWeekClient = {
      load: async () => record, saveCheck: vi.fn(),
      save: vi.fn(async (revision, input, reviewDate, weekStart, _id, source) => {
        record = acceptedFirstBaseWeek({ version: FIRST_BASE_WEEK_VERSION, input, reviewDate, weekStart, source }, revision + 1);
        return record;
      }),
    };
    const mounted = render(<FirstBaseWeekRehearsal entryPoint="training-check" today={date} starterEntry={handoff} client={client} />);
    const history = await screen.findByRole("group", { name: "Your run/walk check-ins" });
    expect(history).toHaveTextContent("Nov 27–Dec 3");
    expect(history).toHaveTextContent("Dec 4–Dec 10");
    expect(within(history).queryByRole("combobox")).toBeNull();
    for (const day of ["Tuesday", "Friday", "Sunday"]) {
      expect(screen.getByRole("checkbox", { name: day })).toBeChecked();
      expect(screen.getByLabelText(day + " minutes")).toHaveValue("12");
    }
    expect(screen.getByLabelText("Run interval (seconds)")).toHaveValue(60);
    expect(screen.getByLabelText("Walk interval (seconds)")).toHaveValue(120);
    expect(screen.getByLabelText("Longer outing day")).toHaveValue("");
    await user.selectOptions(screen.getByLabelText("Longer outing day"), "sunday");
    await user.selectOptions(screen.getByLabelText("Could you comfortably repeat your usual week?"), "true");
    await user.selectOptions(screen.getByLabelText("Do you feel ready to build?"), "true");
    await user.selectOptions(screen.getByLabelText(/Any unusual pain/), "clear");
    await user.click(screen.getByRole("button", {name: "Review first base week"}));
    expect(previewRegion()).toHaveTextContent("2 of your recent weeks count");
    expect(previewRegion()).toHaveTextContent("38 min of easy training");
    expect(within(previewRegion()).getByText("Sunday").closest("li")).toHaveTextContent("24 min total outing");
    expect(client.save).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", {name: "Accept this week"}));
    await screen.findByRole("region", { name: "Accepted first base week" });
    mounted.unmount();
    render(<FirstBaseWeekRehearsal entryPoint="training-check" today={date} client={client} />);
    await screen.findByRole("region", { name: "Accepted first base week" });
    expect(acceptedRegion()).toHaveTextContent("24 min total outing");
    await user.click(within(acceptedRegion()).getByText("Your run/walk check-ins"));
    expect(within(acceptedRegion()).getByText("Nov 27")).toBeVisible();
  });

  it("keeps an exact seconds-based routine editable and preserves earlier credit with no recorded date", async () => {
    const user = userEvent.setup();
    const entry: FirstBaseWeekEntry = { ...handoff, routine: { ...handoff.routine,
      outings: handoff.routine.outings.map(outing => ({ ...outing, minutes: 290 / 60 })),
      weeks: [ { start: null, end: null, outcome: "comfortable_full" }, handoff.routine.weeks[1] ],
    } };
    render(<FirstBaseWeekRehearsal entryPoint="training-check" today={createDateOnly("2026-12-11")} starterEntry={entry} />);
    const day = screen.getByLabelText("Friday minutes");
    expect(day).toHaveValue("4:50");
    await user.clear(day);
    await user.type(day, "4:55");
    expect(screen.getByRole("group", {name:"Your run/walk check-ins"})).toHaveTextContent("dates unrecorded");
    await user.selectOptions(screen.getByLabelText("Longer outing day"), "friday");
    await user.selectOptions(screen.getByLabelText("Could you comfortably repeat your usual week?"), "true");
    await user.selectOptions(screen.getByLabelText("Do you feel ready to build?"), "true");
    await user.selectOptions(screen.getByLabelText(/Any unusual pain/), "clear");
    await user.click(screen.getByRole("button", {name:"Review first base week"}));
    expect(previewRegion()).toHaveTextContent("2 of your recent weeks count");
    expect(within(previewRegion()).getByText("Friday").closest("li")).toHaveTextContent("16 min 55 sec total outing");
  });

  it("sends the runner back to the current check-in if the reviewed starter changed on another device", async () => {
    const user = userEvent.setup();
    const onOpenStarter = vi.fn();
    const client: FirstBaseWeekClient = {
      load: vi.fn(async () => null),
      saveCheck: vi.fn(),
      save: vi.fn().mockRejectedValue(Object.assign(new Error("Your run/walk week changed."), { code: "functions/aborted" })),
    };
    render(<FirstBaseWeekRehearsal entryPoint="training-check" today={today} starterEntry={handoff} client={client} onOpenStarter={onOpenStarter} />);
    await user.selectOptions(await screen.findByLabelText("Longer outing day"), "sunday");
    await user.selectOptions(screen.getByLabelText("Could you comfortably repeat your usual week?"), "true");
    await user.selectOptions(screen.getByLabelText("Do you feel ready to build?"), "true");
    await user.selectOptions(screen.getByLabelText(/Any unusual pain/), "clear");
    await user.click(screen.getByRole("button", { name: "Review first base week" }));
    await user.click(screen.getByRole("button", { name: "Accept this week" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Your run/walk week changed.");
    await user.click(screen.getByRole("button", { name: "Reopen run/walk check-in" }));
    expect(onOpenStarter).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Reload saved week" })).toBeNull();
  });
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
