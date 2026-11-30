# Minimum client-version control

- **Status:** Implemented; live raise-and-restore rehearsal remains required
- **Owner:** Marathoner maintainer
- **Tracking issue:** [#894](https://github.com/marathoner-app/marathoner/issues/894)
- **Parent controls:** [#137](https://github.com/marathoner-app/marathoner/issues/137), [#120](https://github.com/marathoner-app/marathoner/issues/120), and [#807](https://github.com/marathoner-app/marathoner/issues/807)
- **Last reviewed:** November 29, 2026

## What this control does

Every authenticated material command is parsed and then checked against the
server-owned minimums in
`operatorControls/recommendationActivation`. Protocol 2 is the staged successor
understood by the prepared server, but newly built clients remain on protocol 1
until that server is deployed. The follow-up client switch makes protocol 2
current. Protocol 1 remains parseable so the operator can then retire it by
raising the minimum and can restore it during recovery.

A retired app protocol receives an update-required result before any material
store is called. Missing, malformed, or unreadable control state fails closed
with a temporary-unavailable result. Read-only command-ID resolution remains
available so an uncertain prior save can still be recovered.

This control does not sign users out, delete data, hide existing training data,
or prevent ordinary reads. It only prevents a new material write from a client
below the minimum.

## Non-negotiable release order

Do not raise the live beta minimum until all of the following are true:

1. the server accepting both app protocols is deployed and verified;
2. the protocol-2 TestFlight build is processed and available to both active
   testers;
3. both testers have installed and opened that build successfully;
4. a normal protocol-2 material save has passed; and
5. the exact rollback command and support wording are in front of the operator.

Raising the minimum before the successor is available would intentionally block
the current build from saving. That is a containment action, not a harmless
configuration edit.

## Inspect and verify

Use the authenticated Firebase CLI operator account
`kevin-admin@marathonerapp.com`.

```sh
npm run manage:minimum-client-version -- status --project marathonerapp-beta
```

If the status is `missing`, create one revision-1 control before deploying the
global server check:

```sh
npm run manage:minimum-client-version -- prepare --project marathonerapp-beta --confirm CREATE-BETA-MINIMUM-CLIENT-VERSION-CONTROL
```

Preparation creates a protocol-1 control with generation, guidance, and
adaptation all disabled and with empty artifact allowlists. This does not enable
a recommendation capability that was previously unavailable. It only gives the
global compatibility check a valid, fail-closed source of truth. Refuse the
operation if the document appears between status and prepare; do not overwrite
or reconstruct an existing control.

Verify a specific expected minimum without writing:

```sh
npm run manage:minimum-client-version -- verify --project marathonerapp-beta --expected-minimum-app 1
```

## Rehearse retirement

After the release-order checks pass, raise the minimum to protocol 2:

```sh
npm run manage:minimum-client-version -- raise --project marathonerapp-beta --minimum-app 2 --confirm RAISE-BETA-MINIMUM-APP-PROTOCOL-TO-2
```

The command reads and validates the complete current control, creates an ignored
mode-0600 local backup without overwriting any prior backup, performs one
conditional Firestore write, and reads the control back. It changes only the
minimum app protocol, revision, and update time.

Then prove all three outcomes:

- the selected protocol-1 build receives the typed update-required result and
  creates no material record or receipt;
- the protocol-2 build completes one material save normally; and
- command-ID resolution still recovers an existing receipt.

Record only the date, build numbers, protocols, result categories, and GitHub
issue. Do not record participant data, command IDs, payloads, or control
allowlists.

## Restore

Restore immediately if the successor build cannot complete the daily path or
if the retirement result differs from the expected typed response:

```sh
npm run manage:minimum-client-version -- restore --project marathonerapp-beta --confirm RESTORE-BETA-MINIMUM-APP-PROTOCOL
```

Restore uses the ignored local backup to recover the prior minimums and the
complete capability state, while advancing the required monotonic revision and
update time. It conditionally writes against the current Firestore update time,
reads the result back, and removes the local backup only after verification.

After restoring, verify the previous build can complete one harmless material
save. If the backup is missing, the control has changed unexpectedly, or any
verification fails, stop rather than reconstructing the control from memory.
