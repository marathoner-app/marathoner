import { useEffect, useId, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  buildFiveDayOpening, type FiveDayOpeningOption, type FiveDayScenario,
} from "../../src/domain/training/fiveDayOpening";
import {
  summarizeFiveDayOpeningCredit, type FiveDayOpeningReports,
} from "../../src/domain/training/fiveDayOpeningCredit";
import type { Weekday } from "../../src/domain/training/types";
import { buildFiveDayMarathonCalendar } from "../../src/domain/training/fiveDayMarathonCalendar";
import type { DateOnly } from "../../src/domain/training/dates";
import { FiveDayTrainingCheckReview } from "./fiveDayTrainingCheckReview";
import { FiveDayCalendarReview } from "./fiveDayCalendarReview";
import "../../src/styles/global.css";
import "./fiveDayOpening.css";

const dayName = (day: Weekday) => day[0].toUpperCase() + day.slice(1);
const formatMiles = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const distance = (miles: number) => `${formatMiles.format(miles)} mi`;
const change = (miles: number) => miles === 0 ? "0 mi" : `${miles > 0 ? "+" : "−"}${Math.abs(miles)} mi`;

function OpeningTable({ option, usualTotal }: { option: FiveDayOpeningOption; usualTotal: number }) {
  return <table className="opening-table" aria-label="Opening week comparison">
    <thead><tr><th scope="col">Day</th><th scope="col">Usual</th><th scope="col">Proposed</th><th scope="col">Change</th></tr></thead>
    <tbody>{option.days.map(({ day, usualMiles, miles, deltaMiles, kind }) => <tr key={day}>
      <th scope="row">{dayName(day)}{kind === "long" && <small>Long run</small>}</th>
      <td>{distance(usualMiles)}</td><td>{distance(miles)}</td>
      <td className={deltaMiles ? "opening-change" : undefined}>{change(deltaMiles)}</td>
    </tr>)}</tbody>
    <tfoot><tr><th scope="row">Weekly total</th><td>{distance(usualTotal)}</td><td>{distance(option.totalMiles)}</td>
      <td>{change(option.totalMiles - usualTotal)}</td></tr></tfoot>
  </table>;
}

function PracticeLog({ choice, openingStartDate, raceDate, limitThursday, paceKnown, active }: {
  choice: FiveDayOpeningOption; openingStartDate: DateOnly; raceDate: DateOnly | null;
  limitThursday: number | null; paceKnown: boolean; active: boolean;
}) {
  const [reports, setReports] = useState<FiveDayOpeningReports>({});
  const [optionalDays, setOptionalDays] = useState<Weekday[]>([]);
  const required = choice.days.filter(({ miles }) => miles > 0);
  const optional = choice.days.filter(({ miles }) => miles === 0);
  const totals = summarizeFiveDayOpeningCredit(required.map(({ day }) => day), reports);
  const logAllRequired = () => setReports(previous => {
    const next = { ...previous };
    for (const { day, miles } of required) next[day] = { outcome: "completed", actualMiles: miles };
    return next;
  });
  return <><section className="opening-card opening-log" aria-label="Chosen practice week">
    <div>
      <p className="opening-label">Chosen practice week</p>
      <h2>Five easy runs · {distance(choice.totalMiles)}</h2>
      <p>Try recording the five required runs. Only runs you mark complete earn credit.</p>
    </div>
    <dl className="opening-stats" aria-live="polite">
      <div><dt>Required runs completed</dt><dd>{totals.requiredCompleted}/{totals.requiredTotal}</dd></div>
      <div><dt>Actual mileage</dt><dd>{distance(totals.actualMiles)}</dd></div>
      <div><dt>Optional mileage</dt><dd>{distance(totals.optionalMiles)}</dd></div>
    </dl>
    <button type="button" onClick={logAllRequired}>Log five required runs as planned</button>
    <fieldset><legend>Required runs</legend>
      <div className="opening-required">{required.map(({ day, miles }) => <label key={day}>
        <input type="checkbox" aria-label={`Completed ${dayName(day)} as planned`}
          checked={reports[day]?.outcome === "completed"}
          onChange={event => setReports({ ...reports, [day]: event.target.checked
            ? { outcome: "completed", actualMiles: miles } : { outcome: "skipped" } })} />
        <span>{dayName(day)} <small>{distance(miles)}</small></span>
      </label>)}</div>
    </fieldset>
    <fieldset><legend>Optional runs</legend>
      <p>Add either day to your practice calendar if you want it. Only miles you actually ran count, including a run you didn’t schedule.</p>
      <p aria-live="polite"><strong>Scheduled optional days</strong> {optionalDays.length > 0
        ? optional.filter(({ day }) => optionalDays.includes(day)).map(({ day }) => dayName(day)).join(", ") : "None"}</p>
      {optional.map(({ day }) => {
        const report = reports[day];
        return <div className="opening-optional" key={day}>
          <label><input type="checkbox" checked={optionalDays.includes(day)}
            onChange={event => setOptionalDays(event.target.checked ? [...optionalDays, day] : optionalDays.filter(d => d !== day))} />
            Add {dayName(day)} as an optional run</label>
          <label>{dayName(day)} optional miles<input type="number" min="0" step="any" inputMode="decimal"
            value={report?.outcome === "completed" ? report.actualMiles : ""} placeholder="0"
            onChange={event => {
              const miles = event.target.valueAsNumber;
              setReports({ ...reports, [day]: Number.isFinite(miles) && miles > 0
                ? { outcome: "completed", actualMiles: miles } : { outcome: "skipped" } });
            }} /></label>
        </div>;
      })}
    </fieldset>
  </section>
    {choice.id !== "redistribute" && <FiveDayTrainingCheckReview opening={choice} reports={reports}
      openingStartDate={openingStartDate} raceDate={raceDate} limitThursday={limitThursday}
      paceKnown={paceKnown} active={active} />}
  </>;
}

