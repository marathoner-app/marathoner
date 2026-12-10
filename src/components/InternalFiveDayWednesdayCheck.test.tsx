import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createDateOnly, createIanaTimeZone, createUtcDateTime } from "../domain/training/dates";
import { nextFiveDayAccountWeek } from "../domain/training/fiveDayAccountWeek";
import type { FiveDayWednesdayEvidenceClient, FiveDayWednesdayEvidenceSnapshot } from "../services/fiveDayWednesdayEvidenceClient";
import InternalFiveDayAccountWeek from "./InternalFiveDayAccountWeek";

const start = createDateOnly("2027-01-11");
const wednesday = createDateOnly("2027-01-13");
const opening = nextFiveDayAccountWeek(null, { kind: "start" }, wednesday);
const approved = nextFiveDayAccountWeek(opening, { kind: "acceptWednesday", reviewedWeekStart: start,
  feel: "manageable", wouldRepeat: true, wednesdayAvailable: true, wednesdayLimitMinutes: null }, wednesday);
const first = {
  date: wednesday, runId: "run1", eligible: true, miles: 4, startedAt: createUtcDateTime("2027-01-13T15:03:00Z"),
  timeZone: createIanaTimeZone("America/Los_Angeles"), durationSeconds: 2400, source: "garmin_connect", recordedEffort: "about_right",
} as const;
const optional = {
  ...first, date: start, startedAt: createUtcDateTime("2027-01-11T15:01:00Z"), runId: "optional1", miles: 2, source: "manual",
} as const;
const empty: FiveDayWednesdayEvidenceSnapshot = {
  weekStart: start, wednesdayDate: wednesday, plannedWednesdayMiles: 4, plannedSundayMiles: 9, plannedWeekMiles: 25,
  revision: 0, actualMiles: 0, optionalMiles: 0, optionalRuns: [], candidates: [], creditedRunId: null, needsReview: false,
  status: "unreported", effort: null, recovery: null,
};
function client(snapshot: FiveDayWednesdayEvidenceSnapshot = empty) {
  return { load: vi.fn<FiveDayWednesdayEvidenceClient["load"]>().mockResolvedValue(snapshot),
    save: vi.fn<FiveDayWednesdayEvidenceClient["save"]>() };
}
const openLabel = "Review Wednesday in Training Check";
const refreshLabel = "Refresh recorded activity";

