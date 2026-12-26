import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import {
  createCompletedRunId,
  createDateOnly,
  createDistanceMeters,
  createHeartRateBpm,
  createUtcDateTime,
  type RecentRunPacePoint,
} from "../domain/training";
import RecentRunPaceTrend from "./RecentRunPaceTrend";

const chart = vi.hoisted(() => ({
  dispose: vi.fn(),
  resize: vi.fn(),
  setOption: vi.fn(),
}));
const initializeChart = vi.hoisted(() => vi.fn(() => chart));
const motionPreference = vi.hoisted(() => ({ reduce: false }));

vi.mock("echarts/core", () => ({
  init: initializeChart,
  use: vi.fn(),
}));
vi.mock("echarts/charts", () => ({ LineChart: {} }));
vi.mock("echarts/components", () => ({
  AriaComponent: {},
  GridComponent: {},
  TooltipComponent: {},
}));
vi.mock("echarts/renderers", () => ({ SVGRenderer: {} }));
vi.mock("framer-motion", () => ({
  useReducedMotion: () => motionPreference.reduce,
}));

const points: RecentRunPacePoint[] = [
  {
    runId: createCompletedRunId("run-1"),
    runDate: createDateOnly("2026-10-20"),
    startedAt: createUtcDateTime("2026-10-20T15:00:00Z"),
    distance: createDistanceMeters(5000),
    pace: { secondsPerUnit: 540, unit: "mile" },
  },
  {
    runId: createCompletedRunId("run-2"),
    runDate: createDateOnly("2026-10-22"),
    startedAt: createUtcDateTime("2026-10-22T15:00:00Z"),
    distance: createDistanceMeters(5000),
    pace: { secondsPerUnit: 525, unit: "mile" },
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  motionPreference.reduce = false;
});

it("renders a line chart and an accessible exact-value table", () => {
  const { unmount } = render(
    <RecentRunPaceTrend
      points={points}
      distanceUnit="mile"
      isCarouselCardActive={false}
    />,
  );

  expect(screen.getByRole("heading", { name: "Recent Pace" })).toBeInTheDocument();
  expect(screen.getByText(/not a training recommendation/i)).toBeInTheDocument();
  expect(screen.getByText(/up to 8 most recent logged runs with calculable pace/i)).toBeInTheDocument();
  expect(screen.getByRole("table", { name: "Recent recorded pace" })).toBeInTheDocument();
  expect(screen.getByRole("cell", { name: "9:00 /mi" })).toBeInTheDocument();
  expect(screen.getByRole("cell", { name: "8:45 /mi" })).toBeInTheDocument();
  expect(initializeChart).toHaveBeenCalledWith(
    expect.any(HTMLDivElement),
    undefined,
    { renderer: "svg" },
  );
  expect(chart.setOption).toHaveBeenCalledWith(
    expect.objectContaining({
      animation: true,
      yAxis: expect.objectContaining({ inverse: true }),
      aria: expect.objectContaining({ enabled: true }),
      series: [expect.objectContaining({ data: [540, 525], smooth: false })],
    }),
    { notMerge: true },
  );
  window.dispatchEvent(new Event("resize"));
  expect(chart.resize).toHaveBeenCalledOnce();

  unmount();
  expect(chart.dispose).toHaveBeenCalledOnce();
});

it("shows one exact pace without claiming it is a trend", () => {
  render(
    <RecentRunPaceTrend
      points={[points[0]]}
      distanceUnit="mile"
      isCarouselCardActive={false}
    />,
  );

  expect(screen.getByText(/log another run to see a pace trend/i)).toBeInTheDocument();
  expect(screen.getByText(/up to 8 most recent logged runs with calculable pace/i)).toBeInTheDocument();
  expect(screen.getByRole("table", { name: "Recent recorded pace" })).toBeInTheDocument();
  expect(initializeChart).not.toHaveBeenCalled();
});

it("uses an honest empty state without initializing a chart or table", () => {
  render(
    <RecentRunPaceTrend
      points={[]}
      distanceUnit="mile"
      isCarouselCardActive={false}
    />,
  );

  expect(screen.getByText(/log a run with distance and time/i)).toBeInTheDocument();
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
  expect(initializeChart).not.toHaveBeenCalled();
});

it("uses kilometers and disables animation for reduced motion", () => {
  motionPreference.reduce = true;
  const kilometerPoints = points.map((point) => ({
    ...point,
    pace: { secondsPerUnit: 330, unit: "kilometer" as const },
  }));

  render(
    <RecentRunPaceTrend
      points={kilometerPoints}
      distanceUnit="kilometer"
      isCarouselCardActive={false}
    />,
  );

  expect(screen.getAllByRole("cell", { name: "5:30 /km" })).toHaveLength(2);
  expect(chart.setOption).toHaveBeenCalledWith(
    expect.objectContaining({ animation: false }),
    { notMerge: true },
  );
});

it("resizes after its carousel card becomes active", () => {
  const view = render(
    <RecentRunPaceTrend
      points={points}
      distanceUnit="mile"
      isCarouselCardActive={false}
    />,
  );

  expect(chart.resize).not.toHaveBeenCalled();

  view.rerender(
    <RecentRunPaceTrend
      points={points}
      distanceUnit="mile"
      isCarouselCardActive
    />,
  );

  expect(chart.resize).toHaveBeenCalledOnce();
});

it("keeps a missing reading between recorded averages and shows the exact gap", () => {
  const mixed = [
    { ...points[0], averageHeartRateBpm: createHeartRateBpm(142) },
    points[1],
    { ...points[1], runId: createCompletedRunId("later"), averageHeartRateBpm: createHeartRateBpm(155) },
  ];
  render(<RecentRunPaceTrend points={mixed} distanceUnit="mile" isCarouselCardActive
    showHeartRate onChangeMetric={vi.fn()} />);
  expect(chart.setOption).toHaveBeenCalledWith(expect.objectContaining({
    yAxis: expect.objectContaining({ inverse: false }),
    series: [expect.objectContaining({ data: [142, "-", 155], connectNulls: false })],
  }), { notMerge: true });
  expect(screen.getByRole("cell", { name: "No reading" })).toBeInTheDocument();
  expect(screen.getByRole("slider")).toHaveAttribute("aria-valuetext", expect.stringContaining("155 bpm"));
});

it("keeps a single average visible and avoids a chart when no readings exist", () => {
  const props = { distanceUnit: "mile" as const, isCarouselCardActive: true, showHeartRate: true, onChangeMetric: vi.fn() };
  const view = render(<RecentRunPaceTrend {...props} points={points} />);
  expect(screen.getByText(/No average heart rate/)).toBeVisible();
  expect(initializeChart).not.toHaveBeenCalled();
  view.rerender(<RecentRunPaceTrend {...props} points={[{ ...points[0], averageHeartRateBpm: createHeartRateBpm(141) }]} />);
  expect(screen.getByRole("cell", { name: "141 bpm" })).toBeInTheDocument();
  expect(chart.setOption).toHaveBeenCalledWith(expect.objectContaining({
    series: [expect.objectContaining({ data: [141] })],
  }), { notMerge: true });
});
