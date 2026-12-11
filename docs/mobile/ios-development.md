# iOS environment workflow

The root application is the canonical web and iOS product. Capacitor copies an
iOS-specific Vite build into the committed Swift Package Manager Xcode project;
there is no second feature application under `ios/`.

The ordinary workflow proves the selected owner-only development shell with
the development App Check debug provider. A separate,
explicit beta proof below verifies environment selection without changing the
development, CI, Pages, or production-web defaults. Both workflows now select
and validate the corresponding public native Firebase configuration. Beta and
Release initialize App Attest before JavaScript Firebase services; the
development Debug workflow uses a private fixed debug token. Paid-team Debug
and Release signing, the production App Attest entitlement, physical-device
installation, and launch passed on November 12, 2026. The historical first
App Store Connect upload was version 1.0 build 2. Internal TestFlight build 18
has since been processed and assigned to the internal group. Builds 19 and 20
were superseded before upload as the native shell and signed-in experience
continued to change. Build 21 was signed, uploaded, processed, assigned to the
internal group, installed, and exercised on the physical test iPhone. Its
signed-in cold-start proof passed, but physical review found that Track alone
retained a duplicate horizontal gutter. #890 / #891 corrected that shared-shell
alignment defect. Build 22 is the selected successor from merged `main`; its
web, closed-beta, native-boundary, viewport, and unsigned native Release checks
pass. The signed archive, upload, and physical proof remain pending.
Valid beta App Check traffic is observable while enforcement remains off.
External TestFlight App Review, the build-22 proof matrix, staged App Check
enforcement, accessibility, and Android remain open under #122, #140, #161,
#624, and #691.

## Prerequisites

- Node 22
- Xcode 27.0 or the currently reviewed compatible Xcode version
- an iOS simulator for unsigned compilation
- the physical test iPhone and an owner-controlled Apple development identity
  only when recording device evidence
- the current paid individual team for signed physical-device builds
- an individual Apple Developer Program membership for the first closed beta's
  signed Release, App Attest, and TestFlight gates; follow the
  [closed-beta decision](../closed-beta-gate-decision.md)
- the reviewed development-only iOS Firebase API key
- the separately reviewed beta-only iOS Firebase API key only when running the
  explicit beta proof
- both versioned public `GoogleService-Info.plist` registrations; build scripts
  select exactly one into the ignored Xcode resource

Do not put Apple credentials, local signing overrides, profiles, certificates,
device identifiers, App Check debug tokens, or populated `*.local` Firebase
environment overrides in Git.

The two `ios/firebase/*/GoogleService-Info.plist` files are the exception for
public native Firebase client configuration: they contain app/project
identifiers and public API keys, not signing or administrator credentials. The
generated `ios/App/App/GoogleService-Info.plist` remains ignored because it is
environment-selected build output. App Check debug tokens remain prohibited.

## One-time local configuration

Create the ignored Firebase environment file:

```sh
cp .env.ios-development.example .env.ios-development.local
```

Set `VITE_FIREBASE_IOS_API_KEY` in that local file and retain
`VITE_FIREBASE_NATIVE_APP_CHECK_DEBUG=true`. The `ios-development` mode fails
closed when either value is absent, when the provider selector is not exactly
`true`, or when the selected environment is not `development`. The selector is
not the debug token.

In the development Firebase project's iOS App Check registration, create one
fixed debug token for the owner/device. In Xcode, edit the user-local **App**
scheme's **Run > Arguments > Environment Variables** and add
`AppCheckDebugToken` with the token as its private value. Do not add
`-FIRDebugEnabled`, because that prints a generated credential. Xcode stores
the local scheme below ignored `xcuserdata`; verify `git status --short` does
not show it. Never paste the token into a Vite file, tracked scheme, issue,
screenshot, or command output.

Do not reuse the development key for beta. The beta proof uses a separate
ignored file:

```sh
cp .env.ios-beta.example .env.ios-beta.local
chmod 600 .env.ios-beta.local
```

