import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import InternalFourDayWeekChange from "./InternalFourDayWeekChange";

const props = {
  week: {
    number: 6,
    dates: ["2027-02-09", "2027-02-11", "2027-02-13", "2027-02-14"],
    miles: [6, 7, 6, 14],
    race: false,
  },
  asOfDate: "2027-02-08",
  priority: "weeklyMiles",
  secondsPerMile: 600,
  minuteLimits: [70, 70, 60, 140],
} as const;

describe("internal four-day Training Check", () => {
  it("uses a newly entered elapsed pace both to check the limit and to show the proposed times", async () => {
    const user = userEvent.setup();
    render(
      <InternalFourDayWeekChange
        {...props}
        secondsPerMile={null}
        minuteLimits={[null, null, null, null]}
        onApply={vi.fn()}
      />,
    );
    const preview = screen.getByRole("button", { name: /Preview this week/ });
    fireEvent.change(screen.getByRole("spinbutton", { name: "Thursday time limit (minutes)" }), {
      target: { value: "67" },
    });
    await user.click(screen.getByRole("checkbox"));
    await user.click(preview);
    expect(screen.getByText(/Enter a comparable elapsed pace/)).toBeVisible();
    const pace = screen.getByRole("textbox", { name: /Recent elapsed pace for this check/ });
    await user.type(pace, "10:70");
    expect(pace).toBeInvalid();
    await user.clear(pace);
    await user.type(pace, "11:00");
    await user.click(preview);
    const thursday = within(screen.getByRole("row", { name: /Thursday, 2027-02-11/ }));
    expect(thursday.getByText("7 mi · 77 min")).toBeVisible();
    expect(thursday.getByText("6 mi · 66 min")).toBeVisible();
    expect(pace).toHaveValue("11:00");
  });

  it("explains which runs trade distances to preserve the chosen Sunday", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(<InternalFourDayWeekChange {...props} priority="longRun" onApply={onApply} />);
    fireEvent.change(screen.getByLabelText("Thursday time limit (minutes)"), { target: { value: "60" } });
    fireEvent.change(screen.getByLabelText("Tuesday comfortable easy distance (miles)"), { target: { value: "7" } });
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /Preview this week/ }));
    expect(screen.getByText(/Your priority is Sunday’s 14 miles/)).toHaveTextContent("Tuesday and Thursday trade distances");
    await user.click(screen.getByRole("button", { name: "Keep current week" }));
    expect(onApply).not.toHaveBeenCalled();
  });

  it("invalidates stale previews and applies the reviewed week only on explicit acceptance", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(<InternalFourDayWeekChange {...props} onApply={onApply} />);
    const thursdayLimit = screen.getByRole("spinbutton", { name: "Thursday time limit (minutes)" });
    expect(thursdayLimit).toHaveValue(70);
    fireEvent.change(thursdayLimit, { target: { value: "60" } });
    await user.click(screen.getByRole("checkbox"));
    const preview = screen.getByRole("button", { name: "Preview this week’s change" });
    await user.click(preview);
    const totals = () => within(screen.getByRole("row", { name: /Weekly total/ }));
    expect(screen.getByText(/33-mile week won’t fit/)).toHaveTextContent("keeps 32 miles, including Sunday’s 14 miles");
    expect(totals().getByText("32 mi")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Keep current week" }));
    expect(onApply).not.toHaveBeenCalled();
    await user.click(preview);
    fireEvent.change(
      screen.getByRole("spinbutton", { name: "Tuesday comfortable easy distance (miles)" }),
      {
        target: { value: "7" },
      },
    );
    expect(screen.queryByRole("button", { name: /Apply this week/ })).toBeNull();
    await user.click(preview);
    expect(screen.getByText(/Moving miles between Tuesday and Thursday/)).toHaveTextContent("keeps your 33-mile week");
    expect(totals().getAllByText("33 mi")).toHaveLength(2);
    expect(onApply).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Apply this week in rehearsal" }));
    expect(onApply).toHaveBeenCalledExactlyOnceWith({
      kind: "apply",
      weekNumber: 6,
      proposedMiles: [7, 6, 6, 14],
      secondsPerMile: 600,
      minuteLimits: [70, 60, 60, 140],
      comfortableEasyMiles: [7, null, null],
      feelsRecovered: true,
    });
  });
});
