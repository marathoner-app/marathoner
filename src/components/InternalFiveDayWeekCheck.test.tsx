import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createDateOnly, createIanaTimeZone, createUtcDateTime } from "../domain/training/dates";
import { nextFiveDayAccountWeek } from "../domain/training/fiveDayAccountWeek";
import { summarizeFiveDayWeekEvidence, type FiveDayOutingEvidence } from "../domain/training/fiveDayWeekEvidence";
import type { FiveDayWeekEvidenceClient, FiveDayWeekEvidenceSnapshot } from "../services/fiveDayWeekEvidenceClient";
import InternalFiveDayAccountWeek from "./InternalFiveDayAccountWeek";

const start = createDateOnly("2027-01-11");
const wednesday = createDateOnly("2027-01-13");
const today = createDateOnly("2027-01-20");
const opening = nextFiveDayAccountWeek(null, { kind: "start" }, today);
const approved = nextFiveDayAccountWeek(opening, { kind: "acceptWednesday", reviewedWeekStart: start,
  feel: "manageable", wouldRepeat: true, wednesdayAvailable: true, wednesdayLimitMinutes: null }, today);
const first = {
  date: wednesday, runId: "run1", eligible: true, miles: 4, startedAt: createUtcDateTime("2027-01-13T15:03:00Z"),
  timeZone: createIanaTimeZone("America/Los_Angeles"), durationSeconds: 2400, source: "garmin_connect", recordedEffort: "about_right",
} as const;
const optional = {
  ...first, date: start, startedAt: createUtcDateTime("2027-01-11T15:01:00Z"), runId: "optional1", miles: 2, source: "manual",
} as const;
const empty: FiveDayWeekEvidenceSnapshot = { ...summarizeFiveDayWeekEvidence(approved, [], {}), revision: 0 };

function withWednesday(patch: Partial<FiveDayOutingEvidence>, week: Partial<FiveDayWeekEvidenceSnapshot> = {}) {
  return { ...empty, ...week, days: empty.days.map(outing => outing.date === wednesday ? { ...outing, ...patch } : outing) };
}

function client(snapshot: FiveDayWeekEvidenceSnapshot = empty) {
  return { load: vi.fn<FiveDayWeekEvidenceClient["load"]>().mockResolvedValue(snapshot),
    save: vi.fn<FiveDayWeekEvidenceClient["save"]>() };
}
const openLabel = "Review week in Training Check";
const refreshLabel = "Refresh recorded activity";

