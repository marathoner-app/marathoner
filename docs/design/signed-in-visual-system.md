# Signed-in visual system

This is the implementation reference for Marathoner's signed-in experience.
It is intentionally small: the goal is to make each new surface feel like the
same product without freezing the design before daily beta use exposes what
needs to change.

## Direction

- Use a near-black canvas with charcoal content surfaces and application banner.
  Dark is the single app appearance, independent of the device theme. There is
  no theme switch or saved theme preference.
- Page headings use the destination name: Home, Plan, Track, Analyze. Omit
  promotional subtitles; retain functional context such as plan names, dates,
  status, instructions, and validation.
- Use off-white for text and primary actions, with dark text on filled actions.
  Reserve deep blue for the next-workout card and pale blue for selection, links,
  focus, and chart series.
- Prefer thin neutral dividers, 8–12px corner radii, strong numeric hierarchy,
  and generous spacing. Routine surfaces do not cast decorative shadows.
- Use the system font stack so the web and iOS wrapper feel native and crisp.
- Preserve semantic colors for errors, warnings, success, workout types, and
  workout completion. The visual system must not turn meaning into decoration.

## Shared tokens

The semantic tokens live in `src/styles/global.css`. Feature styles should use
the `--app-*` tokens instead of introducing a new near-duplicate color, radius,
shadow, or transition value.

`src/styles/signed-in-theme.css` owns the compact account header, home profile
entry, and shared status/focus treatment. Feature layouts and form styling live
in their owning component styles rather than a growing global override file.
The canvas is `#101114`, surfaces are `#191b20`, ink is `#f3f4f7`, and the
accent is `#8facff`. The workout card uses `#204cba` with white text. Native
controls use `color-scheme: dark`; charts and tooltips use the same tokens.

Runner setup, account and data-import settings, guidance, and recommendation
surfaces now own their stable visual-system rules. Use the shared accent,
warning, success, and danger surface tokens so these states stay recognizable
without relying on text alone.

Plan creation and activation use the same language: selected dates use the
accent surface, provisional and uncertain results use warning surfaces,
invalid inputs use danger surfaces, and confirmed activation uses success.
Long proposals keep the schedule in ordinary document flow with compact,
repeatable week cards rather than a separate visual system.

Home leads with the next scheduled workout and complete, labeled distance and
duration values. Incomplete runner setup stays first; completed profile editing
is a compact utility after current training content. Guidance, training checks,
and decisions share an aligned reading width. An empty workout state remains neutral.

Plan browsing uses a flat week sheet, a divided summary strip, and workout rows,
with a compact arrow/week selector and prominent day numbers. Full dates remain
available to assistive technology. Blue marks selection and focus.
Completed workouts use success, skipped workouts recede, and restrained
workout-type rails preserve the distinction between easy, quality, long or race,
and rest days. Workout details use the shared dialog surface.

Analyze uses the neutral card hierarchy for recorded facts and reserves blue
for chart series, disclosure controls, and focus. Perceived-effort history uses
dated rows and plain-language responses, with consistent neutral dividers.
Existing saved widget coordinates, editing controls, and the phone carousel are
preserved; visual changes must not reset or reinterpret a runner's dashboard layout.
At enlarged desktop text sizes, dashboard overflow remains scrollable so the
minimum widget rows and their content stay reachable.
Weekly and all-logged summary values have distinct labels. Chart context states
the actual window and inclusion rule. Phone navigation names all five views;
arrows and swiping remain available. Short desktop widgets compact their content
without changing saved positions, sizes, or visibility.

Track gives run entry the wider desktop column and shoe mileage a quieter
sidebar. Saved runs and shoes use divided rows. Uncertain saves use warning,
confirmed saves and active-shoe badges use success, and read-only imported run
facts use the accent surface. Editing remains neutral; retirement is cautionary
and permanent run deletion is the only destructive action.
Operation feedback appears beside its originating form or record. A small section
index and direct shoe-setup/return links preserve form drafts. DOM order matches
visual order: logging, shoes, history. History separates date, distance/time,
and supporting recorded facts without adding calculations.

## Review implementation and merge plan — issue #886

The page review produced 15 proposed UI tasks. Implement the bounded treatments
below on PR #887, retaining the approved dark system. Treat optional alternatives
as future design decisions rather than silently expanding this PR.