function RunnerOpening({ scenario, active }: { scenario: FiveDayScenario; active: boolean }) {
  const seven = scenario === "seven-day";
  const headingId = useId();
  const [compareTotal, setCompareTotal] = useState(false);
  const [limitThursday, setLimitThursday] = useState(false);
  const [paceKnown, setPaceKnown] = useState(true);
  const thursdayLimit = seven ? 45 : 60;
  const [chosen, setChosen] = useState<FiveDayOpeningOption | undefined>(() =>
    active && new URLSearchParams(window.location.search).get("check") === "1"
      ? buildFiveDayOpening(scenario).options[0] : undefined);
  const [chosenRaceDate, setChosenRaceDate] = useState<DateOnly | null>(null);
  const [showCalendar, setShowCalendar] = useState(() => new URLSearchParams(window.location.search).get("calendar") === "1");
  const { options, usualTotalMiles } = buildFiveDayOpening(scenario, {
    dayLimitsMinutes: limitThursday ? { thursday: thursdayLimit } : {},
    elapsedMinutesPerMile: paceKnown ? 10 : null,
  });
  const preview = options[seven && compareTotal ? 1 : 0];
  const isChosen = chosen?.id === preview.id;
  return <>
    <button className="calendar-switch" type="button" aria-expanded={showCalendar}
      onClick={() => setShowCalendar(!showCalendar)}>
      {showCalendar ? "Return to the opening week" : "Review the 20-week calendar"}
    </button>
    <div hidden={!showCalendar}>
      <FiveDayCalendarReview calendar={exampleCalendar} scenario={scenario} chosen={chosen} limitThursday={limitThursday}
        chosenRaceDate={chosenRaceDate} onChooseRace={setChosenRaceDate} onLimitThursdayChange={setLimitThursday} paceKnown={paceKnown} onPaceKnownChange={setPaceKnown} onFamiliarWeek={() => { setCompareTotal(false); setShowCalendar(false); }} />
    </div>
    <div hidden={showCalendar}><div className="opening-grid">
      <section className="opening-card opening-story" aria-labelledby={headingId}>
        <p className="opening-label">Starting point</p>
        <h2 id={headingId}>{seven ? "Seven days down to five" : "Four days up to five"}</h2>
        <p>{seven
          ? "This runner has repeated a 30-mile week on seven days. Sunday is usually nine miles. One recent 16-miler is part of their history."
          : "This runner is comfortable repeating a 30-mile week. Tuesday, Thursday and Saturday are six easy miles each. Sunday is their regular 12-mile long run."}</p>
        <div className="opening-divider" />
        {seven ? <>
          <h3>Which week would you like to see?</h3>
          <p>Keeping the usual distances on five days gives you 24 miles. To stay at 30, four of those runs would get longer.</p>
          <div role="group" aria-label="Opening options" className="opening-choices">
            <button type="button" aria-pressed={!compareTotal} onClick={() => setCompareTotal(false)}>Keep five familiar distances</button>
            <button type="button" aria-pressed={compareTotal} onClick={() => setCompareTotal(true)}>Compare 30 miles</button>
          </div>
        </> : <>
          <h3>Where the fifth day comes from</h3>
          <p>Split Tuesday’s six easy miles into four on Tuesday and two on Wednesday. The weekly total and Sunday long run stay the same.</p>
          <h3>The founding group’s experience</h3>
          <p>The group built through 25, 28, 31 and 35 miles in its last four base weeks. That single 35-mile week tells part of the story. Repeatable distance, long runs and availability still matter.</p>
        </>}
        <label className="opening-limit"><input type="checkbox" checked={limitThursday}
          onChange={event => setLimitThursday(event.target.checked)} />Limit Thursday to {thursdayLimit} minutes</label>
        <label className="opening-limit"><input type="checkbox" checked={paceKnown}
          onChange={event => setPaceKnown(event.target.checked)} />Use the example runner’s recent elapsed pace (10 min/mi, including stops)</label>
      </section>
      <section className="opening-card" aria-label="Opening preview">
        <p className="opening-label">Week one · Preview</p>
        <h2>{distance(preview.totalMiles)} on five days</h2>
        <OpeningTable option={preview} usualTotal={usualTotalMiles} />
        {seven && compareTotal && <p>Compared with the 24-mile opening, Tuesday and Thursday each gain two miles. Wednesday and Saturday each gain one. Sunday stays at nine.</p>}
        {preview.conflicts.length > 0 ? <div className="opening-warning" role="status">
          <strong>What needs attention in this opening</strong>
          <ul>{preview.conflicts.map(reason => <li key={reason}>{reason}</li>)}</ul>
          {seven && compareTotal && options[0].conflicts.length === 0 && <p>The 24-mile opening still fits this week.</p>}
        </div> : <p>All five runs are easy. You can keep them easy or opt into faster work later, once five days feels manageable.</p>}
        <button className="opening-primary" type="button" disabled={preview.conflicts.length > 0 || isChosen} onClick={() => setChosen(preview)}>
          {isChosen ? "Opening chosen" : "Choose this opening"}
        </button>
        <small>{chosen ? `You chose ${distance(chosen.totalMiles)} for practice. Choosing a different opening starts a fresh practice log.`
          : "Exploring leaves the usual week unchanged. Choosing an opening affects only this practice page."}</small>
      </section>
    </div></div>
    {chosen && <PracticeLog key={chosen.id} choice={chosen} openingStartDate={exampleCalendar.startDate}
      raceDate={chosenRaceDate} limitThursday={limitThursday ? thursdayLimit : null} paceKnown={paceKnown} active={active} />}
  </>;
}

