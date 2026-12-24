# From a first run to a marathon plan

**Design proposal, December 2, 2026.** This is the working brief for the
[planning and adaptation tracker](https://github.com/marathoner-app/marathoner/issues/902).
It describes original rules to author, test and review. The live beta still
uses its [pinned provisional methodology](artifacts/closed-beta-provisional-methodology/0.2.0/manifest.json).

## What a runner should get on day one

**Owner decisions, December 2**

- A race date is optional. Give the runner a real first week and let them
  add a date later. Save the undated plan on both clients.
- Runners may choose planned walk breaks or continuous running for base
  building. The lower-mileage marathon plan supports that choice through
  training and race day. Judge repeatability in the chosen mode. Completing
  a prescribed run/walk session, including its walk breaks, counts as
  following the workout.
- The first beta checkpoint for moving from learn-to-run into base building is
  two recent, representative weeks of comfortable sessions at the runner's
  usual frequency and in their chosen mode. Ask whether they feel ready and
  could repeat that pattern. If they do, show the first base-building week.
  They can accept it or stay in learn-to-run. At signup, count weeks the
  runner describes from before installing the app. The same checkpoint
  applies with or without a device. Marathon-block entry has separate demands.
- The two representative weeks can fall on either side of a week shortened
  by a scheduling conflict. Count both full weeks when the runner confirms
  why they missed the session and still feels comfortable repeating their
  usual pattern.
- In J's three-week travel example, his first 20-minute run back felt
  unusually hard. Once he regains his familiar routine, count two weeks
  after the break in which he comfortably runs 20 minutes on each of his
  usual three days. When he says he feels ready, offer the first base week
  for review. He can keep his current routine until he wants to advance.
  The [development rehearsal](internal-plan-rehearsal.md#returning-after-a-travel-break)
  credits the dated 20-minute return outing and lets him choose the shorter
  duration. It offers two-minute steps toward 20 when his check-ins support
  them. This increment is a provisional product choice.
- Runners can keep the run and walk intervals they already use comfortably.
  If they have no rhythm yet, offer a suggested starting rhythm from their
  entry block. Show both intervals in the plan preview so the runner can
  accept or adjust them.
- On the move from learn-to-run into base building, let the runner choose
  which of their usual running days becomes the long-run day. In the first
  week, add a small amount of easy time to that outing alone. Keep the other
  outings at their familiar durations and carry forward their run/walk
  intervals. Show the proposed duration on the chosen day before approval.
- Start early base workouts in minutes and show distance covered when known.
  Briefly introduce minutes and miles in the first base week. Let the runner
  open the comparison anytime. When they first view a mileage-based plan,
  automatically show their own week in miles alongside its opening week.
  Explain which target suits their situation and preserve their chosen
  run/walk rhythm. Switching targets requires approval.
- Keep base building separate from marathon-specific training. During base
  building, help the runner establish a repeatable training week and a
  regular longer outing. At signup, credit a runner who already has that
  base. Offer the opening week of a marathon plan when their recent training
  supports its demands and the full block fits before their race.
  Judge long-run frequency against that plan's opening weeks. Long runs
  every other weekend count as regular for a plan with the same rhythm.
  If the desired plan calls for weekly long runs, offer establishing that
  rhythm as the runner's next base-building milestone.
- Offer a lower-mileage completion plan and a higher-mileage 20-week plan.
  “Completion” means training for a finish with fewer weekly miles. The
  finish-focused plan has its own entry base, long-run progression, recovery
  weeks and taper. Offer it for a race date only when the runner's recent
  training supports its opening demands and the calendar fits the full block.
  The runner can [save the 20-week plan as a future goal](internal-plan-rehearsal.md#keeping-a-future-plan-goal-1006)
  before qualifying for it. Show one attainable base-building milestone tied to a specific
  opening demand and the runner's recent training. Alongside that next
  step, show the completion plan's opening week and the option to start it
  whenever it currently fits. Saving a goal preserves the active schedule.
  When both fit, show each opening week and let the runner choose. A runner
  who qualifies for higher mileage can still choose the lower-volume option.
  In the [four-day comparison rehearsal](internal-plan-rehearsal.md#choosing-between-three-and-four-days-1004),
  the three-day option asks for a specific pair of consecutive weeks.
  Confirm two comfortable weekday outings of at least 30 minutes each
  in both weeks, a Sunday of at least 60 minutes and the actual duration
  of the following lighter Sunday, all at the chosen run or run/walk rhythm.
  Check each calendar against the same dates and limits, including later
  weeks. A busy Saturday only matters to the plan that uses it.
  The founding group's single 35-mile peak week is a historical reference.
  A runner can qualify below that mileage when their recent training fits
  the opening weeks.
- Include a four-day version of the higher-mileage 20-week plan in the
  first beta. Author its progression for four running days. Offer it when
  the runner's base supports the opening workouts and all 20 weeks fit
  their race date, available days, long-run preference, time limits and
  recovery spacing. If a later week conflicts, show the week and workout
  and preview any feasible adjustment before approval.
- For a runner who comfortably repeats 40 miles across four running days
  with a weekly 16-mile long run, offer an opening that preserves their
  familiar week. Include some growth above 40 in the standard build and
  show that commitment before approval. Also show a lighter opening if
  its full schedule fits. At signup and in Training Check, distinguish
  this routine from a single 16-miler or 40 miles spread over more days.
- Use the same choice for a four-day runner who comfortably repeats 35
  miles with a weekly 14-mile long run. Show a familiar opening and the
  lighter 30-mile options that fit. Evaluate the actual outings and time
  commitments through race week before offering a route for approval.
- For runners between the four-day examples, select from the authored
  openings and weekday splits in the supported catalog. First check
  repeatable training, desired days, individual workouts, recovery
  spacing, time limits and the full race calendar. Among the compatible
  options, compare weekly miles, the usual long run and the other three
  outings. When one opening is clearly closest, preview it with the
  runner's actual week beside it. When one is closer to their usual
  weekly total and another better preserves their long run, and neither
  is clearly closer overall, present both with equal prominence. Explain
  what each preserves and how each day changes. Leave the choice open
  until the runner selects an option. Use the same comparison at signup
  and in Training Check. Keep other compatible options available. Preserve
  the runner's measured or reported baseline. If none fits, show the reason
  and offer a feasible base or maintenance week toward the saved goal.
- When the runner approves “Keeps your usual Sunday long run,” save that
  preference with the active plan. For a later scheduling conflict,
  Training Check first looks for a weekday adjustment that preserves the
  long run's chosen day and its prescribed distance for the affected week.
  Use the saved choice after reload. A runner who only viewed an option,
  or whose older plan has no recorded choice, has expressed no preference
  through this comparison. If an adjustment would change the long run,
  show the reason, dates and workout differences for review before applying it.
- When the runner approves “Closer to your weekly miles,” save that
  choice with the active plan. For a scheduling conflict, first preview a
  way to preserve the affected week's prescribed total across the same
  four running days. Check repeatable workout loads, effort, time limits,
  planned recovery and spacing. If the total cannot fit, show the best
  feasible lower-total option, which runs change, and why. Use the same
  approval flow. Training Check considers poor recovery or symptoms before
  suggesting that miles move to another day.
- In the four-day plan, schedule the training long run on the runner's
  chosen day each week of the build. Keep that day in recovery weeks and
  prescribe a shorter run. Completing that week's prescription counts as
  a completed long run and maintains the weekly rhythm.
  If the runner currently goes long every other week, keep the four-day
  plan as their goal. Offer a base-building week that helps them establish
  a weekly long run at a repeatable distance. Once that rhythm is
  established, offer the 20-week preview if the opening workouts still fit
  and enough time remains before the race.
- At signup and in Training Check, look at the last four weeks together
  to see whether long runs at the opening workload are a repeatable part
  of the runner's week. Include running they report from before signup.
  Ask how the outings felt and credit shorter long runs completed as
  planned in recovery weeks. Two consecutive runs at the opening distance
  alone do not establish that the runner has settled into a weekly rhythm.
  For one confirmed travel miss, consider the runner's established
  pre-trip routine alongside their return runs. Require two comfortable
  usual long runs in a row after the trip. A planned recovery outing
  counts for its own week. Keep the travel outing recorded as missed.
  In the local four-day rehearsal (#1047), one recovery Sunday in four
  keeps the weekly rhythm. Two alternating shorter Sundays prompt a base
  review. Keep actual miles, including lighter and travel weeks. Unknown
  distances stay blank and the runner can supply missing history.
  When every usual Sunday has a distance, check that a majority of them
  cover the opening long run. This provisional comparison prevents a
  single high value from deciding readiness. With all usual weekly totals
  known, show an otherwise compatible opening above the highest usual
  week separately. Ask whether those exact four distances are repeatable
  before including it. Confirming a split never approves the calendar.
  When the history is unclear, ask about the runner's usual pattern.
- For a four-day runner who alternates longer and shorter outings on their
  chosen day, start the bridge with their usual shorter week. Preview a
  small increase on that day and take the same mileage from one other
  upcoming easy run. Keep all four running days and that week's total.
  Show both runs by day with their old and new distances and show the
  weekly total before and after. Apply the changes together on approval.
  If the available easy runs cannot spare the miles within the runner's
  constraints, explain why and keep the current schedule.
- Keep the runner's chosen long-run day and its planned distance in each
  week when comparing four-day schedules. Start with the way they usually
  divide the remaining miles among their other three runs. The same weekly
  total can support three similar runs or one longer outing and two shorter
  ones. A longer weekday run is optional. When both patterns fit all 20
  weeks, preview the more familiar one first and let the runner choose.
  Show each pattern's longest weekday run with its date, miles and estimated
  time. If only one fits, offer it and explain where the other conflicts.
- Before the runner chooses, show week one alongside the busiest training
  week. Use total time in required training runs to identify the busiest
  week and show the race separately. For each week list the runs by
  day and date, with distance, duration, weekly totals and the long run
  marked. Across the full plan, call out the longest training run and the
  most time needed for a Monday–Friday workout, with their dates, even
  when they fall outside the busiest week. Label durations estimated from
  the runner's pace. If missing evidence prevents identifying a peak or
  checking a firm time limit, say what is unknown and ask for a recent
  comparable run with a known distance and elapsed time.
- For the first beta, keep the four-day 20-week option distance-based.
  Plan one 20-mile training run on the runner's chosen long-run day before
  the taper. The owner chose that milestone from their experience preparing
  for two marathons. Show its date and estimated elapsed time in the preview.
  When a firm long-run time limit conflicts with the build, show every
  affected week with its date, distance, estimated time and the runner's
  limit. Offer another authored plan if its opening workouts, full calendar
  and race horizon fit. If none fits, explain the conflict, keep the
  runner's goal and offer a feasible base or maintenance week. A switch
  requires the runner's approval.
- A runner who has done all their running at an easy effort can start the
  20-week plan when their mileage, usual long runs, schedule and race date
  fit. Let them choose easy effort for all five training days throughout
  the full 20 weeks. Keep that preference as the long runs build and the
  plan tapers. If they opt in to faster running later, preview the change
  to an upcoming familiar run before applying it. For example,
  compare their familiar four easy miles with four miles that start easy,
  include brief controlled faster stretches with easy jogging between them,
  and finish easy. The preview shows how many stretches, how long each
  lasts, what the effort should feel like and how to recover between them.
  The versioned workout supplies those details.
- Save an optional marathon finish-time goal separately from workout pacing.
  A runner can choose all easy runs and still aim for four hours. Explain
  the option with a cue such as “Short faster stretches let you practice
  picking up the pace and settling into a quicker rhythm. You can keep
  training at easy effort and try them later.” If they opt in, introduce
  the stretches with a cue such as “Pick up the pace to an effort you
  could repeat on the next stretch.” Keep that cue when adding a pace
  range. Offer a range for the particular workout once
  comparable recent efforts or a representative recent race result support
  it. Show which workouts or race informed the range. Changing the goal
  alone leaves workout pacing in place.
- For the lower-mileage completion plan, when the selected race has a cutoff,
  default to regular workouts in minutes and include occasional measured
  outings within the runner's chosen weekly schedule. Show how their elapsed
  pace, including planned walk breaks and stops, compares with the event's
  published requirement. Keep their chosen run/walk rhythm on those outings.
  If several comparable outings at the runner's reported race effort show a
  persistent gap, state the difference in pace. Offer to keep the race and
  reassess after the next measured outing, or explore a race with a more
  generous cutoff. Looking at alternatives preserves the current race and plan.
- Include a three-running-day option in the lower-mileage, finish-oriented
  plan for runners who want that frequency and can meet its opening demands.
  Its default two-week pattern keeps the same three running days each week.
  On the runner's chosen long-run day, alternate a longer outing with a
  shorter, easy outing. Show both weeks in the preview. Training Check
  credits the shorter outing against the workout prescribed for that day.
  Of the two other running days, let the runner choose which one can
  gradually grow into a longer easy run. Keep the other regular outing at
  30 minutes. Before approval, show the chosen weekday and the maximum
  scheduled duration for that day across the full proposed plan.
  If the runner confirms that travel cost them one longer outing and their
  other runs still feel normal, keep the upcoming easy week in place. For
  the next scheduled longer outing, offer the last longer duration they
  completed comfortably. Use how that repeat felt to decide when to offer
  another increase.
  Author its weekly volume, individual sessions, recovery spacing and race
  horizon specifically for three days. The preview should show any additional
  training and whether it is optional.

After setup, the runner should see what to do this week, why this is their
starting point, and what would make the next stage appropriate. “I want to
finish a marathon” is enough to express the long-term goal. “I can run for
ten minutes with breaks” is useful information for building the first week.
Neither answer needs a watch or a race prediction.

| Starting point | Proposed first week and next decision |
| --- | --- |
| No recent running | If the runner reports being comfortable walking and the symptom check clears, offer a short, time-based walk/run block on available, spaced days. Show the actual intervals and allow manual logging. At the weekly check, ask whether the runner could comfortably repeat the sessions. |
| Occasional runs without a dependable weekly routine | Ask about a typical recent outing, walking breaks and gaps. Start with repeatable easy sessions at the level the runner describes. Someone already comfortable running for 25 minutes twice a week can begin with that capability and work on consistency. |
| Established easy running and a modest long run | Start in base building if the runner can repeat easy sessions but has yet to sustain the workload of their chosen marathon block. Show the next milestone in concrete terms, such as repeating a week comfortably or building a regular longer outing. |
| Sustained high mileage on six or seven days | Offer direct entry to a compatible marathon block when the calendar fits, or a maintenance block at the runner's established level while they wait. Preview frequency, total mileage and the longest run before approval. Let the runner choose a lower-volume option if they want one. |
| Returning after a break | Ask when they last ran regularly, what they can comfortably do now and whether symptoms are affecting running. Place from the current answer. Preserve the old training history for context. |
| Race is too soon, or only one or two days are available | Explain which demand of the desired block cannot fit. Offer an achievable foundation or maintenance week if an authored option fits and invite the runner to change the date, goal or days. Keep the actual race visible if they want to retain it. |
| No days currently available | Save the goal and starting point, leave workouts unscheduled, and let the runner add their first available day later. |

An active pain or unusual-symptom report goes to the existing safety flow
before the app considers progression. This pathway covers adult recreational
training. Clinical return-to-running and other groups outside the current
scope need their own decisions.

## Personal training in the founding beta candidate

The [release checklist and supported starts](../mobile/founding-training.md)
describe the new personal calendars. These run separately from the older
four-run plan family below. The rollout requires the server, the operator's
versioned path selection and a matching client. A merged branch alone does
not change an installed app or enable personal training for live accounts.

## Existing four-run plan family

The original plan family requires eight consistent weeks, about 25 miles per
week, four running days, a recent long run of about nine miles, an exact
race date 18–22 whole weeks from the plan start, and a specific pattern of
weekdays. Its 18-week core can follow up to four lead-in weeks. Those weeks
start around 25 miles. They cannot bridge the gap from someone's first runs.
An experienced runner can clear all the minimums and still receive the same
four-day schedule. A runner with five available days can fail the exact
weekday pattern. [Plan artifact](artifacts/beta-rules/0.3.0-draft/beta-rules.json)
and [generation contract](../architecture/plan-generation-contract.md).

Training Check expects four prescribed runs. It counts adherence in seven-day
weeks starting on the saved plan’s first weekday. A Thursday start therefore
keeps the following Wednesday in the same training week. For effort trends it
considers the latest four associated runs within the 14 calendar dates ending
on the evaluation date, using each run’s recorded local date. Older completions
still establish how long it has been since a runner last completed a planned
run. The current evaluator supports rescheduling, holding progression and
repeating a week. A separate development rehearsal now evaluates a
two-outing consistency week against the two dates the runner accepted.
Each outing keeps its own familiar duration, including any walk breaks.
A runner can report a completed outing manually. A missed outing creates
no extra workout. Progression from this two-day routine and evaluation of
seven-day marathon weeks remain open. [Two-day rehearsal](internal-plan-rehearsal.md#two-familiar-easy-runs),
[Training Check regressions](https://github.com/marathoner-app/marathoner/issues/907)
and [adaptation contract](../architecture/adaptation-evaluation-contract.md).

## Placement and progression rules to prototype

1. **Establish a recent baseline.** Ask about the last four complete weeks,
   including weeks off, how many days were actually run, a recent longest
   outing and when it occurred, and the duration or distance the runner can
   comfortably repeat. Capture walking breaks and a recent interruption.
   Show an import as an editable summary with dates covered. Missing history
   means unknown. A runner who explicitly reports zero supplies a valid
   baseline. Clarify discrepancies such as positive mileage with zero days.
2. **Separate ability from preference.** Ask for desired running days and
   available weekdays separately. Use only days the runner made available
   and include their long-run preference when the block has a long run.
   A runner with five required runs can add a short run to either or both
   of the other days. Show each on its chosen calendar date as “Optional”
   and preserve that label on reload. An optional run can pass without a
   missed-workout flag or a make-up suggestion.
   In the local five-day base example, Monday and Friday each offer
   two easy miles. Choose them separately for each week. The five
   required distances and the saved goal stay the same. See the
   [worked calendar checks](internal-plan-rehearsal.md#optional-runs-in-a-five-day-base-week).
   Let the runner optionally set a firm time limit for
   any weekday. Check every week of the proposed plan before approval. For
   each conflict, show the week, day, planned duration and limit. A workout
   exactly at the limit fits. For distance-based workouts, label estimated
   durations and identify unknowns when pace evidence is missing.
   Evaluate alternative days against the runner's availability, other time
   limits, chosen long-run day and the block's recovery spacing, including
   across week boundaries. First offer a swap confined to the weeks that
   exceed the limit. Also offer a recurring swap when it fits every week of
   the proposed plan. Show the dates and workout assignments each choice
   changes before approval. When neither arrangement fits, explain why.
   A runner can also mark a specific upcoming date unavailable. If a workout
   falls on that date, preview where it could go within the same plan week.
   Leave the blocked date free and check the same availability, time and
   recovery constraints, including the workouts on either side of the week.
   Apply the move only on approval. Keep the runner's usual weekdays and
   all later weeks in place. If no day fits, explain why and offer “Skip
   this workout” for the specific date. Accepting records a planned skip
   for that workout alone. The next week starts as scheduled, with no
   make-up miles. Training Check can later suggest a separate adjustment
   when recent runs warrant one. The runner reviews it before it takes effect.
3. **Choose a block by its actual demands.** Each original block declares
   its entry evidence, session types, frequency range, first-week load,
   longest session, progression and exit criteria. Find the compatible
   options using recent repeatable exposure and desired frequency. Put the
   closest match to the runner's existing rhythm first. Let them choose
   between compatible marathon blocks. Surface any proposed
   change to frequency or load in the preview. Race timing determines which
   block fits on the calendar. It cannot supply missing fitness.
4. **Give each phase a real exit.** Use the same two-week learn-to-run
   checkpoint for initial placement and Training Check. Record the runner's
   usual pattern, how those sessions felt and their readiness to move on.
   For entry from base building into a marathon block, compare recent weekly
   volume, running frequency, repeated longer outings and recovery with that
   block's opening weeks. A scheduled recovery week completed as planned
   counts toward consistency. Use its actual mileage and long outing in
   the workload comparison. If a lighter week appears only in an import,
   ask whether it was planned and completed before counting it as recovery.
   Ask how long the usual longer outing is and how often the runner does
   it. For a distant or undated goal, allow a maintenance week at the
   established baseline.
5. **Test both the week and its longest session.** From zero, prescribe
   explicit minutes and walk breaks. Once volume is measurable, evaluate
   changes in weekly work and individual long-run exposure separately.
   When moving out of learn-to-run, the first base-building increase is time
   on the chosen long-run day. For later weeks, propose one change at a time
   and author repeat and cutback weeks. Exact increments and caps belong in
   each versioned block.
6. **Approve a meaningful change.** Show what evidence supports repeating,
   advancing, moving the race, or changing frequency. Offer the upcoming
   workouts and the consequence of declining. Only an approved proposal can
   replace an active plan revision. The same entry rule should yield the
   same marathon block whether the runner just installed or graduated into it.

### How to explain minutes and miles to a runner

Use a familiar outing to explain what tells the runner they are done. For
example, “If you have 20 minutes before work, run/walk until the timer ends.
If you want to cover your familiar two-mile loop, run/walk until you finish
the loop. How long that takes can vary. Your walk breaks count in both.”

When presenting the choice, give a reason that matters this week. A runner
who wants a predictable time commitment can keep using minutes. Someone
considering a marathon plan written in miles may want to see how its routes
and weekly distances compare with their recent outings. In that preview,
name the actual target for each workout. Label any estimate based on the
runner's recent easy outings, including walk breaks. If the distance is
unknown, explain the choice using a timer and a measured route. The runner
can continue base building with time alone.

**Personal comparison in the local rehearsal (#1048).** The timer stays
in charge of a timed base week. Enter an easy route and its total elapsed
minutes, including pauses, to see an estimate for each date and the week.
For example, four miles in 60 elapsed minutes means about 4.1 miles across
20/20/22 easy minutes. Extra warm-up and cool-down walks listed separately
stay outside this estimate. The comparison is local to the displayed week.
Opening a mileage preview shows the distances again, with estimated time
when the runner provided a comparable elapsed pace. The usual four-day
routine is shown before the candidate weeks. Five- and seven-day previews
use the proposed distances. Neither viewing nor dismissing approves edits.

### Opening weeks for internal review

These examples make the proposed behavior testable before the workout tables
are chosen. They are fictional inputs and outputs for the design rehearsal.

- **First week of base building.** In the development rehearsal, a runner
  reports their last three completed weeks in setup or Training Check. Two
  comfortable full weeks separated by a travel miss support a preview when
  the runner feels ready and can repeat the routine. For three usual
  20-minute outings, the first draft adds two easy minutes on the chosen
  day, taking the week from 60 to 62 minutes. Walk breaks count toward
  those totals. The two-minute step is a choice for this provisional
  block. [Try the worked example](internal-plan-rehearsal.md#first-base-week).
- **Checking the first base week.** Ask how each of the three dated outings
  went. In J’s example, two 20-minute outings and one 22-minute outing all
  felt comfortable. If he feels able to repeat the work, he can preview
  either 22 again on his chosen longer day (62 minutes in all), or 24
  (64 minutes in all). If only the longer outing felt unusually hard or he
  missed it for travel, offer the familiar 20 on that day if it still feels
  manageable. The other two outings stay at 20 with his usual walk breaks.
  Record what actually happened to the 22-minute outing. A weekly total by
  itself cannot distinguish these cases. The runner approves the next week.
  [Try the check-in](internal-plan-rehearsal.md#check-in-after-the-first-base-week).
- **Continuing the opening base block.** The runner reviews each completed
  week before choosing the next one. For J, keep both ordinary outings at
  20 minutes and his usual walk breaks. After comfortable longer outings
  of 22, 24 and 26 minutes, suggest 24 or let him hold at 26. Ask how that
  week felt before offering growth again. Returning to a duration he has
  already completed comfortably does not count as a new increase. If he
  misses the planned 26 for travel, the last comfortable 24 is the reference.
  Preserve the missed outing and leave the other days alone.
- **Reviewing the balance of the week.** When the chosen longer outing has
  grown by ten comfortable minutes from the runner's original routine,
  review which of the other two days has room to grow. For J that is
  20/20/30. For someone starting their longer day at 35 minutes, the review
  falls at 45. They can keep their routine. Eligibility for a marathon plan
  still depends on its opening workouts, their training history and the
  available calendar.
- **Choosing a second day to build.** At 20/20/30, compare keeping 70
  minutes with adding two easy minutes to either ordinary outing for 72.
  Name the day, show both dated schedules and keep the runner’s usual walk
  breaks. If only the new 22 feels unusually hard or is missed for travel,
  offer its previous 20 and keep the longer day at 30. Record the actual
  reason. When 22 is comfortable, the runner can keep that week or choose
  to build the **same** day toward the three-day completion plan’s
  30-minute easy outing. A comfortable report and explicit acceptance
  precede each increase. Use the existing lighter-week approach after
  three gains, stop at 30, and compare the rest of the week separately.
  These are provisional choices in Marathoner’s internal rehearsal.
- **First runs.** A runner with no recent running, or someone who has tried a
  few outings and chooses an easy start, can rehearse a first week without a
  race date. They confirm they can comfortably walk for the proposed outing
  and choose three spaced days. The suggested outing is five minutes walking,
  four repetitions of one minute running easily and two minutes walking,
  then five minutes walking. Those 22 minutes include four running minutes.
  The development rehearsal also accepts a familiar rhythm, keeping complete
  intervals within those same time budgets. A difficult week can lead to
  fewer repetitions. A travel miss can lead to a repeat. If all three dates
  passed with zero outings, the runner can confirm walking comfort and
  review the same workouts on fresh dates. A symptom report pauses the
  recommendation. [Try the first run/walk week](internal-plan-rehearsal.md#first-runwalk-week).
- **First marathon after base building.** Draft the three-day finish-focused
  block around a runner who consistently runs or run/walks three days each
  week. Two comfortable outings take 30 minutes each. On their chosen
  long-run day, an hour is familiar every other week. For the opening
  preview, use 30, 30 and 60 minutes in the longer week. In the lighter
  week, keep the two 30-minute outings and the runner's usual shorter easy
  outing. Test the progression through peak training, recovery and taper,
  and the full calendar it requires, before setting eligibility thresholds.
- **Building toward both opening weeks.** With Monday at 20 minutes,
  Wednesday (the longer day) at 30 and Saturday at 30, the runner has an
  80-minute base week. The longer opening totals 120 minutes. If they
  confirm a familiar 30-minute Wednesday for the lighter opening, it totals
  90. Until they identify that shorter outing, show the two known 30s and
  leave the total open. Displaying or scheduling a target keeps it separate
  from a comfortable completion on that date.
  After a comfortable report, suggest 22 on Monday first. They can hold
  their week or choose to build Wednesday instead. In that case preview
  32 and the following familiar 30 together. After reporting both weeks
  comfortable, they may choose 32 again or preview 34 for the next longer
  Wednesday. Travel and unusual difficulty retain their own dated outcomes.
  One comfortable longer week followed by its comfortable lighter week
  establishes familiarity with the opening rhythm. Match all six reports
  against the runner’s actual weekdays and targets. Show the dates so a
  runner can tell how recent that experience was. A subsequent travel miss
  keeps its own outcome and preserves the earlier pair. Before offering a
  race plan, establish its full calendar, including recovery and taper.
  An undated runner can keep working on their base.
- **Starting the 20-week plan on a fifth day.** Use a weekly total the
  runner has shown they can repeat. Keep the first five-day week close to
  that total by splitting an ordinary easy run across its usual day and
  the new available day. Preserve the long run's weekday and distance.
  For example, in a familiar 30-mile week, a six-mile easy run becomes
  four easy miles on its usual day and two easy miles on the fifth day.
  Show both outings and the 30-mile total in the opening preview. If the
  runner is also new to faster work, prescribe all five runs at an easy
  effort that first week. Once they say five days feels manageable and
  opt in to faster running, preview brief faster stretches within the
  familiar four-mile run.
  That run still totals four miles, the new two-mile day stays easy,
  and the week still totals 30 miles.
- **Established routine.** A runner reports 30 miles in each of the last four
  weeks, wants to keep seven days, and describes a usual nine-mile long run
  with one recent 16-miler. For a maintenance week, a candidate split of
  3, 4, 3, 4, 3, 4 and 9 miles totals 30. It preserves frequency and the
  typical long outing. The 16-mile outlier supplies context. It does not set
  next week's long-run target. If the runner chooses five days, show the
  usual distances on those five days first and total them. Let the runner
  request a comparison that keeps 30 miles. Show each outing's usual miles,
  proposed miles and difference, alongside both weekly totals. Check each
  proposed distance against repeatable runs, weekday time limits and recovery
  spacing. If 30 miles cannot fit, explain which constraint prevents it.
  Opening the comparison leaves the current plan in place until approval.
  The runner can start the 24-mile week and save 30 miles per week as a
  goal. Show the current weekly target and saved goal separately on reload.
  Completing all five prescribed runs earns full credit at 24 miles.

  The [seven-day demo](internal-plan-rehearsal.md#keep-a-familiar-seven-day-week)
  offers this exact maintenance week after the runner confirms the last
  four weeks, the familiar split and comfortable recovery. The opening and
  any repeat start on the next available Monday, including today. Training
  Check shows actual miles separately from completed, linked runs. A single
  confirmed travel miss can lead to the same week after recovery. A hard
  report, unresolved links or multiple misses hold the repeat for review.
  A repeat never increases mileage or enrolls the runner in a race plan.

  In this example the seven distances run from Monday through Sunday. The
  runner drops Monday and Friday, both three-mile runs. These are example
  distances for a runner whose recent history and schedule support either
  five-day option.

  | Run day | Usual distance on five days | Keep 30 miles | Change |
  | --- | ---: | ---: | ---: |
  | Tuesday | 4 mi | 6 mi | +2 mi |
  | Wednesday | 3 mi | 4 mi | +1 mi |
  | Thursday | 4 mi | 6 mi | +2 mi |
  | Saturday | 4 mi | 5 mi | +1 mi |
  | Sunday | 9 mi | 9 mi | 0 mi |
  | **Weekly total** | **24 mi** | **30 mi** | **+6 mi** |

### Five-day opening rehearsal

The [development preview](internal-plan-rehearsal.md#try-a-five-day-opening)
shows how the runner's usual mileage compares with the five required
outings. Once the runner chooses an opening, their log shows how many
miles they actually ran, including any optional outings.

| Starting week | What the runner can compare | What stays familiar |
| --- | --- | --- |
| Four days, 30 repeatable miles | Split a six-mile Tuesday into four on Tuesday and two on Wednesday. All five outings together still total 30. | Thursday and Saturday stay at six miles each. The runner keeps their 12-mile Sunday. |
| Seven days, 30 repeatable miles | Remove the two three-mile days. The remaining five total 24. The runner can also inspect the 30-mile redistribution above and see any weekday that exceeds its limit. | Both five-day options keep the usual nine-mile Sunday. A single historical 16-miler does not move that target. |

The four-day runner's 30-mile opening is an authored example. The founding
group's 25, 28, 31 and 35 miles describe a build across four weeks. They do
not establish a repeatable 35-mile week or supply a universal entry threshold.
All five required outings in these examples are easy. An extra easy run
contributes its actual miles, and an unrun optional day costs no completion
credit. See the [worked credit examples](#five-day-weekly-credit).

Choosing an opening practices one week. The runner can separately inspect
the full calendar below. Completing five outings alone does not establish
that the new rhythm felt manageable or that the runner wants faster work.

### First Training Check after trying five days

This development rehearsal looks at the opening week once. Ask two
questions separately. How did the five-day schedule feel? Would the runner
repeat it? Five completed runs alone cannot answer either question. A
missing report, a missed required run, an unusually hard week or reluctance
to repeat the schedule keeps the runner on the hold option. Show the dates,
distances and Sunday long run before they decide. Holding the week carries
no obligation to complete it if their circumstances change.

| Practice runner | What they can compare after a comfortable, repeatable week |
| --- | --- |
| Split four days into five at 30 miles | Keep every run easy, or expressly opt in to short pickups inside the usual four-mile Tuesday. Both choices total 30 miles and keep the 12-mile Sunday. A time goal does not select faster work. |
| Kept five familiar days totaling 24 miles, with a 30-mile goal | Keep the week or choose one ordinary outing to grow by one mile. For example, four miles becoming five makes a 25-mile week and leaves the nine-mile Sunday alone. At ten elapsed minutes per mile, that Thursday would take 50 minutes. With a firm 45-minute limit the four-mile outing fits and that increase does not. |

**Optional Tuesday workout.** For this first rehearsal the owner chose
four 20-second pickups. Start and finish at an easy effort. During each
pickup, run at a controlled effort you feel you could repeat. Jog easily
for at least 90 seconds between pickups and longer if you need it. All
of this fits inside the usual four miles. The runner can leave out a
pickup, keep the run entirely easy or try faster work later. Ask how
this outing felt before suggesting any more faster work. The [research
notes](#evidence-behind-the-choices) give the source comparisons and
limits of the evidence for this unreviewed draft.

Extra outings count toward what the runner actually did. For example, 24
required miles and six optional miles make 30 actual miles. The runner's
chosen next week still starts at 24. Previewing a change leaves it there.
Acceptance affects only the upcoming practice week. Keep the race choice,
the opening-week log and the longer-term goal intact. Use the next dated
check-in to decide whether the runner can repeat or build on that week.

In the saved 25-mile example, Wednesday is four miles and Sunday remains
nine. Training Check uses dated runs from the approved week. An unlinked
Wednesday entry needs the runner’s confirmation even if it is exactly four
miles. A saved confirmation can credit one run on return, and a later
entry cannot silently replace it. An off-day run contributes actual miles.
A blank log leaves Wednesday unreported until the runner confirms an outing
or explicitly marks it skipped. A hard completed outing still earns its
completion credit. Effort and recovery can be reported separately. This
check gathers evidence for a later decision.

The full-week review applies those rules to Tuesday, Wednesday, Thursday,
Saturday and Sunday. Completing all five plus an optional two-mile Monday
gives 5/5 and 27 actual miles. Skipping the four-mile Wednesday and running
two optional miles on each of Monday and Friday gives 4/5 and 25 actual
miles. Each row shows its target, distance recorded on that date, and
the runner’s outstanding check-in information.

For the following week, five comfortable completions and a repeatable
schedule support a choice between 25 miles and 26. The extra easy mile
goes on a Tuesday, Wednesday or Thursday the runner chooses after
checking time and recovery spacing. Sunday stays at nine. The time
estimate uses this example runner’s ten-minute elapsed mile. A one-off
travel miss supports repeating the same schedule when the runner can
resume it. A confirmed shorter outing still earns completion credit.
If it fell short at the precision shown in Training Check, ask what distance was
repeatable before offering either schedule. An extra outing cannot fill
that gap. A pain report, unresolved recovery or continuing scheduling
conflict also calls for review. These options apply to this worked
five-day example.

### Five-day 20-week rehearsal

The worked calendar starts a runner who can comfortably repeat 30 miles per
week and a regular 12-mile Sunday. Splitting Tuesday's six easy miles into
four on Tuesday and two on Wednesday lets the runner try five days without
also increasing distance. Weeks one and two have the same distances. The
later weeks show what the plan would ask if training goes well. A runner
can keep all their training runs easy through taper.

**Why these demands are worth testing.** The B.A.A. describes its Level Two
as averaging five running days, starting around 30 miles per week, peaking
around 45, and reaching 18–20 miles on long runs. Its plan also includes
faster workouts. Higdon's four-day Novice 2 provides another example of a
20-mile long run three weeks before race day. These are comparisons for
weekly volume and time commitment. Neither source validates Marathoner's
original all-easy schedule or predicts a finish. Its distances and cutback
weeks still need independent review.
[B.A.A. training plans, Level Two](https://www.baa.org/races/boston-marathon/info-for-athletes/boston-marathon-training/)
and [Higdon's Novice 2](https://www.halhigdon.com/training-programs/marathon-training/novice-2-marathon/).

**The draft calendar.** The example opens Monday, January 4, 2027. Each
number below is miles. The final Sunday is the race and is excluded from
training mileage and weekday time estimates.

| Week | Phase | Tue | Wed | Thu | Sat | Sun | Training miles |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | Opening | 4 | 2 | 6 | 6 | 12 | 30 |
| 2 | Build | 4 | 2 | 6 | 6 | 12 | 30 |
| 3 | Build | 4 | 3 | 6 | 6 | 13 | 32 |
| 4 | Recovery | 4 | 2 | 5 | 5 | 10 | 26 |
| 5 | Build | 4 | 3 | 6 | 6 | 13 | 32 |
| 6 | Build | 5 | 3 | 6 | 6 | 14 | 34 |
| 7 | Build | 5 | 3 | 7 | 5 | 15 | 35 |
| 8 | Recovery | 4 | 3 | 5 | 5 | 11 | 28 |
| 9 | Build | 5 | 3 | 7 | 5 | 15 | 35 |
| 10 | Build | 5 | 4 | 7 | 5 | 16 | 37 |
| 11 | Build | 5 | 4 | 7 | 5 | 17 | 38 |
| 12 | Recovery | 4 | 3 | 6 | 5 | 13 | 31 |
| 13 | Build | 5 | 4 | 7 | 5 | 17 | 38 |
| 14 | Build | 5 | 4 | 7 | 6 | 18 | 40 |
| 15 | Build | 6 | 4 | 8 | 5 | 19 | 42 |
| 16 | Recovery | 5 | 3 | 6 | 5 | 14 | 33 |
| 17 | Build | 5 | 4 | 7 | 5 | 20 | 41 |
| 18 | Taper | 4 | 3 | 6 | 4 | 14 | 31 |
| 19 | Taper | 4 | 3 | 5 | 3 | 9 | 24 |
| 20 | Race | 3 | 2 | 3 | 2 | 26.2 race | 10 |

The owner chose a 42-mile busiest week for this rehearsal. Week 15 has
the longest weekday run, eight miles on Thursday, April 15. The longest
training run comes after the recovery week, on Sunday, May 2 in week 17.
It is 20 miles, three weeks before the May 23 race. At this runner’s
ten-minute elapsed pace, those two outings take about 80 and 200 minutes.

A 60-minute Thursday limit fits the six-mile opening exactly. It conflicts
in weeks 7, 9, 10, 11, 13, 14, 15 and 17. A runner setting a 70-minute
limit would have just the April 15 conflict. Where pace is unknown, a
distance-based time check stays unresolved. Race-day availability is a
separate question. The fixtures cover the Sunday long run and Sunday race
shown here. A different race weekday needs a calendar that covers it.

**What the first week tells us.** The seven-day example has repeated 30
miles per week and usually runs nine on Sunday. The runner can have that
weekly base and still be three miles short of this opening Sunday. A
one-off 16-miler does not close that gap. Choosing the five familiar
outings gives the runner 24 planned miles now and leaves 30 available
as a longer-term goal. Exploring this calendar leaves that choice and any
logged optional miles intact. An optional outing never supplies evidence
by itself that this runner can repeat a longer Sunday.

The [personal emulator walkthrough](internal-plan-rehearsal.md#try-the-personal-five-day-marathon-calendar)
checks that opening against the saved profile, the runner’s repeatable
distances and the most recent approved five-day base week. It supports the
Sunday calendar immediately following that week. A later race needs more
base training. On acceptance, the original plan is archived and all earlier
run links remain intact. Saving a weekly report alone preserves the schedule.
The first report can lead to an optional change to the second Tuesday only.
The runner can stay all easy through race day.

**Opting in later (#1043).** If the first invitation expires or the
runner declines, **Try faster running** remains collapsed inside eligible
weekly reports. A later introduction needs five verified outings, a
comfortable repeatable week and another ordinary build week ahead. The
eligible reviews are weeks 2, 5, 6, 9, 10, 13 and 14. Keep the accepted
distances by weekday slot, including when a Thursday moved to Friday.
Check the new dates and time limits, protect skips and require approval
before Tuesday. Recovery, peak, taper and race weeks stay unchanged.
Each introduction has at most one adjacent follow-up. Ask about the
stretches even if the next week must stay easy.

**Pace references (#1044).** Store optional self-reported observations
with the weekly report. Show the range of the two measured paces only
for comparable controlled 20-second stretches on distinct days within
56 days of the proposed workout. Explain which dates supplied it. A
single observation, expired context or missing confirmation leaves
guidance by feel. Keep a representative race pace separate and preserve
the finish goal. Neither selects faster work. Approval fixes the evidence
in that workout’s notes. The eight-week window is a provisional product
decision. It has no professional validation.

**After the first pickups (#1041).** On the personal five-day calendar,
ask about the four stretches separately from the week. A linked run gives
distance credit. It cannot tell us whether someone did the stretches or
could comfortably repeat them. Someone who kept it easy, tried only some
or left an answer open can save their report without adding faster work.

When week two felt comfortable and repeatable, compare the original 32 easy
miles with one of these optional 30-mile weeks. Only an explicit choice
changes the calendar. Each version starts and finishes easy, with at least
90 seconds of easy jogging between controlled 20-second stretches.

| Runner feedback | Week 3 Tuesday, inside four miles |
| --- | --- |
| All four controlled and comfortably repeatable | Offer five stretches |
| Too hard or not comfortably repeatable | Offer two stretches |

Both previews keep Wednesday at two miles and Sunday at twelve. Week four
and later targets stay in place. These repetition counts are provisional
product choices for the emulator. Five is the owner's choice for the next
step. Two is a smaller practice example, pending review.

Require all five completed, linked prescriptions and a still-available
Tuesday. A hard effort recorded on the pickup run itself allows only the
reduced option with matching feedback. Other hard efforts, symptoms,
unresolved links, shortened outings or a planned skip in week two or three
block the offer. The separate easier-week review below remains available
when its own conditions apply.

**Travel and recovery in the five-day emulator (#1037).** These are
provisional product choices for this calendar. They have no independent
methodology approval.

- The runner can plan a skip for an upcoming easy run before race week.
  Plan shows the skip and excludes it from required runs and mileage.
  A planned skip in either opening week prevents a new pickup invitation.
  A pickup already chosen stays on Tuesday.
- A Thursday easy run can move to Friday with confirmation that the runner
  has time and accepts the spacing through Sunday. Friday must be free,
  fit any saved limit and fall at least three weeks before the race. This
  keeps the longest scheduled streak at three days. Protect long runs,
  pickups and race week. Reuse the original workout ID on the new date.
- In the weekly review, require a hard-week answer, at least two linked
  efforts harder than expected and known effort for each remaining
  completed prescription. An unconfirmed distance, a shortened or missing
  outing, ambiguous links or reported pain prevents the mileage offer.
  Optional miles and planned skips cannot supply evidence of difficulty.
- Before next Tuesday, preview capping each increase at the corresponding
  completed slot’s distance. Leave skipped slots and already shorter runs
  alone. Show the dates, changed distances, new total and next review.
  Apply the version 1 hold only with explicit approval. Keep later weeks
  unchanged. This rehearsal excludes the introductory week, planned
  recovery weeks, the week 17 peak, taper and race week from replacement.

The [four-to-five comparison](internal-plan-rehearsal.md#compare-four-days-with-a-fifth-day-on-the-same-mileage)
also reaches this calendar from a four-day profile or completed base week.
It checks the specific 6/6/6/12 example against all 20 weeks, including
Wednesday limits, consecutive days and dated exceptions. Other familiar
splits retain the four-day comparison or a base week. Approval records
how this runner entered the calendar and preserves their reported
frequency. Training Check uses the actual five outings for the first
report. The ordinary five-day entry requirements stay in place.

### Four-day 20-week rehearsal

The [signed-in emulator walkthrough](internal-plan-rehearsal.md#use-a-personal-four-day-calendar-in-the-local-emulator)
uses the eight draft calendars. Each needs Tuesday, Thursday, Saturday and
Sunday availability, a Sunday long run and a Sunday race. A different
schedule is a calendar mismatch. A runner can keep their preferred long
day in an undated base week. The one-mile transfer is an optional preview
that stays within the saved weekly and longest distances.

Training Check shows four weeks of Track evidence alongside the runner's
own answers, including pre-signup running. A logged distance cannot tell
us how a run felt. The runner confirms repeatable distances and recovery.
A planned lighter Sunday can count. One travel miss in an established
routine can be followed by a comfortable return. An unanswered week or
a pattern still being built leaves the base option available. These are
provisional product rules for this rehearsal.

This is a fictional calendar for reviewing the four-day option in
[#905](https://github.com/marathoner-app/marathoner/issues/905). The runner
already comfortably repeats 30 miles on Tuesday, Thursday, Saturday and
Sunday, including a weekly 12-mile Sunday. Saturday followed by Sunday is
part of their usual routine. They choose easy effort. Their recent comparable
outings averaged 10 minutes per mile elapsed, including stops. Use that pace
to estimate time in this example. The owner chose one 20-mile peak. The
opening workload, intervening workouts and recovery weeks are draft choices.

Published four-day plans illustrate a range of peak demands. The B.A.A.
describes a four-day average, about 40 miles in peak weeks and 16–18 miles
for the longest outings. Higdon's four-day Novice 2 reaches a 20-mile long
run. In Marathoner's draft the long run builds through 17, 18 and 19 miles
in weeks 13–15. A shorter recovery Sunday precedes the 20-mile run in week
17, three weeks before the race. Miles move from the other runs to Sunday
in those build weeks, keeping the original weekly totals in both patterns.
[B.A.A. Level One](https://www.baa.org/races/boston-marathon/info-for-athletes/boston-marathon-training/)
and [Higdon Novice 2](https://www.halhigdon.com/training-programs/marathon-training/novice-2-marathon/).

Week one begins Monday, January 4, 2027. Each three-number cell lists
Tuesday, Thursday and Saturday miles in that order. The two patterns share
the Sunday long run and weekly total. Week 20 includes three easy outings
and the race on Sunday, May 23.

| Week | Focus | Similar-length runs | Longer Thursday | Sunday miles | Training miles |
| ---: | --- | --- | --- | ---: | ---: |
| 1 | Opening | 6 / 6 / 6 | 5 / 8 / 5 | 12 | 30 |
| 2 | Build | 6 / 6 / 6 | 5 / 8 / 5 | 13 | 31 |
| 3 | Build | 6 / 7 / 6 | 6 / 8 / 5 | 13 | 32 |
| 4 | Recovery | 5 / 6 / 5 | 5 / 7 / 4 | 11 | 27 |
| 5 | Build | 6 / 6 / 6 | 5 / 8 / 5 | 14 | 32 |
| 6 | Build | 6 / 7 / 6 | 6 / 8 / 5 | 14 | 33 |
| 7 | Build | 6 / 7 / 6 | 6 / 8 / 5 | 15 | 34 |
| 8 | Recovery | 6 / 6 / 5 | 5 / 7 / 5 | 12 | 29 |
| 9 | Build | 6 / 7 / 6 | 6 / 8 / 5 | 15 | 34 |
| 10 | Build | 6 / 7 / 6 | 6 / 8 / 5 | 16 | 35 |
| 11 | Build | 7 / 7 / 6 | 6 / 9 / 5 | 16 | 36 |
| 12 | Recovery | 6 / 6 / 5 | 5 / 7 / 5 | 13 | 30 |
| 13 | Build | 6 / 7 / 6 | 6 / 8 / 5 | 17 | 36 |
| 14 | Build | 7 / 7 / 6 | 6 / 9 / 5 | 18 | 38 |
| 15 | Busiest week | 7 / 7 / 6 | 5 / 10 / 5 | 19 | 39 |
| 16 | Recovery | 6 / 6 / 5 | 5 / 7 / 5 | 13 | 30 |
| 17 | Longest run | 6 / 6 / 6 | 5 / 8 / 5 | 20 | 38 |
| 18 | Taper | 6 / 6 / 5 | 5 / 7 / 5 | 14 | 31 |
| 19 | Taper | 5 / 5 / 4 | 4 / 6 / 4 | 9 | 23 |
| 20 | Race | 4 / 3 / 2 | 3 / 4 / 2 | 26.2 race | 9 |

**A 10-mile opening for the same weekly base.** A second runner comfortably
runs 30 miles on the same four days, including 10 every Sunday. Their
comparable runs also average 10 minutes per mile elapsed. Their usual
other runs are seven, seven and six miles. Compare
the candidate below with that actual week at signup or in Training Check.
Check weekday distances, back-to-back days and time limits as well as the
Sunday outing. If the candidate fits, preview it with the runner's familiar
split first. A runner who still goes long every other week continues with
the base-building preview.

Use the following eight weeks for the 10-mile opening, then use weeks 9–20
from the table above. The weekly totals, recovery weeks and race date are
the same in both examples. The intervening Sunday distances differ so the
runner reaches 15 miles in week nine after a previous 14-mile outing.

| Week | Focus | Similar-length runs | Longer Thursday | Sunday miles | Training miles |
| ---: | --- | --- | --- | ---: | ---: |
| 1 | Opening | 7 / 7 / 6 | 6 / 8 / 6 | 10 | 30 |
| 2 | Build | 7 / 7 / 6 | 6 / 8 / 6 | 11 | 31 |
| 3 | Build | 7 / 7 / 6 | 6 / 8 / 6 | 12 | 32 |
| 4 | Recovery | 6 / 6 / 5 | 5 / 7 / 5 | 10 | 27 |
| 5 | Build | 7 / 7 / 6 | 6 / 8 / 6 | 12 | 32 |
| 6 | Build | 7 / 7 / 6 | 6 / 8 / 6 | 13 | 33 |
| 7 | Build | 7 / 7 / 6 | 6 / 8 / 6 | 14 | 34 |
| 8 | Recovery | 6 / 6 / 6 | 5 / 8 / 5 | 11 | 29 |

**What the preview shows.** The runner sees their familiar split first.
Here are the dated opening and busiest weeks for the similar-length pattern.
Times are elapsed estimates. The longest training run falls outside these
preview weeks for both runners.

| Run | 12-mile opening | 10-mile opening | Busiest week for both |
| --- | --- | --- | --- |
| Tuesday | Jan 5 · 6 mi · 60 min | Jan 5 · 7 mi · 70 min | Apr 13 · 7 mi · 70 min |
| Thursday | Jan 7 · 6 mi · 60 min | Jan 7 · 7 mi · 70 min | Apr 15 · 7 mi · 70 min |
| Saturday | Jan 9 · 6 mi · 60 min | Jan 9 · 6 mi · 60 min | Apr 17 · 6 mi · 60 min |
| Sunday long run | Jan 10 · 12 mi · 2 hr | Jan 10 · 10 mi · 1 hr 40 min | Apr 18 · 19 mi · 3 hr 10 min |
| Weekly total | 30 mi · 5 hr | 30 mi · 5 hr | 39 mi · 6 hr 30 min |

Switching to the longer-Thursday pattern shows 50, 80 and 50 minutes on
Tuesday, Thursday and Saturday in the 12-mile opening, or 60, 80 and 60
minutes in the 10-mile opening. Both show 50, 100 and 50 minutes in the
busiest week. The longest weekday commitment is **70 minutes** with the
similar-length split (first on January 21 or January 5, respectively) and
**100 minutes** with the longer Thursday (April 15). All four calendars
reach their longest training run on **Sunday, May 2** at
20 miles, an estimated 3 hr 20 min. Race week shows nine training miles
plus a 26.2-mile event.

**Rehearse the calendar before offering either pattern.**

- With a 90-minute Thursday limit and the example pace, all 20 weeks of
  the similar-length pattern fit that limit. The longer-Thursday pattern
  fits exactly on its nine-mile Thursdays. April 15 exceeds the limit by
  10 minutes. Show that date and preview the similar-length split for
  that week if the runner prefers to keep their longer Thursdays elsewhere.
- With the same distances but a different runner whose comparable elapsed
  pace is 12:30 per mile, a firm three-hour training window on Sundays
  conflicts on the eight Sundays listed below with the 12-mile opening.
  The 10-mile opening fits on February 21 at 14 miles (2 hr 55 min),
  leaving seven conflicts starting March 7. Each weekday split has the
  same Sunday conflicts as the other split for that opening.
  Check the race-day commitment separately. Before offering another plan,
  run its own fit check against this runner's base, schedule and race.
- Check that all four dates are available each week and respect the
  runner's familiar Saturday/Sunday pairing. Monday is free between Sunday
  and the next Tuesday throughout the build. A runner with different
  availability or recovery needs requires a fresh calendar check. If there
  is no comparable elapsed pace, request a representative timed run before
  claiming a firm limit fits.

| Week | Sunday in 2027 | Planned miles | Estimated elapsed time | Runner's limit |
| ---: | --- | ---: | --- | --- |
| 7 | Feb 21 | 15 | 3 hr 8 min | 3 hr |
| 9 | Mar 7 | 15 | 3 hr 8 min | 3 hr |
| 10 | Mar 14 | 16 | 3 hr 20 min | 3 hr |
| 11 | Mar 21 | 16 | 3 hr 20 min | 3 hr |
| 13 | Apr 4 | 17 | 3 hr 33 min | 3 hr |
| 14 | Apr 11 | 18 | 3 hr 45 min | 3 hr |
| 15 | Apr 18 | 19 | 3 hr 58 min | 3 hr |
| 17 | May 2 | 20 | 4 hr 10 min | 3 hr |

Compare elapsed seconds to the limit before rounding for display.

#### A 35-mile opening with a weekly 14-mile long run

This runner's familiar week is seven easy miles on Tuesday, Thursday and
Saturday, then 14 on Sunday. They comfortably repeat those four outings
and average 10 minutes per mile elapsed. Show that 35-mile opening first
and let them compare the compatible 30-mile starts. Check each weekday
individually. For example, the lighter 30-mile week with a 12-mile Sunday
can still call for eight miles on Thursday if they choose that split.

In this original example the busiest training week totals **41 miles**.
That figure is a candidate for reviewing workload and availability. Both
splits keep the weekly total, the chosen Sunday and its distance, with one
20-mile long run three weeks before the race. Each split lists Tuesday,
Thursday and Saturday in that order. All dates are in 2027.

| Week | Sunday | Focus | Similar-length runs | Longer Thursday | Sunday miles | Training miles |
| ---: | --- | --- | --- | --- | ---: | ---: |
| 1 | Jan 10 | Opening | 7 / 7 / 7 | 6 / 9 / 6 | 14 | 35 |
| 2 | Jan 17 | Build | 7 / 7 / 7 | 6 / 9 / 6 | 14 | 35 |
| 3 | Jan 24 | Build | 7 / 7 / 7 | 6 / 9 / 6 | 15 | 36 |
| 4 | Jan 31 | Recovery | 6 / 6 / 5 | 5 / 7 / 5 | 12 | 29 |
| 5 | Feb 7 | Build | 7 / 7 / 7 | 6 / 9 / 6 | 15 | 36 |
| 6 | Feb 14 | Build | 7 / 8 / 7 | 7 / 9 / 6 | 15 | 37 |
| 7 | Feb 21 | Build | 7 / 8 / 7 | 7 / 9 / 6 | 16 | 38 |
| 8 | Feb 28 | Recovery | 6 / 6 / 6 | 5 / 8 / 5 | 13 | 31 |
| 9 | Mar 7 | Build | 7 / 7 / 7 | 6 / 9 / 6 | 16 | 37 |
| 10 | Mar 14 | Build | 7 / 8 / 7 | 7 / 9 / 6 | 16 | 38 |
| 11 | Mar 21 | Build | 7 / 8 / 7 | 6 / 10 / 6 | 17 | 39 |
| 12 | Mar 28 | Recovery | 6 / 7 / 6 | 6 / 8 / 5 | 13 | 32 |
| 13 | Apr 4 | Build | 7 / 8 / 7 | 6 / 10 / 6 | 17 | 39 |
| 14 | Apr 11 | Build | 7 / 8 / 7 | 6 / 10 / 6 | 18 | 40 |
| 15 | Apr 18 | Busiest week | 7 / 8 / 7 | 6 / 10 / 6 | 19 | 41 |
| 16 | Apr 25 | Recovery | 6 / 6 / 6 | 5 / 8 / 5 | 14 | 32 |
| 17 | May 2 | Longest run | 7 / 7 / 6 | 6 / 8 / 6 | 20 | 40 |
| 18 | May 9 | Taper | 6 / 6 / 6 | 5 / 8 / 5 | 14 | 32 |
| 19 | May 16 | Taper | 5 / 5 / 4 | 4 / 6 / 4 | 10 | 24 |
| 20 | May 23 | Race | 4 / 3 / 2 | 3 / 4 / 2 | 26.2 race | 9 |

| Run | Familiar opening | Busiest training week |
| --- | --- | --- |
| Tuesday | Jan 5 · 7 mi · 70 min | Apr 13 · 7 mi · 70 min |
| Thursday | Jan 7 · 7 mi · 70 min | Apr 15 · 8 mi · 80 min |
| Saturday | Jan 9 · 7 mi · 70 min | Apr 17 · 7 mi · 70 min |
| Sunday long run | Jan 10 · 14 mi · 2 hr 20 min | Apr 18 · 19 mi · 3 hr 10 min |
| Weekly total | 35 mi · 5 hr 50 min | 41 mi · 6 hr 50 min |

With a longer Thursday, the other three runs take 60, 90 and 60 minutes
in week one and 60, 100 and 60 minutes in the busiest week. The longest
weekday on the familiar split is eight miles (80 minutes), first on
February 11. The longer Thursday reaches ten miles (100 minutes), first
on March 18. Either lighter opening takes 50 minutes less in the opening
week and 20 minutes less in the busiest week for this runner. All three
openings reach 20 miles on May 2 at an estimated 3 hr 20 min.

At this pace the familiar split fits a 90-minute Thursday limit throughout.
The longer-Thursday split fits exactly on nine-mile Thursdays. Only March
18 and April 1, 8 and 15 go over, each by 10 minutes. Preview the familiar
split in those four weeks if the other three days still fit, or offer it
throughout. Check recovery spacing across each changed week's boundaries.

A runner whose comparable elapsed pace is 12:30 per mile fits a three-hour
Sunday window in the opening week at 2 hr 55 min. Eleven later Sundays
conflict. The lighter openings also reach the 20-mile peak, so check the
whole calendar of any proposed alternative.

| Weeks | Sunday dates | Miles | Estimated time | Available |
| --- | --- | ---: | --- | --- |
| 3, 5, 6 | Jan 24, Feb 7 and Feb 14 | 15 | 3 hr 8 min | 3 hr |
| 7, 9, 10 | Feb 21, Mar 7 and Mar 14 | 16 | 3 hr 20 min | 3 hr |
| 11, 13 | Mar 21 and Apr 4 | 17 | 3 hr 33 min | 3 hr |
| 14 | Apr 11 | 18 | 3 hr 45 min | 3 hr |
| 15 | Apr 18 | 19 | 3 hr 58 min | 3 hr |
| 17 | May 2 | 20 | 4 hr 10 min | 3 hr |

#### A 40-mile opening with a weekly 16-mile long run

This runner regularly completes eight easy miles on Tuesday, Thursday and
Saturday and 16 on Sunday. They report that the week is comfortable to
repeat and their comparable runs take 10 minutes per mile elapsed. Offer
their familiar 40-mile opening first. Let them compare the lighter 35-
and 30-mile openings and the longer-Thursday split when the individual workouts,
recovery spacing, full calendar and race date fit. Show their current week
beside each choice so they can see where the miles change.

The owner chose some weekly mileage growth for this option. This example
builds to 44 miles in week 15, including a 19-mile Sunday. After a recovery
week, week 17 totals 43 miles with the single 20-mile training run. The
44-mile figure is a draft workload for this starting point. Both splits
use the same four days as the other examples, including the runner's
familiar Saturday/Sunday pairing and a free Monday across week boundaries.

| Week | Sunday in 2027 | Focus | Tue / Thu / Sat, similar lengths | Tue / Thu / Sat, longer Thursday | Sunday miles | Training miles |
| ---: | --- | --- | --- | --- | ---: | ---: |
| 1 | Jan 10 | Opening | 8 / 8 / 8 | 7 / 10 / 7 | 16 | 40 |
| 2 | Jan 17 | Build | 8 / 8 / 8 | 7 / 10 / 7 | 16 | 40 |
| 3 | Jan 24 | Build | 8 / 9 / 8 | 8 / 10 / 7 | 16 | 41 |
| 4 | Jan 31 | Recovery | 6 / 7 / 6 | 5 / 8 / 6 | 13 | 32 |
| 5 | Feb 7 | Build | 8 / 8 / 8 | 7 / 10 / 7 | 16 | 40 |
| 6 | Feb 14 | Build | 8 / 8 / 8 | 7 / 10 / 7 | 17 | 41 |
| 7 | Feb 21 | Build | 8 / 9 / 8 | 8 / 10 / 7 | 17 | 42 |
| 8 | Feb 28 | Recovery | 7 / 7 / 6 | 6 / 8 / 6 | 14 | 34 |
| 9 | Mar 7 | Build | 8 / 8 / 8 | 7 / 10 / 7 | 17 | 41 |
| 10 | Mar 14 | Build | 8 / 8 / 8 | 7 / 10 / 7 | 18 | 42 |
| 11 | Mar 21 | Build | 8 / 9 / 8 | 8 / 10 / 7 | 18 | 43 |
| 12 | Mar 28 | Recovery | 7 / 7 / 7 | 6 / 9 / 6 | 14 | 35 |
| 13 | Apr 4 | Build | 8 / 8 / 8 | 7 / 10 / 7 | 18 | 42 |
| 14 | Apr 11 | Build | 8 / 9 / 8 | 8 / 10 / 7 | 18 | 43 |
| 15 | Apr 18 | Busiest week | 8 / 9 / 8 | 7 / 11 / 7 | 19 | 44 |
| 16 | Apr 25 | Recovery | 7 / 7 / 6 | 6 / 8 / 6 | 14 | 34 |
| 17 | May 2 | Longest run | 8 / 8 / 7 | 7 / 9 / 7 | 20 | 43 |
| 18 | May 9 | Taper | 7 / 7 / 6 | 6 / 8 / 6 | 14 | 34 |
| 19 | May 16 | Taper | 5 / 5 / 5 | 4 / 7 / 4 | 10 | 25 |
| 20 | May 23 | Race | 4 / 3 / 2 | 3 / 4 / 2 | 26.2 race | 9 |

**What the runner compares.** At their reported pace, the familiar start
takes 6 hr 40 min in week one and 7 hr 20 min in the busiest week.
The 35-mile route opens at 5 hr 50 min and peaks at 6 hr 50 min.
Either 30-mile opening takes 5 hr in week one and peaks at 6 hr 30 min.
The similar-length split on each route works out as follows.

| Run | 40-mile opening | Busiest week for this route |
| --- | --- | --- |
| Tuesday | Jan 5 · 8 mi · 80 min | Apr 13 · 8 mi · 80 min |
| Thursday | Jan 7 · 8 mi · 80 min | Apr 15 · 9 mi · 90 min |
| Saturday | Jan 9 · 8 mi · 80 min | Apr 17 · 8 mi · 80 min |
| Sunday long run | Jan 10 · 16 mi · 2 hr 40 min | Apr 18 · 19 mi · 3 hr 10 min |
| Weekly total | 40 mi · 6 hr 40 min | 44 mi · 7 hr 20 min |

With the longer Thursday, the three shorter runs take 70, 100 and 70
minutes in week one and 70, 110 and 70 minutes in the busiest week.
The largest weekday commitment on the 40-mile route is 90 minutes
(first on Thursday, January 21) or 110 minutes (Thursday, April 15).
On either 30-mile route it is 70 or 100 minutes. Every route still asks
for 20 miles on May 2, estimated at 3 hr 20 min for this runner.

**Full-calendar fit.** With a firm 90-minute Thursday limit, the
similar-length split fits every week, including the nine-mile Thursdays.
The longer-Thursday split exceeds the limit on January 7, 14 and 21,
February 4, 11 and 18, March 4, 11 and 18, and April 1 and 8 (10 miles,
100 minutes each), and April 15 (11 miles, 110 minutes). Offer the
familiar split, or preview adjustments only in the affected weeks when
the rest of the calendar fits.

For a runner whose comparable pace is 12:30 per mile and who now has a
three-hour Sunday training limit, the 40-mile opening has 13 conflicts.
The 30-mile openings also exceed that limit later in the build. Offer
another authored plan only after checking it in full.

| Weeks | Sunday dates | Miles | Estimated time | Available |
| --- | --- | ---: | --- | --- |
| 1, 2, 3, 5 | Jan 10, 17, 24 and Feb 7 | 16 | 3 hr 20 min | 3 hr |
| 6, 7, 9 | Feb 14, 21 and Mar 7 | 17 | 3 hr 33 min | 3 hr |
| 10, 11, 13, 14 | Mar 14, 21 and Apr 4, 11 | 18 | 3 hr 45 min | 3 hr |
| 15 | Apr 18 | 19 | 3 hr 58 min | 3 hr |
| 17 | May 2 | 20 | 4 hr 10 min | 3 hr |

#### When two compatible openings fit different priorities

This runner usually does 6 / 6 / 6 / 14 miles (32 total) on the four
example days. They have also recently repeated 7 / 7 / 7 / 14 comfortably.
They prefer three similar-length outings before Sunday, and both full
calendars fit. Use the runner's usual week as the reference on screen.

| What the runner sees | Closer to your weekly miles | Keeps your usual Sunday long run |
| --- | --- | --- |
| Tue / Thu / Sat | 6 / 6 / 6 mi, as usual | 7 / 7 / 7 mi, one more each day |
| Sunday | 12 mi, two fewer | 14 mi, as usual |
| Opening week | 30 mi, two fewer | 35 mi, three more |
| Busiest training week | 39 mi in week 15 | 41 mi in week 15 |
| Longest weekday at 10:00/mi elapsed | 7 mi, 70 min | 8 mi, 80 min |
| Longest training run | 20 mi in week 17 | 20 mi in week 17 |

Give each choice the same action to review its dated schedule. Opening a
preview leaves the existing plan in place. With approval, record the
runner's choice of priority on that plan for future Training Checks.
The 30-mile opening with a 10-mile Sunday remains
available if eligible, but the 12-mile opening is closer to this runner's
usual Sunday at the same weekly total and preserves all three shorter runs.

If this runner then sets a firm 75-minute Thursday limit at the example
pace, the 35-mile route's eight-mile Thursdays exceed it, first on
February 11 in week six. The similar-length 30-mile route fits throughout.
Show any feasible adjustment to the 35-mile route for approval. Compare
only schedules that fit when presenting the two choices.

#### Remembering the long-run choice in Training Check

The runner approved the 35-mile opening to keep their Sunday long run.
Before week six starts they add a 75-minute Thursday limit. Tuesday can
accommodate 80 minutes at their reported elapsed pace of 10:00 per mile.
Training Check uses their saved preference to preview a swap for week six.

| Date | Current | Proposed |
| --- | --- | --- |
| Tue, Feb 9 | 7 mi · 70 min | 8 mi · 80 min |
| Thu, Feb 11 | 8 mi · 80 min | 7 mi · 70 min |
| Sat, Feb 13 | 7 mi · 70 min | 7 mi · 70 min |
| Sun, Feb 14 | 15 mi · 150 min | 15 mi · 150 min |
| Weekly total | 37 mi | 37 mi |

Preserving Sunday means keeping that week's 15-mile prescription. The
runner's opening 14-mile Sunday and the shorter recovery Sundays each
keep their place in the progression. If only February 11 is affected,
show the change for that week. A recurring limit affects seven Thursdays
on February 11 and 18, March 11 and 18, and April 1, 8
and 15. In each of those weeks the Tuesday/Thursday swap fits and
preserves the Sunday prescription. Check the runner's remaining schedule,
including recovery across week boundaries, and offer the affected weeks
first. Show a recurring swap if the runner prefers it and it fits. Move
only upcoming workouts. Declining the preview keeps the approved plan.

If the same runner later has only three hours available on Sundays,
April 11 fits exactly at 18 miles. April 18 needs 190 minutes for 19 miles
and May 2 needs 200 minutes for 20 miles. Explain those two conflicts
before proposing any change to Sunday. If another long-run day fits the
whole schedule, show its dates, distances and the impact on adjacent
workouts. If no feasible rearrangement exists, explain the remaining
options and review any change of plan with the runner. A scheduling
preference still leaves the existing symptom and recovery rules in force.

#### Remembering the weekly-mileage choice in Training Check

The same runner instead approved the 30-mile opening with a 12-mile
Sunday because it was closer to their usual weekly mileage. In week six
the prescribed total is now 33. Before Tuesday's run, they report that
Thursday, February 11 has room for only 60 minutes. They feel recovered,
can comfortably run seven easy miles on Tuesday, and their elapsed pace
is 10:00 per mile. Show the change before approval.

| Week-six workout | Scheduled | Tuesday has 70 min | Tuesday also limited to 60 min |
| --- | ---: | ---: | ---: |
| Tue, Feb 9 | 6 mi | 7 mi | 6 mi |
| Thu, Feb 11 | 7 mi | 6 mi | 6 mi |
| Sat, Feb 13 | 6 mi | 6 mi | 6 mi |
| Sun, Feb 14 | 14 mi | 14 mi | 14 mi |
| Weekly total | 33 mi | 33 mi | 32 mi |

In both cases Saturday has 60 minutes available and Sunday has 140.
With room on Tuesday, propose swapping the six- and seven-mile easy
outings. With Tuesday also capped at 60 minutes, the four days can
accommodate at most 32 miles at the runner's pace. Show the one-mile
reduction on Thursday and the available time on each day. Leave the choice
with the runner. On acceptance, evaluate completion against the approved
distances. The following week keeps its scheduled 34 miles. Declining
either preview preserves the active revision.

### Example acceptance cases

| Given | Expected outcome |
| --- | --- |
| A runner comfortably repeats 6 / 7 / 7 / 13 miles across the four example days, totaling 33. They confirm that 13 miles is their repeatable long run. Their race horizon, recovery spacing and availability fit both 30-mile openings, including the 20-mile peak. They prefer three similar-length runs outside Sunday. | Offer the authored 30-mile week of 6 / 6 / 6 / 12 first. Both lighter options total 30, but Sunday at 12 is closer to their usual 13 than Sunday at 10. Show the changes by day (0, −1, −1, −1 miles) and the three-mile change in weekly total. Let them compare the compatible 10-mile opening. Use the same result at signup and in Training Check. The 35-mile route calls for a 14-mile opening beyond the repeatable distance they reported. |
| The same runner enters a new hard three-hour limit on training Sundays and comparable elapsed runs average 12:30 per mile. | Every rehearsed four-day route exceeds the limit on the 20-mile training day. Show the actual conflicts and check other authored options in full. If none fits, keep the race goal and offer appropriate base or maintenance work. |
| A runner regularly ran 10 miles on Sundays before a trip. Their last four Sundays were 10 miles, a confirmed travel miss, then 10 and 10 miles, both of which felt normal. The plan opens with 10 miles. | At signup or in Training Check, use the established weekly routine and the comfortable return to offer the preview if the other entry and calendar checks pass. Keep the travel Sunday missed. |
| A four-day plan opens with a 10-mile long run. One runner reports Sunday runs of 10, 10, 7 and 10 miles, including a planned recovery Sunday, and feels comfortable repeating that workload. Another usually alternates 12, 5, 12 and 5 miles on Sundays. | Offer the first runner the preview if the remaining entry and calendar checks pass. For the second, keep the plan as their goal and preview a base week to establish a weekly long run. Apply the same decision to an existing runner and a new runner reporting this history at signup. |
| A runner alternates 12-mile and four-mile Sundays. In their usual shorter week they run six miles Tuesday, six Thursday, four Saturday and four Sunday. Thursday is an upcoming easy run. | As an illustrative first base week, preview Thursday changing from six to five miles and Sunday from four to five. Tuesday and Saturday stay as scheduled. Show 20 miles before and after. Use the shorter week's total as the comparison. The one-mile transfer illustrates the preview and does not set the increment for other runners. |
| Two runners each average 30 miles across four days. One regularly runs long on Wednesdays. The other runs long every other Wednesday. Both want Wednesday as their long-run day. | If the other entry and calendar checks pass, offer the first runner the four-day preview. For the second, credit their recent running, keep the same goal and offer base building with weekly Wednesday long runs at a repeatable distance. Apply the same readiness check at signup and after base building. |
| A runner usually runs six miles on Tuesday, Thursday and Saturday, then 12 on Sunday. Another four-day pattern would put five, eight and five miles on those same three days. | Preview the familiar split first. Both example weeks total 30 miles and keep Sunday's 12-mile long run. If both full schedules fit, show each schedule's peak weekday commitment across all 20 weeks and let the runner choose. If a later Thursday exceeds their limit in only the second pattern, offer the first and identify the conflicting Thursday. |
| A runner wants four days. In a test schedule, week 14 has the most total training time, week 16 has the longest run, and week 12 has the longest weekday session, a 70-minute Thursday. | Show weeks 1 and 14 before approval and identify both individual peaks. If Thursday is capped at 60 minutes, flag week 12 even though both displayed weeks fit. Offer the four-day plan once a feasible arrangement fits the full block. If none fits, explain the conflict and offer a compatible path. |
| Zero recent miles, no race date, three nonconsecutive days, no device | A real first week with timed intervals and manual completion. Finishing a run/walk session records that session's outcome. Continuous 30 minutes and a measured 5 km are separate accomplishments. |
| A new runner describes two recent weeks of three comfortable run/walk sessions each. An existing runner followed that same pattern. Both say they could repeat it and feel ready for base building. | Offer both runners the same first base-building week for review. An existing runner who declines keeps their current plan. A runner who says they need more time can continue learn-to-run and check in again. |
| A runner usually runs three days. Across the last three weeks they ran 3, 2 and 3 times, missed the middle week's third run for travel, and feel comfortable and ready. | At signup or in Training Check, count the first and third weeks and offer the first base-building week for review. Leave the missed session in the history as missed. |
| J had a comfortable week before his travel break. After returning, he completes a shorter easy week, then a comfortable week of three 20-minute runs, then a second such week. | At signup and in Training Check, count zero qualifying weeks after the shorter week, one after the first full week and two after the second. Ask whether he feels ready. A yes opens the base-building preview. If he wants more time, keep his three 20-minute runs. Accepting the preview starts the base week. |
| A runner comfortably does 20 minutes on Monday, Wednesday and Saturday with a familiar run/walk rhythm. They choose Wednesday for their longer outing. | Preview 20 minutes on Monday, a slightly longer easy outing on Wednesday and 20 minutes on Saturday. Use the same run and walk intervals on all three days. After approval, the saved week matches the preview. |
| A runner reads the short explanation in their first base week, opens the comparison themselves the next week, then later views a mileage-based plan for the first time. | The first plan preview shows their own week in miles alongside the plan's opening workouts, even though they previously opened the comparison on demand. They can close the preview and continue their timed workouts. |
| A runner reviewing a time-based week wants to understand a distance-based alternative. Their workout history includes timed sessions with no recorded mileage. | Explain when each workout ends, why either target might fit, and how their walk breaks count. Keeping minutes preserves the approved week. Choosing miles opens a preview for approval. The comparison labels any estimates and leaves unknown distances blank. |
| A runner uses planned walk breaks during base building, meets the lower-mileage plan's entry demands, and wants to race with the same approach | Offer the run/walk option. Show planned walk breaks in the long-run and race-day instructions. Training Check credits the completed sessions toward the prescribed work. The runner can reach race day using run/walk throughout. |
| A runner has five days available, wants three runs per week and already handles the opening week's runs, including the longer outing | Offer the three-day completion option if the schedule allows its recovery spacing and the race horizon fits. Preview the peak time commitment. Training Check counts three prescribed runs as a full week. If the long run exceeds current capacity, offer base building with the same preferred frequency. |
| A runner chooses Tuesday, Thursday and Sunday. Sunday is their long-run day and Thursday has room for a longer easy run later in the plan. | Start both regular outings at 30 minutes. Keep Tuesday at 30, build Thursday gradually and preserve Sunday's alternating schedule. Before approval, show Thursday's peak minutes from the full schedule. If the runner chooses Tuesday to grow instead, update the weekday assignments and preview together. |
| In a test schedule, the runner caps Thursdays at 45 minutes. The only Thursdays exceeding the limit are 50 minutes in week 8 and 55 in week 12. | List both weeks. A 45-minute Thursday fits. If feasible, offer “Swap weeks 8 and 12” first. Tuesday takes the growing outing and Thursday the short one in just those weeks. Also offer “Swap every week” if those assignments fit the full plan. Preview the selected schedule before approval and verify its scope on reload. If Tuesday also has a 45-minute limit and no other day works, explain which workouts still conflict. With no Thursday limit, duration alone raises no Thursday conflict. |
| J usually runs on Thursdays and marks Thursday of week 8 unavailable for travel. Friday is available that week. | If Friday fits the workout and recovery spacing, preview Thursday’s run on Friday. Dismissing the preview keeps the original schedule. After approval and reload, week 8 Thursday is free, the run appears once on Friday, and week 9 returns to Thursday. |
| No other day fits J’s Thursday workout in week 8. | Explain the conflict and offer “Skip this workout.” Dismissing the offer keeps Thursday scheduled. Accepting it and reopening the plan shows a planned skip on that date. Week 9 retains every original workout, date and target. |
| One runner enters three minutes running and one minute walking. Another chooses run/walk without entering intervals. | Keep the first runner's three-minute run and one-minute walk. Offer the second runner the entry block's suggested rhythm. After approval and reload, each sees the rhythm they accepted in their workouts. Training Check uses the prescription for the completed session. |
| Two irregular easy outings and one unusually long effort | Use the repeatable outings and the runner's check-in for placement. One long effort cannot promote them. After an interrupted week, ask whether the log is complete before offering a repeat. |
| A runner consistently runs three days a week, goes long every other Wednesday and meets the other entry demands for the finish-focused plan. | Offer the three-day plan. Show the longer Wednesday and the shorter, easy Wednesday on the same three-day schedule. Completing all three prescribed outings in either week earns full run adherence. For a different plan that calls for weekly long runs, show building that rhythm as a base-building milestone. |
| A runner completes a first 5K, then establishes a consistent weekly routine and regular longer outings during base building. Another runner reports the same training at signup. | Credit the 5K as a milestone. Once the routine supports a marathon plan's opening weeks, offer both runners the same preview if the full block fits. If the race is too soon for any supported block, explain the date conflict and offer a later target while keeping an achievable week available now. |
| The completion plan fits today. A runner chooses the 20-week plan as their goal. Their recent long outings fit its opening week, but they have sustained its weekly volume for only one week. | Show the completion plan's opening week with a start option. For the saved goal, explain that consistency at the current volume is the next milestone and preview a repeatable base week. On reload, show the same goal. At a later check, if the entry demands and calendar fit, offer the 20-week opening week for approval. |
| A runner has comfortably sustained 30 miles per week for six weeks. Both marathon options fit their usual running days, volume and long run. | Offer the lower-mileage completion plan and the higher-mileage 20-week plan, show both opening weeks, and let the runner choose. Expect the same options on first install and after base building. |
| A runner logs 34, 35, 26 and 35 miles. The 26-mile week was a scheduled recovery week completed as planned. Their usual long runs fit the 20-week plan’s opening workouts. | At signup and in Training Check, count all four weeks toward consistency. Compare the four actual totals (130 miles) and recorded or reported long runs with the opening demands. Offer the plan preview when the remaining entry and calendar requirements also fit. |
| 30 miles over seven days with a recent 16-mile long run, repeated comfortably | If the runner wants seven days, evaluate a compatible high-frequency variant. Seven days says little about how many miles the runner wants to do. Offer maintenance if no race is chosen. Preview any change from 30 miles. |
| An experienced runner has sustained 55 miles across six days, has a race 20 weeks away and wants to keep six days | Compare the opening total, usual long outing and expected recovery of the higher-volume variant against that history. If it fits, offer direct entry. If the catalog has no matching variant, identify what it covers and offer an authored maintenance or lower-volume option for approval. |
| After a 5K programme, the founding group usually ran four days a week. Their final four base weeks totaled 25, 28, 31 and 35 miles, respectively, with long runs of roughly 10–15 miles during that month. The marathon plan began with five scheduled running days. | Preserve the weekly totals and check the proposed first long run against a distance the runner could repeat. Preview the move from four to five days, including the workout on the additional day. A runner who wants that schedule can accept it when it fits their availability. |
| A formerly high-mileage runner has a long break, or imports cover only the past weekend | Ask what training they have actually done recently. Preserve the distinction between a confirmed break and missing data. A former peak or empty sync cannot determine the first week. |
| A runner reports no recent running and selects a marathon eight weeks away | Say plainly that Marathoner cannot offer a marathon plan for that date. Explain the missing base and time for the race-specific build. Offer a learn-to-run week now, with a first 5K as a possible milestone and the option to choose a later marathon. Keeping the original event on the calendar does not create a race plan. |
| A measured four-mile outing took 60 minutes including walks and stops. The watch also reports 52 minutes of moving time. The event's published sweep pace is 13:44 per mile. | Show 15:00 per mile for this outing alongside the 13:44 requirement. Ask how the outing felt. If only moving time is available, accept manually entered elapsed time or leave the comparison pending. Keep the ordinary timed workouts on the schedule. |
| Several comparable measured outings average 14:30 per mile elapsed. The runner says these were at intended race effort. The event requires 13:44 per mile. | Explain that those outings averaged 46 seconds per mile slower than the course requires. Offer both choices in the same check. If the runner keeps the race, reassess after their next measured outing. Opening the alternative keeps their existing selection. With only one outing or only easy efforts, show the observations and wait for representative evidence. |

## What Training Check needs to decide

| Evidence, in priority order | Proposed response |
| --- | --- |
| Active safety concern | Suppress ordinary progression and follow the existing symptom response. |
| Incomplete history, unconfirmed skip, or conflicting reports | Ask one targeted question or keep the last agreed schedule. A missing watch, heart-rate sample, effort rating or sync cannot prove a missed workout. |
| A runner schedules a one-off skip because no other day fits | Keep the agreed following week. If recent runs feel comfortable and repeatable, continue as planned. If several recent runs felt unusually difficult, Training Check can explain that pattern and offer an easier week for approval. |
| In the four-day plan, the runner completes a prescribed eight-mile recovery Sunday after a prescribed 12-mile Sunday. | Mark the eight-mile long run complete, record eight actual miles and credit the weekly rhythm. There are no missing miles to make up. |
| One confirmed scheduling miss between two representative, comfortable learn-to-run weeks | Count both full weeks toward the checkpoint. If the runner feels ready, offer the base-building preview. |
| One longer outing missed for travel in the alternating three-day plan, with the rest of training feeling normal | For example, a runner comfortably completed 60 minutes and missed the planned 70 minutes. Keep the shorter outing on its original day. Offer 60 minutes on the next scheduled longer day and ask how it felt afterward before proposing further progression. Record the travel miss as missed. |
| J usually runs 20 minutes on three days. He confirms three weeks off for travel and says his first 20 minutes back felt unusually hard. | Preview a first week back on his usual three days, with shorter easy outings. If the 20-minute run already used one of this week’s days, credit it and shorten the remaining two. At the end of the week, ask how the runs felt and whether he could comfortably repeat them. If comfortable, offer a gradual increase toward 20 minutes for approval. If they still feel hard, offer to repeat or ease the week. Without his feedback, hold the shorter targets. |
| Other confirmed interruptions or repeated reports of unusual difficulty without a safety signal | Offer an appropriate repeat, hold or easier re-entry block. Explain the evidence and reassess the race horizon. Carry zero missed miles forward. |
| A runner tries five scheduled days at familiar weekly mileage for the first time | Ask how the five-day rhythm felt. If the week felt too demanding or feedback is missing, keep any increase on hold. If five days feels manageable, honor the runner’s effort preference. Keep an all-easy plan easy. When the runner opts in to faster work, preview introductory stretches within a familiar easy run at the same weekly mileage. Recent runs may support a separate mileage increase under the usual progression rules. |
| A runner chooses all easy runs and saves a four-hour goal. They revisit the plan midway through the 20 weeks. | Verify that every prescribed training run through the taper uses easy effort and that the goal and preference survive reload. A positive check-in or a new race result preserves that choice. If they later opt in, show the first changed workout for approval. Dismissing the preview keeps their all-easy schedule. |
| A runner new to faster work logs the introductory workout in the 20-week plan | Ask how the faster stretches felt and whether they could comfortably repeat them. If they felt controlled and repeatable, preview the next gradual step for approval. If they felt too hard, offer an easier version. With only a completion record, hold the faster work at the introductory level until the runner gives feedback. |
| A runner with a four-hour goal reports a race and measured controlled stretches. | Keep the goal, show the race separately and use only the two comparable pickup sessions for the eight-week reference. Check effort and repeatability before offering any increase. |
| Repeated measured outings at intended race effort show elapsed pace behind the published cutoff | Quantify the observed gap. Proactively offer both reassessment at the next measured outing and exploring a more generous cutoff. A change of race or plan requires the runner's approval. |
| The runner has an approved five-day, 24-mile week and a saved goal of 30 miles per week | Ask how repeatable the recent runs felt and which day has room to grow. When the evidence, weekday limits and recovery spacing support a step, preview one gradual increase on that day. Show the old and proposed distance and weekly total. Keep the current week and goal if the runner declines or no step fits. Apply an accepted increase only once. |
| Sessions completed as planned and current work feels repeatable | Continue the agreed block until its checkpoint. One easy outing or a completed calendar week is insufficient evidence for promotion. |
| Entry demands of the next block met across the required window and the runner confirms readiness | Offer a side-by-side preview of the current and proposed week. Advance on approval. If declined, retain the active revision and offer the next check-in. |

### Five-day weekly credit

Count a linked workout once for adherence. Count distinct recent training,
including credible unplanned runs, separately when estimating total load.
For a calendar with five required runs and two optional runs, calculate
weekly adherence from the required workouts. Add the actual distance of
each completed optional run to weekly mileage and Training Check's load.

| Example week with five required runs totaling 30 miles | Required runs completed | Actual miles |
| --- | --- | ---: |
| All five done, both optional runs skipped | 5/5 | 30 |
| All five done, one optional run logged at 2 miles | 5/5 | 32 |
| All five done, both optional runs logged at 2 miles each | 5/5 | 34 |
| One required 4-mile run missed, both optional runs logged at 2 miles each | 4/5 | 30 |

An imported easy run may add to total load even when the runner intentionally
skipped a different prescribed workout. Preserve that distinction across
duplicate imports, late-arriving records and retries. Specify boundary tests
for the first included and first excluded local dates of every lookback.

## Evidence behind the choices

London Marathon Events illustrates an introduction to changes of pace using
short stretches of faster running with easy jogging between them. Marathoner
uses that format as a reference for workout design. Its entry rule and
feedback check are beta product decisions.
[London Marathon Events on varying pace](https://www.londonmarathonevents.co.uk/london-marathon-events/training/ready-run-faster-heres-how-nail-fartlek-training).

New York Road Runners includes four relaxed 20-second strides with easy
jogging in the warm-up for its
[low-mileage 5K plan, page 4](https://webassets.nyrr.org/nyrrsitecoreblob/nyrr/pdf/training-guides/5k-training-plan_low-2020-5k-pr-series_2-rd5.pdf#page=4).
That gives us an example of a brief pickup by feel. Whether to introduce
it after a change in running frequency, and how much recovery to allow
in a marathon runner's easy outing, are separate product decisions that
still need independent review.

V.O2 describes setting workout intensities from current fitness and identifies
a representative recent race as a useful input. Marathoner will need its own
tested rules for which workouts and races qualify, how recent they must be
and how to calculate a range for a given effort.
[V.O2 guidance on training paces](https://support.vdoto2.com/v-o2-faq/).

The group used Andrew Kastor's *Running Your First Marathon: The Complete
20-Week Marathon Training Plan* (2018). The owner recalls that the group
usually ran four days a week, with long runs of roughly 10–15 miles in the
final month. Their weekly totals were 25, 28, 31 and 35 miles, in that
order. After the 35-mile week, the group's schedule moved to five running
days per week. The owner later chose to add short runs on the other two
days because he felt they helped keep his legs loose. He reports training
entirely at easy effort for his first marathon, finishing in 5 hours
48 minutes, and feeling that the process was easy for him.
The publisher confirms the book and the length of the plan. The exact
mileage wording and any minimum time at that base still need verification
in the book. Marathoner's higher-mileage option needs its own entry rule
tied to the demands of its opening weeks.
[Publisher listing](https://www.sourcebooks.com/9781939754301-running-your-first-marathon-tp.html)

- The NHS beginner programme uses three spaced run/walk outings, includes
  five-minute walks at the beginning and end, and allows repeating a week.
  Its first outing takes 28 minutes and 30 seconds and the programme builds
  toward 30 minutes of running at the runner’s own pace. Marathoner’s shorter
  22-minute example, the limits for familiar intervals and the one-repetition
  reduction after difficulty are original provisional choices for review.
  [NHS Couch to 5K](https://www.nhs.uk/better-health/get-active/get-running-with-couch-to-5k/couch-to-5k-running-plan/)
- Hal Higdon's Novice Supreme combines a 12-week base phase with an 18-week
  marathon phase. Even the base phase opens with a three-mile long run.
  This illustrates both the value of a bridge and why its first week needs
  a stated entry demand. [Novice Supreme](https://www.halhigdon.com/training-programs/marathon-training/novice-supreme/)
- Higdon’s published novice base schedule alternates longer and shorter
  weekend outings during the build. It is an example of planned relief
  within a base phase. Marathoner’s two-minute steps, the lighter-week
  suggestion after three increases and the ten-minute review point are
  provisional product decisions that still need independent review.
  [Hal Higdon’s novice base schedule](https://www.halhigdon.com/training-programs/base-training/novice-base-training/)
- Higdon's 18-week Novice 1 marathon plan opens with 15 miles across four
  runs, including a six-mile long run. Its weekly long run stays on the
  calendar during planned stepback weeks at a shorter distance. Even this
  first-marathon example assumes running capacity on day one. Marathoner's
  own entry numbers and block length still need to be specified.
  [Novice 1 marathon plan](https://www.halhigdon.com/training-programs/marathon-training/novice-1-marathon/).
- The B.A.A.'s four-day example moves from roughly 25 to 40 miles per week.
  Its five-day plan moves from 30 to 45, and it also describes a six-to-seven-day
  schedule. Galloway describes a finish-oriented approach with three running
  days, walking or cross-training, and an existing run/walk base. These are
  examples for comparing demands. Marathoner should author its own workouts.
  [B.A.A. marathon plans](https://www.baa.org/races/boston-marathon/info-for-athletes/boston-marathon-training/)
  and [Galloway programme FAQ](https://www.jeffgalloway.com/02/training-group-faq-getting-you-to-the-finish-line-injury-free/)
- A randomized trial in novices found no reduction in injury incidence from
  a 13-week programme using 10% weekly progression compared with an eight-week
  programme. A separate observational study of 5,205 runners found higher
  overuse injury rates when a session exceeded the longest run in the prior
  30 days by over 10%. It found no association with week-to-week distance
  ratio. These studies examine different exposures. Neither validates a
  universal progression rate, transition threshold or safe cutoff for a new
  runner. [Buist et al.](https://pubmed.ncbi.nlm.nih.gov/17940147/) and
  [Frandsen et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110/)
- Coyle and colleagues followed seven endurance-trained people who stopped
  training. Their measured aerobic capacity declined by 7% in the first
  21 days. That small study gives us a reason to ask how the first run back
  felt. It studied changes in fitness and did not test return schedules for
  new runners. Marathoner's shorter starting duration comes from the runner's
  own report. [Coyle et al.](https://doi.org/10.1152/jappl.1984.57.6.1857)
- The US physical activity guidelines suggest increasing activity gradually
  in light of a person's usual load, perceived effort and experience.
  Marathoner’s decision to offer 24 minutes after one comfortable 22-minute
  outing in a fully completed base week is a provisional product choice.
  The guideline gives no such workout-specific threshold.
  [Physical Activity Guidelines for Americans, 2nd ed., p. 90](https://odphp.health.gov/sites/default/files/2019-09/Physical_Activity_Guidelines_2nd_edition.pdf#page=90)
- London Marathon's medical director advises a gradual return after illness
  or injury and advises against making up missed miles. This supports an
  explicit no-catch-up rule. The source offers no universal number of missed
  days that should trigger regression. [London Marathon medical advice](https://www.londonmarathonevents.co.uk/london-marathon/medical-advice)

### Evidence for three running days

Galloway’s runDisney schedule gives runners a concrete example of keeping
shorter, gentle outings between longer workouts spaced 7–14 days apart.
Marathoner uses an alternating pattern in its three-day rehearsal so a
runner can compare their own easier and longer weeks before committing.
The choice of which day grows first and the 30→32→30 example are
provisional design decisions. In the GRONORUN trial, novice runners
preparing for a four-mile event had similar injury rates across two
progressions. For this rehearsal, one complete pair means the runner has
personally done the opening workouts. Its value as an eligibility threshold
for a full marathon programme remains untested.
[runDisney beginner marathon plan, page 2](https://cdn4.parksmedia.wdprapps.disney.com/media/rd/redesign/running-training-programs/Marathon_Training_Program.pdf#page=2)
and [Buist et al., randomized trial](https://pubmed.ncbi.nlm.nih.gov/17940147/).

The 2026 London Marathon beginner plan explicitly schedules three runs per
week for 16 weeks. Its long sessions reach three and a half hours, and its guidance
allows runners to change weekdays while preserving recovery between runs.
Galloway's runDisney beginner marathon plan also has three weekly run/walk
sessions. It describes longer outings spaced seven to fourteen days apart,
puts race day in week 28 and treats cross-training as optional.
Higdon's 24-week Marathon 3 targets experienced runners and includes two
cross-training days. The same run count can mean very different commitments.
[London Marathon beginner plan](https://www.londonmarathonevents.co.uk/sites/default/files/2025-10/2026_TCSLM_Beginner_Training_Plan.pdf),
[runDisney beginner marathon plan](https://cdn4.parksmedia.wdprapps.disney.com/media/rd/redesign/running-training-programs/Marathon_Training_Program.pdf)
and [Hal Higdon's Marathon 3](https://www.halhigdon.com/training-programs/marathon-training/marathon-3/).

In the 16 weeks preceding 151,813 completed marathons, 119,452 runners
averaged 3.4 recorded active days per week. This describes what finishers
logged. It cannot establish the chance of finishing or comparative injury
risk for someone assigned exactly three days. Use the evidence for offering
the choice. Evaluate the original block's entry demands and progression
separately before enabling it. [Muniz-Pumares et al., Table 1](https://uhra.herts.ac.uk/id/eprint/11487/1/The_TID_of_recreational_runners_-_v3_-_clean.pdf#page=8)

### Timed long runs and race cutoffs

London's beginner plan offers a three-hour outing or 16–18 miles in week
12, then three and a half hours or 18–20 miles in week 13. The alternatives
can represent different distances for different runners. The plan also
offers a half-marathon rehearsal. The runDisney beginner plan uses timed
weekday sessions and distance targets for its weekend long runs. These are
two established approaches. They do not establish a universal duration or
distance that predicts a finish inside a cutoff.
[London beginner plan, weeks 10–13](https://www.londonmarathonevents.co.uk/sites/default/files/2025-10/2026_TCSLM_Beginner_Training_Plan.pdf#page=4)
and [runDisney beginner plan](https://cdn4.parksmedia.wdprapps.disney.com/media/rd/redesign/running-training-programs/Marathon_Training_Program.pdf#page=6).

Use the selected event's published clock and course rules for a comparison.
Sacramento's California International Marathon reopens roads behind a sweep
moving at 13:44 per mile. It leaves the start at 7:30 a.m. and reaches the
finish at 1:30 p.m. For a six-hour marathon, halfway on even pace is three
hours, including walks and stops. A runner who covers 12 miles in three
elapsed hours averages 15:00 per mile on that outing. Effort matters when
interpreting that difference. An easy long run can be slower than race pace,
and reaching halfway on schedule leaves the second half untested.
[CIM course rules](https://runcim.org/general-information-faqs/).

For the beta comparison, show the required elapsed pace beside the
runner's recent measured distances, elapsed times and reported effort. A
runner can supply a known route manually. A recent race result can add
context alongside several weeks of training. Explain what remains uncertain
when distance or endurance evidence is missing. Even a common formula based
on shorter race results projected marathon finishes at least ten minutes too
fast for about half of runners in one recreational sample.
[Vickers and Vertosick](https://doi.org/10.1186/s13102-016-0052-y).

### Three-day completion calendar under rehearsal

The owner selected **20 weeks including race week** and **one 3½-hour peak training outing**
for the three-day, finish-oriented option. The runner can keep their established run/walk
intervals for every outing. Someone who runs continuously can keep doing so. The
base-building pathway stays available without a race date. A comfortably reported longer
week and following lighter week establish familiarity with the opening. Accepting the race
calendar is a separate choice after checking the remaining weeks.

In the personal emulator rehearsal, a runner can flag a future easy outing
before a trip. Offer one alternative within two days in the same training week,
checking later dates first. Preserve a rest day on both sides across week
boundaries and check the destination’s time limit. Ask the runner to confirm
availability and recovery. Keep the original workout identity, duration and
intervals. Leave the longer outing and all other weeks alone. Do not move
outings in the last three weeks or edit race week.

A confirmed advance skip removes that outing from the required count and
weekly minutes. It provides no evidence of comfort and adds no make-up work.
An unplanned travel miss stays in the count. If the longer outing and the
remaining easy outing both felt unusually hard, credit both completions and
wait for a comfortable lighter week and confirmed recovery before offering a
previously comfortable longer duration. These are provisional product rules
for rehearsal.

For a runner whose familiar lighter Sunday is 30 minutes, this is the original schedule
being tested. All three outings are required. No cross-training or extra running days are
assumed. Columns show elapsed training minutes, including planned walk breaks. A runner
whose lighter day has another familiar duration uses that duration wherever the table says
“familiar.”

| Week | Short easy day | Easy day the runner chooses to build | Chosen longer day |
| --- | ---: | ---: | --- |
| 1 / 2 | 30 / 30 | 30 / 30 | 60 / familiar |
| 3 / 4 | 30 / 30 | 35 / 30 | 75 / familiar |
| 5 / 6 | 30 / 30 | 40 / 35 | 95 / familiar |
| 7 / 8 | 30 / 30 | 45 / 35 | 115 / familiar |
| 9 / 10 | 30 / 30 | 45 / 40 | 135 / familiar |
| 11 / 12 | 30 / 30 | 50 / 40 | 155 / familiar |
| 13 / 14 | 30 / 30 | 50 / 45 | 175 / familiar |
| 15 / 16 | 30 / 30 | 55 / 40 | 195 / familiar |
| 17 / 18 | 30 / 25 | 55 / 40 | 210 / familiar |
| 19 / 20 | 20 / 15 | 30 / 20 | familiar / marathon |

The first week takes **120 minutes**. Week 17 takes **295 minutes** (4 h 55 min), including
a 55-minute ordinary outing. Weeks 18 and 19 taper to 95 and 80 training minutes for the
example runner. Week 20 has 35 training minutes plus the event, whose duration is unknown.
Events can fall on a different weekday from the training long run. Inspect all dated slots
and recovery gaps when this happens. If the calendar would need to start in the past, the
runner sees how many days they lack and keeps their base and race goal. A fixed weekday time
limit is tested across all 20 weeks. When two weeks exceed it, first offer to exchange the
ordinary workouts on just those dates if both days fit. The runner can also compare a
recurring exchange. Neither changes the chosen longer day. This rehearsal dates the weekly
blocks backwards from race day. The app-wide choice of displayed week boundaries remains
tracked in [#872](https://github.com/marathoner-app/marathoner/issues/872).

For an event with a cutoff, the runner can record distance and elapsed time on the existing
longer outings in weeks **5, 9, 13 and 17**. Easy effort remains appropriate. No checkpoint
requires a faster run or additional time. Only a runner's own indication that both effort
and conditions were representative counts toward a repeated cutoff gap. The owner chose
two such outings on separate dates. The rehearsal uses the latest two in eight weeks. If both
were slower, show the per-mile difference using their combined distance and total elapsed
time. Looking at another event's allowance leaves the selected date and cutoff in place.
Older or easy efforts remain visible as context. Manual evidence in this comparison lasts
while the view is open. The accepted account calendar retains the event cutoff and the
measured dates.

**What needs independent review.** London publishes a 16-week beginner plan with time-based
long runs reaching 3½ hours. Galloway's runDisney plan places gentle runs between longer
outings at intervals of seven to fourteen days. Neither source tests Marathoner's 20-week
sequence. The exact increases, frequency and depth of the lighter weeks, three-week taper,
training-day spacing, measured weeks and eight-week evidence window are provisional. Review
the large swing from a familiar 30-minute Sunday to a 210-minute Sunday and the proportion
of weekly minutes on one outing, especially for slower run/walk participants. A comfortable
pair or a faster measured pace cannot establish a runner's ability to sustain race pace for
26.2 miles. [London's published beginner
schedule](https://www.londonmarathonevents.co.uk/sites/default/files/2025-10/2026_TCSLM_Beginner_Training_Plan.pdf),
[runDisney's published training
plan](https://cdn4.parksmedia.wdprapps.disney.com/media/rd/redesign/running-training-programs/Marathon_Training_Program.pdf)
and [recreational runners' race prediction
outcomes](https://doi.org/10.1186/s13102-016-0052-y).

#### Training Check after calendar acceptance

**Completion and rhythm (#1045).** Finishing the time with different walk
breaks earns full outing credit. The runner can identify the affected dates.
Two-day and return check-ins count the outing separately from following
the intervals. Learn-to-run keeps the chosen or suggested intervals and waits for comfortable
weeks at that rhythm. A base week can repeat at the same durations, or return
to the familiar outing after a longer turn. An outing with different intervals
cannot establish a longer target, a comfortable opening pair or continuous
running ability. A report of pain takes precedence.

On the three-day calendar, the race replaces the longer outing in week 20.
On or after race day, record a finish, a partial race or a missed start.
A finish with walk breaks counts in full. The two easy outings have their own
results. A partial race or missed start earns no finish credit. After saving,
the review sequence ends. The calendar, chosen mode, earlier reports and
existing runs remain available. Reporting a result neither creates an activity
in Track nor starts another plan.

Each report describes three dated outings on the runner's accepted schedule. A completed
but unusually hard outing earns the same completion credit as a comfortable one. The
shorter outing in a lighter week earns full credit for its prescribed duration. A blank
outcome remains unknown. Recording a report leaves the calendar unchanged.

In the worked calendar, the runner reports a comfortable 60-minute Sunday in week 1,
followed by a comfortable 30-minute Sunday in week 2. If travel costs them the 75-minute
Sunday in week 3 while both easy days feel normal, week 4 stays familiar. For week 5,
they can compare the original 95-minute Sunday with repeating the confirmed 60 minutes.
Accepting that repeat changes only the dated Sunday and brings that week's total from
165 to 130 minutes. The weekdays, run/walk rhythm, later calendar and race goal stay in place.
An unreported longer outing or a familiar lighter Sunday cannot establish the duration to repeat.

If they finish that 75-minute Sunday and it feels unusually hard, week 3 earns three of
three. Keep week 4 as planned and ask how recovery feels after its last outing. Even three
comfortable entries do not answer that question for the runner. If they report feeling
back to usual and the lighter week was comfortable, offer the repeat for review. Unknown
recovery or a safety concern gives no new target. These are internal product rules for
review. A successful check-in cannot establish race readiness.

**After the first approved repeat.** A runner who comfortably finishes the repeated
60 minutes, completes the following familiar week comfortably and confirms recovery
can compare 75 minutes with another 60 on their next longer date. The 75 was previously
scheduled. The 60 was actually completed comfortably. In week 7 of this example,
the original 115-minute longer outing brought the week to 190 minutes. With the
30- and 45-minute weekdays unchanged, the two alternatives total 150 or 135 minutes.
Choosing either one requires approval. Neither choice restores the missed minutes or
changes the race date. The following comparison takes up the question of what still fits.

#### What fits after the 60- or 75-minute choice?

At the end of week 8 (Sunday, December 20), the runner has 12 weeks until the March 14
race and five longer training Sundays before taper. Choosing 75 minutes for week 7
does not establish that the runner completed 75. Check the three actual outings in
week 7, the three in the familiar week and the runner's own recovery answer. A hard
completed outing still earns completion credit. Missing, hard or concerning evidence
does not support offering an increase.

The original next Sunday, December 27, asks for 135 minutes. That is 75 minutes beyond
a confirmed 60, or 60 minutes beyond a confirmed 75. The worked comparison below asks
what would fit if each remaining longer Sunday took **one successive duration from the
original schedule**. Every later increase is conditional on how the runner responds.
Each cell gives the Sunday duration and the total training minutes for its week.

| Longer Sunday | Original | From a comfortable 60 | From a comfortable 75 |
| --- | ---: | ---: | ---: |
| December 27 (week 9) | 135 / 210 | 75 / 150 | 95 / 170 |
| January 10 (week 11) | 155 / 235 | 95 / 175 | 115 / 195 |
| January 24 (week 13) | 175 / 255 | 115 / 195 | 135 / 215 |
| February 7 (week 15) | 195 / 280 | 135 / 220 | 155 / 240 |
| February 21 (week 17) | 210 / 295 | 155 / 240 | 175 / 260 |

After the confirmed week 7 outing and the recovered lighter week, the runner can
approve **one** change to December 27. If they completed 60 minutes, repeating
60 makes week 9 total 135 minutes, or trying 75 makes it 150. If they completed
75, repeating 75 makes it 150 minutes, or trying 95 makes it 170. The two weekday
outings stay at 30 and 45 minutes and Sunday remains a measured outing. Viewing
or cancelling a choice keeps the original 135-minute Sunday. Saving one leaves
week 11 onward unchanged. The later rows illustrate the remaining time and do
not become new targets when the runner chooses week 9.

The original weekdays and lighter weeks stay in place in that comparison, including
the easy-day swaps in weeks 15 and 17 and the measurement opportunities in weeks 9,
13 and 17. The runner can also consider holding the last comfortable familiar week
as their base. In this example that means keeping Tuesday at 30 minutes, Thursday
at 35 and Sunday at 30, for 95 minutes. The base illustration does not assume
weekday volume continues to increase.

To reach the draft plan's 210-minute outing one step at a time, the 60-minute branch
needs three extra longer Sundays, or six weeks. With the same 21 days from peak to
race, April 25 is the resulting comparison date. The 75-minute branch needs two extra
longer Sundays, or four weeks, giving April 11. These dates assume every intervening
step goes comfortably. Before changing races, a replacement calendar would need its
own check of weekday availability, time limits, measured days, recovery and taper.
Exploring the dates does not change the March 14 goal.

**Evidence and limits.** The [London Marathon medical director](https://www.londonmarathonevents.co.uk/london-marathon/medical-advice)
advises runners rebuilding after illness or injury to avoid making up missed miles
and to ease off in the final three weeks. [Feely and colleagues](https://doi.org/10.3389/fspor.2022.1096124)
studied runners with a gap of at least seven consecutive days in logged training.
This runner continued their weekday outings. Neither source establishes a weekly
increase for this case, a necessary 210-minute outing or an individual race-readiness
date. The dates above answer a scheduling question about Marathoner's unreviewed plan.

#### Recheck the longer outings through taper

Use the same March 14 example to compare two runners who comfortably ran 75 minutes
in week 7. The first chose another 75 in week 9. The second chose 95. By January 3,
each has reported all three outings in both weeks and feels recovered. Four longer
Sundays remain. The printed target for January 10 is still 155 for both runners.

| At the end of week 10 | After repeating 75 | After completing 95 |
| --- | ---: | ---: |
| Keep the comfortable duration on January 10 | 75 (155 for the week) | 95 (175 for the week) |
| Next original duration on January 10 | 95 (175 for the week) | 115 (195 for the week) |
| February 21 outing if every remaining step goes comfortably | 155 | 175 |
| Extra time to include all original steps up to 210 | 6 weeks | 4 weeks |
| Corresponding race date with the original peak-to-race interval | April 25 | April 11 |

All durations in the table are minutes. January 3 is 50 days before taper and 70
days before the March race. The two histories leave the same four calendar slots.
The different comparisons come from the outings each runner actually completed.
Each time a runner repeats, one more two-week slot passes without advancing through
the original durations. A runner who keeps repeating 75 through February still
has a longest reported outing of 75 in this example.

The owner chose to keep **repeat or one step** available at each eligible check-in,
even when the original peak no longer fits. Show the gap alongside both choices.
For example, after a comfortable 75 in week 9, trying 95 in week 11 could leave
room for a 155-minute peak. Repeating 75 in week 11 could leave room for 135.
Those are 55 and 75 minutes short of the original 210. Both assume every later
step goes comfortably. Review the two actual weeks and recovery again before
offering another change. Neither choice schedules those later steps.

Keep the familiar base week and the later-race comparison available. A runner
with missing evidence, unusual difficulty or a safety concern gets an explanation
of what needs attention. A date passing does not turn the original target into
evidence or create extra training minutes. Leave the race unchanged while they
consider what to do next.

Keep the final scheduled build outing distinct from the final **completed** build
outing. Selecting February 21 does not establish that the runner completed it.
Taper starts February 22. There is no remaining place in this race calendar to
add a longer outing after that date. This comparison cannot determine whether the
runner can finish, and it cannot turn a hypothetical April date into an accepted
race. The [evidence and limits above](#what-fits-after-the-60--or-75-minute-choice)
also apply to the later weeks.

## Decisions before enabling a new version

| Product choice | Proposed starting decision and consequence |
| --- | --- |
| Which measured outings establish a persistent gap? | Review the [three-day rehearsal](#three-day-completion-calendar-under-rehearsal) with actual elapsed times, representative efforts and known event clock rules. Separately decide how to incorporate run history and checkpoint rules in participant builds. |
| What are the opening demands for the marathon options? | The [four-day rehearsal](#four-day-20-week-rehearsal) covers 30-mile openings with 10- or 12-mile long runs, 35 with 14 and 40 with 16. The [five-day rehearsal](#five-day-20-week-rehearsal) checks one 30-mile opening with a 12-mile long run through race day, including the mismatch for a runner whose repeatable long run is nine miles. The three-, four- and five-day drafts still need independent review before release. |
| Which other interruptions call for fresh evidence of repeatability? | J's three-week travel break followed by a hard return uses the two post-return weeks specified above. Rehearse other gap lengths and runners who return feeling comfortable before setting a general lookback rule. |
| How much history demonstrates a consistent week and regular long runs for each marathon block? | For the four-day 20-week plan, assess weekly long-run rhythm across the last four weeks, using the pre-trip routine for the confirmed travel example above. Rehearse incomplete histories and other interruptions. For other blocks, test the evidence window against their own opening demands. Load ranges and caps still need versioned decisions. |
| What if a runner wants a faster timeline? | Keep their actual race visible, explain the mismatch and offer a nearer training milestone or a later race. Confirm who can change a target and when it forces a new plan proposal. |
| Who can try new rules first? | Rehearse on synthetic and owner-approved internal examples, then record the scope and review decision before participant activation. The current exception covers one limited cohort and pinned rules. [Closed-beta decision](../closed-beta-gate-decision.md) and [broader review](https://github.com/marathoner-app/marathoner/issues/119). |

The first implementation boundary is [intake and placement](https://github.com/marathoner-app/marathoner/issues/904),
paired with the entry contract in [block generation](https://github.com/marathoner-app/marathoner/issues/905).
[Training Check](https://github.com/marathoner-app/marathoner/issues/906) consumes
those same block definitions. Resolve [calendar boundaries](https://github.com/marathoner-app/marathoner/issues/872)
and [availability semantics](https://github.com/marathoner-app/marathoner/issues/873)
where they affect the contracts. Exercise manual entry, placement, proposal,
approval, import or logging, repeat, advancement and decline on web and iOS.
Existing plans must continue to load and replay under their recorded versions.
