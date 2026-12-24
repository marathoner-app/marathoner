import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MinutesAndMiles from "./MinutesAndMiles";

const outings = [20, 20, 22].map((amount, i) => ({ date: "2026-12-0" + (i + 1), amount }));

describe("personal minutes and miles", () => {
  it("uses elapsed time for a measured outing without changing the timer targets", async () => {
    const user = userEvent.setup();
    render(<MinutesAndMiles unit="minutes" outings={outings} />);
    await user.click(screen.getByText("Minutes and miles"));
    await user.type(screen.getByLabelText("Easy outing distance (mi)"), "4");
    const time = screen.getByLabelText("Total elapsed minutes");
    await user.type(time, "-60");
    expect(screen.queryByText(/about .* mi/)).toBeNull();
    await user.clear(time);
    await user.type(time, "60");
    expect(screen.getByText(/62 minutes scheduled/)).toHaveTextContent("about 4.1 mi");
    expect(screen.getByText(/22 min · about 1.5 mi/)).toBeVisible();
    await user.click(screen.getByText("Minutes and miles"));
    expect(screen.getByText(/62 minutes scheduled/)).toBeVisible();
    expect(outings.map(run => run.amount)).toEqual([20, 20, 22]);
  });

  it("shows an opening comparison immediately when the runner provided an elapsed pace", async () => {
    const user = userEvent.setup();
    const run = { date: "2026-12-02", amount: 4 };
    render(<MinutesAndMiles unit="miles" outings={[run]} elapsedMinutesPerMile={15} />);
    expect(screen.getByText(/4 miles scheduled · about 60 min/)).toBeVisible();
    await user.click(screen.getByText("Minutes and miles"));
    expect(screen.getByText(/4 mi · about 60 min/)).toBeVisible();
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});
