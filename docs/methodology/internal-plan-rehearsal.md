# Internal plan and adaptation rehearsal

This local-only mode lets the Marathoner owner run a saved runner profile
through the deterministic initial-plan generator before the draft methodology
has received independent review. It exists to make the product internally
testable, not to move the external-participant release gate.

Start the mode with:

```sh
npm run dev:plan-rehearsal
```

After signing into the development environment, the signed-in home shows
**Internal draft plan rehearsal**. Its profile-source control defaults to the
current saved owner profile. That path preserves the real boundary result and
never changes the saved profile. An explicit second choice loads the versioned
`internal-eligible-profile@1.0.0` synthetic profile so the owner can complete
the proposal, activation, Home, Plan, calendar, and feedback journey even when
the real profile is correctly outside the draft cohort. The surface displays
the frozen profile's relevant inputs and provenance before generation.

For an exact race date that falls on the selected profile's preferred long-run
day, the tool offers one explicit start-date choice for every whole-week horizon
allowed by the pinned draft that does not predate the selected profile's saved
recent effort. When that chronology removes every aligned choice, the tool
explains the conflict instead of offering a date that generation must reject.
It never selects a date automatically, and the date field remains editable so
invalid and unsupported boundaries can still be rehearsed. Choose a date and
truthfully answer the two rehearsal-only confirmations. The selection,
confirmations, generated proposal, and selected profile are not written to
Firebase. For the frozen-profile path only, the current browser tab retains the
fixture version, chosen date, confirmations, and activation intent so it can
regenerate the base draft after a refresh. It never serializes the profile,
generated plan, workouts, runs, recommendations, or any account identifier.

The surface can:

- map the current saved profile into the plan-generation input contract;
- map the frozen eligible profile through that same production input mapper;
- run the exact hash-pinned draft packet through the deterministic generator;
- show incomplete, invalid, unsupported, or generated results; and
- review a generated proposal and explicitly activate it only inside the
  current rehearsal session.

Session activation is an interface rehearsal, not a plan approval. It shows the
draft plan dates and first scheduled training workout, then projects the same
session draft into the signed-in home next-workout card and the normal Plan
calendar. Both surfaces label the plan as an owner-only, unsaved rehearsal. The
projection disappears when the proposal inputs or profile source change, when
activation is cleared, or when the page reloads on the saved-owner-profile
path. The frozen-profile base draft is regenerated after refresh from the exact
checked-in fixture and pinned draft artifacts; any accepted adjustment,
confirmed feedback, or synthetic evidence still resets. Changing sources also
clears the retained intent, date, and both confirmations so no proposal or
downstream session adjustment can appear attached to different inputs. Signing
out, closing the tab, a fixture or artifact version mismatch, or a failed
regeneration also clears the intent. It does not call the plan-approval command,
write a plan or workouts, replace synchronized plan data, or change Track's
available workout associations.

The home summary also compares the draft schedule for the owner's current local
date with synchronized completed runs logged on that date. This is a visual,
same-date comparison only. It does not infer or save a planned-workout
association, classify completion, change a run, or turn the session projection
into authoritative adaptation evidence. The owner-only journey keeps the draft
projection and synchronized data lanes visibly separate.

The separate **Session-draft feedback rehearsal** lets the owner explicitly
confirm a transient history instead of inferring one from that home comparison.
The owner can add multiple same-date draft workout and synchronized-run pairs,
mark draft workouts as skipped, remove either kind of confirmation, and rerun
the production evaluator. A workout cannot be both completed and skipped, and
one synchronized run cannot support more than one completed workout. The latest
dated confirmed workout sets the evaluation date. The saved plan’s starting
weekday sets the boundaries for adherence. Confirmed completions supply the
training history, and the pinned artifact bounds the effort sample by both
run count and local calendar date.

When the explicit frozen eligible profile is active, this feedback surface also
offers one versioned `internal-eligible-run@1.0.0` synthetic run aligned to the
final generated distance workout in the first plan week. That leaves a recent
completion before the following week's first easy run, so the owner can exercise
the actionable reschedule path without inventing a long disruption. Its label
and provenance appear before the owner confirms a pair. It is never offered on
the saved-owner-profile path and is passed through the same session-history
assembler, strict normalizer, plan-context derivation, and production evaluator
as a synchronized run. It has no saved workout association and exists only to
complete the internal interface journey without fabricating or changing the
owner's real history.

A skipped workout contributes no invented run. Skip-only history therefore
remains not ready until the production normalizer also has sufficient completed
run evidence. Every pairing, skip, synthetic fixture, and evaluator result stays
in memory. This feedback rehearsal does not associate or change a synchronized
run, save a workout status, write Firestore, or approve the draft methodology.
Changing profile source, changing or regenerating the proposal, or reloading
clears all confirmed evidence and any downstream session adjustment.

When that transient history is coherent, the rehearsal derives and locks the
current core week, current and next week kinds, and next-week progression state
from the activated draft and pinned base-plan packet. It refuses lead-in, race,
recovery, or otherwise unsupported trigger weeks instead of asking the owner to
guess. For an explicitly confirmed skipped workout, it also derives any
structurally valid reschedule dates from the activated draft and pinned
adaptation limits. Purpose, delay, plan-week boundaries, target-date occupancy,
and consecutive run spacing are locked schedule facts. Runner availability
remains an explicit owner confirmation, and the owner can still choose that no
candidate is available.

Accepting a ready material change replaces the unsaved session projection shown
by the signed-in Home summary, normal Plan calendar, and internal session
schedule. The evaluator continues to use the original activated draft as its
evidence source, so the displayed adjustment cannot recursively rewrite the
facts that produced it. Keeping the current plan, reviewing the choice again,
changing the evaluation evidence or supplied facts, replacing or clearing the
activated draft, or reloading restores the base session projection. This
cross-surface preview remains in memory and sends no command. While it is
active, Home, Plan, the session calendar, and the owner journey overview label
the preview as an accepted rehearsal adjustment so the owner can verify the
effective version without mistaking it for a saved or approved plan.

The same mode also shows **Internal draft adaptation rehearsal**. This second
tool requires the owner to choose one frozen scenario from the pinned adaptation
fixture packet. It runs the normalized synthetic evidence through the production
evaluator, displays the exact decision, action, reason, explanation key,
approval requirement, and provenance, and confirms whether the result matches
the fixture's expected outcome. The evidence is inspectable but remains
in-memory and read-only.

When a matching frozen result is a recommendation that requires runner
approval, the lab also presents the exact draft condition and plan-mutation
description through the isolated recommendation-review interface. **Keep in
rehearsal** and **Apply in rehearsal** record only an in-memory interface choice.
Refused, no-change, invalid, mismatched, and non-approval outcomes expose no
choice. Rerunning or changing the scenario clears the choice, and neither action
submits a command, persists a decision, projects a plan, or changes live data.