The `ios-beta` local file must retain `VITE_FIREBASE_ENVIRONMENT=beta` and
contain the reviewed beta iOS API key. Public landing-page interest-list
identifiers are loaded separately from tracked `.env.ios-beta`. The key belongs
to `marathonerapp-beta`,
allows only Cloud Firestore API, Identity Toolkit API, and Token Service API,
and has no application restriction because Firebase runs through the
JavaScript SDK inside a Capacitor WebView. The key value must never appear in
Git, an issue, a pull request, a screenshot, or command output.

For a physical development build, create the ignored signing override:

```sh
cp ios/local.xcconfig.example ios/local.xcconfig
```

Set `DEVELOPMENT_TEAM` only in `ios/local.xcconfig`. The tracked Xcode project
must remain team-neutral; do not use a committed project change to remember a
Personal Team selection.

## Clean build and boundary check

From the repository root:

```sh
npm ci
npm run check:ios
```

That command:

1. type-checks and builds the root product in `ios-development` mode;
2. writes the relative-path bundle to ignored `dist-ios/`;
3. runs `cap sync ios` into the ignored copied-bundle directory;
4. verifies the fixed bundle identifier, exact Capacitor versions, and SPM
   boundary;
5. rejects tracked signing/account artifacts and disposable identifiers; and
6. verifies that the copied bundle exactly matches the development build and
   contains no beta configuration; and
7. validates both native Firebase registrations, selects development, and
   proves the Xcode resource is byte-equivalent to that source; and
8. verifies Debug omits the production App Attest entitlement while Release
   retains it; and
9. verifies that `Info.plist` declares
   `ITSAppUsesNonExemptEncryption = false`.

Open Xcode with `npm run open:ios`, choose the **Debug** configuration and the
physical owner iPhone, then run. This build is owner-controlled and must not be
distributed. The beta proof below must use **Release**; a beta bundle run under
Debug intentionally fails closed because Debug has no App Attest entitlement.
`AppDelegate` selects the matching native provider before
`FirebaseApp.configure()`: the debug provider for Debug and App Attest for
Release. The JavaScript bridge repeats the same selection but cannot be the
first selector because its call occurs after native Firebase startup.

The web UI owns iPhone safe-area layout. Its viewport opts into
`viewport-fit=cover`, and shared shell styles use the `safe-area-inset-*`
environment values wherever controls meet a physical screen edge. Capacitor's
iOS `contentInset` policy is therefore `never`: allowing `WKWebView` to add a
second automatic inset can lift fixed navigation by one home-indicator inset
at the document scroll boundary. `npm run check:ios` verifies both the viewport
contract and the native policy in the built bundle and generated runtime
configuration.

The GitHub Pages workflow uses `npm run build:closed-beta` with the custom
domain's root `/` base and beta web registration. It does not read the iOS key.

## Export-compliance declaration

The checked-in `Info.plist` sets `ITSAppUsesNonExemptEncryption` to `false`.
That matches the November 12, 2026 App Store Connect answer **None of the
algorithms mentioned above**. Marathoner relies on encryption supplied by
Apple and service platforms, such as HTTPS transport, and uses SHA-256 hashing
for identifiers; it does not implement a proprietary cipher or a standard
encryption algorithm outside Apple's operating system.

This is a build boundary, not a permanent legal conclusion. Reassess the App
Store Connect answer and this plist value before adding custom cryptography,
end-to-end encryption, VPN behavior, a password vault, or another
non-Apple cryptographic implementation. The iOS boundary test intentionally
fails if the reviewed Boolean declaration disappears or changes.

## Recorded owner-only development proof

Issue #351 passed its physical-device proof on October 21, 2026 at commit
`ed40094`, using Xcode 27.0 and an iPhone 15 running iOS build `23G90`:

- `npm run check:ios` selected the development Firebase project, rejected beta
  configuration, and preserved the reviewed Debug/Release boundary;
- the Debug build obtained an accepted development App Check token through the
  native debug provider without exposing its value;
