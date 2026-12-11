export default function TrainingCheckGraphic({
  active = false,
  large = false,
}: {
  readonly active?: boolean;
  readonly large?: boolean;
}) {
  return (
    <div
      className={`closed-beta-adaptation-graphic${active ? " is-active" : ""}${large ? " is-large" : ""}`}
      aria-hidden="true"
    >
      <span className="closed-beta-adaptation-graphic-pulse" />
      <svg viewBox="0 0 56 56" focusable="false">
        <path d="M8 39 20 27l10 6 17-19" />
        <circle cx="8" cy="39" r="3" />
        <circle cx="20" cy="27" r="3" />
        <circle cx="30" cy="33" r="3" />
        <circle cx="47" cy="14" r="3" />
      </svg>
    </div>
  );
}