The same mode also includes a separate live-history path for synchronized owner
data. Its inspector receives the authenticated owner's active-plan state,
plans, workouts, and completed runs; the owner then chooses the evaluation date,
completed-or-skipped trigger, and recent-run bound. The production normalizer
either shows complete objective evidence or refuses the snapshot with every
stable issue, including incomplete or cross-plan associations. A ready history
result means only that those saved facts are coherent. It does not approve a
rule or recommendation.

After a ready result, the owner may deliberately supply the remaining facts
that saved history cannot determine, affirm their completeness, and invoke the
production evaluator with the pinned draft artifact. A material result can use
the existing in-memory keep-or-apply rehearsal and preview a bounded adjustment
through the normal Plan calendar. Any changed history or supplied fact clears
that result. No recommendation, decision, plan revision, or calendar change is
saved, and the synchronized plan remains authoritative. This live path uses
only the synchronized active plan; it does not treat the session-only initial
plan projection, the home same-date comparison, or owner-confirmed session-draft
feedback as persisted evidence.

None of these surfaces can approve or persist a plan or recommendation. The
frozen-profile base activation can survive refresh only inside the current
browser-tab session; it cannot escape the internal rehearsal build. Ordinary
development, production web, iOS development, iOS beta, and Functions builds do
not include these surfaces, the frozen eligible profile, or either draft packet.
The distributable build commands scan their output and fail if any appears.

The November 7 [closed-beta decision](../closed-beta-gate-decision.md) permits
five to eight known testers to use a pinned provisional packet after a separate
guarded beta deployment adds disclosure, consent, version identification,
unsupported-result behavior, conservative symptom handling, and proof. These
internal surfaces do not provide that deployment. Reviewer changes can still be
applied to the pinned packet and exercised here before later broader use.

## First run/walk week

In Runner Setup choose **Start with run/walk**. On Home choose **Training
Check for first runs**. Both entry points can reopen the runner’s accepted
development week. The runner reports their starting point, walking comfort
and symptoms, and chooses three days with at least one rest day between
outings. The first seven days start on the runner’s local review date. An
outing can fall today when today is one of their chosen days.

To try this without an account, run `npm run dev` and open
`/tests/viewport/learnToRun.html`. Choose Monday, Wednesday and Friday.
The suggested workout takes 22 minutes. A runner can enter a familiar
rhythm instead. The preview fits up to four full cycles within four minutes
of running and twelve minutes of intervals, in addition to ten minutes of
walking to warm up and cool down. If a single cycle exceeds those budgets,
the runner sees which choices fit. Changing the rhythm requires a new
confirmation of walking comfort.

Accept the suggested week, then choose **Move ahead one week** in the local
example. Report that all three outings felt unusually difficult and choose
one fewer repetition. The next preview shows 19 minutes per outing and
three minutes of running. Keeping the saved week preserves the 22-minute
outings. A confirmed travel miss can instead lead to a repeat on the usual
days. A runner can report an outing completed without a watch. If all
three dates have passed and they did none of the outings, they can confirm
walking comfort and symptoms again, then approve the same workout on fresh
dates. This starts a new history of completed weeks.

After two comfortable full weeks, choose **Explore a first base week** from
the starter check-in. A runner who started on Friday, November 27 and
completed both prescribed weeks sees November 27–December 3 and
December 4–10 credited. One full week earns one credit. A missed outing for
travel between two comfortable weeks preserves the earlier credit.
For older saved check-ins that lack dates, the review shows the known
outcomes and identifies which dates were unrecorded.

The runner's days, usual interval time and run/walk rhythm are filled in.
They can correct their routine, choose a longer day and answer the current
readiness questions before accepting. For the suggested 22-minute outing,
12 minutes are run/walk and ten are walking to warm up and cool down.
Choosing Sunday for the increase gives 12, 12 and 14 minutes of run/walk,
or 22, 22 and 24 minutes door to door. The accepted base workouts appear
in the same training calendar as the starter workouts.

## Two familiar easy runs

In the signed-in development rehearsal, choose **Keep my two usual runs** in
Runner Setup. Someone who already runs on Tuesday and Friday for 25 minutes
each can keep those days, 50 minutes in total, and their usual walk breaks.
They can also enter different durations for the two outings. The preview uses
their next two dates and asks for acceptance. A race date and device history
are optional.

Open **Training Check for my two-day week** on Home to see the saved outings.
After the second outing, report what happened on each date and whether the
routine still feels comfortable. For example, report Tuesday completed and
Friday missed for travel. Preview the same two days the following week.
The check credits one of two outings. A shorter outing has its own answer.
If the old durations feel demanding, choose **Choose shorter outings**, enter
the time that feels manageable for each day, and compare the new weekly total
before accepting. An unknown outcome stays unknown until the runner can
clarify it. A current symptom concern pauses the proposal.

A runner's own comfortable durations supply the starting dose for this
rehearsal. Two comfortable outings establish what they can repeat. The
transition to a longer outing or a third run still needs its own rules.
To try the example locally, run `npm run dev` and open
`/tests/viewport/twoDayFoundation.html`. The example clock advances by one
week and example saves last until the page is reloaded.

## Returning after a travel break

In the development rehearsal, open **Return after a travel break** in Runner
Setup or **Training Check for my return week** on Home. This worked case is
for someone who usually ran three easy 20-minute outings a week, took three
weeks off for travel, and found the first 20-minute outing back unusually hard.
They can report that outing themselves. Their familiar run/walk intervals
carry through the return and base weeks.

For the local example, open `/tests/viewport/returnWeek.html`. Use Monday,
Wednesday and Friday, with Monday, December 7 as the date of the first run
back. Enter a manageable 16 minutes for each remaining outing. The preview
credits Monday's 20 and schedules 16 on Wednesday and Friday. Its 52-minute
total includes the run already done. Accept the week and choose **Move ahead
one week** to try Training Check. Only Wednesday and Friday need outcomes.

If the shorter outings felt comfortable, compare repeating 16 minutes with
taking an optional step to 18. Another comfortable week can bring the three
outings back to 20. The two-minute step is a provisional Marathoner choice
for this example. A runner can keep a manageable duration or request less.
Training Check counts two comfortable, full weeks at 20 **after** the break
before offering the first base week. A confirmed scheduling miss can separate
the two qualifying weeks. The runner chooses when to start base building and
which day gets two additional minutes. The other two stay at 20.

The return calendar starts on the date of the first run back. The base
preview uses the same next three weekdays as a repeat so the runner can
compare the change date for date. Each accepted revision is available in
both account entry points. The local example keeps its saves in memory.

## First base week

In the signed-in development rehearsal, open **Explore a first base week** in
Runner setup or **Training Check for base building** on Home. Both use the
same rule and account record. The runner can report training from before
signup without a device or race date.

For a worked example, use Monday, Wednesday and Saturday at 20 minutes, with
three minutes running and one minute walking. Across the last three completed
weeks, report three comfortable outings, then two with one missed for travel,
then three comfortable outings. Confirm the pattern feels repeatable, the
runner feels ready, and there is no current safety concern. Choose Wednesday
as the longer day. The preview shows 20, 22 and 20 easy minutes, 62 in total.
Walk breaks are included in those minutes.

