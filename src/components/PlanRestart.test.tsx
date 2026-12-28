import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createUserId, createUtcDateTime, createIanaTimeZone, createTrainingPlanId, createDateOnly } from "../domain/training";
import { TrainingDataContext, type TrainingDataContextValue } from "../training/TrainingDataContext";
import PlanRestart from "./PlanRestart";

const send = vi.hoisted(() => vi.fn());
vi.mock("../services/firebaseWeekTransport", () => ({
  firebaseWeekTransport: () => ({ call: send, currentOwner: () => "runner" }),
  firebaseTrainingWeekTransport: () => ({}),
  testFlightWeekTransport: () => ({}),
}));
const userId = createUserId("runner");
const planId = createTrainingPlanId("old");
const stamp = createUtcDateTime("2026-10-01T10:00:00.000Z");
const original = {
  profile: { id: userId, experienceLevel: "consistent", preferredDistanceUnit: "mile",
    timeZone: createIanaTimeZone("UTC"), updatedAt: stamp, createdAt: stamp },
  plans: [{ userId, id: planId, name: "Original calendar", status: "active", startDate: createDateOnly("2026-10-01") }],
  activePlanState: { userId, activePlanId: planId, activePlanRevision: 3, approvedAt: stamp, updatedAt: stamp },
  workouts: [], runs: [], canWrite: true, reload: vi.fn(),
} as unknown as TrainingDataContextValue;
const ui = (data = original) => <TrainingDataContext.Provider value={data}><PlanRestart /></TrainingDataContext.Provider>;
const button = (name: string) => screen.getByRole("button", { name });
async function preview() {
  const user = userEvent.setup();
  await user.click(button("Start over"));
  expect(screen.queryByText("Save progress")).toBeNull();
  await user.click(screen.getByLabelText("I am not currently running"));
  for (const name of ["Mon", "Wed", "Sat"]) await user.click(screen.getByRole("checkbox", { name }));
  await user.selectOptions(screen.getByLabelText(/Preferred long-run day/), "saturday");
  await user.click(button("Continue to Training Check"));
  await user.selectOptions(await screen.findByRole("combobox", { name: /comfortably walk/ }), "yes");
  await user.selectOptions(screen.getByRole("combobox", { name: /unusual pain/ }), "clear");
  await user.click(button("Preview my first week"));
  await user.click(button("Accept this week"));
  expect(await screen.findByText("Original calendar")).toBeInTheDocument();
  expect(send).not.toHaveBeenCalled();
  return user;
}

describe("Start over in Plan", () => {
  beforeEach(() => {
    send.mockReset();
    HTMLDialogElement.prototype.showModal = function() { this.open = true; };
    HTMLDialogElement.prototype.close = function() { this.open = false; };
  });

  it("can walk away from the dated preview without writing the draft or the calendar", async () => {
    render(ui());
    const user = await preview();
    await user.click(button("Keep current plan"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it("explains a schedule that does not fit and lets the runner revise it without saving", async () => {
    render(ui());
    const user = userEvent.setup();
    await user.click(button("Start over"));
    await user.click(screen.getByLabelText("I am not currently running"));
    for (const name of ["Mon", "Tue", "Wed"]) await user.click(screen.getByRole("checkbox", { name }));
    await user.selectOptions(screen.getByLabelText(/Preferred long-run day/), "wednesday");
    await user.click(button("Continue to Training Check"));
    expect(screen.getByRole("status")).toHaveTextContent("rest day between outings");
    await user.click(button("Change answers"));
    expect(screen.getByRole("checkbox", { name: "Tue" })).toBeChecked();
    expect(send).not.toHaveBeenCalled();
  });

  it("invalidates the preview if another device changes the calendar", async () => {
    const view = render(ui());
    await preview();
    view.rerender(ui({ ...original, activePlanState: { ...original.activePlanState!, activePlanRevision: 4 } }));
    expect(screen.getByRole("alert")).toHaveTextContent("changed");
    expect(screen.queryByText("Replace plan and save setup")).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it("retries the identical approval and waits for the new calendar even when dates overlap", async () => {
    const view = render(ui());
    const user = await preview();
    send.mockRejectedValueOnce(new Error("Offline")).mockResolvedValueOnce({ plan: {} });
    await user.click(button("Replace plan and save setup"));
    await user.click(await screen.findByRole("button", { name: "Retry approval" }));
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]).toEqual(send.mock.calls[0]);
    expect(send.mock.calls[0][0]).toMatchObject({ expectedOwnerId: userId, expectedRevision: 0, action: "save",
      restart: { revision: 3, profileUpdatedAt: stamp, planId, draft: { experienceLevel: "not_running", raceTimingMode: "" } } });
    const now = createUtcDateTime("2026-12-07T10:00:00.000Z");
    const next = { ...original, profile: { ...original.profile!, updatedAt: now },
      activePlanState: { ...original.activePlanState!, activePlanRevision: 4, approvedAt: now },
      plans: [{ ...original.plans[0], createdAt: now }] };
    view.rerender(ui(next));
    expect(screen.getByRole("status")).toHaveTextContent("Updating your calendar");
    view.rerender(ui({ ...next, workouts: [{ planId, createdAt: now } as TrainingDataContextValue["workouts"][number]] }));
    await waitFor(() => expect(screen.getByText("Your new week is ready")).toBeVisible());
  });
});
