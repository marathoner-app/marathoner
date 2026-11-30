# Recommendation evidence and activation control

Issue #449 defines the portable contracts that later recommendation persistence,
approval commands, and remote safety controls must consume. The contracts do not
enable recommendations, create a live control record, or approve any methodology
artifact.

## Recommendation evidence

`RecommendationEvidenceV2` preserves one exact material recommendation as an
immutable record:

- a server-safe recommendation identifier and evaluated plan identifier;
- the exact adaptation input and recommendation result;
- the active and evaluated plan revisions;
- the stable action, reason code, explanation key, evaluator version, base-plan
  artifact version, and adaptation artifact version;
- the exact bounded, server-owned plan adjustment that produced the proposed
  repeat, hold, or reschedule projection;
- the recommendation and decision times;
- the runner decision; and
- the resulting plan revision only when the recommendation was accepted.

The validator rejects unknown fields, malformed nested input or result shapes,
stale-plan recommendations, mismatched provenance, unsupported or malformed
adjustments, adjustment actions that disagree with the recommendation, and
incoherent decision states. Paired-week adjustments must name consecutive
weeks. Reschedule adjustments must name one valid workout and a target date
inside an exact valid plan-week range. Pending records cannot claim a decision.
Declined records cannot claim a resulting plan revision. Accepted records must
identify a strictly newer plan revision.

The exact adjustment plus the authoritative plan snapshot at the recorded
evaluated revision is sufficient to reproduce the bounded projection. The
snapshot itself remains authoritative plan data rather than duplicated
recommendation evidence. Version 2 intentionally replaces the incomplete
version 1 shape before any participant-facing recommendation activation; the
persistence boundary does not silently reinterpret a version 1 record as
current evidence.

The contract can validate internal evidence from a draft evaluator. Validation is
not activation: a structurally correct draft record still cannot be presented to
a participant or applied to a plan.

The owner-only live rehearsal now carries its exact evaluated input through the
material result, preserves the exact adjustment used by the projection, and can
assemble one valid pending `RecommendationEvidenceV2` in memory. The assembler
requires an explicit recommendation identifier and timestamp, checks the active
plan, revision transition, action agreement, and material change, then runs the
complete evidence validator. The resulting proof is not written to Firestore,
does not call a material command, and cannot mutate the synchronized plan.

The three bounded material outcomes also have exact versioned draft explanation
entries for the owner-only rehearsal. Each entry is keyed to the action, reason
code, explanation key, base-plan artifact, and adaptation artifact, and it uses
the same decision-review component as the eventual participant path. The
internal resolver accepts only one complete `draft` entry with an exact draft
version and no review evidence. The production registry remains empty, and the
production resolver rejects every draft entry, so this copy is implementation
and review preparation rather than participant guidance.

## Operator activation control

`OperatorActivationControlV1` defines one revisioned operator-owned record with
independent controls for:

- initial-plan generation;
- authored guidance; and
- adaptation.

Each capability has an enable switch and an exact allowlist of approved stable
artifact versions. The record also carries minimum app and material-command
protocol versions. Allowlisted versions cannot contain prerelease or draft
suffixes.

`evaluateActivation` applies one deterministic precedence order:

1. reject an invalid control record;
2. reject an invalid request;
3. reject a disabled capability;
4. reject a stale app protocol;
5. reject a stale command protocol;
6. reject a draft artifact;
7. reject an artifact absent from the exact approved allowlist; or
8. allow the request.

This pure decision function is deliberately independent of React, Firebase,
Functions, and browser globals. Issue #451 adds the Firestore storage and
client-deny rules described below. Issue #453 adds the first runtime enforcement
point described below. Later #120 slices still own recommendation-decision
commands and the physical-device disable and recovery rehearsal.

## Firestore persistence boundary

Recommendation evidence is stored at
`users/{uid}/recommendationEvidence/{recommendationId}`. The Admin SDK store
accepts only a valid pending record at creation. It can then record one coherent
accepted or declined decision while preserving the exact evaluated input,
result, adjustment, provenance, recommendation timestamp, plan identifier, and
evidence identifier. Replaying the same record is idempotent; a conflicting
rewrite, including a changed plan adjustment, is rejected.

The global activation record is stored at
`operatorControls/recommendationActivation`. Its Admin SDK store accepts
revision 1 only when the record is absent. Every later replacement must name the
current revision, advance exactly one revision, and use a strictly newer update
time. Reads fail closed when either persisted record is missing or malformed.

Development and beta Security Rules let an eligible owner read only their own
recommendation evidence and deny every participant-client evidence mutation.
Operator activation controls deny all direct client reads and writes. A later
server boundary may expose only the minimum availability result needed by a
participant; it must not expose an operator mutation path through the ordinary
client.

## Server command enforcement

