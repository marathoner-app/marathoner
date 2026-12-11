# Owner-development Functions activation and rollback

- **Status:** Owner-development material-command exports deployed; plan
  approval was verified October 30, 2026, and the completed-run create/delete
  plus rollback rehearsal passed November 4, 2026
- **Tracking issue:**
  [#347](https://github.com/marathoner-app/marathoner/issues/347)
- **Provider migration:**
  [#346](https://github.com/marathoner-app/marathoner/issues/346)
- **Completed-run evidence:**
  [November 4 owner-development rehearsal](../mobile/evidence/2026-11-04-development-completed-run-command-rehearsal.md)
- **External beta path:**
  [Founding-beta Functions deployment](beta-functions-deployment.md)

This path lets the owner and operating partner internally exercise plan and
completed-run commands without waiting for Apple organization enrollment. The
development billing link, budget notifications, callable transport, runtime
Firestore role, and one authenticated plan-approval receipt were verified on
October 30, 2026. Billing identifiers, runtime principals, participant
identifiers, and receipt contents remain private.

It is not an external-beta deployment, an App Attest proof, or permission to
invite participants.

## What remains unapproved

The development project is now billable and the two material-command exports
are live. This does not authorize additional exports, a broader deployment,
new runtime roles, a higher instance ceiling, or use by external participants.

Before any later deployment, the owner must separately approve:

1. attaching the exact development project to the intended billing account;
2. a development-project budget and notifications;
3. the exact guarded deployment command below; and
4. the owner-only smoke window and rollback owner.

Apple Developer Program enrollment is not a prerequisite. The development iOS
build uses the existing explicit native App Check debug provider. Real App
Attest, paid-team signing, TestFlight, and participant use remain gated by
[#122](https://github.com/marathoner-app/marathoner/issues/122),
[#205](https://github.com/marathoner-app/marathoner/issues/205), and
[#206](https://github.com/marathoner-app/marathoner/issues/206).

## Repository containment

The development path remains fail-closed in four independent places:

1. `firebase.json` invokes the development-only predeploy guard.
2. The guard requires `GCLOUD_PROJECT=marathoner-d9bf9`, the `development`
   configuration, and the non-secret owner-intent phrase.
3. The runtime requires the exact reviewed project plus
   `MARATHONER_COMPLETED_RUN_COMMANDS_ENABLED=true`.
4. Each completed-run command requires authenticated ownership, verified App
   Check context, an exact approved membership, supported versions, and valid
   revisions before a transaction can write.

Unknown projects, the beta project through the development configuration,
missing intent, missing configuration, and a false activation value all fail
closed.

## Local parameter preparation

Only after the owner approves the remote billing boundary, prepare the ignored
project-specific parameter file in a clean checkout:

```sh
cp functions/.env.marathoner-d9bf9.example \
  functions/.env.marathoner-d9bf9
chmod 600 functions/.env.marathoner-d9bf9
```

Change the completed-run Boolean to `true` for the smoke window. Do not add a
Firebase token, App Check debug token, participant identifier, payment detail,
or other credential. Confirm the file is ignored with `git status --short`.

The same ignored file also contains
`MARATHONER_PROVISIONAL_PLAN_DOGFOOD_ENABLED`. Set it to `true` only when the
two existing development accounts should be able to activate the exact pinned
provisional plan. This does not approve the methodology and does not enable the
policy in the beta project.

`MARATHONER_INTERNAL_ADAPTATION_RECOMMENDATIONS_ENABLED` separately controls
the trusted pending draft-adaptation command. It is false by default and can
become effective only in `marathoner-d9bf9`; the Functions runtime rejects the
beta project and every unknown project even if the value is accidentally set
to true. Enable it only for a separately approved owner-dogfood proof using the
paired development dogfood client. It does not approve methodology, accept or
decline a recommendation, or authorize a plan mutation.

`MARATHONER_INTERNAL_FOUR_DAY_ACCOUNT_PLANS_ENABLED` controls account saves
for the internal four-day marathon planner. It defaults to false. The
`internalFourDayAccountPlan` callable is available on the emulator and,
when enabled, in the development project. It loads and saves the authenticated
member’s internal rehearsal under their user document. The existing active
training plan has its own approval workflow. The standalone preview can run
without this callable.

`internalFiveDayAccountWeek`, `internalFiveDayWeekEvidence` and
`internalFiveDayNextWeek` require an approved development membership. Outside
the emulators they also require the development project and
`MARATHONER_INTERNAL_FIVE_DAY_ACCOUNT_WEEK_ENABLED=true`, which defaults to
false. The normal development app sends `trainingWeek: true` on these calls.

| Decision under `users/{uid}/internalRehearsals` | Runner’s training | Historical example |
| --- | --- | --- |
| Starting week | `trainingFiveDayWeek` | `fiveDayWeek` |
| Outing reports | `trainingFiveDayWeekFeedback` | `fiveDayWednesdayEvidence` |
| Following week | `trainingFiveDayNextWeek` | `fiveDayNextWeek` |

On personal approval the same transaction updates `users/{uid}/planState/active`
and publishes workouts under `users/{uid}/plans/development-five-day/workouts`.
The following-week approval rereads the reports and Track runs and checks
them against the preview. Retrying an approval uses the saved receipt.
The historical example keeps its fictional opening log in the example record.

`MARATHONER_INTERNAL_FIRST_BASE_WEEK_ENABLED` enables account storage for the
first learn-to-run to base-building preview in the development project. The
`internalFirstBaseWeek` callable defaults to disabled outside the emulator,
uses the runner’s approved development membership and writes an internal
rehearsal record on explicit acceptance. When the runner comes from a saved
run/walk week, approval also verifies the source check-in and writes the base
workouts to that runner's active development calendar in the same transaction.
The signed-in app reads the saved base week after a reload. The callable uses
`trainingWeek: true` for this path and saves it in `trainingFirstBaseWeek`.
The three-day calendar uses that same record when checking the runner’s base
training. Runners reporting training directly continue to use `firstBaseWeek`
for the standalone rehearsal.

The `internalLearnToRun` callable uses the same account checks and a
separate `MARATHONER_INTERNAL_LEARN_TO_RUN_ENABLED` development flag.
Accepting a starter or a revised week saves the decision at
`users/{uid}/internalRehearsals/learnToRun` and publishes the dated outings
under `users/{uid}/plans/development-learn-to-run/workouts`. A previously
saved starter needs explicit activation while its dates are still relevant.
Both training paths preserve another active plan and retain workout IDs
when the runner adds a race to their profile.

The development callable `internalTwoDayFoundation` stores a runner's
accepted two-day week at `users/{uid}/internalRehearsals/twoDayFoundation`.
Runner Setup and Training Check both read this record. The development
flag `MARATHONER_INTERNAL_TWO_DAY_FOUNDATION_ENABLED` defaults to false
outside the emulators.

`internalReturnWeek` uses the same development membership and account checks
for a runner coming back from travel. Explicit acceptance writes the dated
week to `users/{uid}/internalRehearsals/returnWeek`. The development flag
`MARATHONER_INTERNAL_RETURN_WEEK_ENABLED` defaults to false.

The `internalThreeDayCalendar` callable records a separately accepted race
calendar in `users/{uid}/internalRehearsals/threeDayCalendar`. It checks the
saved opening weeks from the runner’s first-base or return rehearsal in the
same transaction. Both entry points can reopen the calendar. The write leaves
the base rehearsal, active training plan and runner profile unchanged.
Outside the local emulators, account storage requires the development project
and `MARATHONER_INTERNAL_THREE_DAY_CALENDAR_ENABLED=true`. The flag defaults
to false.

## Draft adaptation command preparation

Issue #671 prepares the development-only activation boundary but does not
authorize a deployment or enable the parameter. When a later issue explicitly
approves live proof, deploy only the reviewed callable:

```sh
MARATHONER_DEVELOPMENT_FUNCTIONS_DEPLOY_CONFIRMATION=DEPLOY-DEVELOPMENT-FUNCTIONS-FOR-OWNER-DOGFOOD \
  npx firebase deploy \
  --config firebase.json \
  --project marathoner-d9bf9 \
  --only functions:material-commands:generateInternalAdaptationRecommendation
```

Before that command, require the same clean-checkout, App Check, exact
membership, runtime-role, budget, and rollback checks used for the material
commands. After deployment, keep the parameter false until the owner separately
approves the proof window. Roll back by restoring the value to false and
redeploying only this callable. If removal is necessary, delete only
`generateInternalAdaptationRecommendation` from `us-central1` after verifying
the target project.

If neither ordinary owner account has a legitimately completed planned run,
do not backdate or alter its training history merely to satisfy the trigger.
Issue #678 provides a disposable development-only fixture instead:

```sh
npm run prepare:internal-adaptation-proof -- \
  --project marathoner-d9bf9 \
  --confirm CREATE-INTERNAL-ADAPTATION-PROOF-FIXTURE
```

The manager creates one random verified Auth account, one exact approved
membership, and a synthetic active plan with completed and upcoming workouts.
Credentials exist only in the ignored, mode-`0600`
`.internal-adaptation-proof.local` manifest. Never paste the manifest into
GitHub, logs, screenshots, or chat. After generation, reload, duplicate, and
disabled checks are recorded, verify one recommendation and unchanged training
state without printing identifiers:

```sh
npm run verify:internal-adaptation-proof -- \
  --project marathoner-d9bf9 \
  --confirm VERIFY-INTERNAL-ADAPTATION-PROOF-FIXTURE
```

Then remove the Auth account, seeded state, generated receipts and
recommendation evidence, and local manifest:

```sh
npm run cleanup:internal-adaptation-proof -- \
  --project marathoner-d9bf9 \
  --confirm DELETE-INTERNAL-ADAPTATION-PROOF-FIXTURE
```

## Predeployment checklist

- [ ] The owner explicitly approved the billing attachment and reviewed its
      current terms.
- [ ] A development-project budget and notification recipients are visible in
      the console.
- [ ] Firebase CLI is signed in as the dedicated domain administrator.
- [ ] The checkout is clean and points to the reviewed issue #347 commit.
- [ ] Lint, unit tests, Functions build, material-command emulators, production
      build, and development iOS boundary check pass.
- [ ] The development App Check debug token is registered privately and is not
      present in source, logs, build output, or GitHub.
- [ ] The owner account has one exact approved `betaMemberships/{uid}` record
      in the development project. The UID and record stay out of GitHub.
- [ ] The ignored parameter file contains only the reviewed true activation
      value.
- [ ] The rollback owner is present for the full smoke window.
- [ ] The runtime service identity for each reviewed Cloud Run service has
      exactly the project access it needs, including `roles/datastore.user`;
      build-service-account permissions are not treated as runtime access.

If any item is false or uncertain, stop.

## Remote inventory and guarded deployment

First inspect the exact development project:

```sh
npx firebase functions:list --project marathoner-d9bf9
```

Reconcile any unexpected export before deploying. Then deploy only the two
reviewed material-command exports:

```sh
MARATHONER_DEVELOPMENT_FUNCTIONS_DEPLOY_CONFIRMATION=DEPLOY-DEVELOPMENT-FUNCTIONS-FOR-OWNER-DOGFOOD \
  npx firebase deploy \
  --config firebase.json \
  --project marathoner-d9bf9 \
  --only functions:material-commands:submitMaterialCommand,functions:material-commands:resolveMaterialCommand
```

Immediately list the remote inventory again and require exactly the reviewed
exports in `us-central1`. Do not replace the scoped filter with
`--only functions`.

## Runtime prerequisites and post-deploy verification

A successful Firebase deployment does not prove callable reachability or
runtime Firestore access. Follow the shared
[material-command post-deploy verification](material-command-postdeploy-verification.md)
after every deployment. The development project inherits Domain Restricted
Sharing: keep the organization policy intact, do not add an `allUsers` binding,
and scope the invoker-IAM-disabled annotation only to
`submitmaterialcommand` and `resolvematerialcommand`.

After one real authenticated owner command has produced a privately confirmed
receipt, run:

```sh
npm run verify:functions-postdeploy -- development \
  --receipt-status plan_approved
```

Any transport, IAM, or receipt failure blocks further client testing. Do not
convert a platform failure into a client retry loop.

## Reversible owner smoke

Build the normal `ios-development` target. Its owner-only **Live run-command
rehearsal** must:

1. create one fixed fictional unplanned 5 km run through `run.complete`;
2. wait for the signed-in listener to show the server record;
3. delete the exact returned record through `run.delete`;
4. wait for the listener to confirm cleanup; and
5. show only the pass/fail result, never command IDs or account identifiers.

Also verify that missing authentication, invalid or missing App Check, absent
membership, unsupported versions, and wrong-project configuration create no
run or receipt. Use private console/log inspection only as needed and retain
redacted outcomes.

The November 4, 2026 rehearsal passed. The development client and Functions
used `marathoner-d9bf9`; one fictional run converged through the listener,
deletion converged, the disabled runtime flag rejected the same check without a
run, and the restored runtime passed again. Issue #346 subsequently migrated
ordinary Track creation and deletion to the command client. Track still depends
on the server runtime flag and the other gates in this runbook; disabling the
server flag remains the containment path.

## Rollback

To contain completed-run commands without removing the reviewed exports, set
`MARATHONER_COMPLETED_RUN_COMMANDS_ENABLED=false` in the ignored development
parameter file and redeploy only the two scoped exports. Confirm the same
fictional command returns the disabled result without a write.

If the whole development Functions path must be removed, delete only the exact
two exports after confirming the target project and region:

```sh
npx firebase functions:delete \
  submitMaterialCommand \
  resolveMaterialCommand \
  --project marathoner-d9bf9 \
  --region us-central1
```

Then confirm the remote inventory is empty. Removing Functions does not detach
billing; that is a separate console decision with separate consequences.

## Evidence boundary

The GitHub record may retain dates, commit hashes, export names, regions,
redacted result statuses, safe persistence-failure classifications, elapsed
times, and pass/fail outcomes. Keep billing identifiers, payment details, UIDs,
emails, command IDs, debug tokens, request bodies, raw participant records, raw
provider codes and messages, and raw logs private.
