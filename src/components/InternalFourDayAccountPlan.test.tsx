import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  nextFourDayPlan,
  type FourDayMutation,
  type SavedFourDayPlan,
} from "../domain/training/fourDayAccountPlan";
import type { FourDayAccountPlanClient } from "../services/fourDayAccountPlanClient";
import InternalFourDayPlanRehearsal from "./InternalFourDayPlanRehearsal";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const runner = { ownerId: "runner-one" };
const runnerTwo = { ownerId: "runner-two" };

function memoryClient() {
  let record: SavedFourDayPlan | null = null;
  const load = vi.fn(async () => record);
  const save = vi.fn(async (revision: number, mutation: FourDayMutation, requestId: string) => {
    if (!requestId) throw new Error("Missing request ID");
    if ((record?.revision ?? 0) !== revision) throw new Error("Stale revision");
    record = nextFourDayPlan(record, mutation, new Date().toISOString().slice(0, 10));
    return record;
  });
  return { load, save } satisfies FourDayAccountPlanClient;
}

async function reviewWeeklyOption(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole("button", { name: "Load the 32-mile example" }));
  await user.click(screen.getByRole("button", { name: "Compare four-day plans" }));
  await user.click(
    screen.getByRole("button", { name: /Review 30 miles with a 12-mile Sunday · similar/ }),
  );
  return screen.getByRole("button", { name: "Save this four-day plan" });
}

const acceptedRegion = () => screen.findByRole("region", { name: "Accepted four-day plan" });

async function previewShorterWeek(user: ReturnType<typeof userEvent.setup>) {
  const approved = within(await acceptedRegion());
  await user.selectOptions(approved.getByLabelText("Week to check"), "6");
  const check = within(approved.getByRole("region", { name: "One-week Training Check" }));
  for (const [day, minutes] of [
    ["Tuesday", 60],
    ["Thursday", 60],
    ["Saturday", 60],
    ["Sunday", 140],
  ]) {
    fireEvent.change(check.getByLabelText(`${day} time limit (minutes)`), {
      target: { value: String(minutes) },
    });
  }
  await user.click(check.getByRole("checkbox"));
  await user.click(check.getByRole("button", { name: /Preview this week/ }));
  return check;
}

describe("account four-day rehearsal", () => {
  it("restores an approved priority, saves only an accepted change and restores the updated week on a fresh mount", async () => {
    const user = userEvent.setup();
    const client = memoryClient();
    const account = { ...runner, client };
    let mounted = render(<InternalFourDayPlanRehearsal account={account} />);
    const accept = await reviewWeeklyOption(user);
    expect(client.save).not.toHaveBeenCalled();
    await user.click(accept);
    expect(await acceptedRegion()).toHaveTextContent("Preserve the planned weekly miles");
    expect(client.save).toHaveBeenCalledWith(
      0,
      expect.objectContaining({ kind: "accept", priority: "weeklyMiles" }),
      expect.any(String),
    );
    mounted.unmount();
    mounted = render(<InternalFourDayPlanRehearsal account={account} />);
    const check = await previewShorterWeek(user);
    await user.click(check.getByRole("button", { name: "Keep current week" }));
    expect(client.save).toHaveBeenCalledTimes(1);
    await user.click(check.getByRole("button", { name: /Preview this week/ }));
    await user.click(check.getByRole("button", { name: "Save this week’s change" }));
    expect(await screen.findByText("Saved the change to week 6.")).toBeVisible();
    expect(client.save).toHaveBeenLastCalledWith(
      1,
      expect.objectContaining({
        kind: "apply",
        weekNumber: 6,
        proposedMiles: [6, 6, 6, 14],
        feelsRecovered: true,
      }),
      expect.any(String),
    );
    mounted.unmount();
    render(<InternalFourDayPlanRehearsal account={account} />);
    const approved = within(await acceptedRegion());
    expect(approved.getByText(/Preserve the planned weekly miles/)).toBeVisible();
    expect(approved.getByRole("option", { name: /Week 6 ·/ })).toHaveTextContent(
      "32 training miles",
    );
    expect(approved.getByRole("option", { name: /Week 7 ·/ })).toHaveTextContent(
      "34 training miles",
    );
    expect(client.save).toHaveBeenCalledTimes(2);
  });

  it("recovers the committed version by reading after a lost acknowledgement", async () => {
    const user = userEvent.setup();
    const client = memoryClient();
    const save = client.save.getMockImplementation()!;
    client.save.mockImplementationOnce(async (...args) => {
      await save(...args);
      throw new Error("Network unavailable");
    });
    render(<InternalFourDayPlanRehearsal account={{ ...runner, client }} />);
    await user.click(await reviewWeeklyOption(user));
    expect(await screen.findByRole("alert")).toHaveTextContent("save could not be confirmed");
    expect(screen.queryByRole("region", { name: "Accepted four-day plan" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Reload saved plan" }));
    expect(await acceptedRegion()).toHaveTextContent("Preserve the planned weekly miles");
    expect(client.save).toHaveBeenCalledTimes(1);
  });

  it("clears the previous account immediately and ignores its pending acknowledgement", async () => {
    const user = userEvent.setup();
    const client = memoryClient();
    const saving = deferred<SavedFourDayPlan>();
    client.save.mockImplementationOnce(() => saving.promise);
    const mounted = render(<InternalFourDayPlanRehearsal account={{ ...runner, client }} />);
    const accept = await reviewWeeklyOption(user);
    await user.click(accept);
    expect(accept).toBeDisabled();
    expect(screen.queryByRole("region", { name: "Accepted four-day plan" })).toBeNull();
    const accountB = memoryClient();
    mounted.rerender(<InternalFourDayPlanRehearsal account={{ ...runnerTwo, client: accountB }} />);
    await screen.findByRole("button", { name: "Compare four-day plans" });
    const change = client.save.mock.calls[0][1];
    await act(async () => {
      saving.resolve(nextFourDayPlan(null, change, new Date().toISOString().slice(0, 10)));
      await saving.promise;
    });
    expect(screen.queryByRole("region", { name: "Accepted four-day plan" })).toBeNull();
    expect(accountB.save).not.toHaveBeenCalled();
  });

  it("offers an explicit session-only fallback and retries the account read when access returns", async () => {
    const user = userEvent.setup();
    const client = memoryClient();
    client.load.mockRejectedValueOnce(
      Object.assign(new Error("disabled"), { code: "functions/permission-denied" }),
    );
    render(<InternalFourDayPlanRehearsal account={{ ...runner, client }} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Account saving is unavailable");
    await user.click(screen.getByRole("button", { name: "Open session-only preview" }));
    await user.click(screen.getByRole("button", { name: "Load the 32-mile example" }));
    await user.click(screen.getByRole("button", { name: "Compare four-day plans" }));
    await user.click(
      screen.getByRole("button", { name: /Review 35 miles with a 14-mile Sunday · similar/ }),
    );
    await user.click(screen.getByRole("button", { name: "Accept plan for this rehearsal" }));
    expect(await acceptedRegion()).toHaveTextContent("Preserve the scheduled Sunday long run");
    expect(client.save).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Return to my saved four-day plan" }));
    await screen.findByRole("button", { name: "Compare four-day plans" });
    expect(screen.queryByRole("region", { name: "Accepted four-day plan" })).toBeNull();
    expect(client.load).toHaveBeenCalledTimes(2);
  });
});
