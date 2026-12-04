import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createDateOnly } from "../domain/training/dates";
import { nextFiveDayAccountWeek, type FiveDayAccountMutation, type SavedFiveDayAccountWeek } from "../domain/training/fiveDayAccountWeek";
import InternalFiveDayAccountWeek from "./InternalFiveDayAccountWeek";

const today = createDateOnly("2027-01-14");
function memoryClient(initial: SavedFiveDayAccountWeek | null = null) {
  let record = initial;
  return {
    load: vi.fn(async () => record),
    save: vi.fn(async (revision: number, mutation: FiveDayAccountMutation, requestId: string) => {
      if ((record?.revision ?? 0) !== revision || !requestId) throw new Error("Invalid save");
      record = nextFiveDayAccountWeek(record, mutation, today);
      return record;
    }),
  };
}

const initial = nextFiveDayAccountWeek(null, { kind: "start" }, today);
const monday = createDateOnly("2027-01-11");
const approve: FiveDayAccountMutation = { kind: "acceptWednesday", reviewedWeekStart: monday,
  feel: "manageable", wouldRepeat: true, wednesdayAvailable: true, wednesdayLimitMinutes: null };
async function chooseComparison(user: ReturnType<typeof userEvent.setup>) {
  await user.selectOptions(await screen.findByRole("combobox", { name: "How did five running days feel?" }), "manageable");
  await user.selectOptions(screen.getByRole("combobox", { name: "Would you repeat this schedule?" }), "true");
  await user.click(screen.getByRole("button", { name: "Preview Wednesday’s extra mile" }));
}