describe("Training Check for the approved Wednesday", () => {
  it("opens on demand on the approved Home week only and keeps missing activity separate from a skip", async () => {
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
    expect(await screen.findByText("Unreported")).toBeVisible();
    expect(screen.getByText(/No Wednesday run has been recorded/)).toBeVisible();
    expect(screen.queryByRole("combobox", { name: "How did Wednesday feel?" })).toBeNull();
    evidenceClient.save.mockResolvedValueOnce({ ...empty, status: "skipped", revision: 1 });
    await user.click(screen.getByRole("button", { name: "Mark Wednesday as skipped" }));
    expect(await screen.findByText("Intentionally skipped")).toBeVisible();
    expect(evidenceClient.save).toHaveBeenLastCalledWith(0, { weekStart: start, kind: "skip" }, expect.any(String));
    evidenceClient.save.mockResolvedValueOnce({ ...empty, revision: 2 });
    await user.click(screen.getByRole("button", { name: "Clear Wednesday report" }));
    expect(await screen.findByText("Unreported")).toBeVisible();
    expect(evidenceClient.save).toHaveBeenLastCalledWith(1, { weekStart: start, kind: "clear" }, expect.any(String));
    expect(next.client.save).not.toHaveBeenCalled();
  });

  it("shows separate optional miles, asks which Wednesday run counts, and restores the runner's own check-in after reopening", async () => {
    const user = userEvent.setup();
    const pending = { ...empty, candidates: [first, { ...first, runId: "run2", miles: 1 }, { ...first, runId: "run3", eligible: false }],
      actualMiles: 11, optionalMiles: 2, optionalRuns: [optional] };
    const evidenceClient = client(empty);
    const props = { ownerId: "owner", evidenceClient, client: { load: vi.fn(async () => approved), save: vi.fn() } };
    const mounted = render(<InternalFiveDayAccountWeek {...props} surface="home" />);
    await user.click(await screen.findByRole("button", { name: openLabel }));
    await screen.findByText("Unreported");
    evidenceClient.load.mockResolvedValueOnce(pending);
    await user.click(screen.getByRole("button", { name: refreshLabel }));
    const region = within(screen.getByRole("region", { name: "Wednesday Training Check" }));
    expect(await region.findByText(/More than one Wednesday run could fit/)).toBeVisible();
    expect(region.getByText(/11 recorded miles, including 2 optional miles/)).toHaveTextContent("0 of 1 required runs credited");
    expect(region.getByText(/Linked to another planned workout/)).toBeVisible();
    await user.click(region.getByText("Optional runs this week"));
    expect(region.getByText("Monday, Jan 11, 2027").parentElement).toHaveTextContent("2 mi · Manual entry");
    const confirmed = { ...pending, creditedRunId: first.runId, status: "completed" as const, revision: 1 };
    evidenceClient.save.mockResolvedValueOnce(confirmed);
    const choices = region.getAllByRole("button", { name: "Use this run for Wednesday" });
    expect(choices).toHaveLength(2);
    expect(choices[0].parentElement).toHaveTextContent("4 mi · Garmin Connect · 7:03 AM · 40 min · Logged effort About as expected");
    await user.click(choices[0]);
    expect(evidenceClient.save).toHaveBeenCalledWith(0, { weekStart: start, kind: "confirm", runId: first.runId }, expect.any(String));
    expect(await region.findByText("Completed")).toBeVisible();
    expect(region.getByRole("combobox", { name: "How did Wednesday feel?" })).toHaveValue("");
    const reported = { ...confirmed, status: "completed_unusually_hard" as const, effort: "unusually_hard" as const, revision: 2 };
    evidenceClient.save.mockResolvedValueOnce(reported);
    await user.selectOptions(region.getByRole("combobox", { name: "How did Wednesday feel?" }), "unusually_hard");
    await user.click(region.getByRole("button", { name: "Save check-in" }));
    expect(await region.findByText("Completed and felt unusually hard")).toBeVisible();
    expect(evidenceClient.save).toHaveBeenLastCalledWith(1, { weekStart: start, kind: "feedback", runId: first.runId,
      effort: "unusually_hard", recovery: null }, expect.any(String));
    const recovered = { ...reported, recovery: "recovered" as const, revision: 3 };
    evidenceClient.save.mockResolvedValueOnce(recovered);
    await user.selectOptions(region.getByRole("combobox", { name: "How is your recovery?" }), "recovered");
    await user.click(region.getByRole("button", { name: "Save check-in" }));
    expect(evidenceClient.save).toHaveBeenLastCalledWith(2, { weekStart: start, kind: "feedback", runId: first.runId,
      effort: "unusually_hard", recovery: "recovered" }, expect.any(String));
    mounted.unmount();
    evidenceClient.load.mockResolvedValueOnce(recovered);
    render(<InternalFiveDayAccountWeek {...props} surface="home" />);
    await user.click(await screen.findByRole("button", { name: openLabel }));
    expect(await screen.findByRole("combobox", { name: "How is your recovery?" })).toHaveValue("recovered");
    expect(screen.getByRole("combobox", { name: "How did Wednesday feel?" })).toHaveValue("unusually_hard");
    expect(screen.getByText(/1 of 1 required runs credited/)).toBeVisible();
    expect(props.client.save).not.toHaveBeenCalled();
  });

  it("requires a fresh read after a stale decision and drops the previous account's late response", async () => {
    const user = userEvent.setup();
    const evidenceClient = client({ ...empty, candidates: [first], actualMiles: 4 });
    const props = { ownerId: "owner", evidenceClient, client: { load: vi.fn(async () => approved), save: vi.fn() } };
    const mounted = render(<InternalFiveDayAccountWeek {...props} surface="home" />);
    await user.click(await screen.findByRole("button", { name: openLabel }));
    evidenceClient.save.mockRejectedValueOnce(Object.assign(new Error("stale"), { code: "functions/aborted" }));
    await user.click(await screen.findByRole("button", { name: "Use this run for Wednesday" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("changed");
    expect(screen.queryByRole("button", { name: "Use this run for Wednesday" })).toBeNull();
    evidenceClient.load.mockResolvedValueOnce({ ...empty, needsReview: true, revision: 1 });
    await user.click(screen.getByRole("button", { name: refreshLabel }));
    expect(await screen.findByText(/previously confirmed run changed/)).toBeVisible();
    let resolve!: (snapshot: FiveDayWednesdayEvidenceSnapshot) => void;
    evidenceClient.load.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    await user.click(screen.getByRole("button", { name: refreshLabel }));
    mounted.rerender(<InternalFiveDayAccountWeek ownerId="other-owner" client={{ load: vi.fn(async () => null), save: vi.fn() }}
      evidenceClient={client()} surface="home" />);
    await act(async () => resolve({ ...empty, candidates: [first] }));
    expect(await screen.findByRole("button", { name: "Save the 24-mile practice week" })).toBeVisible();
    expect(screen.queryByRole("region", { name: "Wednesday Training Check" })).toBeNull();
  });
});
