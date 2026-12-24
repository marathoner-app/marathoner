import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createDateOnly, createIanaTimeZone, createUtcDateTime } from "../domain/training/dates";
import { nextFiveDayAccountWeek } from "../domain/training/fiveDayAccountWeek";
import { evaluateFiveDayNextWeek } from "../domain/training/fiveDayNextWeek";
import { summarizeFiveDayWeekEvidence } from "../domain/training/fiveDayWeekEvidence";
import type { FiveDayNextWeekClient, SavedFiveDayNextWeek } from "../services/fiveDayNextWeekClient";
import type { FiveDayWeekEvidenceSnapshot } from "../services/fiveDayWeekEvidenceClient";
import InternalFiveDayAccountWeek from "./InternalFiveDayAccountWeek";

const start = createDateOnly("2027-01-11");
const today = createDateOnly("2027-01-21");
const week = nextFiveDayAccountWeek(nextFiveDayAccountWeek(null, { kind: "start" }, today), {
  kind: "acceptWednesday", reviewedWeekStart: start, feel: "manageable", wouldRepeat: true,
  wednesdayAvailable: true, wednesdayLimitMinutes: null,
}, today);

function fixture(wednesday: "completed" | "skipped" | "completed_unusually_hard" = "completed") {
  const empty = summarizeFiveDayWeekEvidence(week, [], {});
  const skipped = wednesday === "skipped";
  const evidence: FiveDayWeekEvidenceSnapshot = { ...empty, revision: 5, actualMiles: skipped ? 25 : 27,
    optionalMiles: skipped ? 4 : 2, requiredCompleted: skipped ? 4 : 5, days: empty.days.map(day => {
      const status = day.day === "wednesday" ? wednesday : "completed";
      const candidates = status === "skipped" ? [] : [{ runId: day.day, date: day.date, source: "manual" as const,
        startedAt: createUtcDateTime(day.date + "T12:00:00Z"), timeZone: createIanaTimeZone("UTC"), miles: day.plannedMiles,
        durationSeconds: day.plannedMiles * 600, eligible: true, recordedEffort: null }];
      return { ...day, status, candidates, creditedRunId: status === "skipped" ? null : day.day,
        recordedMiles: status === "skipped" ? 0 : day.plannedMiles,
        effort: status === "completed_unusually_hard" ? "unusually_hard" : null };
    }) };
  let nextWeek: SavedFiveDayNextWeek | null = null;
  const nextWeekClient = { load: vi.fn(async () => nextWeek), save: vi.fn<FiveDayNextWeekClient["save"]>(
    async (facts, answers, choice) => {
      const proposed = evaluateFiveDayNextWeek(facts, answers)[choice];
      if (!proposed) throw new Error("Unavailable schedule");
      nextWeek = { revision: 1, evidence: facts, answers, choice, week: proposed };
      return nextWeek;
    }) };
  const evidenceClient = { load: vi.fn(async () => evidence), save: vi.fn() };
  const props = { ownerId: "runner", client: { load: vi.fn(async () => week), save: vi.fn() }, evidenceClient, nextWeekClient };
  const mount = (surface: "home" | "plan") => render(<InternalFiveDayAccountWeek surface={surface} {...props} />);
  return { evidence, evidenceClient, nextWeekClient, mount };
}
type User = ReturnType<typeof userEvent.setup>;

async function checkIn(user: User) {
  await user.click(await screen.findByRole("button", { name: "Review week in Training Check" }));
  await user.selectOptions(await screen.findByRole("combobox", { name: "How did the week feel?" }), "comfortable");
  await user.selectOptions(screen.getByRole("combobox", { name: "Could you repeat these five days?" }), "true");
}