- the existing development account completed Email/Password sign-in;
- the owner-scoped Firestore startup read completed and presented the expected
  **Tell us where you are starting** onboarding state; and
- the ignored Xcode user scheme and local signing/environment files remained
  outside Git. The owner token remains active for local dogfooding under the
  documented rotation policy, and the temporary redacted diagnostic log was
  removed.

Issue #353 resolved the original top-edge safe-area defect on October 21, 2026
at commit `f1c2c06`. A signed development build was compiled, installed, and
launched on the same physical iPhone 15, where the **Tell us where you are
starting** heading rendered fully below the clock and Dynamic Island. Physical
build-8 evidence later showed that the native inset used for that proof could
move fixed bottom navigation at the document boundary. The current contract
keeps the same edge protection through the shared CSS safe-area values while
leaving the WebView scroll inset disabled.

## Explicit beta selection and physical proof

This is an operator proof, not a day-to-day development command. Start with a
clean working tree and the reviewed `.env.ios-beta.local`. Prepare the two
temporary, fictional beta accounts with the dedicated Firebase CLI operator:

```sh
npm run prepare:beta-ios-smoke -- \
  --project marathonerapp-beta \
  --confirm CREATE-BETA-IOS-SMOKE-FIXTURES
```

The command refuses every other project and operator, checks for fixed-fixture
collisions, and writes random credentials only to the ignored mode-`0600`
`.beta-ios-smoke.local` file. It creates:

- one verified account with an active membership document; and
- one verified account with no membership document.

Do not use participant identities or copy development accounts into beta. Do
not record either temporary password or Firebase UID. Open the local manifest
only on the operator machine and delete it through the cleanup command after
the proof.

Build, copy, and inspect the beta bundle:

```sh
npm run check:ios:beta
```

The check must report that the copied beta bundle preserves the reviewed iOS
boundary. It rejects the development project ID and sender ID, disposable
spike identities, a missing beta project ID, or a copied bundle that differs
from the Vite output.

Open the already synchronized project with `npm run open:ios`, select the
physical test iPhone, and run these checks:

If Xcode focuses a stale project reference and reports a missing
`project.pbxproj` even though the tracked file is present, close that Xcode
window and open `ios/App/App.xcodeproj` directly. Do not recreate the project.

1. Sign in with the approved verified account. Open **Plan**. Training data
   must reach its ready state and show either the account's plan or **No
   training plan yet**; a permission error does not pass.
2. Sign out and confirm the public entry state appears before changing
   accounts.
3. Sign in with the verified account that has no membership. Authentication
   may succeed, but opening **Plan** must show **You do not have permission to
   access this training data.** Retrying must remain denied; any plan, run, or
   shoe data is a failure.
4. Sign out, force-quit, reopen, and confirm no approved-account state or
   training data appears.

For #347's owner-development completed-run proof, use the approved internal
account in the `ios-development` Debug build. After training data reaches its
ready state and the onboarding overlay is closed, the signed-in home shows
**Live run-command rehearsal**. The panel is compiled into the two explicit
native modes, `ios-development` and `ios-beta`, and excluded from ordinary web
builds. Ordinary Track creation and deletion now use the same reviewed command
client; this rehearsal panel remains only as a reversible operator check.

Select **Run reversible command check** once. The panel submits a fixed
fictional unplanned 5 km run, waits for the signed-in Firestore listener to
observe the server record, deletes that exact receipt, and waits for the
listener to confirm the record is absent. A pass must report all four stages
without displaying a command ID, completed-run ID, account identifier, or
payload. If the panel says cleanup is required, retry the exact synthetic-run
cleanup and do not remove the fixture account until the record is absent.

Record the date, available iOS and Xcode versions, source commit, Firebase
project ID, approved ready-state result, denied permission-state result, and
cleanup result in the issue or pull request. Do not record account emails,
UIDs, passwords, device identifiers, or the API key. Retain the development
owner membership only while the closed internal dogfood path remains approved.

