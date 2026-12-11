import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createDateOnly } from "../domain/training/dates";
import { developmentWeekPlanIds } from "../domain/training/developmentWeekIds";
import type { TrainingPlanId } from "../domain/training/identifiers";
import {
  evaluateLearnToRun,
  type LearnToRunAction,
  type SavedLearnToRun,
} from "../domain/training/learnToRun";
import type { LearnToRunClient } from "../services/learnToRunClient";
import LearnToRunRehearsal from "./LearnToRunRehearsal";
import RunnerPathwayEntry from "./RunnerPathwayEntry";

const start = createDateOnly("2026-12-02");
const monday = createDateOnly("2026-12-07");
const first: LearnToRunAction = {
  kind: "start",
  input: {
    days: ["monday", "wednesday", "saturday"],
    startingPoint: "no_recent_runs",
    comfortableWalking: true,
    safety: "clear",
    rhythm: null,
  },
};
const repeat: LearnToRunAction = {
  kind: "check",
  choice: "repeat",
  feedback: { completion: "all", repeatable: true, safety: "clear", feeling: "comfortable" },
};
function accepted(current: SavedLearnToRun | null, action: LearnToRunAction, date = start) {
  const decision = evaluateLearnToRun(current, action, date);
  if (decision.kind === "hold") throw new Error(decision.reason);
  return decision.plan;
}
function account(initial: SavedLearnToRun | null = null) {
  let record = initial;
  return {
    load: vi.fn(async () => record),
    save: vi.fn<LearnToRunClient["save"]>(async (_revision, action, date) => {
      record = accepted(record, action, date);
      return record;
    }),
  };
}
const button = (name: string) => screen.getByRole("button", { name });
const select = (label: RegExp) => screen.getByRole("combobox", { name: label });
async function fillCheck(
  user: ReturnType<typeof userEvent.setup>,
  outcome: "all" | "travel_miss",
  feel: "comfortable" | "difficult",
) {
  await user.click(await screen.findByRole("button", { name: "Check in on this week" }));
  await user.selectOptions(select(/Which outings/), outcome);
  await user.selectOptions(select(/feel overall/), feel);
  await user.selectOptions(select(/comfortably repeat/), feel === "comfortable" ? "yes" : "no");
  await user.selectOptions(select(/symptoms now/), "clear");
}

