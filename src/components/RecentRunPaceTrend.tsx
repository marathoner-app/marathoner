import { useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import * as echarts from "echarts/core";
import type { ComposeOption, ECharts } from "echarts/core";
import { LineChart, type LineSeriesOption } from "echarts/charts";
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
  type DistanceUnit,
  type RecentRunPacePoint,
} from "../domain/training";

echarts.use([
  AriaComponent,
  GridComponent,
  LineChart,
  TooltipComponent,
  SVGRenderer,
]);

type RecentRunPaceChartOption = ComposeOption<
  | AriaComponentOption
  | GridComponentOption
  | LineSeriesOption
  | TooltipComponentOption
>;

type RecentRunPaceTrendProps = {
  readonly points: readonly RecentRunPacePoint[];
  readonly distanceUnit: DistanceUnit;
  readonly isCarouselCardActive: boolean;
  readonly showHeartRate?: boolean;
  readonly onChangeMetric?: (showHeartRate: boolean) => void;
};

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00.000Z`));
}

function formatPace(secondsPerUnit: number, distanceUnit: DistanceUnit): string {
  const rounded = Math.round(secondsPerUnit);
  const minutes = Math.floor(rounded / 60);
  const seconds = String(rounded % 60).padStart(2, "0");
  return `${minutes}:${seconds} /${distanceUnit === "mile" ? "mi" : "km"}`;
}

function formatHeartRate(bpm: number | undefined) {
  return bpm === undefined ? "No reading" : `${bpm} bpm`;
}

function runLabel(point: RecentRunPacePoint, unit: DistanceUnit) {
  const distance = unit === "mile" ? metersToMiles(point.distance) : metersToKilometers(point.distance);
  const source = point.importProvider === "garmin_connect" ? "Garmin Connect" :
    point.importProvider === "apple_health" ? "Apple Health" : "Manual";
  return `${formatDate(point.runDate)} · ${Number(distance.toFixed(2))} ${unit === "mile" ? "mi" : "km"} · ${source}`;
}

export default function RecentRunPaceTrend({
  points,
  distanceUnit,
  isCarouselCardActive,
  showHeartRate = false,
  onChangeMetric,
}: RecentRunPaceTrendProps) {
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<ECharts | null>(null);
  const reduceMotion = useReducedMotion();
  const displayPoints = useMemo(
    () =>
      points.map((point) => ({
        ...point,
        dateLabel: formatDate(point.runDate),
        secondsPerUnit: point.pace.secondsPerUnit,
      })),
    [points],
  );
  const [selectedId, setSelectedId] = useState<RecentRunPacePoint["runId"]>();
  const interactive = onChangeMetric !== undefined;
  const readings = displayPoints.filter(point => point.averageHeartRateBpm !== undefined).length;
  const hasTrend = showHeartRate ? readings > 0 : displayPoints.length >= 2;
  const selectedIndex = displayPoints.findIndex(point => point.runId === selectedId);
  const index = selectedIndex < 0 ? displayPoints.length - 1 : selectedIndex;
  const selected = displayPoints[index];
  const value = !selected ? "" : showHeartRate
    ? formatHeartRate(selected.averageHeartRateBpm)
    : formatPace(selected.secondsPerUnit, distanceUnit);
  const label = selected && interactive ? runLabel(selected, distanceUnit) : "";

  useEffect(() => {
    const container = chartContainerRef.current;
    if (container === null || !hasTrend) return;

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
  }, [hasTrend]);

  useEffect(() => {
    if (chartRef.current === null || !hasTrend) return;

    const container = chartContainerRef.current;
    if (container === null) return;
    const styles = window.getComputedStyle(container);
    const accentColor = styles.getPropertyValue(showHeartRate ? "--app-danger" : "--app-accent").trim();
    const borderColor = styles.getPropertyValue("--app-border").trim();
    const mutedColor = styles.getPropertyValue("--app-muted").trim();
    const surfaceColor = styles.getPropertyValue("--app-surface").trim();
    const inkColor = styles.getPropertyValue("--app-ink").trim();
    const unitLabel = showHeartRate ? "Avg bpm" : distanceUnit === "mile" ? "Pace per mile" : "Pace per kilometer";
    const option: RecentRunPaceChartOption = {
      animation: !interactive && !reduceMotion,
      aria: {
        enabled: !interactive,
        description:
          "Recent recorded pace line chart. Exact values are available in the data table following the chart.",
        decal: { show: true },
      },
      grid: {
        left: 64,
        right: 16,
        top: 24,
        bottom: 36,
      },
      tooltip: {
        show: !interactive,
        trigger: "axis",
        confine: true,
        appendTo: (chart) => chart.closest<HTMLElement>(".analyze-container"),
        className: "analyze-chart-tooltip",
        backgroundColor: surfaceColor,
        borderColor,
        textStyle: { color: inkColor },
        axisPointer: { lineStyle: { color: mutedColor } },
        valueFormatter: (value) =>
          formatPace(Number(value), distanceUnit),
      },
      xAxis: {
        type: "category",
        boundaryGap: !interactive || displayPoints.length === 1,
        data: displayPoints.map((point) => point.dateLabel),
        axisLabel: {
          color: mutedColor,
          interval: interactive ? "auto" : 0,
          rotate: displayPoints.length > 6 ? 35 : 0,
        },
        axisLine: { lineStyle: { color: borderColor } },
        axisTick: { lineStyle: { color: borderColor } },
      },
      yAxis: {
        type: "value",
        name: unitLabel,
        inverse: interactive && !showHeartRate,
        nameTextStyle: { color: mutedColor },
        min: "dataMin",
        splitNumber: 3,
        axisLabel: {
          color: mutedColor,
          hideOverlap: true,
          formatter: (value: number) => showHeartRate ? String(value) : formatPace(value, distanceUnit),
        },
        axisLine: { lineStyle: { color: borderColor } },
        splitLine: { lineStyle: { color: borderColor } },
      },
      series: [
        {
          name: showHeartRate ? "Average heart rate" : "Recorded pace",
          type: "line",
          data: displayPoints.map(point => showHeartRate ? point.averageHeartRateBpm ?? "-" : point.secondsPerUnit),
          connectNulls: false,
          showAllSymbol: true,
          smooth: false,
          symbolSize: 8,
          lineStyle: { color: accentColor, width: 3 },
          itemStyle: { color: accentColor },
        },
      ],
    };

    chartRef.current.setOption(option, { notMerge: true });
  }, [displayPoints, distanceUnit, hasTrend, interactive, reduceMotion, showHeartRate]);

  useEffect(() => {
    if (!isCarouselCardActive || chartRef.current === null) return;

    chartRef.current.resize();
  }, [isCarouselCardActive]);

  return (
    <section className="pace-trend" aria-labelledby="pace-trend-heading">
      {onChangeMetric && (
        <div className="trend-views" role="group" aria-label="Recent run metric">
          <button type="button" aria-pressed={!showHeartRate} onClick={() => onChangeMetric(false)}>Pace</button>
          <button type="button" aria-pressed={showHeartRate} onClick={() => onChangeMetric(true)}>Heart rate</button>
        </div>
      )}
      <h2 id="pace-trend-heading">{showHeartRate ? "Average heart rate" : "Recent Pace"}</h2>
      {interactive && selected ? (
        <div className="trend-reading">
          <strong>{value}</strong>
          <span>{label}</span>
        </div>
      ) : !interactive && (
        <p className="pace-trend-context">
          Up to 8 most recent logged runs with calculable pace. This is a
          description of logged data, not a training recommendation.
        </p>
      )}
      {displayPoints.length === 0 && (
        <p className="training-empty-state">
          {showHeartRate ? "Log a run with distance, time and average heart rate to see it here." : "Log a run with distance and time to add a pace point."}
        </p>
      )}
      {!showHeartRate && displayPoints.length === 1 && (
        <p className="training-empty-state">
          One run is available. Log another run to see a pace trend.
        </p>
      )}
      {hasTrend && (
        <div className="trend-plot">
          <div ref={chartContainerRef} className="pace-trend-chart" />
          {interactive && displayPoints.length > 1 && (
            <input
              type="range"
              className="trend-cursor"
              aria-label="Inspect recent run"
              aria-valuetext={`${label}, ${value}`}
              min={0}
              max={displayPoints.length - 1}
              value={index}
              onChange={event => setSelectedId(displayPoints[event.target.valueAsNumber].runId)}
            />
          )}
        </div>
      )}
      {interactive && (showHeartRate ? displayPoints.length > 0 : hasTrend) && (
        <p className="pace-trend-context">
          {showHeartRate
            ? readings === 0 ? "No average heart rate recorded for these runs."
              : `${readings} of ${displayPoints.length} runs with heart rate.${readings < displayPoints.length ? " Gaps mean no reading." : ""}`
            : "Faster at the top. Drag across the chart to compare runs."}
        </p>
      )}
      {displayPoints.length > 0 && (
        <details className="pace-trend-data">
          <summary>{showHeartRate ? "View heart rate data" : "View recent pace data"}</summary>
          <table>
            <caption>{showHeartRate ? "Recent average heart rate" : "Recent recorded pace"}</caption>
            <thead>
              <tr>
                <th scope="col">Run date</th>
                <th scope="col">Pace</th>
                {interactive && <th scope="col">Avg HR</th>}
              </tr>
            </thead>
            <tbody>
              {displayPoints.map((point) => (
                <tr key={point.runId}>
                  <th scope="row">{point.runDate}</th>
                  <td>{formatPace(point.secondsPerUnit, distanceUnit)}</td>
                  {interactive && <td>{formatHeartRate(point.averageHeartRateBpm)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  );
}