For a separate `ios-beta` rehearsal that uses disposable fixture accounts,
delete its temporary membership, Auth users, and local credential manifest
after recording the evidence:

```sh
npm run cleanup:beta-ios-smoke -- \
  --project marathonerapp-beta \
  --confirm DELETE-BETA-IOS-SMOKE-FIXTURES
```

The beta command leaves the copied Xcode web bundle pointed at beta. Restore
the normal development boundary immediately after the proof:

```sh
npm run check:ios
```

Confirm that this reports the development bundle boundary before doing any
further development-account testing.

### Recorded beta-environment evidence

The #125 selected-client boundary was verified on 2026-10-05 from the working
tree based on `main` commit `aeb6d20`, using Xcode 27.0 and the same physical
iPhone running iOS 26.6.2 used for the selected-shell evidence:

- the live `marathoner-ios-beta` key belonged to `marathonerapp-beta`, had no
  application restriction, and allowed exactly Cloud Firestore API, Identity
  Toolkit API, and Token Service API;
- `npm run check:ios:beta` built and synchronized the selected Capacitor shell,
  found the beta project identity, and rejected development and disposable
  identities from the copied bundle;
- a temporary verified approved member authenticated on the physical iPhone,
  and **Plan** reached its ready state with **No training plan yet**;
- a temporary verified account without membership authenticated but **Plan**
  displayed **You do not have permission to access this training data** and no
  participant data;
- after sign-out, a force-quit cold start returned to the signed-out state with
  no approved-account state or training data;
- the guarded cleanup removed both fictional Auth users, the temporary
  membership document, and the ignored credential manifest; and
- `npm run check:ios` then restored and verified the development bundle.

No participant identity, training record, credential, API-key value, Firebase
UID, or device identifier was recorded. The environment-selection proof does
not satisfy App Check, TestFlight, accessibility, or daily-use failure-state
gates.

## Unsigned simulator compile

Compile the committed native project without signing:

```sh
xcodebuild \
  -project ios/App/App.xcodeproj \
  -scheme App \
  -configuration Debug \
  -destination 'generic/platform=iOS Simulator' \
  CODE_SIGNING_ALLOWED=NO \
  build
```

To list and run an available simulator through Capacitor:

```sh
npx cap run ios --list
npx cap run ios --target <simulator-id>
```

## Physical iPhone proof

The first paid-team signing proof passed on November 12, 2026. Debug and beta
Release builds signed successfully; the signed Release app contained the
production App Attest and required HealthKit entitlements, then installed on
and launched from the physical test iPhone. See the
[dated evidence record](evidence/2026-11-12-paid-team-signing-and-release-proof.md).
The signed-in internal TestFlight journey and valid beta App Check traffic have
since been observed. The complete token-refresh/cold-start observation,
rollback rehearsal, staged enforcement, accessibility matrix, and external
TestFlight App Review remain open under #122, #140, #205, and #206.

The first App Store Connect archive and upload followed on November 12, 2026.
Version 1.0 build 2 uploaded successfully and entered Apple processing after a
missing HealthKit privacy-purpose string was corrected and protected by the
iOS boundary policy. Apple later completed processing; after the export-
compliance answer was recorded, the build advanced to **Ready to Submit**.
See the
[dated archive and upload evidence](evidence/2026-11-12-app-store-connect-archive-upload.md).
That record remains the historical first-upload proof. Later internal builds
advanced through build 18. Build 21 then completed signing, upload, processing,
internal assignment, installation, and signed-in cold-start proof before
physical review exposed the Track gutter defect fixed by #890 / #891. Build 22
is the selected successor from merged `main` for consolidated owner/J
rehearsal and external TestFlight review. External TestFlight App Review and
the build-22 release matrix remain open;
internal availability is not external invitation approval.

After `npm run check:ios` and local signing configuration:

```sh
npm run open:ios
```

