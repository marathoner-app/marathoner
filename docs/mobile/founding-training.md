# Personal training in the founding beta

Both `closed-beta` and `ios-beta` include the personal training flow. Leave
`VITE_PAIRED_RUNNER_TESTFLIGHT` unset. That historical iOS option restricts the
older protocol to the fictional accounts and omits the new paths. Already
installed paired builds can still call their original endpoint.

## What an approved runner can use

Home opens Training Check after setup. Dismissing a preview leaves the calendar
alone. Home and Plan both lead back to the same review. After approval, Plan
and Track use the same dated workouts. Existing active calendars take priority
over a later profile edit.

| Starting point | Personal path |
| --- | --- |
| First runs | Review walking comfort, days and intervals. Check the recorded outings before repeating or exploring base building. |
| Two familiar runs | Keep the two outings separate. A travel miss can lead to the familiar week without catch-up miles. |
| Regular three-day routine | Describe three completed weeks, repeatability, comfort and a longer day. Two qualifying weeks can support a base preview. A reported 20/20/20 can become 20/20/22. Only the starter handoff adds the two walking periods. |
| Returning | Review the break, current activity and recovery before working back toward a base week. |
| Four usual days | Review the long-run pattern and available days, compare compatible calendar starts or keep the base week. |
| Established five-day schedule | Review the five outings and choose the dated distances. Check the latest approved week again after each repeat or increase, including when there is no race. Optional outings count toward logged mileage only. |
| Seven usual days | Compare the supported maintenance week and, when compatible, the five-day alternative. |
| Marathon calendars | Check the runner's dates, workload and availability against the authored three-, four- or five-day option. Keep the accepted calendar until a reviewed change is approved. |

These are bounded schedules. For example, the five-day base requires Tuesday,
Wednesday, Thursday, Saturday and Sunday, a compatible long-run preference,
at least 24 weekly miles and a recent outing of at least nine miles. There is
no separate six-day marathon calendar. Declaring more available days does
not turn them into completed training. Legacy plans retain their existing
review flow. This candidate does not promise an authored marathon plan for
every combination of distance, days and race date.

## Before releasing a candidate

**Deploy the reviewed backend and verify its controls before merging the client.**
The [Pages workflow](../../.github/workflows/deploy-pages.yml) publishes
`build:closed-beta` on every push to `main`. Rehearse these steps from the
reviewed PR commit. An ordinary membership or a successful website build
does not establish that the new callable is available.

1. Verify `npm run build:closed-beta` and `npm run build:ios:beta` from the same
   commit. The build checks require the personal calendars and reject the
   internal practice callables. The iOS build command needs local beta configuration.
2. Review the provisional training decisions in [Runner pathways](../methodology/runner-pathways.md).
   The client and Functions package must agree on the personal protocol version.
   The existing consent and artifact manifest remain prerequisites. They do
   not independently validate the coaching decisions in the personal paths.
3. After release approval, deploy the reviewed `foundingTraining` callable
   to the beta project before distributing the clients. Keep the existing
   methodology control and its version pins. Only approved members with verified
   email, current consent and the registered iOS or web App Check identity can
   call it. No special tester UID or practice endpoint is needed.
4. After approval for the selected paths, an operator can enable them with
   the document `operatorControls/foundingTraining`. The complete candidate is

   ```json
   {
     "version": "founding-training@1",
     "enabledOperations": [
       "firstRuns", "base", "twoDay", "return", "threeDay", "fourDay",
       "fourToFive", "fiveDay", "weeklyCheck", "nextWeek", "fiveMarathon",
       "sevenDay", "futureGoal"
     ]
   }
   ```

   Capture the previous document and update time before making a controlled
   change. Use a revision precondition on the update. Keep linked transitions
   enabled together. For example, the five-day path needs the starting week,
   evidence, next week and marathon operations. A move from four to five days
   also needs the split operation.
5. Check consent, the proposed week, cancellation, an accepted week, a completed
   run, a check-in and a cold reopen on an ordinary approved account. Verify
   the same dates on both clients. A disabled operation must reject the save
   and leave the last calendar intact. Verify logged runs still appear in
   Track and Analyze. Recheck large text, VoiceOver and reconnect on the device.

## Rollback and data

Remove an operation to pause its reads and writes through this endpoint, or
set `enabledOperations` to an empty list to pause the entire personal protocol.
Missing or incompatible controls fail closed. The existing global methodology
switch also governs the new service. A transaction retry checks both controls
again. To restore access, review the current version and restore the approved
operation list. Do not clear calendars to roll back an application build.

Existing user-scoped document IDs remain stable to preserve links and receipts.
Personal check-ins and calendar provenance live under `users/{uid}/internalRehearsals`
alongside older, separate practice records. Include these records in privacy,
export, deletion and restore checks. Active schedules and workouts still live
in the standard plan collections. Users can continue reading those through the
usual training service independently of the personal approval endpoint.

## Replacing an active plan

Use **Plan → Start over** to answer setup again and preview a dated opening
week in Training Check. A race date is optional. Only **Replace plan and save
setup** commits the answers and the calendar. Until then the runner can leave
or correct their answers. Ordinary profile edits still leave the plan in place.

Deploy the updated `foundingTraining` handler before releasing the web or iOS
client. No new operation needs enabling. A restart goes through the same
membership, consent and operation checks as the selected starting week. After
a restart, older clients can read the calendar but must update before saving
another check-in. If the response is lost, retry the same approval. If the
calendar or profile changed in the meantime, review the current plan again.

The transaction archives legacy calendars in place. For personal plans it
moves reserved calendar IDs, their workouts, completion records and linked
run references together so the same dates can be reused. It also retires the
old personal check-ins. A missing parent or inconsistent completion link
requires investigation before retrying. Do not delete the runner's history.

Before invitations, check an existing account on TestFlight and the beta
website together. Cancel one preview, approve another, then check Home,
Plan, the historical link in Track and the next Training Check. Repeat after
relaunch. A browser using the iOS build mode only rehearses the client code.

## Local evidence

The Firebase integration suite exercises the handler with local data. Browser
walkthroughs use real emulator sign-ins and the same beta UI and transaction
handlers. The test harness supplies the platform registration, beta project
context and optional test clock on loopback only. No local result proves live
attestation, a deployed configuration or physical-device behavior.