describe("Training Check for the approved week", () => {
  it("opens on demand from Home, shows five dated outings and keeps a skip distinct from missing information", async () => {
    const user = userEvent.setup();
    const evidenceClient = client();
    const props = { ownerId: "owner", evidenceClient, client: { load: vi.fn(async () => opening), save: vi.fn() } };
    const mounted = render(<InternalFiveDayAccountWeek {...props} surface="home" />);
    await screen.findByRole("table", { name: "Saved practice week" });
    expect(screen.queryByRole("button", { name: openLabel })).toBeNull();
    const next = { ...props, client: { ...props.client, load: vi.fn(async () => approved) } };
    mounted.rerender(<InternalFiveDayAccountWeek {...next} surface="plan" />);
    await screen.findByText(/The extra mile on Wednesday is saved/);
    expect(screen.queryByRole("button", { name: openLabel })).toBeNull();
    mounted.rerender(<InternalFiveDayAccountWeek {...next} surface="home" />);
    expect(evidenceClient.load).not.toHaveBeenCalled();
    await user.click(await screen.findByRole("button", { name: openLabel }));
    const table = within(await screen.findByRole("table", { name: "Required outings" }));
    expect(table.getAllByRole("row")).toHaveLength(6);
    const row = table.getByRole("row", { name: /Wednesday/ });
    expect(row).toHaveTextContent("Jan 13");
    expect(row).toHaveTextContent("Unreported");
    expect(table.getByRole("row", { name: /Sunday/ })).toHaveTextContent("9 mi");
    await user.click(table.getByRole("button", { name: "Review Wednesday" }));
    expect(screen.getByText(/No Wednesday run has been recorded/)).toBeVisible();
    evidenceClient.save.mockResolvedValueOnce(withWednesday({ status: "skipped" }, { revision: 1 }));
    await user.click(screen.getByRole("button", { name: "Mark Wednesday as skipped" }));
    expect(await within(row).findByText("Intentionally skipped")).toBeVisible();
    expect(evidenceClient.save).toHaveBeenLastCalledWith(0, { weekStart: start, date: wednesday, kind: "skip" }, expect.any(String));
    evidenceClient.save.mockResolvedValueOnce({ ...empty, revision: 2 });
    await user.click(screen.getByRole("button", { name: "Clear Wednesday report" }));
    expect(await within(row).findByText("Unreported")).toBeVisible();
    await user.click(table.getByRole("button", { name: "Review Thursday" }));
    expect(screen.getByRole("region", { name: "Thursday outing" })).toBeVisible();
    expect(screen.queryByRole("region", { name: "Wednesday outing" })).toBeNull();
    expect(next.client.save).not.toHaveBeenCalled();
  });

  it("shows dated actual miles and a runner-confirmed outing with independent effort and recovery", async () => {
    const user = userEvent.setup();
    const candidates = [first, { ...first, runId: "other", miles: 1 }, { ...first, runId: "linked", eligible: false }];
    const week = { actualMiles: 11, optionalMiles: 2, optionalRuns: [optional] };
    const evidenceClient = client();
    const props = { ownerId: "owner", evidenceClient, client: { load: vi.fn(async () => approved), save: vi.fn() } };
    const mounted = render(<InternalFiveDayAccountWeek {...props} surface="home" />);
    await user.click(await screen.findByRole("button", { name: openLabel }));
    await user.click(await screen.findByRole("button", { name: "Review Wednesday" }));
    evidenceClient.load.mockResolvedValueOnce(withWednesday({ candidates, recordedMiles: 9 }, week));
    await user.click(screen.getByRole("button", { name: refreshLabel }));
    const region = within(screen.getByRole("region", { name: "Weekly Training Check" }));
    expect(await region.findByText(/More than one Wednesday run could fit/)).toBeVisible();
    expect(region.getByText(/11 recorded miles, including 2 optional miles/)).toBeVisible();
    expect(region.getByText("0/5 prescribed runs completed")).toBeVisible();
    expect(region.getByText("Linked to another planned workout")).toBeVisible();
    await user.click(region.getByText("Optional runs this week"));
    expect(region.getByText("Jan 11").parentElement).toHaveTextContent("2 mi · Manual entry");
    const confirmed = { candidates, recordedMiles: 9, creditedRunId: first.runId, status: "completed" as const };
    const completedWeek = { ...week, requiredCompleted: 1 };
    evidenceClient.save.mockResolvedValueOnce(withWednesday(confirmed, { ...completedWeek, revision: 1 }));
    const choices = region.getAllByRole("button", { name: "Use this run for Wednesday" });
    expect(choices).toHaveLength(2);
    expect(choices[0].parentElement).toHaveTextContent("4 mi · Garmin Connect · 7:03 AM · 40 min · Logged effort About as expected");
    await user.click(choices[0]);
    expect(evidenceClient.save).toHaveBeenCalledWith(0, { weekStart: start, date: wednesday, kind: "confirm", runId: first.runId }, expect.any(String));
    expect(await region.findByText("1/5 prescribed runs completed")).toBeVisible();
    expect(region.getByText("Effort and recovery pending")).toBeVisible();
    const hard = { ...confirmed, effort: "unusually_hard" as const, status: "completed_unusually_hard" as const };
    evidenceClient.save.mockResolvedValueOnce(withWednesday(hard, { ...completedWeek, revision: 2 }));
    await user.selectOptions(region.getByRole("combobox", { name: "How did Wednesday feel?" }), "unusually_hard");
    await user.click(region.getByRole("button", { name: "Save check-in" }));
    expect(await region.findByText("Completed and felt unusually hard")).toBeVisible();
    expect(region.getByText("Recovery pending")).toBeVisible();
    expect(evidenceClient.save).toHaveBeenLastCalledWith(1, { weekStart: start, date: wednesday, kind: "feedback",
      runId: first.runId, effort: "unusually_hard", recovery: null }, expect.any(String));
    const recovered = withWednesday({ ...hard, recovery: "recovered" }, { ...completedWeek, revision: 3 });
    evidenceClient.save.mockResolvedValueOnce(recovered);
    await user.selectOptions(region.getByRole("combobox", { name: "How is your recovery?" }), "recovered");
    await user.click(region.getByRole("button", { name: "Save check-in" }));
    expect(evidenceClient.save).toHaveBeenLastCalledWith(2, { weekStart: start, date: wednesday, kind: "feedback",
      runId: first.runId, effort: "unusually_hard", recovery: "recovered" }, expect.any(String));
    mounted.unmount();
    evidenceClient.load.mockResolvedValueOnce(recovered);
    render(<InternalFiveDayAccountWeek {...props} surface="home" />);
    await user.click(await screen.findByRole("button", { name: openLabel }));
    await user.click(await screen.findByRole("button", { name: "Review Wednesday" }));
    expect(screen.getByRole("combobox", { name: "How is your recovery?" })).toHaveValue("recovered");
    expect(screen.getByRole("combobox", { name: "How did Wednesday feel?" })).toHaveValue("unusually_hard");
    expect(props.client.save).not.toHaveBeenCalled();
  });

  it("requires a fresh read after a stale choice and drops the previous account's late response", async () => {
    const user = userEvent.setup();
    const evidenceClient = client(withWednesday({ candidates: [first], recordedMiles: 4 }, { actualMiles: 4 }));
    const props = { ownerId: "owner", evidenceClient, client: { load: vi.fn(async () => approved), save: vi.fn() } };
    const mounted = render(<InternalFiveDayAccountWeek {...props} surface="home" />);
    await user.click(await screen.findByRole("button", { name: openLabel }));
    await user.click(await screen.findByRole("button", { name: "Review Wednesday" }));
    evidenceClient.save.mockRejectedValueOnce(Object.assign(new Error("stale"), { code: "functions/aborted" }));
    await user.click(screen.getByRole("button", { name: "Use this run for Wednesday" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("changed");
    evidenceClient.load.mockResolvedValueOnce(withWednesday({ needsReview: true }, { revision: 1 }));
    await user.click(screen.getByRole("button", { name: refreshLabel }));
    expect(await screen.findByText(/previously confirmed run changed/)).toBeVisible();
    const movedRun = "Clear the report for 2027-01-12 before assigning this activity to another date.";
    evidenceClient.load.mockResolvedValueOnce(withWednesday({ candidates: [first], recordedMiles: 4 }, { revision: 1 }));
    await user.click(screen.getByRole("button", { name: refreshLabel }));
    evidenceClient.save.mockRejectedValueOnce(Object.assign(new Error(movedRun), { code: "functions/invalid-argument" }));
    await user.click(await screen.findByRole("button", { name: "Use this run for Wednesday" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(movedRun);
    await user.click(screen.getByRole("button", { name: "Review Tuesday" }));
    expect(screen.getByRole("region", { name: "Tuesday outing" })).toBeVisible();
    let resolve!: (snapshot: FiveDayWeekEvidenceSnapshot) => void;
    evidenceClient.load.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    await user.click(screen.getByRole("button", { name: refreshLabel }));
    mounted.rerender(<InternalFiveDayAccountWeek ownerId="other-owner" client={{ load: vi.fn(async () => null), save: vi.fn() }}
      evidenceClient={client()} surface="home" />);
    await act(async () => resolve(withWednesday({ candidates: [first] })));
    expect(await screen.findByRole("button", { name: "Save the 24-mile practice week" })).toBeVisible();
    expect(screen.queryByRole("region", { name: "Weekly Training Check" })).toBeNull();
  });
});