| Page | Review tasks | Chosen treatment |
| --- | --- | --- |
| Home | H1, H2, H3 | Complete quantities; incomplete setup first/completed profile last; aligned support content with safeguards retained. |
| Plan | P1, P2, P3, P4 | Prescription-first details; factual proposal index with all weeks visible; compact week framing; intentional rest distinct from missing targets. |
| Track | T1, T2, T3, T4, T5 | Local feedback; direct shoe setup; structured history; local section links and matching DOM order; compact immutable imported facts. |
| Analyze | A1, A2, A3 | Explicit time scopes; content fit within saved rectangles; named phone selector with existing carousel behavior. |

1. Keep page changes separately reviewable, with focused behavioral coverage.
2. Cross-review the page diffs for data, confirmation, focus, and saved-layout regressions.
3. Run lint, the full unit suite, production build, and the complete viewport suite.
   Exercise full-shell phone/desktop states, enlarged text, local errors, and focus return.
4. Refresh the actual application captures below, then update the PR with the
   final scope, verified checks, and explicit device-verification limits.
5. Wait for all required checks on the final pushed commit and resolve review
   conversations. The maintainer performs the final diff review and merge.

Retain the proposal's end-of-schedule Continue action and separate confirmation;
do not add a scroll gate. Retain Track's current layout with a local index rather
than conditionally moving forms. Retain Analyze's carousel and saved dashboard
rectangles rather than switching to a feed or repacking layouts. Account-menu,
extra metric, and other single-reviewer experiments are outside this slice.

Local verification on November 29, 2026: lint and production build passed;
170 unit/component test files passed (1,602 tests), with all 34 Track tests
repeated after the final feedback/focus fixes. All 95 viewport tests passed,
including phone/desktop, 200% text, native touch, keyboard navigation, proposal
confirmation, minimum saved dashboard rectangles, and operation-local feedback.
The existing production bundle-size warning remains. Manual development-preview
checks covered Plan details/close and Home profile opening/closing; actual App
focus restoration is covered by component tests because the isolated Home
fixture does not reproduce that parent-owned restoration. No physical-device
or VoiceOver completion is claimed; that evidence remains in #699.

## Interaction rules

- Primary actions are off-white with dark text; active navigation, focus, and
  links are pale blue.
- Secondary actions use the dark surface with a neutral border; input boundaries
  use the stronger border token.
- Keyboard focus uses both a solid outline and a soft outer ring.
- Desktop section navigation sits in the top banner, with an underline for the
  active section. When the available width relative to text size is too small,
  navigation moves to the bottom and dashboard editing gets its own header row.
  Its existing buttons, state, and focus behavior are unchanged.
- Mobile navigation remains fixed, thumb-friendly, and safe-area aware.
- Long setup flows keep their completion actions anchored within the form while
  preserving normal document space and safe-area padding.
- Routine account controls use neutral surfaces. Diagnostics remain secondary,
  and irreversible account deletion has a distinct danger surface.
- Runner setup and account settings use divided form sections, with the same
  input labels, validation, completion controls, and saving behavior.
- Safety guidance keeps danger emphasis; ordinary guidance and recommended
  choices use the blue accent surface; provisional content uses the warning
  surface; confirmed outcomes use the success surface.
- Motion is brief and functional, and collapses under `prefers-reduced-motion`.

## Responsive checks

Every visual-system slice should exercise the signed-in home and representative
Plan, Track, and Analyze states at phone and desktop widths. Check safe areas,
large text, keyboard focus, scrolling, and reduced-motion behavior before the
slice is considered complete.

The issue #886 implementation changes presentation only: Firebase configuration,
services, domain calculations, plan generation, imports, persistence, and data
contracts remain unchanged. Browser fixtures verify layouts and interactions;
physical iOS and VoiceOver checks remain separate device evidence under #699.

Representative browser-fixture captures use sample data and the real header,
feature components, and bottom navigation. Phone captures are 390 × 844; long
Plan and Track content scrolls beneath the fixed navigation. Home omits the
fixture-only scroll-stress filler. These are implemented screens, not mockups.

- [Home phone](running-journal-ui/home-phone.png)
- [Plan phone](running-journal-ui/plan-phone.png)
- [Track phone](running-journal-ui/track-phone.png)
- [Analyze phone](running-journal-ui/analyze-phone.png)
- [Analyze desktop at 1280 × 720](running-journal-ui/analyze-desktop.png)
- [Home with a compound duration](running-journal-ui/home-duration-phone.png)
- [Home training check and completed profile, scrolled](running-journal-ui/home-training-check-phone.png)
- [Imported run history, scrolled](running-journal-ui/track-history-phone.png)

For local review, open `tests/viewport/signedInHome.html?workout=run&preview=1&support=check`,
`tests/viewport/plan.html?shell=1`, `tests/viewport/track.html?shell=1`, and
`tests/viewport/analyze.html?mode=dashboard&shell=1` on the development server.
