import type { ReactNode } from "react";

const shortDate = new Intl.DateTimeFormat("en-US", {
  weekday: "short", month: "short", day: "numeric", timeZone: "UTC",
});

export default function MarathonOpening({ title, note, runs, weekday, sunday, children }: {
  title: string;
  note: string;
  runs: { date: string; usual: number; target: string }[];
  weekday: string;
  sunday: string;
  children: ReactNode;
}) {
  return <article className="marathon-opening" aria-label={title}>
    <h4>{title}</h4>
    <p>{note}</p>
    <ul>
      {runs.map(({ date, usual, target }) => <li key={date}>
        <time dateTime={date}>{shortDate.format(new Date(date + "T12:00:00Z"))}</time>
        <strong>{target !== usual + " mi" && <span>{usual} mi → </span>}{target}</strong>
      </li>)}
    </ul>
    <p>Peak weekday {weekday}<br />Long Sunday {sunday}</p>
    {children}
  </article>;
}