In Xcode, select the `App` scheme and the physical test iPhone, then build and
run. Confirm that the canonical Marathoner UI appears and that the expected
development account state resolves. Test sign-in only with an existing
development account; signup remains disabled.

Issue #140 uses the dedicated
[iOS accessibility and critical-failure rehearsal](ios-accessibility-rehearsal.md)
for VoiceOver, large text, focus, input, motion, failure-state, and non-owner
evidence. Complete that procedure against a paid-team-signed,
App Attest-capable candidate; this setup section or a simulator result is not an
accessibility pass.

Issue #137 uses the dedicated
[iOS session and account-isolation rehearsal](ios-session-isolation-rehearsal.md)
for approved, unapproved, offline, revoked-session, account-switch, cold-start,
late-callback, and unsupported-version evidence. Owner-device Debug checks may
find session defects early, but they do not replace the paid-team-signed
candidate gates described in that procedure.

### Launch-continuity acceptance test

Run this test after a startup, authentication-bootstrap, WebView, or native
launch-screen change. Record one clean installation and five true cold starts
on the physical test iPhone. A warm foreground transition does not count.

1. Delete the development app from the iPhone, then build and run it from
   Xcode. This is the clean-install launch.
2. Confirm that the native blue `Marathoner.` / `Loading your session...`
   presentation is visible immediately and remains continuous while the native
   bridge starts, the inline web shell paints, and React takes over with the
   same blue `Marathoner.` wordmark. There must be no white, blank, black, or
   unbranded frame between those layers. Both native overlays have a 10-second
   safety timeout so a broken web bundle cannot hide behind them indefinitely.
3. Complete a development-account sign-in, force-quit the app, and reopen it.
   Confirm the signed-in session returns. Repeat enough times to record three
   signed-in cold starts.
4. Sign out, force-quit the app, and reopen it. Confirm the signed-out state
   returns. Repeat once to record two signed-out cold starts.

The result passes only when all six launches have zero observed blank, black,
or unbranded plain-white frames and each launch reaches the expected signed-in
or signed-out state. If Firebase Auth has not resolved within 10 seconds, the
app must replace the loading state with its retryable recovery message; an
indefinite loading state does not pass. If the WebView itself cannot load the
bundle, the static `Marathoner could not start` recovery page must appear.

Record the date, device/iOS version, Xcode version, build commit, launch result,
restored state, and any visible transition defect in the issue or pull request.
Do not record account credentials or device identifiers.

### Recorded foundation evidence

The selected root shell was verified on 2026-10-05 with Xcode 27.0:

- a clean `npm ci` completed and `npm run check:ios` built, synchronized, and
  inspected the root iOS bundle;
- an unsigned simulator compile succeeded and the simulator rendered the
  canonical Marathoner entry experience;
- the physical test iPhone launched the root application against the
  development Firebase project;
- the replacement `marathoner-ios-development` key completed Email/Password
  authentication and the canonical Plan surface reached its ready state after
  the required Firestore reads;
- an existing development account remained signed in after a force-quit and
  cold start;
- signing out remained effective after a second force-quit and cold start; and
- the ordinary browser application rendered its existing signed-in navigation
  without console errors.

The first physical launch briefly showed a blank black WebView before the
application rendered. The condition did not recur on the next cold start and
prompted the startup-continuity work tracked in #181.

### Recorded launch-continuity evidence

The #181 launch boundary was verified on 2026-10-05 from the working tree based
on `main` commit `1c11727`, using Xcode 27.0 and a physical iPhone running iOS
26.6.2:

- the clean-install launch remained branded without a blank, black, or
  plain-white frame and reached the signed-out state;
- three signed-in force-quit cold starts remained continuously branded and
  restored the expected development account;
- two signed-out force-quit cold starts remained continuously branded and
  restored the public entry state; and
- all six launches passed with zero visible transition defects.

The accepted sequence uses the immutable Apple launch screen, an immediate
storyboard bridge overlay, Capacitor's launch overlay, and the matching React
loading state. React dismisses both native overlays after its first paint; both
native layers retain the 10-second failure timeout.

