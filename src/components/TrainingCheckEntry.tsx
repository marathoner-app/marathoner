import { useId, type ReactNode, type Ref } from "react";
import TrainingCheckGraphic from "./TrainingCheckGraphic";

export default function TrainingCheckEntry({ title, copy, action, children, hidden, trigger, onOpen }: {
  title: string;
  copy: string;
  action: string;
  children?: ReactNode;
  hidden?: boolean;
  trigger: Ref<HTMLButtonElement>;
  onOpen(): void;
}) {
  const id = useId();
  return (
    <section
      className="closed-beta-adaptation-surface closed-beta-adaptation-surface--entry"
      aria-labelledby={id}
      hidden={hidden}
    >
      <TrainingCheckGraphic />
      <div className="closed-beta-adaptation-entry-heading">
        <p className="closed-beta-adaptation-eyebrow">Training check</p>
        <h2 id={id}>{title}</h2>
      </div>
      <p className="closed-beta-adaptation-copy">{copy}</p>
      {children}
      <button
        ref={trigger}
        className="closed-beta-adaptation-action"
        type="button"
        onClick={onOpen}
      >
        <span>{action}</span>
        <span
          className="closed-beta-adaptation-action-arrow"
          aria-hidden="true"
        >
          →
        </span>
      </button>
    </section>
  );
}