function defaultCalendar() {
  const example = buildFiveDayMarathonCalendar();
  if (!example) throw new Error("The five-day rehearsal requires a valid example calendar.");
  return example;
}
const exampleCalendar = defaultCalendar();

export function FiveDayOpeningFixture() {
  const [scenario, setScenario] = useState<FiveDayScenario>(() =>
    new URLSearchParams(window.location.search).get("start") === "seven" ? "seven-day" : "four-day");
  useEffect(() => {
    if (window.location.hash === "#training-check") document.getElementById("training-check")?.scrollIntoView();
  }, []);
  return <main className="opening-page">
    <header>
      <p className="opening-label"><span className="marathoner-wordmark">Marathoner.</span> / Plan rehearsal</p>
      <h1>Five-day opening rehearsal</h1>
      <p>Compare the first week with a week you already know. Explore one all-easy 20-week draft and see what it would ask of this runner. Refreshing resets both practice runners.</p>
    </header>
    <div className="opening-switch" role="group" aria-label="Choose a practice runner">
      {(["four-day", "seven-day"] as const).map(name => <button key={name} type="button"
        onClick={() => setScenario(name)} aria-pressed={scenario === name}>{name === "four-day" ? "Four-day runner" : "Seven-day runner"}</button>)}
    </div>
    {(["four-day", "seven-day"] as const).map(name =>
      <div key={name} hidden={scenario !== name}><RunnerOpening scenario={name} active={scenario === name} /></div>)}
  </main>;
}

const root = document.getElementById("root");
if (!root) throw new Error("Five-day opening rehearsal root is missing.");
createRoot(root).render(<FiveDayOpeningFixture />);