The first version adds two minutes to the chosen outing. This is a provisional
choice for this block. When a runner reports training for the first time,
they see the dates of the three completed Monday–Sunday weeks they are
reporting. A runner arriving from Learn to Run sees their prescribed weeks.
The preview starts on the upcoming Monday, including today when reviewed on a
Monday. Those conventions apply to this base week. Marathon plan calendars
are tracked separately in [#872](https://github.com/marathoner-app/marathoner/issues/872).

Accepting in a signed-in rehearsal saves the dated week to that account. Open
the other entry point to see it again. For a browser-only example, run
`npm run dev` and open `/tests/viewport/firstBaseWeek.html`. Append
`?entry=training-check` to try the check-in, or `?blank` to enter your own
history. The standalone example uses session-only acceptance.

### Compare your own week (#1048)

Open **Minutes and miles** in the 62-minute preview. Leave the time blank
and check that there is no distance estimate. Enter four miles in 60 elapsed
minutes. Check about 1.5 miles on the 22-minute day. Close the comparison
and verify the same dates and timer targets on approval. In the four-day
32-mile example, the ten-minute elapsed pace gives about 320 minutes for
the usual week. The same runner can still compare different openings.

## Check in after the first base week

In the local first-base-week example, review and accept the sample week.
Wednesday is the chosen longer day. Select **Move to the end of the base
week**, then **Check in on this week**. Report the outcome of each dated
outing and whether the proposed work feels manageable.

| What happened | What to look for in the next week |
| --- | --- |
| The two 20-minute outings and Wednesday’s 22 minutes all felt comfortable | Compare repeating the 62-minute week with taking Wednesday to 24 minutes, for 64 minutes total. |
| Wednesday felt unusually hard and the other two felt normal | Preview 20 minutes on Wednesday if that familiar duration feels manageable. The week totals 60 minutes. |
| Wednesday was missed for travel and the other two felt normal | Review the same 60-minute option. The original Wednesday stays recorded as missed. |

Compare the dates and walk intervals before accepting. Dismissing a preview
keeps the first week's calendar. In the signed-in development rehearsal,
Runner Setup and Home reopen the accepted result under the same pathway.
For a runner coming back after time off, start in their saved return week.
Once they have accepted its first base week, the same check-in is available
after the final scheduled outing.

## Review successive base weeks

In the same example, accept 24 minutes on Wednesday. Advance the example
calendar another week and open Training Check again. Each check uses the
three dates and durations from the latest accepted week.

| Try this | Expected result |
| --- | --- |
| All three outings felt comfortable, including the 24-minute Wednesday | Preview 26 on Wednesday. Monday and Saturday still take 20 minutes each. |
| The next 26-minute Wednesday was missed for travel, and both other days felt normal | Preview returning to the last comfortable 24. The missed Wednesday stays in the report. |
| The 22-, 24- and 26-minute increases all felt comfortable | Choose a lighter 24-minute Wednesday or repeat 26. Check in again after that week. |
| Wednesday eventually reaches a comfortable 30 minutes from an initial 20 | Hold the longer outing and review which other day has room to grow. Starting from 35 minutes puts that review at 45 instead. |

The runner can dismiss the preview or accept it and reopen the schedule.
The signed-in rehearsal keeps the original plan and the runner's dated
reports on their account.

### Choose the second day

Open `/tests/viewport/firstBaseWeek.html?entry=training-check&stage=second-day`
to start with a fictional runner who has already accepted 20 minutes on
Monday, 30 on Wednesday and 20 on Saturday. Check in and mark the three
outings comfortable. Compare keeping the 70-minute week with giving either
Monday or Saturday two more minutes. Review the dates, the 72-minute total
and the three-minute run/one-minute walk rhythm. Try dismissing the preview,
then choose and accept the week.

After that week, report a hard or missed 22-minute outing with the other
two comfortable. The next preview returns that day to 20 and keeps
Wednesday at 30. With three comfortable outings instead, try holding or
choosing to build the same day toward the three-day plan's 30-minute easy
outing. Check the proposed and current schedules each time. At the goal,
compare the other ordinary outing and the longer outing with the opening week.

**Compare with a marathon plan** lets the runner choose a draft opening
for reference, including before a race date is known. The three-day
example uses minutes. The four-day examples use the actual opening miles
for each authored variant and invite a comparison with measured easy runs.
Marathon readiness depends on the full opening week, the runner’s recent
training and the time available before the race.

### Compare the full three-day opening

Open `/tests/viewport/firstBaseWeek.html?entry=training-check&stage=three-day-opening`.
The practice account has accepted Monday at 20 minutes, Wednesday at 30
and Saturday at 30. The last comfortable Saturday was 28. Open the
check-in and compare the 80-minute calendar with the draft longer week.
Enter 30 as this runner’s familiar shorter Wednesday to see the 90-minute
lighter week alongside the 120-minute longer week.

Report the three outings comfortable. Compare adding two easy minutes to
Monday with trying 32 on Wednesday. Choosing Wednesday shows the following
familiar 30-minute Wednesday before acceptance. Dismiss the preview to check
the original dates, or accept and advance the example week. After both
comfortable weeks, compare repeating 32 with trying 34. A travel miss on
the longer outing should preserve the familiar week and the missed date in
the report. Under **Recent training and race timing**, compare a race less
than a fortnight away with a later date, then clear it and keep building.

### Rehearse all 20 weeks on three days

Open `/tests/viewport/firstBaseWeek.html?entry=training-check&stage=marathon-calendar`. The
fictional runner has actually reported a comfortable 60-minute Sunday and the following
familiar 30-minute Sunday, alongside two comfortable 30-minute weekdays in both weeks. The
example calendar is at October 25, 2026. Open **Compare with the three-day opening**, then
**Explore full three-day calendar**.

1. Leave the race date blank. Expand any of the 20 weeks to inspect its dates, training
   minutes and run/walk intervals. The runner can keep base building.
2. Try November 8, 2026. The opening fortnight fits, while the full block would have to
   start before the runner is available. The accepted base week stays in place.
3. Try March 14, 2027. Choose Thursday as the growing easy day and give it a 50-minute
   limit. Weeks 15 and 17 need 55 minutes. Preview swapping the two easy outings just in
   weeks 15 and 17. Compare that with giving Tuesday the longer outing throughout. The
   opening week takes 120 minutes and the peak takes 295.
4. Enter **360** as the event cutoff and compare a completed outing of 12 miles in 180
   elapsed minutes. The comparison shows 15:00/mi beside 13:44/mi. Try a second date at
   intended race effort under comparable conditions. Easy observations remain visible
   separately. The four planned measurement dates are part of the existing training
   schedule.
5. With the full calendar fitting, choose **Accept this full schedule**. Close and reopen
   the comparison and verify the accepted dates. The practice account resets on page reload.
   On an explicitly enabled development account, the server reads the saved base check-ins
   and records the calendar separately. Accepting the schedule does not replace the base
   week or activate a participant plan.

The [calendar and source
notes](runner-pathways.md#three-day-completion-calendar-under-rehearsal) distinguish design
choices from published examples. The usual web, beta and TestFlight builds do not include
this rehearsal.

### Check training against an accepted three-day calendar

For #1045, check a week with different walk breaks during a completed outing.
In learn-to-run, mark its date under **Different walk breaks?** and verify
the next week retains the intervals. In base training, select the outcome
for a completed outing with different breaks. Verify the same durations can
repeat without an increase. In week one of the three-day plan, change the
outcome on the moved Friday. Expect three completions and no new target.

Advance the local clock to the event and review the two easy outings and
the race separately. Save a finish and reload. The report should close
the block and Plan should still have its 20 weeks. Rehearse partial and
missed results on separate calendars. Neither should earn a finish.

For a **personal calendar in the local emulator**, try both ways in from base
building (learn-to-run and return after time away). Before the weekly review is due,
open **Review my week** on Home. On review day, use **Adjust an upcoming date**.

1. In a Tuesday, Thursday, Sunday week, preview Thursday on Friday. Dismiss and
   reopen to check nothing changed. Confirm the move and reload. Check the Friday
   walk/run in Plan and Track. Log it against the original workout. Sunday’s review
   should show the logged minutes on Friday with the same run/walk intervals.
2. With a comfortable 60-minute Sunday already reported, preview skipping the
   30-minute Tuesday in week 3. Confirm that 140 minutes becomes 110. Record
   Thursday and Sunday as unusually hard. Look for two of two required outings,
   a separate planned skip and no immediate change to the longer outing.
3. After a comfortable lighter week, leave recovery unanswered, then confirm
   recovery. Only the latter should offer 60 instead of 95 minutes in week 5.
   Approve it, reload and check that only that longer target changed.

The standalone example below exercises weekly reports. Advance date changes
require the personal calendar.

Open `/tests/viewport/threeDayTrainingCheck.html`. The fictional runner has an accepted
March 14 marathon, uses three minutes running and one minute walking, and has reported
two comfortable weeks, including a 60-minute Sunday and a familiar 30-minute Sunday.
On an enabled development account, open **Training Check for my marathon calendar**
from Home or Runner Setup to use the saved calendar.

| Try this in week 3, ending November 15 | What to look for |
| --- | --- |
| Set Tuesday and Thursday to comfortable, Sunday to missed for travel, and report no safety concerns. | Credit is 2 of 3. The familiar November 22 Sunday stays at 30 minutes. The November 29 suggestion shows 95 minutes changing to 60 and the week total changing from 165 to 130. |
| Preview, save the weekly report, then reopen the practice calendar. | The travel report is saved. The November 29 target is still 95. Choose **Apply this change** and reopen again to see 60 on that date. Both other outings and the week-specific swaps in weeks 15 and 17 stay in place. |
| Refresh to reset. This time mark the 75-minute Sunday as completed but unusually hard. | All three outings count. No change is offered. Advance one week and report the lighter outings. A repeat can be previewed only after a comfortable lighter week and an explicit report that recovery feels back to usual. |
| Choose **After a comfortable repeat**. The runner already approved and completed the 60-minute repeat in week 5. Record all three week 6 outings as comfortable and confirm recovery. | Compare 75 minutes and another 60 for Sunday, December 13. The two weekdays still take 30 and 45 minutes. With approval, week 7 changes from 190 minutes to 150 or 135. Keeping the original calendar makes no change. |
| Start with `?start=opening` and report a travel miss on the first Sunday. | There is no earlier comfortable longer outing on this calendar to repeat. An unanswered outing stays unknown. A safety concern pauses suggestions. |

**Reopen practice calendar** keeps the in-memory record. Refresh starts a new fictional
account. The signed-in rehearsal persists reports and approved changes separately from
the base record. After either choice for week 7, later weeks still show the originally accepted targets.

### Compare the calendar after the week 7 choice

Open `/tests/viewport/threeDayTrainingCheck.html?start=remaining&choice=75` or follow
**Remaining calendar from 60 minutes** to compare the same runner from the other starting
point. The fictional runner has finished the familiar week and confirmed recovery on
December 20. In **What fits before race day?**, compare the longer outings through
February 21 with the original schedule. Look at the time between the final longer
outing and race day.

- With 75 minutes confirmed, the example reaches 175 before taper. Keeping every
  original step through 210 would take four extra weeks, placing the race comparison
  on April 11.
- With 60 confirmed, it reaches 155 before taper. Keeping every step would take
  six extra weeks and place the comparison on April 25.
- Explore holding the familiar 95-minute week and the later-date comparison. Reopen
  the calendar and check that March 14 remains selected. Week 9 on the saved calendar
  still totals 210 minutes until a runner explicitly changes it.
- Open **Review next longer outing**. From 75 minutes, compare repeating 75
  (150 minutes for week 9) with trying 95 (170 minutes). Cancel once and confirm
  that the original 135-minute Sunday remains. Reopen the choices, accept one
  and reopen the calendar. Only December 27 and its week total should change.
  Its measured-outing label, the 155-minute Sunday in week 11 and the March 14
  race stay in place. From 60 minutes, the two choices are 60 (135 for the week)
  or 75 (150 for the week).
- Append `&evidence=selected` to see a week 7 target with no report of completing it.
  Append `&evidence=unknown` to see both comfortable weeks with recovery unanswered.
  Neither supplies evidence for an increase.

The [worked dates and evidence](runner-pathways.md#what-fits-after-the-60--or-75-minute-choice)
explain why this comparison cannot predict whether the runner will finish a marathon.

### Check a later pair of weeks and the start of taper

From the practice examples, open **After repeating 75 in week 9**. The practice
date is January 3. Check the saved week 9 target, the week 10 recovery report
and the four remaining longer dates. Week 11 still shows 155 minutes on the
calendar. The comparison from a comfortable 75 puts the next step at 95.
**After trying 95 in week 9** uses the same dates and weekdays and puts the
next step at 115. Both examples keep the March 14 race.

Expand **Compare a later race date**. From the 75-minute example the comparison
shows April 25. From 95 it shows April 11. Reopen the calendar. Simply comparing
must leave every target and the selected race unchanged.

To follow one runner through February, start from **After repeating 75 in week 9**.
Review January 10 and save 95 minutes. Reopen and check that only week 11 changed.
Use **Advance one training week** to report the actual outing and the following
lighter week. With all three outings comfortable in both weeks, confirm recovery.
Try repeating 95 in week 13, then taking 115 in week 15 and 135 in week 17.
Each needs fresh reports and a separate approval. The four resulting weekly
totals are 175, 175, 200 and 220 minutes. After the final approval the runner can
still report what they did. No further build change should be available.

Open **Reopen during taper**. This runner last checked in during week 10 and
has no newer outcomes on record. The rehearsal should recognize the current
date, keep the taper and race, and explain why there is no longer outing left
to change. It should never say the runner completed an outing just because the
date passed.

## Compare the four-day marathon openings

Open **Four-day marathon plan rehearsal** on the internal Home screen. For
a local preview without an account, start the development server and open
`/tests/viewport/fourDayPlan.html`. Both entry points use the same form.
Both compare the numbers entered in the form. The standalone preview keeps
choices in memory until the page closes. On signed-in internal Home, an
approved development runner can save a separate four-day plan to their
account when the four-day callable is enabled. Reopening Home loads the
accepted calendar, its scheduling priority and any accepted week changes.
Comparing candidates, viewing proposed changes or declining them makes no write.

Use **Load the 32-mile example** to compare two openings on the runner’s
usual Tuesday, Thursday, Saturday and Sunday schedule. They normally run
6, 6, 6 and 14 miles and have also repeated a 35-mile week comfortably.
**Compare four-day plans** checks the eight authored calendars against
their recent training, date and time limits. Review either close match
to see its opening week, busiest week and full calendar. A 75-minute
Thursday limit at the example’s 10-minute elapsed pace shows which later
dates rule out the unchanged 35-mile opening.

To try a change after acceptance, start the example without a Thursday cap,
accept the 30-mile opening with a 12-mile Sunday and select week six. Enter
60 minutes on Thursday, Saturday and Tuesday, and 140 minutes on Sunday.
Confirm recovery and preview the change from 33 to 32 miles. Try 70 minutes
and seven comfortable miles on Tuesday instead to keep 33. The accepted
calendar changes only after you apply a preview. Week seven stays at 34.

This exercise uses four self-reported training days, easy outings and a
Sunday race. The standalone preview allows a simulated date. For account
saves, the server checks today in the runner’s profile time zone. Only
future training weeks qualify for changes. Once a runner approves a week,
reopening uses its saved distances. If two devices edit the plan, the
runner can reload the latest revision before making another choice.

The signed-in feature uses Auth, App Check and a development-only callable.
The local integration suite exercises saves and restores on Firebase emulators
with `npm run test:material-commands`. The calendars and readiness decisions
are documented in [the pathway research](https://github.com/marathoner-app/marathoner/pull/908).

## Use a personal four-day calendar in the local emulator

Use a fresh, approved `demo-marathoner` account in internal rehearsal mode.
This path uses the normal setup, Home, Training Check, Plan and Track.
The separate practice example above keeps its own record. Allow the app to
use the local Auth, Functions and Firestore emulators only.

1. Choose consistent running, six consecutive weeks, 32 miles per week,
   four days, and a longest recent run of 14 miles. Choose Tuesday,
   Thursday, Saturday and Sunday with Sunday as the long day.
2. In Training Check, describe the last four Sundays. Try a planned
   recovery Sunday among three comfortable long runs. An alternating
   pattern still being built leads to a base week. For a Saturday long
   day, try the base week directly. Move a mile from Tuesday to Saturday
   and verify 7/6/11/6 becomes 6/6/12/6 with the same 30-mile total.
   Try 10 / travel / 10 / 10 and 10 / 10 / travel / 10. Only the first
   has two comfortable return runs. Try 34/35/26/35 miles with 14/14/8/14
   on Sunday and confirm the shorter run was planned. Then use
   30/32/26/32 with the same Sundays. The 35-mile opening now needs a
   separate confirmation for 7/7/7/14 in step 3. Verify that declining
   to confirm still leaves the 30-mile options available. A saved goal
   keeps the distances and asks again when reopened.
3. For the Sunday route, enter 6/6/6/14 usual miles, 35 weekly, 14 long
   and 7 easy miles you can repeat. Confirm the weekend spacing. Choose
   a Sunday race with at least 20 full weeks available and a 10-minute
   elapsed mile. Mark a training Tuesday unavailable and check the dated
   conflict. Remove it to compare the closest openings.
4. Review the 30-mile opening with a 12-mile Sunday and similar shorter
   runs. Compare the 39-mile week 15 with the 20-mile Sunday in week 17.
   Leave without accepting to retain the current calendar. Accept to
   publish 80 dated outings. Log the first Tuesday in Track when due.
5. In Home's Training Check, choose week six. With 60 minutes on Thursday,
   review the lower total, then keep the original week. For weekly mileage
   priority, allow seven easy miles and 70 minutes on Tuesday to keep 33
   miles. For Sunday priority on another account, try a 50-minute Thursday.
   A direct swap cannot fit. The preview keeps Sunday and totals 31 miles.
   Approve and reload. Check week seven still totals 34 miles and Track
   still links the earlier run to its original outing.

The phone-width tests in `tests/viewport/trainingFirstWeek.spec.ts` start
without saved running history. The Saturday case uses the local callable
and current date. The marathon cases use a controlled calendar and the
same transaction handlers to advance from setup to Tuesday. The separate
Functions integration tests generate linked records to exercise archive,
recovery, replay and stale-write protection. These exercises leave physical
iPhone, TestFlight and independent methodology review outstanding.

## Compare four days with a fifth day on the same mileage

Use a fresh signed-in local demo account. Report four regular runs and
select Tuesday, Wednesday, Thursday, Saturday and Sunday as available.
Enter 30 weekly miles, a 12-mile recent long run and Sunday as the long
day. Keep the reported frequency at four throughout.

1. Confirm an established weekly long run, including any planned lighter
   Sundays. Enter 6/6/6/12 on the four usual days. Confirm repeatable
   weekly, easy and long distances of 30, 6 and 12 miles respectively.
   Choose a Sunday race with 20 full weeks and an elapsed pace of 10
   minutes per mile.
2. Try a 30-minute Wednesday limit. The opening two miles fit, but the
   four-mile Wednesday in week 10 needs 40 minutes. Inspect the dated
   conflicts and check that the four-day option remains available.
3. With 40 minutes available on Wednesday, choose **Review five days**.
   Tuesday drops from six to four miles. Wednesday gains two. The other
   distances, Sunday long day and 30-mile total stay the same. Review
   the 80-minute weekday in week 15. Return to four days without saving
   or confirm recovery spacing and race availability before accepting.
4. Reopen Home and Plan. Log 4/2/6/6/12 easy miles through Track. In
   Training Check, confirm how the five days felt. An unusually hard
   week leaves the schedule easy. After a comfortable, repeatable week
   the runner can keep every run easy or choose short pickups inside
   the next four-mile Tuesday. Wednesday stays easy at two miles.

The 390 × 844 browser cases in `tests/viewport/trainingFirstWeek.spec.ts`
use fresh accounts without seeded runs. One saves and reloads through the
local callable with the actual clock. Another advances calendar dates
against the same transaction handlers to log all five outings and test
the first effort choice. Integration cases in
`functions/src/fourDayTraining.integration.ts` use generated runs to check
earlier base links, stale and duplicate approvals, a hard week and both
effort choices. This is provisional emulator coverage. Physical phone
verification and independent methodology review remain open.

## Choosing between three and four days (#1004)

Use the local demo emulators and a fictional account. The comparison starts
from a four-day routine, either at setup or after finishing a four-day base
week. The existing three-day base path still uses its own recorded check-ins.

1. Use Monday, January 5, 2026 as today. Report six comfortable 30-mile
   weeks, with 6 miles on Tuesday, Thursday and Saturday and 12 on Sunday.
   Review the four recent Sundays, including the planned recovery week.
   Use 10 minutes per mile including stops.
2. Try the May 17 race first. Neither 20-week calendar fits. Keep training
   without a race date or compare May 24. With a 60-minute Thursday limit,
   four days needs 70 minutes later in the build. Three days can still fit.
3. Remove that limit. Compare both dated openings. For three days select
   December 14 and 21, with 45 minutes on the lighter Sunday. Confirm the
   two weekday runs in each week, both Sundays, recovery and availability.
   Try 90 seconds running and 60 walking. Review four days and return to
   check the answers are still there. Leaving before approval changes nothing.
4. Choose one plan per fresh account. Reload and check Home, Plan, Track
   and Training Check. Expect 60 workouts for three days or 80 for four.
   The emulator integration case also switches from a completed base week,
   checks prior links, and exercises stale and repeated approvals.

This comparison covers the authored Tuesday, Thursday, Saturday and Sunday
routine with a Sunday race. Three days omits Saturday. It runs locally only.
Device testing, release approval and independent methodology review remain open.

## Keeping a future plan goal (#1006)

In the signed-in local demo, open Training Check on a saved three-day base
week or a four-day routine. Set a future higher-mileage goal of four or five
days per week. Saving, editing or clearing it updates only a preference under
the runner's own account. Clearing retains a revision so a stale save cannot
bring back a cleared goal. It never approves a plan.

- On a Tuesday, Thursday and Sunday base, verify a comfortable longer and
  lighter pair. Check the 30/30/60-minute opening and the missing Saturday.
  Reload and change the goal to five days. A time-based report gives no
  evidence of mileage. The runner can keep the undated base week or separately
  compare a race date, time limits and the complete three-day calendar.
- In the four-day comparison above, save the four-day goal with Thursday
  limited to 60 minutes. Reopen Training Check and look for week 3, where
  Thursday needs 70 minutes. Reopen the comparison, change the limit and
  check all 20 weeks again. Compare either opening before choosing.
- When saved from the four-day comparison, the goal includes that review's
  distances, Sunday history, race date and scheduling constraints. These are
  working answers for comparison only. A different day, profile, Track
  history or base revision calls for a fresh review. The goal stays saved.
  Recovery, the specific lighter outing and approval still need confirmation.
- Check Home, Plan and Track before and after a goal edit. Verify that the
  calendar, check-ins and earlier links stay in place. Try concurrent changes
  and a second account. A stale revision requires reloading the goal.

This preference is limited to the personal demo reviews. It does not add
new training patterns or change the conditions for entering either plan.
Independent review, live rollout and device verification remain separate.

## Optional runs in a five-day base week

Use a fresh signed-in demo runner with the routine described below.
Choose **Compare five days** and open **Optional easy runs**. Monday
and Friday are independent two-mile choices in the 24, 25 and 30-mile
starting weeks and the follow-up comparison. A passed or unavailable
date cannot be added. At 44 elapsed minutes for four miles a 20-minute
Monday limit falls short, while 22 fits. Leaving the time unknown
requires an estimate before accepting a day with a firm limit.

1. Dismiss the comparison. Reopen it after reload and verify neither
   extra was saved. Keep 30 miles and choose both dates. Check the
   34-mile possible total before accepting.
2. Reload. Home should lead with Tuesday and show the optional dates
   separately. Plan should show five required workouts and 30 miles.
   Link the two optional workouts in Track just like the other runs.
3. Review the recorded week. Skip either extra without a catch-up
   prompt. Choose Friday alone in the follow-up preview and approve.
   Reload and verify the earlier links, Tuesday as the next required
   run and Friday as the only upcoming optional run.

The generated cases use 6/4/6/5/9 miles on Tue/Wed/Thu/Sat/Sun.
The phone-width emulator walkthrough logs both extras in the opening
week. Unit tests cover all four rows, including duplicate input records.

| Required runs logged | Optional runs logged | Credit | Recorded miles |
| --- | --- | --- | --- |
| All | Neither | 5/5 | 30 |
| All | Monday | 5/5 | 32 |
| All | Both | 5/5 | 34 |
| All except Wednesday | Both | 4/5 | 30 |

These are fictional local examples. The two-mile choice applies to
this base schedule only. The seven-required-day and race calendars
keep their own rules. Physical phone checks and independent methodology
review remain open.

## Keep a familiar seven-day week

Use a fresh approved demo account with the local emulators. In setup
report seven running days, four or more consistent weeks, 30 miles a
week and a longest recent run of 16 miles. Choose all days as available,
Sunday for the long run and no race date.

1. Review Monday through Sunday in Training Check. Verify 3/4/3/4/3/4/9
   miles. The Sunday target comes from the familiar routine you confirm.
   Choose **Compare five days** to see the 24-mile alternative, then
   return to seven days. Dismiss the preview and check that no workouts
   have been published.
2. Try 11 elapsed minutes per mile and a 30-minute Monday limit. Allow
   at least 33 minutes to fit that outing. Confirm the four recent
   30-mile weeks, usual distances and recovery before accepting.
3. Reopen Home and check the Monday three-mile run. In Plan inspect the
   seven dates. Add a shoe and log the seven workouts through Track.
   Check for 7/7 and 30 recorded miles. A hard report pauses the repeat.
   A comfortable report lets you review another identical week. Only
   acceptance adds those dates. Reopen and check next Monday.
4. Separately, leave out Wednesday for travel. Expect 6/7 and 27 miles.
   Confirm travel and recovery to repeat without adding the missing miles.

The phone-width tests in `tests/viewport/sevenDayWeek.ts` start without
seeded runs. One uses the local callable and actual date. The other
advances the clock for Track and Training Check. The travel case uses
generated records in `functions/src/sevenDayMaintenance.integration.ts`.
This is one maintenance example. Other splits, live deployment, physical
phone testing and independent methodology review remain separate.

## Try a five-day opening

Run `npm run dev` and open `/tests/viewport/fiveDayOpening.html`. The
two examples work without a sign-in and reset on refresh. Choosing an
opening here changes only the practice week. It does not generate a
20-week plan, save an account preference or change a runner's active plan.

- **Four-day runner.** Compare a familiar 30-mile week with the five-day
  opening. Tuesday's six easy miles become four on Tuesday and two on
  Wednesday. Thursday and Saturday stay at six, Sunday stays at twelve,
  and the week still totals 30. The founding group's four weeks of 25,
  28, 31 and 35 miles are a separate example of training history. The
  final 35 alone does not show that 35 is repeatable.
- **Seven-day runner.** The five retained runs total 24 miles. Compare
  keeping 30 and look at what changes on Tuesday, Wednesday, Thursday
  and Saturday. Sunday stays at nine miles in both versions. At the
  example runner's elapsed pace of ten minutes per mile, a firm
  45-minute Thursday fits the four-mile outing and rules out the six.
  Comparing the options leaves any previously chosen week in place.
- **Practice logging.** Choose the four-day runner's five-day opening,
  log all five required runs, and leave both optional days empty. Expect
  five of five and 30 actual miles. Enter two optional miles on each
  free day. Mileage goes to 34 and completion stays at five of five.
  An optional run cannot replace a missed required workout.

Every opening run is easy. Faster work remains a separate, later choice.
The [worked examples](runner-pathways.md#five-day-opening-rehearsal)
explain how the runner's usual week compares with each opening.

### Check the five-day marathon calendar

Select **Review the 20-week calendar**, or open
`/tests/viewport/fiveDayOpening.html?calendar=1` in the development
server. The [original schedule and research comparisons](runner-pathways.md#five-day-20-week-rehearsal)
are available alongside the opening-week rules. All choices in this
exercise stay in the practice page.

1. Start with the four-day runner. Weeks one and two each total 30 miles.
   Inspect week 15 for the 42-mile week and its eight-mile Thursday. Week
   17 contains the 20-mile Sunday. Race week has ten training miles plus
   the May 23 marathon, shown separately. **Show all 20 weeks** displays
   the easy outings, recovery weeks and taper together.
2. Apply the 60-minute Thursday limit. Week one still fits at the runner’s
   ten-minute elapsed pace. Find the eight later dates over the limit,
   including April 15 at 80 minutes. Turn off the pace evidence and check
   that the page asks for it. Restore the pace and remove the limit before
   choosing the calendar for this practice session.
3. Switch to the seven-day runner. Choose the familiar 24-mile opening
   and log an optional run. Compare the full calendar. It starts with a
   12-mile Sunday, three miles beyond the nine the runner regularly
   repeats. Return to the familiar week. Its target, log and five required
   runs should still be there. The 30-mile goal remains available.

This exercise checks a calendar against reported distances, availability
and time limits. It neither records actual training across the full block
nor confirms that a runner can finish the marathon. The first two weeks
let the runner try the new frequency before any mileage increase is due.

### Review the first week of five runs

Open `/tests/viewport/fiveDayOpening.html?check=1#training-check`. It
starts with the four-day runner's split opening chosen for practice. The
log and check-in answers start empty. For the runner whose five familiar
days total 24 miles, use
`/tests/viewport/fiveDayOpening.html?start=seven&check=1#training-check`.

1. Log all five required runs. Leave how the week felt unanswered, or
   report that five days felt unusually hard. Review the option to hold
   the week. Cancel the preview. The targets and actual mileage stay put.
2. Say the week felt manageable and that you would repeat it. The
   30-mile runner can still keep the whole week easy. Try the optional
   effort comparison. Inspect Tuesday, January 12, and Sunday, January 17.
   Tuesday stays four miles and Sunday stays twelve. Accepting changes
   only the upcoming practice week. If you separately chose the race
   calendar, the race is still May 23.
3. For the 24-mile runner, log all five runs and an extra run of your
   choice. Remove one required outing and check that the extra miles
   stay visible while completion drops to four of five. Restore the
   outing, report a comfortable and repeatable week, and try adding one
   mile to Thursday. With the 45-minute limit, the proposed 50 minutes
   will not fit. Compare another ordinary day. Confirm that only one
   day changes, Sunday stays at nine and the proposed total is 25. A
   preview never enrolls this runner in the 20-week race calendar.

The [first five-day check-in rules](runner-pathways.md#first-training-check-after-trying-five-days)
explain what the log can establish and what still requires the runner's
answer. Refreshing clears the practice session.

### Start training from an undated profile

In the development app, finish Runner setup with **No race date yet**.
Home offers a starting week using the runner's saved routine.

- For someone returning to occasional runs, choose **Start with run/walk**.
  Select the outing days and a suggested or familiar run/walk rhythm, then
  review the dates and duration before accepting. Open an outing in Plan
  to see its intervals. Log it as a planned workout in Track and return to
  Home to see the next outing. You can add a race later in **Edit runner profile**.
- For a consistent seven-day runner in the local demo, first review
  [the familiar week](#keep-a-familiar-seven-day-week) or choose
  **Compare five days** to see the shorter schedule.
- For a consistent runner with five available outings and a familiar
  nine-mile Sunday long run, choose **Compare a five-day starting week**.
  The authored days are Tuesday, Wednesday, Thursday, Saturday and Sunday.
  Compare the three- and four-mile Wednesdays when both fit the runner's
  weekly mileage. Those weeks total 24 and 25 miles respectively. In the
  demo emulator, a runner who regularly covers at least 30 miles can also
  compare redistributing 30 over five days. Sunday stays at nine miles.
  Approval puts those dated workouts in Home, Plan and Track. The weekly
  check uses the runs the runner actually logged, including optional mileage.

With the Auth, Firestore and Functions emulators running, the normal signed-in
browser journeys can be repeated with the default emulator ports:

```sh
FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 \
  npm run test:viewport -- trainingFirstWeek.spec.ts
```

### Try the personal five-day marathon calendar

In the demo emulator, use a consistent runner with all seven days available,
30 miles a week and Sunday as the long day. Save the 30-mile starting week.
In Track, link runs of 6, 4, 6, 5 and 9 miles on Tuesday, Wednesday,
Thursday, Saturday and Sunday. A two-mile Monday changes the recorded total
to 32. Five of five still counts without Monday.

At the end of the week, review the five outings in Training Check. For a
comfortable, repeatable week, choose **Preview next week** and **Compare a
marathon date**. Use the Sunday shown under the date field to start the
20-week calendar immediately after this week. A runner who approved a
second base week can compare from that week once it ends.

- Try nine repeatable miles on Sunday even with a single 16-mile run in
  the profile. The opening needs three more miles. Leaving the comparison
  keeps the base calendar active.
- For the compatible example, use a saved long run of at least 12 miles
  and confirm repeatable distances of 30 weekly, six easy and 12 on Sunday.
  Check the spacing and availability against the actual week. At ten
  elapsed minutes per mile, a 70-minute Thursday limit conflicts in week 15.
  Setting a specific date unavailable also blocks acceptance if a run falls
  on it. Compare a Saturday race to see the calendar limitation.
- Accept only if the [full draft](runner-pathways.md#five-day-20-week-rehearsal)
  fits. Check Home and all 20 weeks in Plan after reopening. In Track, log
  4, 2, 6, 6 and 12 miles against week one. A report leaves all workouts
  unchanged. A comfortable, repeatable week can unlock a separate choice
  before the next Tuesday. Keep every run easy or put four controlled
  20-second pickups inside the same four miles. Reopening restores a pending
  choice. Once Tuesday arrives, the invitation expires.

#### Review the first pickups

Try the personal five-day calendar or split a four-day week into five.
Choose pickups after a comfortable opening week. Log week two in Track
against the five prescriptions of 4, 2, 6, 6 and 12 miles. On Sunday,
open **Review my week** and say the overall week felt comfortable and
repeatable. Check the following cases before saving.

- Leave Tuesday unanswered or say you kept it easy. Expect no pickup
  preview. The original 32-mile week stays easy.
- Say the four stretches were too hard and you could not repeat them.
  Compare two stretches with keeping the easy schedule.
- Change the answer to controlled. The repeatability answer should clear.
  Answer yes and compare five stretches at 30 miles with 32 easy miles.
  Approve five, reopen Plan and check Tuesday's four-mile workout notes,
  Wednesday's two miles and Sunday's twelve. Week four stays unchanged.

The rehearsal covers a single follow-up. It does not prescribe subsequent
progressions or calculate a pace from a time goal.

#### Repeat the easy split or keep the scheduled build (#1051)

Start from four days. Split Tuesday with Wednesday, complete week one,
confirm five days felt manageable and keep every run easy. Finish all
five runs again in week two and confirm the week felt comfortable and
repeatable. Compare Wednesday (3 or 2 miles) and Sunday (13 or 12).
Keep the scheduled 32 miles or approve 30 easy miles. Reload Plan and
check both distances. Week four stays at 26. A pickup introduction is a
separate alternative, never part of the approved easy repeat.

#### Start later and compare measured efforts (#1043, #1044)

1. Save a comfortable week with an optional 4:00 goal, two comparable
   controlled 20-second session paces of 7:50 and 8:05 per mile on
   separate recent days, and a representative race at 9:12 per mile.
   Choose **Keep every run easy**. Reload and check Tuesday stays easy.
2. Complete the next five outings and open **Try faster running** after
   confirming the week felt comfortable and repeatable. Check the dated
   30-mile alternative to 32 miles. Closing it changes nothing.
3. Approve four pickups. Reopen Tuesday in Plan. Only the short stretches
   have the observed 7:50–8:05 reference. The goal remains 4:00 and
   the race pace is separate. Repeat with one session older than eight
   weeks on Tuesday and expect guidance by feel.
4. Save favorable feedback about week three. Week four stays easy.
   In a separate rehearsal, start after week five. Tuesday drops from
   five miles to four as its effort changes. Check the saved distance,
   notes and weekly total together. Repeat after week nine at 35 miles.

#### Plan around travel and review recovery

In the local emulator, open **Review my week** before Sunday. Choose the
first Thursday and dismiss the preview. Reopen it, confirm Friday works
and move the six easy miles. Log Friday against the original workout in
Track. Check that the other four outings bring the week to 5/5 and 30
miles. Optional mileage stays separate. Check in on Sunday and choose
pickups. That Tuesday should no longer appear among the easy runs you
can change.

In week two, preview skipping Saturday and confirm. Expect 24 planned
miles and one planned skip. Complete the four remaining outings, then
compare these cases:

- With ordinary efforts, review 4/4 and keep the scheduled 32-mile week.
- With Thursday and Sunday harder than expected, answer that the week
  felt unusually hard. Check the dates and compare 32 miles with 30.
  Wednesday changes from three miles to two and Sunday from 13 to 12.
  Saving just the report preserves the schedule. Approve the lighter week
  in a separate run through this example. Reload Plan and verify both
  changes and the unchanged ten-mile Sunday in week four.

The phone-width test in `tests/viewport/fiveDayMarathon.ts` creates a local
fictional account, sets the training clock before setup and logs all
runs through Track. It uses the real transaction handlers with a controlled
date. Separate persistence tests generate Track records to exercise stale
previews, duplicate submissions and completed-workout protection. Neither
test demonstrates device behavior or independent methodology approval.

### Save a five-day practice week and return to it

The standalone emulator walkthrough below shows the Home and Plan panels
for a worked example using the seven-day runner who kept five familiar outings.
Its opening activity is fictional.

1. On Home, choose **Save the 24-mile practice week**. The example log
   records five required outings totaling 24 miles and an optional two-mile
   Monday. Those 26 actual miles are fictional and stay in the rehearsal.
   The weekly goal is 30 miles, the long run is nine on Sunday, and there
   is no race date. On the first save, the week under review is the most
   recently completed Monday–Sunday in the account’s time zone (UTC if
   unknown). All five outings, including Sunday, can then be recorded in
   Track. The synthetic opening log covers the preceding week. Reopening
   an existing account uses the dates saved for that account.
2. Say that five days felt manageable and that you would repeat them.
   Preview Wednesday increasing from three miles to four. Cancel, reopen
   Plan and check that Wednesday is still three and the week is still 24.
3. Return to Home, preview again and explicitly accept the 25-mile week.
   Reopen both screens. They show the same dated outings, four-mile
   Wednesday and nine-mile Sunday. Expand the opening activity to compare
   it with the original log. No second increase is available here.

For a local walkthrough with the default emulator ports, run
`npm run build:functions`, then
`npx firebase emulators:start --project demo-marathoner --only auth,functions,firestore`.
In another terminal run `npm run dev`. Prepare a fresh fictional runner
with the command below, and open the printed path on the development
server. This page uses the same account client and Home and Plan panel
with real local Auth, Functions and Firestore.

```sh
FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 \
  node scripts/prepare-five-day-emulator-runner.mjs
```

To repeat the browser test directly, use the same two environment
variables with `npm run test:viewport -- fiveDayAccountWeek.spec.ts`.
It prepares a separate runner. The integration suite also exercises
concurrent requests, stale approvals and cross-account access.

### Review the five prescribed outings

After accepting the 25-mile week, open **Review week in Training Check**
on Home. Use **Example outing** and **Record example run** on the local
emulator page to log the prescribed distance through Track’s command.
Monday and Friday each record a two-mile optional outing. Repeat a button
press to retrieve the original run receipt.

| Try on a fresh practice account | What the review should show |
| --- | --- |
| Record all five prescribed runs and Monday. Refresh and confirm each prescribed outing. | 5/5 completed, 27 recorded miles, 2 optional miles. |
| Record Tuesday, Thursday, Saturday, Sunday and both optional outings. Confirm those four prescribed runs and mark Wednesday skipped. | 4/5 completed, 25 recorded miles, 4 optional miles. |

Use **Review Wednesday** to inspect the actual run, confirm a match or
record a skip. On a confirmed run, save an unusually hard effort and leave
recovery open. Reopen the review to see which answer is still pending.
A runner who already checked in on Wednesday can see the same report
in this table. Return to Plan to see the approved nine-mile Sunday.

### Choose the following five-day week

In **Decide next week**, report how the week felt and whether five days
felt repeatable. Use the two accounts above to compare these outcomes.

- After five comfortable runs and an optional two-mile Monday, choose
  Wednesday and confirm there is time to recover. Compare a four-mile
  Wednesday (40 minutes) with five miles (50 minutes). The next week totals
  25 or 26 miles. Both options keep Sunday at nine. Try a 45-minute
  Wednesday limit to see why only the repeat fits.
- After missing Wednesday for a trip, record whether travel affects the
  coming week. If it was a one-off and the schedule feels repeatable,
  preview another 25-mile week. The two optional outings still count in
  the activity history, alongside four prescribed runs completed.
- Record an unusually hard outing with recovery pending. Check that the
  runner receives a recovery question before they can approve a schedule.

Cancel a preview and reopen Plan to confirm the current week. After
approval, reopen Home or Plan to see the next dated week. Expand
**Previous week’s Training Check** to see the activity and answers that
informed that decision. If an outing changes while the preview is open,
reload and review the change before approving.
