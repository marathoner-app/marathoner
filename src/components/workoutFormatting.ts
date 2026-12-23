import { metersToKilometers, metersToMiles, type DistanceMeters, type DistanceUnit } from "../domain/training/units";

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function formatDate(value: string): string {
  return dateFormatter.format(new Date(`${value}T00:00:00.000Z`));
}

export function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;
  const parts: string[] = [];

  if (hours > 0) parts.push(`${hours} hr`);
  if (minutes > 0) parts.push(`${minutes} min`);
  if (seconds > 0) parts.push(`${seconds} sec`);

  return parts.join(" ");
}

export function formatDistance(
  distance: DistanceMeters,
  distanceUnit: DistanceUnit,
): string {
  const value =
    distanceUnit === "mile"
      ? metersToMiles(distance)
      : metersToKilometers(distance);
  return `${Number(value.toFixed(1))} ${distanceUnit === "mile" ? "mi" : "km"}`;
}