describe("next week from the full Training Check", () => {
  it("uses the overall report for an uneventful week and restores the dated choice on Plan", async () => {
    const user = userEvent.setup();
    const { nextWeekClient, mount } = fixture();
    const home = mount("home");
    await checkIn(user);
    expect(screen.queryByText("Effort and recovery pending")).toBeNull();
    await user.selectOptions(screen.getByRole("combobox", { name: "Which weekday has room for another easy mile?" }), "tuesday");
    await user.click(screen.getByRole("checkbox", { name: /enough recovery time/ }));
    const preview = screen.getByRole("button", { name: "Preview next week" });
    await user.click(preview);
    const table = within(screen.getByRole("table", { name: "Next week comparison" }));
    expect(table.getByRole("row", { name: /Tuesday, Jan 19, 2027/ })).toHaveTextContent("4 mi · 40 min5 mi · 50 min");
    expect(table.getByRole("row", { name: /Weekly total/ })).toHaveTextContent("25 mi26 mi");
    await user.click(screen.getByRole("button", { name: "Cancel next week preview" }));
    expect(nextWeekClient.save).not.toHaveBeenCalled();
    const timeLimit = screen.getByRole("spinbutton", { name: /Tuesday time limit/ });
    await user.type(timeLimit, "45");
    await user.click(screen.getByRole("button", { name: "Preview next week" }));
    expect(screen.queryByRole("button", { name: "Accept the 26-mile week" })).toBeNull();
    expect(screen.getByRole("button", { name: "Repeat the 25-mile week" })).toBeEnabled();
    await user.clear(timeLimit);
    expect(screen.queryByRole("table", { name: "Next week comparison" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Preview next week" }));
    await user.click(screen.getByRole("button", { name: "Accept the 26-mile week" }));
    expect(await screen.findByRole("table", { name: "Active practice week" })).toHaveTextContent("26 mi");
    expect(nextWeekClient.save).toHaveBeenCalledTimes(1);
    home.unmount();
    mount("plan");
    const saved = within(await screen.findByRole("table", { name: "Active practice week" }));
    expect(saved.getByRole("row", { name: /Sunday, Jan 24, 2027/ })).toHaveTextContent("9 mi");
    expect(saved.getByRole("row", { name: /Tuesday, Jan 19, 2027/ })).toHaveTextContent("5 mi · 50 min");
    await user.click(screen.getByText("Previous week’s Training Check"));
    expect(screen.getByText(/5\/5 prescribed runs completed/)).toHaveTextContent("27 recorded miles, including 2 optional miles");
    expect(within(screen.getByRole("table", { name: "Previous week’s outings" })).getByRole("row", { name: /Tuesday, Jan 12/ })).toHaveTextContent("4 mi");
  });

  it("asks why an outing was skipped and whether the conflict continues before offering a repeat", async () => {
    const user = userEvent.setup();
    const { mount } = fixture("skipped");
    mount("home");
    await checkIn(user);
    const preview = screen.getByRole("button", { name: "Preview next week" });
    expect(preview).toBeDisabled();
    await user.selectOptions(screen.getByRole("combobox", { name: "Why did you skip Wednesday?" }), "travel");
    const impact = screen.getByRole("combobox", { name: "Does this affect next Wednesday?" });
    await user.selectOptions(impact, "true");
    expect(preview).toBeDisabled();
    await user.selectOptions(impact, "false");
    await user.click(preview);
    expect(screen.getByText(/Skipped this week · Wednesday/)).toHaveTextContent("without adding make-up miles");
    expect(screen.queryByRole("button", { name: "Accept the 26-mile week" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Repeat the 25-mile week" }));
    expect(await screen.findByRole("table", { name: "Active practice week" })).toHaveTextContent("25 mi");
    await user.click(screen.getByText("Previous week’s Training Check"));
    expect(screen.getByText(/4\/5 prescribed runs completed/)).toHaveTextContent("25 recorded miles, including 4 optional miles");
    expect(within(screen.getByRole("table", { name: "Previous week’s outings" }))
      .getByRole("row", { name: /Wednesday/ })).toHaveTextContent("Skipped · Travel · This week only");
  });

  it("waits for an unsaved outing edit and invalidates the preview when the runner saves it", async () => {
    const user = userEvent.setup();
    const { mount, evidence, evidenceClient, nextWeekClient } = fixture();
    mount("home");
    await checkIn(user);
    await user.selectOptions(screen.getByRole("combobox", { name: "Which weekday has room for another easy mile?" }), "tuesday");
    await user.click(screen.getByRole("checkbox", { name: /enough recovery time/ }));
    await user.click(screen.getByRole("button", { name: "Preview next week" }));
    const approve = screen.getByRole("button", { name: "Accept the 26-mile week" });
    await user.click(screen.getByRole("button", { name: "Review Wednesday" }));
    const effort = screen.getByRole("combobox", { name: "How did Wednesday feel?" });
    const recovery = screen.getByRole("combobox", { name: "How is your recovery?" });
    await user.selectOptions(effort, "unusually_hard");
    expect(approve).toBeDisabled();
    expect(screen.getByRole("button", { name: "Refresh recorded activity" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Discard check-in changes" }));
    expect(effort).toHaveValue("");
    expect(approve).toBeEnabled();
    await user.selectOptions(recovery, "still_recovering");
    expect(approve).toBeDisabled();
    await user.selectOptions(recovery, "");
    expect(approve).toBeEnabled();
    await user.selectOptions(effort, "unusually_hard");
    evidenceClient.save.mockResolvedValueOnce({ ...evidence, revision: 6,
      days: evidence.days.map(day => day.day === "wednesday" ? { ...day, status: "completed_unusually_hard", effort: "unusually_hard" } : day) });
    await user.click(screen.getByRole("button", { name: "Save check-in" }));
    expect(await screen.findByText("Recovery pending")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Accept the 26-mile week" })).toBeNull();
    expect(screen.getByRole("button", { name: "Preview next week" })).toBeDisabled();
    expect(nextWeekClient.save).not.toHaveBeenCalled();
  });

  it("keeps the selected weekday's time constraint editable after an outing becomes skipped", async () => {
    const user = userEvent.setup();
    const { mount, evidence, evidenceClient } = fixture();
    mount("home");
    await checkIn(user);
    await user.selectOptions(screen.getByRole("combobox", { name: "Which weekday has room for another easy mile?" }), "tuesday");
    await user.type(screen.getByRole("spinbutton", { name: /Tuesday time limit/ }), "30");
    await user.click(screen.getByRole("button", { name: "Review Wednesday" }));
    evidenceClient.save.mockResolvedValueOnce({ ...evidence, revision: 6, requiredCompleted: 4,
      days: evidence.days.map(day => day.day === "wednesday" ? { ...day, status: "skipped", creditedRunId: null } : day) });
    await user.click(screen.getByRole("button", { name: "Mark Wednesday as skipped" }));
    await user.selectOptions(await screen.findByRole("combobox", { name: "Why did you skip Wednesday?" }), "travel");
    await user.selectOptions(screen.getByRole("combobox", { name: "Does this affect next Wednesday?" }), "false");
    const limit = screen.getByRole("spinbutton", { name: /Tuesday time limit/ });
    expect(limit).toHaveValue(30);
    expect(screen.getByRole("button", { name: "Preview next week" })).toBeDisabled();
    await user.clear(limit);
    await user.type(limit, "40");
    await user.click(screen.getByRole("button", { name: "Preview next week" }));
    expect(screen.getByRole("button", { name: "Repeat the 25-mile week" })).toBeEnabled();
  });

  it("fills a missing personal elapsed pace without removing the runner's weekday limit", async () => {
    const user = userEvent.setup();
    const { mount, evidence, evidenceClient, nextWeekClient } = fixture();
    evidenceClient.load.mockResolvedValue({ ...evidence, elapsedMinutesPerMile: null });
    mount("home");
    await checkIn(user);
    await user.selectOptions(screen.getByRole("combobox", { name: /Which weekday has room/ }), "tuesday");
    await user.type(screen.getByRole("spinbutton", { name: /Tuesday time limit/ }), "55");
    await user.click(screen.getByRole("checkbox", { name: /enough recovery/ }));
    const preview = screen.getByRole("button", { name: "Preview next week" });
    expect(preview).toBeDisabled();
    const elapsed = screen.getByRole("spinbutton", { name: /Usual elapsed minutes/ });
    await user.type(elapsed, "44");
    await user.click(preview);
    expect(within(screen.getByRole("table", {name: "Next week comparison"}))
      .getByRole("row", { name: /Tuesday/ })).toHaveTextContent("5 mi · 55 min");
    await user.clear(elapsed);
    expect(screen.queryByRole("button", { name: "Accept the 26-mile week" })).toBeNull();
    await user.type(elapsed, "44");
    await user.click(screen.getByRole("button", { name: "Preview next week" }));
    await user.click(screen.getByRole("button", { name: "Accept the 26-mile week" }));
    expect(await screen.findByRole("table", { name: "Active training week" })).toHaveTextContent("5 mi · 55 min");
    expect(nextWeekClient.save).toHaveBeenCalledWith(expect.objectContaining({ elapsedMinutesPerMile: null }),
      expect.objectContaining({ timeLimitMinutes: 55, elapsedMinutesForFourMiles: 44 }), "increase", expect.any(String), undefined);
  });

  it("keeps the individual recovery check visible even when the overall report is comfortable", async () => {
    const user = userEvent.setup();
    const { mount } = fixture("completed_unusually_hard");
    mount("home");
    await checkIn(user);
    expect(screen.getByText("Recovery pending")).toBeVisible();
    expect(screen.getByRole("button", { name: "Preview next week" })).toBeDisabled();
  });

  it("discards a rejected preview and reloads the saved week before offering another decision", async () => {
    const user = userEvent.setup();
    const { mount, nextWeekClient } = fixture();
    nextWeekClient.save.mockRejectedValueOnce(Object.assign(new Error("Stale"), { code: "functions/aborted" }));
    mount("home");
    await checkIn(user);
    await user.click(screen.getByRole("button", { name: "Preview next week" }));
    await user.click(screen.getByRole("button", { name: "Repeat the 25-mile week" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("week changed");
    expect(screen.queryByRole("button", { name: "Repeat the 25-mile week" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Reload week decision" }));
    await screen.findByRole("table", { name: "Saved practice week" });
    expect(nextWeekClient.load).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("table", { name: "Next week comparison" })).toBeNull();
    expect(nextWeekClient.save).toHaveBeenCalledTimes(1);
  });
});
