import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { createDateOnly } from "../domain/training/dates";
import MarathonResultCheck from "./MarathonResultCheck";

const calls = vi.hoisted(() => ({
  loadFourDayTraining: vi.fn(), saveFourDayTraining: vi.fn(),
  loadFiveDayRace: vi.fn(), saveFiveDayRace: vi.fn(),
}));
vi.mock("../services/fourDayTrainingClient", () => calls);
vi.mock("../services/fiveDayMarathonClient", () => calls);

const raceDate = createDateOnly("2026-05-24");
const props = { raceDate, ownerId: "runner", disabled: false };
const four = { plan: { race: { raceDate } }, facts: { digest: "reviewed" } };
beforeEach(() => vi.resetAllMocks());

it.each([4, 5] as const)("requires an explicit self-report before closing %i days", async days => {
  calls.loadFourDayTraining.mockResolvedValue(four);
  calls.loadFiveDayRace.mockResolvedValue({
    plan: { revision: 3, accepted: { comparison: { raceDate } } }, facts: four.facts,
  });
  calls.saveFourDayTraining.mockResolvedValue({ raceOutcome: "partial" });
  calls.saveFiveDayRace.mockResolvedValue({ raceOutcome: "partial" });
  const user = userEvent.setup();
  render(<MarathonResultCheck {...props} days={days} />);
  const save = screen.getByRole("button", { name: "Save race result" });
  expect(save).toBeDisabled();
  await user.click(screen.getByRole("radio", { name: "Started but did not finish" }));
  await user.click(save);
  expect(await screen.findByRole("status")).toHaveTextContent("Training block closed");
  expect(screen.getByRole("status")).toHaveTextContent("Started but did not finish");
  const decision = { kind: "raceResult", raceDate, outcome: "partial" };
  if (days === 4) expect(calls.saveFourDayTraining).toHaveBeenCalledWith(props.ownerId, four, decision);
  else expect(calls.saveFiveDayRace).toHaveBeenCalledWith(props.ownerId, 3,
    { ...decision, digest: "reviewed" }, expect.any(String));
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("rechecks a lost acknowledgement without saving the same result twice", async () => {
  calls.loadFourDayTraining.mockResolvedValueOnce(four)
    .mockResolvedValue({ ...four, plan: { ...four.plan, raceOutcome: "missed" } });
  calls.saveFourDayTraining.mockRejectedValue(new Error("Lost reply"));
  const user = userEvent.setup();
  render(<MarathonResultCheck {...props} days={4} />);
  await user.click(screen.getByRole("radio", { name: "Did not start" }));
  await user.click(screen.getByRole("button", { name: "Save race result" }));
  await user.click(await screen.findByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Did not start");
  expect(calls.saveFourDayTraining).toHaveBeenCalledTimes(1);
});
