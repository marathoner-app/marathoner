/** Keep whole-minute copy compact while preserving exact run/walk interval seconds. */
export function formatTrainingMinutes(minutes: number) {
  const seconds = Math.round(minutes * 60);
  if (seconds % 60 === 0) return String(seconds / 60);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