describe("the saved five-day week on Home and Plan", () => {
  it("restores the held week after canceling and restores only the accepted 25 miles on both screens", async () => {
    const user = userEvent.setup();
    const client = memoryClient();
    const props = { ownerId: "runner-a", client };
    let mounted = render(<InternalFiveDayAccountWeek {...props} surface="home" />);
    await user.click(await screen.findByRole("button", { name: "Save the 24-mile practice week" }));
    await chooseComparison(user);
    expect(within(screen.getByRole("table", { name: "Proposed week" }))
      .getByRole("row", { name: /Wednesday, Jan 13, 2027/ })).toHaveTextContent(/3 mi4 mi/);
    await user.click(screen.getByRole("button", { name: "Cancel preview" }));
    expect(client.save).toHaveBeenCalledTimes(1);
    mounted.unmount();
    mounted = render(<InternalFiveDayAccountWeek {...props} surface="home" />);
    expect(await screen.findByRole("table", { name: "Saved practice week" })).toHaveTextContent("24 mi");
    await chooseComparison(user);
    await user.click(screen.getByRole("button", { name: "Accept the 25-mile week" }));
    expect(client.save).toHaveBeenLastCalledWith(1, approve, expect.any(String));
    expect(screen.queryByRole("button", { name: "Accept the 25-mile week" })).toBeNull();
    for (const surface of ["plan", "home"] as const) {
      mounted.unmount();
      mounted = render(<InternalFiveDayAccountWeek {...props} surface={surface} />);
      const current = within(await screen.findByRole("table", { name: "Saved practice week" }));
      expect(current.getByRole("row", { name: /Wednesday, Jan 13, 2027/ })).toHaveTextContent("4 mi");
      expect(current.getByRole("row", { name: /Sunday, Jan 17, 2027/ })).toHaveTextContent("9 mi");
      expect(current.getByRole("row", { name: /Weekly total/ })).toHaveTextContent("25 mi");
      expect(screen.getByText(/Weekly goal 30 mi/)).toHaveTextContent("No race selected");
      await user.click(screen.getByText("Opening week’s practice activity"));
      expect(screen.getByText(/5\/5 required runs/)).toHaveTextContent("26 actual miles, including 2 optional miles");
      expect(screen.getByText("Monday, Jan 4, 2027").parentElement).toHaveTextContent("2 mi · Optional · completed");
    }
    expect(client.save).toHaveBeenCalledTimes(2);
  });

  it("drops a preview when feedback or the Wednesday time limit changes", async () => {
    const user = userEvent.setup();
    const client = memoryClient(initial);
    render(<InternalFiveDayAccountWeek ownerId="runner-a" client={client} surface="home" />);
    await chooseComparison(user);
    await user.type(screen.getByRole("spinbutton"), "35");
    expect(screen.queryByRole("table", { name: "Proposed week" })).toBeNull();
    expect(screen.getByRole("button", { name: "Preview Wednesday’s extra mile" })).toBeDisabled();
    expect(screen.getByText(/Wednesday needs about 40 minutes/)).toHaveTextContent("35 minutes");
    await user.clear(screen.getByRole("spinbutton"));
    await user.selectOptions(screen.getByRole("combobox", { name: "How did five running days feel?" }), "hard");
    expect(screen.getByRole("button", { name: "Preview Wednesday’s extra mile" })).toBeDisabled();
    expect(client.save).not.toHaveBeenCalled();
  });

  it("requires a fresh read after a revision conflict or an unconfirmed save", async () => {
    const user = userEvent.setup();
    const client = memoryClient(initial);
    client.save.mockRejectedValueOnce(Object.assign(new Error("Changed"), { code: "functions/aborted" }));
    render(<InternalFiveDayAccountWeek ownerId="runner-a" client={client} surface="home" />);
    await chooseComparison(user);
    await user.click(screen.getByRole("button", { name: "Accept the 25-mile week" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("changed");
    expect(screen.queryByRole("button", { name: "Accept the 25-mile week" })).toBeNull();
    client.load.mockResolvedValueOnce(nextFiveDayAccountWeek(initial, approve, today));
    await user.click(screen.getByRole("button", { name: "Reload saved week" }));
    expect(await screen.findByRole("table", { name: "Saved practice week" })).toHaveTextContent("25 mi");
    expect(client.save).toHaveBeenCalledTimes(1);
  });

  it("finishes an in-flight Home save on Plan without another write", async () => {
    const user = userEvent.setup();
    const client = memoryClient(initial);
    let finish!: (saved: SavedFiveDayAccountWeek) => void;
    client.save.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const props = { ownerId: "runner-a", client };
    const mounted = render(<InternalFiveDayAccountWeek {...props} surface="home" />);
    await chooseComparison(user);
    await user.click(screen.getByRole("button", { name: "Accept the 25-mile week" }));
    mounted.rerender(<InternalFiveDayAccountWeek {...props} surface="plan" />);
    expect(screen.getByRole("table", { name: "Saved practice week" })).toHaveTextContent("24 mi");
    await act(async () => finish(nextFiveDayAccountWeek(initial, approve, today)));
    expect(screen.getByRole("table", { name: "Saved practice week" })).toHaveTextContent("25 mi");
    expect(client.save).toHaveBeenCalledTimes(1);
    expect(client.load).toHaveBeenCalledTimes(1);
  });

  it("ignores duplicate clicks and a prior owner's late acknowledgement", async () => {
    const user = userEvent.setup();
    const first = memoryClient(initial);
    let finish!: (saved: SavedFiveDayAccountWeek) => void;
    first.save.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const mounted = render(<InternalFiveDayAccountWeek ownerId="runner-a" client={first} surface="home" />);
    await chooseComparison(user);
    const button = screen.getByRole("button", { name: "Accept the 25-mile week" });
    act(() => { fireEvent.click(button); fireEvent.click(button); });
    expect(first.save).toHaveBeenCalledTimes(1);
    const second = memoryClient();
    mounted.rerender(<InternalFiveDayAccountWeek ownerId="runner-b" client={second} surface="plan" />);
    expect(screen.queryByRole("table", { name: "Saved practice week" })).toBeNull();
    await act(async () => finish(nextFiveDayAccountWeek(initial, approve, today)));
    expect(await screen.findByText(/Start the practice week from Home/)).toBeVisible();
    expect(screen.queryByRole("table", { name: "Saved practice week" })).toBeNull();
    expect(second.save).not.toHaveBeenCalled();
  });
});
