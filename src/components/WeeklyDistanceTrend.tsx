import { useEffect, useMemo, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import * as echarts from "echarts/core";
import type { ComposeOption, ECharts } from "echarts/core";
import { BarChart, type BarSeriesOption } from "echarts/charts";
import {
  AriaComponent,
  GridComponent,
  TooltipComponent,
  type AriaComponentOption,
  type GridComponentOption,
  type TooltipComponentOption,
} from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import {
  metersToKilometers,
  metersToMiles,
  type DateOnly,
  type DistanceUnit,
  type WeeklyDistanceBucket,
} from "../domain/training";

echarts.use([
  AriaComponent,
  BarChart,
  GridComponent,
  TooltipComponent,
  SVGRenderer,
]);

type WeeklyDistanceChartOption = ComposeOption<
  | AriaComponentOption
  | BarSeriesOption
  | GridComponentOption
  | TooltipComponentOption
>;

type WeeklyDistanceTrendProps = {
  readonly buckets: readonly WeeklyDistanceBucket[];
  readonly distanceUnit: DistanceUnit;
  readonly isCarouselCardActive: boolean;
};

function formatWeekStart(value: DateOnly): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00.000Z`));
}

function distanceValue(
  bucket: WeeklyDistanceBucket,
  distanceUnit: DistanceUnit,
): number {
  const value =
    distanceUnit === "mile"
      ? metersToMiles(bucket.distance)
      : metersToKilometers(bucket.distance);
  return Number(value.toFixed(1));
}

function distanceLabel(value: number, distanceUnit: DistanceUnit): string {
  return `${value} ${distanceUnit === "mile" ? "mi" : "km"}`;
}

export default function WeeklyDistanceTrend({
  buckets,
  distanceUnit,
  isCarouselCardActive,
}: WeeklyDistanceTrendProps) {
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<ECharts | null>(null);
  const reduceMotion = useReducedMotion();
  const points = useMemo(
    () =>
      buckets.map((bucket) => ({
        weekStart: bucket.weekStart,
        label: formatWeekStart(bucket.weekStart),
        distance: distanceValue(bucket, distanceUnit),
        runCount: bucket.runCount,
      })),
    [buckets, distanceUnit],
  );
  const hasRecentRuns = points.some((point) => point.runCount > 0);

  useEffect(() => {
    const container = chartContainerRef.current;
    if (container === null || !hasRecentRuns) return;

    const chart = echarts.init(container, undefined, { renderer: "svg" });
    chartRef.current = chart;
    const resize = () => chart.resize();
    const resizeObserver =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(resize);

    if (resizeObserver === null) {
      window.addEventListener("resize", resize);
    } else {
      resizeObserver.observe(container);
    }

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("resize", resize);
      chart.dispose();
      chartRef.current = null;
    };
  }, [hasRecentRuns]);

  useEffect(() => {
    if (chartRef.current === null || !hasRecentRuns) return;

    const container = chartContainerRef.current;
    if (container === null) return;
    const styles = window.getComputedStyle(container);
    const accentColor = styles.getPropertyValue("--app-accent").trim();
    const borderColor = styles.getPropertyValue("--app-border").trim();
    const mutedColor = styles.getPropertyValue("--app-muted").trim();
    const surfaceColor = styles.getPropertyValue("--app-surface").trim();
    const inkColor = styles.getPropertyValue("--app-ink").trim();
    const unitLabel = distanceUnit === "mile" ? "Miles" : "Kilometers";
    const option: WeeklyDistanceChartOption = {
      animation: !reduceMotion,
      aria: {
        enabled: true,
        description:
          "Weekly running distance bar chart. Exact values are available in the data table following the chart.",
        decal: { show: true },
      },
      grid: {
        left: 48,
        right: 16,
        top: 22,
        bottom: 36,
      },
      tooltip: {
        trigger: "axis",
        confine: true,
        appendTo: (chart) => chart.closest<HTMLElement>(".analyze-container"),
        className: "analyze-chart-tooltip",
        backgroundColor: surfaceColor,
        borderColor,
        textStyle: { color: inkColor },
        axisPointer: { lineStyle: { color: mutedColor } },
        valueFormatter: (value) =>
          distanceLabel(Number(value), distanceUnit),
      },
      xAxis: {
        type: "category",
        data: points.map((point) => point.label),
        axisLabel: {
          color: mutedColor,
          interval: 0,
          rotate: points.length > 6 ? 35 : 0,
        },
        axisLine: { lineStyle: { color: borderColor } },
        axisTick: { lineStyle: { color: borderColor } },
      },
      yAxis: {
        type: "value",
        min: 0,
        name: unitLabel,
        nameTextStyle: { color: mutedColor },
        minInterval: 1,
        splitNumber: 3,
        axisLabel: { color: mutedColor, hideOverlap: true },
        axisLine: { lineStyle: { color: borderColor } },
        splitLine: { lineStyle: { color: borderColor } },
      },
      series: [
        {
          name: "Weekly distance",
          type: "bar",
          data: points.map((point) => point.distance),
          itemStyle: { color: accentColor, borderRadius: [4, 4, 0, 0] },
        },
      ],
    };

    chartRef.current.setOption(option, { notMerge: true });
  }, [distanceUnit, hasRecentRuns, points, reduceMotion]);

  useEffect(() => {
    if (!isCarouselCardActive || chartRef.current === null) return;

    chartRef.current.resize();
  }, [isCarouselCardActive]);

  return (
    <section className="weekly-trend" aria-labelledby="weekly-trend-heading">
      <h2 id="weekly-trend-heading">Weekly Distance</h2>
      <p className="weekly-trend-context">
        Monday–Sunday totals for the last {buckets.length} calendar weeks. The current
        week may still be in progress.
      </p>
      {!hasRecentRuns && (
        <p className="training-empty-state">
          No runs were logged during this recent window.
        </p>
      )}
      {hasRecentRuns && (
        <>
          <div ref={chartContainerRef} className="weekly-trend-chart" />
          <details className="weekly-trend-data">
            <summary>View weekly distance data</summary>
            <table>
              <caption>Weekly running distance</caption>
              <thead>
                <tr>
                  <th scope="col">Week starting</th>
                  <th scope="col">Distance</th>
                  <th scope="col">Runs</th>
                </tr>
              </thead>
              <tbody>
                {points.map((point) => (
                  <tr key={point.weekStart}>
                    <th scope="row">{point.weekStart}</th>
                    <td>{distanceLabel(point.distance, distanceUnit)}</td>
                    <td>{point.runCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </section>
  );
}
