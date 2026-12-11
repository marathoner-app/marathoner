import { useEffect, useRef, useState } from "react";
import { examples, type Example, type Outing, type ReviewOption } from "./examples";
import "../../../src/styles/global.css";
import "./walkthrough.css";

type Screen = "home" | "check" | "decision" | "plan" | "hold";
const dateLabel = (day: string) => day.replace(" ", ", Dec ");

function Schedule({ week }: { week: readonly Outing[] }) {
  return <ul className="week">{week.map(([day, target]) => <li key={day}>
    <span>{dateLabel(day)}</span><strong>{target}</strong>
  </li>)}</ul>;
}

function Walkthrough({ example }: { example: Example }) {
  const first = example.mode === "setup";
  const [screen, setScreen] = useState<Screen>(first ? "decision" : "home");
  const [choice, setChoice] = useState<ReviewOption | null>(first ? example.options[0] : null);
  const [accepted, setAccepted] = useState<ReviewOption | null>(null);
  const [kept, setKept] = useState(false);
  const [report, setReport] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [screen, example]);
  const week = accepted?.week ?? (example.awaitingWeek ? [] : example.week);
  const next = week[0];
  const [paused, setPaused] = useState(false);
  const due = example.mode !== "routine" && !accepted && !kept;
  const differences = choice?.week.filter(([day, target]) =>
    !example.week.some(([oldDay, oldTarget]) => day === oldDay && target === oldTarget)) ?? [];
  const removed = choice ? example.week.filter(([day]) => !choice.week.some(([newDay]) => newDay === day)) : [];
  const openCheck = () => setScreen(first ? "decision" : "check");
  const title = (label: string) => <h1 ref={heading} tabIndex={-1}>{label}</h1>;
  const home = () => setScreen("home");
  const field = (label: string, value: string) => <div className="readout"><span>{label}</span><strong>{value}</strong></div>;

  return <main className="runner">
    {screen === "home" && <>
      {title("Home")}
      {next && !paused && <section className="next">
        <p className="kicker">Next workout</p><h2>{dateLabel(next[0])}</h2>
        <strong className="target">{next[1]}</strong>
        <button onClick={() => setScreen("plan")}>View in Plan <span aria-hidden="true">→</span></button>
      </section>}
      {due && <section className="check-card">
        <p className="kicker">{first ? "Runner setup" : "Training Check"}</p>
        <h2>{first ? "Your first week is ready to review" : example.cue}</h2>
        <button className="primary" onClick={openCheck}>{first ? "Review my first week" : "Review my week"}</button>
      </section>}
      {report && <p role="status" className="receipt">{report}</p>}
    </>}
    {screen === "check" && <>
      <p className="kicker">Training Check</p>{title(example.question)}
      <p className="evidence">{example.evidence}</p>
      <div className="answers">{example.options.map(option => <button key={option.answer} onClick={() => {
        setChoice(option); setScreen("decision");
      }}>{option.answer}<span aria-hidden="true">→</span></button>)}</div>
      <button className="quiet" onClick={() => setScreen("hold")}>Report pain or unusual symptoms</button>
      <button className="back" onClick={home}>Back to Home</button>
    </>}
    {screen === "hold" && <>
      <p className="kicker">Training Check</p>{title("Pause the training change")}
      <p>Follow up on the symptoms you reported before choosing your next training week.</p>
      <button className="primary" onClick={() => { setPaused(true); setKept(true); setReport("Training change paused for follow-up."); home(); }}>Back to Home</button>
      <button className="back" onClick={() => setScreen("check")}>Edit my answer</button>
    </>}
    {screen === "decision" && choice && <>
      <p className="kicker">{first ? "Runner setup" : "Training Check"} · {example.nextWeekStarts}</p>{title(choice.title)}
      <p>{first ? example.evidence : choice.reason}</p>
      {first ? <Schedule week={choice.week}/> : <>
        {differences.length || removed.length ? <div className="change-list">
          {removed.map(([day, target]) => <div key={day}>{field(dateLabel(day), target + " → Rest")}</div>)}
          {differences.map(([day, target]) => <div key={day}>{field(dateLabel(day), (example.week.find(([old]) => old === day)?.[1] ?? "Rest") + " → " + target)}</div>)}
        </div> : <Schedule week={choice.week}/>}
        {differences.length > 0 && <details><summary>See the full week</summary><Schedule week={choice.week}/></details>}
      </>}
      {first && <p>{choice.reason}</p>}
      <button className="primary" onClick={() => { setAccepted(choice); setReport(first ? "First week added to Plan." : "Reviewed week saved to Plan."); home(); }}>
        {first ? "Start my week" : differences.length ? "Apply to my plan" : "Use this week"}
      </button>
      {!first && !example.awaitingWeek && differences.length > 0 && <button className="quiet" onClick={() => {setKept(true); setReport("Current schedule kept."); home();}}>Keep my current schedule</button>}
      {!first && <button className="back" onClick={() => setScreen("check")}>Edit my answer</button>}
      {(first || example.awaitingWeek || differences.length === 0) && <button className="back" onClick={home}>Finish later</button>}
    </>}
    {screen === "plan" && <>
      <p className="kicker">{example.nextWeekStarts}</p>{title("Plan")}
      <Schedule week={week}/>
      {report && <p className="receipt">{report}</p>}
      <button className="back" onClick={home}>Back to Home</button>
    </>}
  </main>;
}

export default function Review() {
  const [selection, setSelection] = useState(0);
  return <div className="design-preview">
    <aside aria-label="Design review controls">
      <label>Preview scenario
        <select value={selection} onChange={e => setSelection(Number(e.target.value))}>
          {examples.map(({name}, i) => <option key={name} value={i}>{name}</option>)}
        </select>
      </label>
      <small>Fictional training data · Local preview</small>
    </aside>
    <Walkthrough key={selection} example={examples[selection]} />
  </div>;
}