That evidence predates the blue startup continuity update tracked in #864. A
successor candidate must repeat this rehearsal and confirm the native launch,
inline web shell, Firebase bootstrap gate, authenticated-session check, and
training startup remain one continuous blue experience before #864 closes.

The local Firestore emulator check could not start because this Mac does not
have Java installed. Pull-request CI installs Java 21 and remains the required
Firestore rules and persistence gate.

Before recording the result, run:

```sh
git status --short
npm run check:ios
```

Only the intended source, configuration, tests, documentation, and unsigned
native project may appear. `dist-ios/`, `ios/App/App/public/`,
`ios/App/App/capacitor.config.json`, `ios/App/App/config.xml`, `xcuserdata/`,
and `ios/local.xcconfig` must remain ignored.

## Native dependency changes

Use `npm run sync:ios` after any reviewed Capacitor or plugin change. Commit the
resulting SPM manifest and resolution changes, run the unsigned native compile,
and repeat physical-device evidence when the Firebase bootstrap, Auth
persistence, lifecycle, or native dependency graph changes.

The current native plugin graph includes
`@capacitor-firebase/app-check` 8.5.2. Capacitor's Swift Package Manager
integration creates `ios/App/CapApp-SPM/symlinks/CapacitorFirebaseAppCheck` as
an absolute link into local `node_modules`. That directory is generated and
ignored; never commit it. A clean checkout recreates it with `npm ci` followed
by `npm run sync:ios`. Commit `Package.swift` and `Package.resolved`, because
they define and pin the reproducible native graph.

Issue #202 linked the App Check bridge without invoking it. Issue #203
registered the distinct development and beta native apps and implemented exact,
fail-closed configuration selection. Issue #204 closed after implementing
native App Attest before JavaScript Firebase services, validating the bridged
token through a `CustomProvider`, requiring the production App Attest
entitlement, and recording supported development proof. The current Personal
Team profile does not contain that capability, so a paid Apple Developer
Program profile and beta physical-iPhone token proof remain required.
Issue [#122](https://github.com/marathoner-app/marathoner/issues/122) owns the
individual enrollment, recovery, archive, TestFlight review, and non-owner
proof. Future organization migration remains deferred in #281. Beta proof,
observation, and enforcement remain in #205 and #206;
implementation or an unsigned compile is not evidence that an API rejects
missing tokens.

## Internal paired runner check, build 23

For #959, build the signed internal candidate with
`VITE_PAIRED_RUNNER_TESTFLIGHT=true npm run check:ios:beta`. Archive the
Release scheme with the paid team and export for App Store Connect with
`testFlightInternalTestingOnly` enabled. Both runs use version 1.0 (23) and
the Firebase project `marathonerapp-beta`. The beta operator provisions two
fresh, verified fictional accounts. Only their assigned Auth UIDs can open
the paired paths. The callable also requires the beta iOS App Check
registration, approved membership, and current methodology access and consent.

1. Sign in with the beginner fixture and accept the beta disclosure. Leave
   race date empty, choose an inconsistent running history and three days,
   then choose **Start with run/walk**. Accept a week, log one of its outings
   in Track, and relaunch. Check the completed outing in Plan and the next
   outing on Home. Record any prepared training history separately before
   checking the transition after two credited weeks.
2. Sign out and use the established fixture on the same build. Enter six
   consistent weeks, 30 miles per week, seven running days, a recent
   16-mile long run and Sunday as the preferred long-run day. Compare the
   five-day openings, accept 25 miles and relaunch. Check the dates in Home,
   Plan and Track. After an elapsed opening week, verify five prescribed
   runs plus two optional miles give 5/5 completion and 27 actual miles.
   Accept the 26-mile follow-up and verify the three screens again.
3. Record the build number, actual on-device results and any prepared dates
   in #902. A fresh install starts with empty history. Logging results in
   the local emulator leaves both live accounts fresh for the phone check.