The callable material-command boundary reads the persisted activation record at
decision time before every material write. Its minimum app and command protocol
versions are a global compatibility gate, independent of the recommendation
capability switches and artifact allowlists. Protocol 2 is parsed as a staged
successor while newly created commands remain on protocol 1 until the
compatible server is deployed. A later client-only switch can then make
protocol 2 current, and raising the operator minimum to 2 can retire the older
client without another server deploy. Restoring the previous minimum re-enables
that parsed protocol during recovery.

After the global compatibility decision, reviewed plan and recommendation
commands also apply their capability-specific controls. The server derives the
activation request rather than accepting activation authority from the client:

- capability is `generation`;
- artifact version is the exact plan-generation ruleset version already matched
  by the server-owned artifact policy;
- app protocol version comes from the parsed command envelope; and
- command protocol version is the parsed material-command envelope version.

The gate collapses missing, malformed, or unreadable control state into one
fail-closed decision. Stale protocols stop every material command before its
store is called. Disabled generation, draft artifacts, and artifacts absent
from the exact allowlist additionally stop plan activation before its
transaction begins. The participant receives either a typed update-required
result or one calm temporary-unavailable result; logs record only the command
type and outcome category, not control contents, versions, identifiers, or
request payloads.

Firebase Admin SDK writes bypass Firestore Security Rules. Therefore Security
Rules remain the client-deny boundary, while this callable guard is the
authoritative dynamic-control boundary for server-owned plan writes. The
recommendation decision command now uses that same gate before evidence or plan
mutation and derives its artifact version from server-owned evidence.

## Prepared decision command boundary

`recommendation.decide` version 1 defines the only participant-supplied facts a
future decision transaction may accept: the recommendation identifier, an
accepted or declined decision, and the exact evaluated plan revision the runner
saw. Ownership comes from the authenticated session. Decision time, evaluation
evidence, resulting plan revision, and every plan mutation remain server-owned.

The corresponding receipt contract makes the atomicity requirement explicit.
A declined decision has no resulting revision. An accepted decision is valid
only when it identifies a plan revision strictly newer than the evaluated one.
This prevents an evidence record from claiming acceptance when no plan change
was committed.

The callable recognizes and validates this command, requires authenticated
ownership and App Check, then reads the owner-scoped server evidence to derive
the exact adaptation artifact version. The client cannot supply or override
that version. The existing operator activation gate must allow the `adaptation`
capability, exact stable artifact, and protocol versions before the atomic
decision store is called. Missing, malformed, disabled, draft, stale-protocol,
and non-allowlisted states all return the same calm unavailable result before
the transaction.

The trusted transaction store implements that persistence contract behind the
fail-closed activation path. A decline finalizes the pending evidence and creates
its owner-scoped receipt together. An acceptance verifies the authoritative
active-plan ID and revision, reproduces the exact stored adjustment against the
current plan, and snapshots the complete evaluated plan and workout set below
`users/{uid}/planRevisionSnapshots/{planId}--revision-{revision}` before it
updates the canonical workouts, advances active state, finalizes evidence, and
creates the receipt. All of those writes share one Firestore transaction.

Canonical plan and workout IDs do not change, so completed-run associations
remain valid. Repeat and hold decisions may update only still-planned future
prescriptions. An accepted skipped-run reschedule moves that exact workout and
returns it to `planned`; any other status transition fails closed. Snapshot
documents are server-only under both development and beta Security Rules.
Same-signature retries return the original receipt before current state is
re-evaluated, while stale revisions, unsafe projections, malformed state, and
command-ID conflicts write nothing.

The callable runtime now assembles the evidence reader, activation gate, and
transaction store, but that assembly is implementation readiness rather than
activation. The current draft artifact is rejected by contract and the current
operator control does not enable or allowlist adaptation. Recommendation
generation and participant-facing decision UI also remain disconnected. A
same-signature retry and command-ID resolution can return the original receipt,
but no current participant path can create an eligible pending recommendation.

The transaction rechecks that the evidence artifact version is identical to
the version authorized by the gate. If it changed between the server evidence
read and the transaction read, the transaction aborts without evidence, plan,
snapshot, or receipt writes. This closes the authorization-to-commit seam
without weakening evidence immutability or trusting the client.

After App Check, the handler checks for an existing owner-scoped receipt before
reevaluating current activation. An exact retry therefore returns the original
receipt even if adaptation has since been disabled, while a changed command
that reuses the same identifier remains a conflict. A new command still has to
pass the current evidence and activation checks.

## Immutability and ownership

Recommendation evidence becomes server-owned once persisted. Clients may submit
an approval or decline command, but they must not rewrite recommendation inputs,
results, provenance, or prior decisions.

Activation control is operator-owned. Participant clients may read only the
minimum state needed to explain availability; they must never write the control
record or treat a locally supplied artifact version as approved.

## Current safety boundary

No production allowlist is created by #449, #451, or #453. The production
artifact policy remains empty, and a missing activation record fails closed.
The current draft base-plan and adaptation artifacts remain ineligible for
participant-facing use. Qualified approval through #119 and an explicit later
activation change remain required before a stable artifact version can enter
both the reviewed policy and the operator allowlist.
