import type { KeyboardEvent } from "react";

// The initial heading and validation summary have programmatic focus only.
export function containDialogTab(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "Tab" || event.defaultPrevented) return;
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
    "button, input, select, textarea, a[href], summary, [tabindex]",
  )).filter(item => item.tabIndex >= 0 && !item.matches(":disabled, input[type=hidden]")
    && !item.closest("[hidden], [inert]") && !item.closest("details:not([open]) > :not(summary)"));
  const active = document.activeElement;
  if (!items.length || !items.includes(active as HTMLElement) ||
      active === (event.shiftKey ? items[0] : items.at(-1))) {
    event.preventDefault();
    (event.shiftKey ? items.at(-1) : items[0])?.focus();
  }
}
