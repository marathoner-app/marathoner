import { expect, it, vi } from "vitest";
import { createFiveDayNextWeekClient } from "./fiveDayNextWeekClient";

it("discards a next-week record if the signed-in account changes while loading", async () => {
  let owner = "runner";
  const call = vi.fn(async () => {
    owner = "another-runner";
    return { plan: null };
  });
  const client = createFiveDayNextWeekClient(owner, { currentOwner: () => owner, call });
  await expect(client.load()).rejects.toThrow(/account changed/);
  await expect(client.load()).rejects.toThrow(/account changed/);
  expect(call).toHaveBeenCalledTimes(1);
});

it("distinguishes no accepted decision from an unreadable saved calendar", async () => {
  const call = vi.fn().mockResolvedValueOnce({ plan: null }).mockResolvedValueOnce({})
    .mockResolvedValueOnce({ plan: { revision: 1, week: { startDate: "2027-01-11" } } });
  const client = createFiveDayNextWeekClient("runner", { currentOwner: () => "runner", call });
  expect(await client.load()).toBeNull();
  await expect(client.load()).rejects.toThrow(/response could not be read/);
  await expect(client.load()).rejects.toThrow(/saved next week could not be read/);
});