describe("learning to run from an honest starting point", () => {
  it("offers a start, a check-in, or a read-only entry according to the active plan", () => {
    const entry = (activePlanId: TrainingPlanId | null) => (
      <RunnerPathwayEntry entryPoint="setup" ownerId="runner-1" activePlanId={activePlanId} />
    );
    const view = render(entry(null));
    expect(button("Start with run/walk")).toBeInTheDocument();
    view.rerender(entry(developmentWeekPlanIds.fiveDay));
    expect(button("View run/walk training")).toBeInTheDocument();
    expect(screen.queryByRole("button", {name: "Start with run/walk"})).toBeNull();
    view.rerender(entry(developmentWeekPlanIds.learnToRun));
    expect(button("Training Check for first runs")).toBeInTheDocument();
  });
  it("explains an existing plan and preserves a saved run/walk week as history", async () => {
    const user = userEvent.setup();
    const client = account(accepted(null, first));
    const view = render(<LearnToRunRehearsal today={monday} client={client} activePlanId={developmentWeekPlanIds.fiveDay} />);
    expect(await screen.findByText(/You already have an active training plan/)).toBeInTheDocument();
    expect(screen.queryByRole("button", {name: "Check in on this week"})).toBeNull();
    expect(screen.queryByRole("button", {name: "Preview my first week"})).toBeNull();
    await user.click(screen.getByText("Previously saved run/walk week"));
    expect(screen.getByRole("list", {name: "Planned outings"})).toHaveTextContent("MondayDec 7");
    expect(client.save).not.toHaveBeenCalled();
    view.rerender(<LearnToRunRehearsal today={monday} client={client} activePlanId={developmentWeekPlanIds.learnToRun} />);
    await user.click(button("Check in on this week"));
    expect(select(/Which outings/)).toBeInTheDocument();
  });
  it("does not offer an empty starter intake while another plan is active", async () => {
    const client = account();
    render(<LearnToRunRehearsal today={start} client={client} activePlanId={developmentWeekPlanIds.fiveDay} />);
    expect(await screen.findByText(/Open Plan to see your scheduled workouts/)).toBeInTheDocument();
    expect(screen.queryByRole("button", {name: "Preview my first week"})).toBeNull();
    expect(screen.queryByText("Previously saved run/walk week")).toBeNull();
    expect(client.save).not.toHaveBeenCalled();
  });
  it("lets an account activate its previously saved week on the same dates after reviewing it", async () => {
    const user = userEvent.setup();
    const prior = accepted(null, first);
    const client = account(prior);
    const view = render(<LearnToRunRehearsal today={monday} client={client} activePlanId={null} />);
    const offer = "Review this week for Home, Plan and Track";
    await user.click(await screen.findByRole("button", { name: offer }));
    expect(screen.getByRole("region", { name: "Run/walk week preview" })).toHaveTextContent("MondayDec 7");
    await user.click(button("Keep my saved week"));
    expect(client.save).not.toHaveBeenCalled();
    await user.click(button(offer));
    await user.click(button("Make this my active week"));
    expect(await screen.findByText("This week is active on Home, Plan and Track.")).toBeInTheDocument();
    expect(client.save).toHaveBeenCalledWith(prior.revision, { kind: "activate" }, monday, expect.any(String));
    expect(screen.queryByRole("button", { name: offer })).toBeNull();
    view.unmount();
    const reopened = render(<LearnToRunRehearsal today={monday} client={client} activePlanId={developmentWeekPlanIds.learnToRun} />);
    expect(await screen.findByText("This week is active on Home, Plan and Track.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: offer })).toBeNull();
    reopened.rerender(<LearnToRunRehearsal today={monday} client={client} activePlanId={developmentWeekPlanIds.fiveDay} />);
    expect(screen.queryByRole("button", { name: offer })).toBeNull();
    reopened.rerender(<LearnToRunRehearsal today={createDateOnly("2026-12-08")} client={client} activePlanId={null} />);
    expect(screen.queryByRole("button", { name: offer })).toBeNull();
  });
  it("preselects three compatible days and keeps the recommendation editable", async () => {
    render(<LearnToRunRehearsal today={start}
      profile={{ experienceLevel: "inconsistent", availableTrainingDays: ["monday", "wednesday", "saturday"] }} />);
    const user = userEvent.setup();
    await user.click(screen.getByText(/Monday, Wednesday, Saturday · Edit starting point/));
    expect(select(/recent running/)).toHaveValue("occasional_start");
    expect(screen.getAllByRole("checkbox", { checked: true })).toHaveLength(3);
    await user.click(screen.getByRole("checkbox", { name: "Saturday" }));
    expect(screen.getByText("Monday, Wednesday · Edit starting point")).toBeVisible();
  });
  it("leaves the choice open if the saved days put outings back to back across the weekend", () => {
    render(<LearnToRunRehearsal today={start}
      profile={{ experienceLevel: "not_running", availableTrainingDays: ["monday", "wednesday", "sunday"] }} />);
    expect(screen.getByText(/Your profile lists/)).toHaveTextContent("Monday, Wednesday, Sunday");
    expect(screen.queryAllByRole("checkbox", { checked: true })).toHaveLength(0);
  });
  it("waits for a real check-in and confirms the proposed duration when a runner changes their rhythm", async () => {
    const user = userEvent.setup();
    const client = account();
    render(<LearnToRunRehearsal client={client} today={start} />);
    await user.click(await screen.findByRole("button", { name: "Preview my first week" }));
    expect(screen.queryByRole("button", { name: "Accept this week" })).toBeNull();
    await user.click(button("Review answers"));
    await user.selectOptions(select(/recent running/), "occasional_start");
    for (const day of ["Monday", "Wednesday", "Saturday"])
      await user.click(screen.getByRole("checkbox", { name: day }));
    await user.selectOptions(select(/comfortably walk for 22 min/), "yes");
    await user.selectOptions(select(/Starting rhythm/), "custom");
    await user.type(screen.getByLabelText("Run interval (seconds)"), "180");
    await user.type(screen.getByLabelText("Walk interval (seconds)"), "60");
    expect(select(/comfortably walk for 14 min/)).toHaveValue("");
    await user.selectOptions(select(/comfortably walk for 14 min/), "yes");
    await user.selectOptions(select(/symptoms affecting/), "clear");
    await user.click(button("Preview my first week"));
    expect(screen.getByRole("region", { name: "Run/walk week preview" })).toHaveTextContent(
      "Run easily for 3 min, then walk for 1 min. Do this once.",
    );
    expect(client.save).not.toHaveBeenCalled();
    await user.click(button("Back to setup"));
    expect(select(/recent running/)).toHaveValue("occasional_start");
    await user.click(button("Preview my first week"));
    await user.click(button("Accept this week"));
    expect(await screen.findByRole("region", { name: "Accepted run/walk week" })).toHaveTextContent(
      /last outing on Monday, Dec 7/,
    );
    expect(client.save).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Check in on this week" })).toBeNull();
  });

  it("offers regular runners their two-day routine and the base check without saving a starter plan", async () => {
    const user = userEvent.setup();
    const onOpenBaseWeek = vi.fn();
    const onOpenTwoDayWeek = vi.fn();
    render(<LearnToRunRehearsal today={start} onOpenBaseWeek={onOpenBaseWeek} onOpenTwoDayWeek={onOpenTwoDayWeek} />);
    await user.selectOptions(select(/recent running/), "regular");
    await user.click(button("Preview my first week"));
    await user.click(button("Keep my two usual runs"));
    expect(onOpenTwoDayWeek).toHaveBeenCalledOnce();
    await user.click(button("Explore a first base week"));
    expect(onOpenBaseWeek).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Accept this week" })).toBeNull();
  });

  it("previews an easier week after three difficult outings and preserves the saved week on decline", async () => {
    const user = userEvent.setup();
    const client = account(accepted(null, first));
    render(<LearnToRunRehearsal client={client} today={monday} />);
    await fillCheck(user, "all", "difficult");
    await user.selectOptions(select(/Which week/), "easier");
    await user.click(button("Review next week"));
    const next = screen.getByRole("region", { name: "Run/walk week preview" });
    expect(next).toHaveTextContent("19 min per outing");
    expect(within(next).getByRole("list", { name: "Planned outings" })).toHaveTextContent("WednesdayDec 9");
    await user.click(button("Keep my saved week"));
    expect(screen.getByRole("region", { name: "Accepted run/walk week" })).toHaveTextContent(
      "22 min per outing",
    );
    expect(client.save).not.toHaveBeenCalled();
  });

  it("restores the accepted repeat after a travel miss and blocks saving when a symptom is reported", async () => {
    const user = userEvent.setup();
    const client = account(accepted(null, first));
    const mounted = render(<LearnToRunRehearsal client={client} today={monday} />);
    await fillCheck(user, "travel_miss", "comfortable");
    await user.click(button("Review next week"));
    expect(screen.getByRole("region", { name: "Run/walk week preview" })).toHaveTextContent(
      "missed outing adds no extra time",
    );
    await user.click(button("Accept this week"));
    await screen.findByRole("region", { name: "Accepted run/walk week" });
    mounted.unmount();
    render(<LearnToRunRehearsal client={client} today={createDateOnly("2026-12-14")} />);
    expect(await screen.findByRole("region", { name: "Accepted run/walk week" })).toHaveTextContent("Dec 9");
    await user.click(button("Check in on this week"));
    await user.selectOptions(select(/symptoms now/), "concern");
    await user.click(button("Review next week"));
    expect(screen.getByRole("status")).toHaveTextContent(/pain/i);
    expect(client.save).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Accept this week" })).toBeNull();
  });

  it("lets a runner explore base readiness after two comfortable weeks without accepting the repeat", async () => {
    const user = userEvent.setup();
    const client = account(accepted(accepted(null, first), repeat, monday));
    const onOpenBaseWeek = vi.fn();
    render(
      <LearnToRunRehearsal
        client={client}
        today={createDateOnly("2026-12-14")}
        onOpenBaseWeek={onOpenBaseWeek}
      />,
    );
    await fillCheck(user, "all", "comfortable");
    await user.click(button("Review next week"));
    expect(screen.getByRole("region", { name: "Run/walk week preview" })).toHaveTextContent(
      "12 min per outing, plus 10 min",
    );
    await user.click(button("Explore a first base week"));
    expect(onOpenBaseWeek).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      starterRevision: 2,
      pendingCheck: repeat,
      routine: expect.objectContaining({
        revision: 3,
        weeks: [
          { start, end: "2026-12-08", outcome: "comfortable_full" },
          { start: "2026-12-09", end: "2026-12-15", outcome: "comfortable_full" },
        ],
      }),
    }));
    expect(client.save).not.toHaveBeenCalled();
  });

  it("asks for a current check-in when the credited weeks are old", async () => {
    const starter = accepted(accepted(accepted(null, first), repeat, monday), repeat, createDateOnly("2026-12-14"));
    const client = account(starter);
    render(<LearnToRunRehearsal today={createDateOnly("2027-02-01")} client={client} onOpenBaseWeek={vi.fn()} />);
    expect(await screen.findByText(/Check in on your current run\/walk week/)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Explore a first base week" })).toBeNull();
    expect(button("Check in on this week")).toBeVisible();
  });

  it("keeps the previous starter schedule read-only once base building is active", async () => {
    const user = userEvent.setup();
    const client = account(accepted(null, first));
    const onOpenBaseWeek = vi.fn();
    render(<LearnToRunRehearsal today={monday} client={client} baseWeekActive onOpenBaseWeek={onOpenBaseWeek} />);
    await user.click(await screen.findByText("Previous run/walk schedule"));
    expect(screen.getByRole("list", { name: "Planned outings" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Check in on this week" })).toBeNull();
    await user.click(button("Open base building"));
    expect(onOpenBaseWeek).toHaveBeenCalledExactlyOnceWith();
    expect(client.save).not.toHaveBeenCalled();
  });

  it("distinguishes no outings from attempted shorter outings and keeps the account unchanged on an empty week", async () => {
    const user = userEvent.setup();
    const client = account(accepted(null, first));
    render(<LearnToRunRehearsal client={client} today={monday} />);
    await user.click(await screen.findByRole("button", { name: "Check in on this week" }));
    await user.selectOptions(select(/Which outings/), "none");
    expect(screen.queryByRole("combobox", { name: /feel overall/ })).toBeNull();
    await user.selectOptions(select(/symptoms now/), "clear");
    await user.click(button("Review next week"));
    expect(screen.queryByRole("button", { name: "Accept this week" })).toBeNull();
    expect(client.save).not.toHaveBeenCalled();
    await user.click(button("Review answers"));
    await user.selectOptions(select(/Which outings/), "incomplete");
    await user.selectOptions(select(/symptoms now/), "clear");
    await user.selectOptions(select(/feel overall/), "difficult");
    await user.selectOptions(select(/comfortably repeat/), "no");
    await user.click(button("Review next week"));
    expect(screen.getByRole("region", { name: "Run/walk week preview" })).toHaveTextContent(
      "19 min per outing",
    );
  });

  it("previews a dated repeat for a partial but manageable week, without counting it toward base building", async () => {
    const user = userEvent.setup();
    const client = account(accepted(null, first));
    render(<LearnToRunRehearsal client={client} today={monday} />);
    await user.click(await screen.findByRole("button", { name: "Check in on this week" }));
    await user.selectOptions(select(/Which outings/), "incomplete");
    await user.selectOptions(select(/feel overall/), "comfortable");
    await user.selectOptions(select(/repeat all three outings at their full planned duration/), "yes");
    await user.selectOptions(select(/symptoms now/), "clear");
    await user.click(button("Review next week"));
    expect(screen.getByRole("region", { name: "Run/walk week preview" })).toHaveTextContent(
      /Only full, comfortable weeks count/,
    );
    expect(screen.queryByRole("button", { name: "Explore a first base week" })).toBeNull();
  });

  it("lets someone who missed the entire week keep the old dates or explicitly restart on fresh ones", async () => {
    const user = userEvent.setup();
    const client = account(accepted(null, first));
    render(<LearnToRunRehearsal client={client} today={createDateOnly("2026-12-08")} />);
    async function previewRestart() {
      await user.click(await screen.findByRole("button", { name: "Check in on this week" }));
      await user.selectOptions(select(/Which outings/), "none");
      const walking = select(/comfortably walk for 22 min/);
      expect(walking).toHaveValue("");
      expect(select(/symptoms now/)).toHaveValue("");
      await user.selectOptions(walking, "yes");
      await user.selectOptions(select(/symptoms now/), "clear");
      await user.click(button("Preview on fresh dates"));
      const preview = screen.getByRole("region", { name: "Run/walk week preview" });
      expect(preview).toHaveTextContent("fresh dates");
      expect(preview).toHaveTextContent("22 min per outing");
      expect(preview).toHaveTextContent("Dec 9");
    }
    await previewRestart();
    await user.click(button("Keep my saved week"));
    expect(screen.getByRole("region", { name: "Accepted run/walk week" })).toHaveTextContent("Dec 2");
    expect(client.save).not.toHaveBeenCalled();
    await previewRestart();
    await user.click(button("Accept this week"));
    expect(await screen.findByRole("region", { name: "Accepted run/walk week" })).toHaveTextContent("Dec 9");
    expect(client.save).toHaveBeenCalledTimes(1);
  });

  it("requires a fresh preview if the review date changes before pressing accept", async () => {
    const user = userEvent.setup();
    const client = account(accepted(null, first));
    const mounted = render(<LearnToRunRehearsal client={client} today={monday} />);
    await fillCheck(user, "all", "comfortable");
    await user.click(button("Review next week"));
    mounted.rerender(<LearnToRunRehearsal client={client} today={createDateOnly("2026-12-08")} />);
    await user.click(button("Accept this week"));
    expect(screen.getByRole("status")).toHaveTextContent("date changed");
    expect(client.save).not.toHaveBeenCalled();
  });

  it("reloads a saved week after an unconfirmed save without claiming the new week was accepted", async () => {
    const user = userEvent.setup();
    const client = account(accepted(null, first));
    client.save.mockRejectedValueOnce(new Error("revision changed"));
    render(<LearnToRunRehearsal client={client} today={monday} />);
    await fillCheck(user, "all", "comfortable");
    await user.click(button("Review next week"));
    await user.click(button("Accept this week"));
    expect(await screen.findByRole("alert")).toHaveTextContent("save could not be confirmed");
    expect(screen.queryByRole("button", { name: "Accept this week" })).toBeNull();
    await user.click(button("Reload saved week"));
    expect(await screen.findByRole("region", { name: "Accepted run/walk week" })).toHaveTextContent("Dec 2");
  });
});
