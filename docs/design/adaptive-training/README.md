# One Training Check

Open `/docs/design/adaptive-training/` on the Vite development server. The selector above the app switches fictional test cases. It is a design-review control. Choices update an in-memory preview. The prototype calls no account or training services.

## What belongs where

| Surface | What the runner needs |
| --- | --- |
| Setup | A recommended starting week with the runner’s actual days and a brief reason. Review and start it, or leave and resume from Home. |
| Home | The next scheduled outing. If a decision is due, one Training Check explains why now. An ordinary day needs no adaptation task. |
| Track and Plan | Record what happened once. Show linked activity beside its planned outing. An unlogged outing stays open until the runner reports it. |
| Training Check | Open directly to the missing answer or an available recommendation. Keep known evidence visible in a short line. Use the existing full-screen experience and its progress feedback when genuinely evaluating a request. |
| Decision | Show what changes by date and by how much. Show a repeat as a familiar week. Put the full schedule behind an optional disclosure when only part changes. Applying a choice updates Home and Plan. Leaving a preview preserves the calendar. |

## Migration inventory

| Existing path | Integration work before beta |
| --- | --- |
| Learn to run and first base week | Continue from setup into a first week. Offer a phase transition inside a due check, carrying forward days and walk breaks. |
| Two familiar outings | Replace the separate Home entry, saved-week intermediary and repeated outcome prompts with the same check and unresolved outing question. |
| Return after a break | Carry the old routine into a short return-week review with an explicit recovery answer. |
| Base building | Show the single outing offered more time and give the runner a hold option. |
| Three-day marathon | Keep recovery and calendar feasibility prominent when a longer run is affected. Explain when the original peak will no longer fit. |
| Four-day marathon | Put a conflict on its affected date. Compare one-week and recurring alternatives only when both actually fit. |
| Five-day marathon | Summarize required and optional work separately. Use existing evidence to highlight the particular workout that might change. |

Home currently renders pathway controls and the closed-beta recommendation surface separately in `src/App.tsx`. The five-day controls also come through `RunnerTrainingWeeks`. `RunnerPathwayEntry` and `TestFlightRunnerEntry` dispatch independent path-specific UIs. `ReviewedWeekRehearsal` adds another action between opening the saved week and starting the check. Migrate the ownership of that top-level decision first. Rewriting labels in each branch would leave the competing entry points intact.

The first product integration should select one Home state from the active plan, outstanding decision, readiness, and available evidence. Cover a pending or interrupted approval before allowing a new review. Keep storage, safety holds, consent, account gates and server-owned approval semantics in their existing owners. After acceptance, show the pending-calendar state until the published week is readable. Test offline recovery and large text, focus and escape in the actual app. This walkthrough rehearses interaction and copy; it does not establish training eligibility.

## Research and validation

Runna asks for running history before the first-plan preview, and puts skipping a session on the workout. Garmin Coach collects schedule preferences during setup and surfaces upcoming runs on the watch. These are documented interaction patterns. Their designs are inputs to test with Marathoner users. [Runna setup](https://support.runna.com/en/articles/18478978-how-to-create-a-training-plan-in-runna) · [Runna workout actions](https://support.runna.com/en/articles/15012850-how-and-when-to-skip-a-run-managing-missed-sessions-in-your-training-plan) · [Garmin setup](https://support.garmin.com/en-US/?faq=IkvWNeIoSd48GIYCjkhlo7) · [Garmin Coach glance](https://support.garmin.com/en-AU/?faq=o21H5a4cSU52FwFAy0R6Z5&productID=707538&tab=topics)

Give a tester a scenario. Ask what they would run next, why Marathoner needs their input, what would change if they accepted, and how they would leave their week alone. Record their first attempt before giving directions. A correct result obtained with step-by-step coaching is functional evidence. The sprint also needs evidence that a new runner can find and explain that result independently. Track product integration and device sign-off in [#970](https://github.com/marathoner-app/marathoner/issues/970).
