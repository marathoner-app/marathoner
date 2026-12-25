import { useId } from "react";
import TrainingCheckGraphic from "./TrainingCheckGraphic";

export function CheckProgress({ children }: { children: string }) {
  return <div className="check-progress" role="status">
    <TrainingCheckGraphic active />
    {children}
  </div>;
}

export function QuickAnswer<T extends string>({ label, value, choices, change }: {
  label: string;
  value: string;
  choices: readonly (readonly [T, string])[];
  change: (answer: T) => void;
}) {
  const name = useId();
  return <fieldset className="check-answer">
    <legend>{label}</legend>
    <div>{choices.map(([key, text]) => <label key={key}>
      <input type="radio" name={name} value={key} checked={value === key} onChange={() => change(key)} />
      {text}
    </label>)}</div>
  </fieldset>;
}
