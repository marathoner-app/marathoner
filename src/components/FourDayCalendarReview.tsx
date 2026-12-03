import {
  fourDayNames,
  trainingMiles,
  type FourDayCalendar,
  type FourDayWeek,
} from "../domain/training/fourDayCalendar";

const formatDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

function distance(miles: number, pace?: number) {
  if (!pace) return `${miles} mi`;
  const minutes = Math.ceil((miles * pace) / 60);
  return `${miles} mi · ${minutes} min`;
}

export default function FourDayCalendarReview({
  calendar,
  pace,
}: {
  calendar: FourDayCalendar;
  pace?: number;
}) {
  const weeks = calendar.weeks;
  const peak = weeks.reduce((best, week) =>
    trainingMiles(week) > trainingMiles(best) ? week : best,
  );
  const peakLong = weeks
    .filter((week) => !week.race)
    .reduce((best, week) => (week.miles[3] > best.miles[3] ? week : best));
  const weekdays = weeks.flatMap((week) =>
    [0, 1].map((day) => ({ week, day, miles: week.miles[day] })),
  );
  const longestWeekday = weekdays.reduce((best, run) => (run.miles > best.miles ? run : best));
  const date = (week: FourDayWeek, day: number) =>
    formatDate.format(new Date(week.dates[day] + "T12:00:00Z"));

  function row(week: FourDayWeek) {
    return (
      <tr key={week.number}>
        <th scope="row">{week.number}</th>
        {week.miles.map((miles, day) => (
          <td key={day}>
            {date(week, day)}
            <br />
            {distance(miles, pace)}
            {week.race && day === 3 ? " race" : ""}
          </td>
        ))}
        <td>
          {distance(trainingMiles(week), pace)}
          {week.race ? " + race" : ""}
        </td>
      </tr>
    );
  }
  function table(rows: readonly FourDayWeek[], caption: string) {
    return (
      <div className="four-day-table">
        <table>
          <caption>{caption}</caption>
          <thead>
            <tr>
              {["Week", ...fourDayNames, "Training total"].map((label) => (
                <th scope="col" key={label}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{rows.map(row)}</tbody>
        </table>
      </div>
    );
  }
  return (
    <>
      {table(
        peak.number === 1 ? [peak] : [weeks[0], peak],
        pace ? "Opening and busiest training weeks" : "Opening and highest-mileage training weeks",
      )}
      {!pace && <p>Add a recent elapsed pace to estimate the time these distances require.</p>}
      <p>
        The longest weekday outing is {distance(longestWeekday.miles, pace)}, first on{" "}
        {fourDayNames[longestWeekday.day]}, {date(longestWeekday.week, longestWeekday.day)}. The
        longest training run is {distance(peakLong.miles[3], pace)} on Sunday, {date(peakLong, 3)}{" "}
        in week {peakLong.number}.
      </p>
      <details>
        <summary>See all 20 weeks, including race day</summary>
        {table(weeks, "Full calendar · miles and estimated elapsed time when available")}
      </details>
    </>
  );
}
