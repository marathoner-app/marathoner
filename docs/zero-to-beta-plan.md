# Marathoner zero-to-beta plan

- **Status:** Active delivery plan
- **Last updated:** November 7, 2026
- **Product owner and current implementer:** Kevin Tulloch
- **Decision checkpoint:** January 15, 2027; it is the optimistic invitation floor, precedes the February 28 likely forecast, and is not a delivery promise
- **Master tracker:** [GitHub issue #104](https://github.com/marathoner-app/marathoner/issues/104)
- **Active remediation:** [Committee remediation sprint](committee-remediation-sprint.md)
- **Founding-beta contract:** [GitHub issue #117](https://github.com/marathoner-app/marathoner/issues/117)
- **Automatic completed-run import:** [Accepted boundary and delivery order](architecture/automatic-run-import.md)
- **Capacity forecast:** [Owner-session and gate forecast](capacity-forecast.md)
- **Legal entity and Apple enrollment:** [Decision and execution path](operations/legal-entity-and-apple-enrollment.md)
- **Closed-beta gates:** [Individual TestFlight enrollment and provisional methodology](closed-beta-gate-decision.md)
- **Product strategy:** [Product-first free-beta decision](product-first-beta-decision.md)
- **Resource sequencing:**
  [Internal-first spending decision](internal-first-resource-sequencing.md)
- **Optional commercial research:** [Dormant commercial proof sprint](commercial-proof-sprint.md)
- **Methodology review:** [Qualified review protocol](methodology/README.md)
  and [initiation decision](methodology/founding-beta-review-decision.md)

## Outcome

Marathoner may invite a small, allowlisted founding cohort only after the
evidence gates in this plan pass. The beta supports a bounded first-marathon
loop: intake, a pinned provisional plan family, daily use, automatic
completed-run import with manual fallback, completed-run feedback, deterministic
hold/repeat/reschedule recommendations, timely provisional guidance, and informed
approval of material plan changes.

January 15, 2027 remains the contractual invitation floor and scope-or-date
checkpoint. The November 3 [capacity recalibration](capacity-forecast.md)
includes automatic completed-run import and places capacity readiness at
December 27, 2026 optimistic, the invitation decision at February 28, 2027
likely, and the conservative capacity date at August 8, 2027. Garmin provider
approval has no published completion bound and may move any provider-complete
date later. The optimistic capacity date does not permit invitations before
January 15 without a separate contract change. None of these dates promises
beta access, public launch, completed cohort validation, or an Android external
release.

The September 2026 committee review found that the target remains conditional
on methodology authority, executable issue decomposition, client data
integrity, operational readiness, and participant evidence. The
[committee remediation sprint](committee-remediation-sprint.md) is the
canonical backlog for closing those gaps.

The October 8 [product-first decision](product-first-beta-decision.md) removes
formal interviews, hosted reservations, and a paid concierge experiment from
the beta critical path. That choice accepts unresolved commercial uncertainty
so owner attention can go to the functional product. Product payments and live
recommendations represented as professionally reviewed remain outside the beta
boundary.

The October 26
[resource-sequencing decision](internal-first-resource-sequencing.md) makes
internal completeness the default predecessor to material external spending.
Implementation, fixtures, automated tests, emulators, owner accounts, and
available physical-device development should advance before professional
review, entity and Apple organization costs, or other significant commitments
are activated.

The November 7 [closed-beta decision](closed-beta-gate-decision.md) now selects
an individual Apple Developer Program membership and permits a pinned,
explicitly provisional methodology for the first five to eight known testers.
It defers independent review and California entity/organization enrollment to
named expansion triggers. It does not defer TestFlight App Review or the
privacy, access, integrity, reliability, disclosure, safety, and support gates
in this plan.

This sequencing accepts that a deliberately deferred external wait may later
move the invitation date. It does not permit a forecast date to override an
unmet gate.

## Founding-beta contract

### Supported participant

The founding beta supports an English-speaking adult in the United States who:

- is preparing for a first marathon;
- already runs consistently under the pinned provisional eligibility boundary;
- has a race horizon, recent training, and availability supported by the
  pinned provisional beta rules;
- is willing to log training and complete brief feedback check-ins; and
- understands that Marathoner is experimental training support, not medical
  care or an individual professional coach.

The founding beta does not support someone starting from no running, returning
after an inconsistent period, presenting a pain or unusual-symptom escalation,
or requesting a race timeline outside the provisional rule boundary. Those people
receive an honest unsupported result rather than an improvised plan. Numeric
mileage, frequency, duration, and progression thresholds are provisional
methodology for this cohort and remain subject to the disclosure, versioning,
test, and change-control requirements in the November 7 decision.

The broader product vision still includes couch-to-5K and base-building paths.
They are deferred until the first narrow workflow produces trustworthy safety,
support, and product evidence.

### Cohort size and sequence

- The first invitation batch contains five to eight allowlisted participants.
- No more than eight participants may be active before the two-week operating
  review.
- Expansion beyond eight requires a new recorded decision and re-evaluation of
  the professional-review, entity, support, safety, and privacy triggers.
- Recruitment pauses when support capacity, safety, privacy, recommendation, or
  data-integrity evidence fails its threshold.
- The beta remains free in exchange for structured feedback.

The founding beta is free. Any later interviews, reservations, or concierge
offers remain separate optional commercial research governed by a newly
recorded activation decision; they do not convert the beta into a paid launch.

### Plan and adaptation boundary

- Use one pinned, source-backed provisional first-marathon plan family or a
  small set of deterministic variants for the supported runner segment.
- Generate recommendations from explicit, versioned, tested rules and authored
  explanations. Generative AI is not required.
- Limit beta adaptation to rescheduling a provisional workout, holding
  progression, repeating a provisional period, or making no change.
- Require informed runner approval before a material plan revision.
- Do not autonomously increase intensity or training load, change the race or
  goal, predict a finish time, diagnose injury, or improvise outside the
  pinned rule set.

### Supported clients

| Capability | Responsive web | iOS through TestFlight |
| --- | --- | --- |
| Account creation, recovery, consent, and intake | Primary | Sign-in and session recovery |
| Plan generation result, review, and approval | Primary | Read approved plan and next workout |
| Configuration, history, and detailed analysis | Primary | Compact daily context |
| Today's workout and automatic completed-run import | Review imported records | Primary through HealthKit and verified provider paths |
| Manual completion and correction | Supported fallback | Supported fallback |
| Effort, optional notes, and shoe capture | Supported | Primary |
| Provisional guidance and bounded adjustment decision | Supported | Primary |
| Support, withdrawal, and deletion initiation | Supported | Required in app |

Both clients use the same owned, versioned records. The web application remains
a first-class product surface and is not replaced by the iOS work.

### Network and platform boundary

- Material writes require a network connection. Plan approval, run completion,
  adjustment decisions, consent changes, and deletion requests must not enter a
  custom offline mutation queue.
- A client may show its last safe in-memory or platform-provided cached view,
  but it must say when reconnecting is required to save or change data.
- iOS is required for the founding beta. External TestFlight is the intended
  distribution path unless a later recorded decision changes it.
- Every invited participant must have a verified automatic completed-run path
  for the device ecosystem they use. HealthKit is first on iOS; direct Garmin
  Activity API ingestion is delivered through the shared import boundary.
- Android external distribution, payments, AI planning, live GPS recording,
  push notifications, Android Health Connect, and all-day health data are
  excluded.
- No technical delivery commitment assumes another maintainer joins. The
  operating partner's field work is tracked separately from engineering
  throughput.

No payment or refundable-reservation flow is required for the founding beta.
Any future payment research requires a separate activation decision and the
appropriate seller, consent, terms, refund, and private-record controls.

### Provisional methodology boundary

The first closed cohort may exercise pinned provisional planning, adaptation,
and educational guidance only after the guarded deployment, disclosure,
consent, versioning, unsupported-result, and conservative symptom behavior in
the [closed-beta decision](closed-beta-gate-decision.md) is implemented and
proved. Until then, participant builds remain non-prescriptive. If that guarded
path cannot be made reliable, the fallback is a participant-supplied or
individually human-reviewed plan used to test interfaces, logging,
comprehension, and feedback.

## Product-first validation boundary

The [product-first free-beta decision](product-first-beta-decision.md) makes
functional and responsible product evidence the prerequisite for invitations.
The beta must prove the supported account, intake, plan, daily-use, logging,
bounded-adaptation, support, and deletion journeys on the responsive web and
iOS clients. It must also pass the provisional-methodology controls, safety,
security, privacy, integrity, reliability, accessibility, support, and
external-distribution gates in this plan.

The completed #211–#214 materials are retained as optional future commercial
research infrastructure. No real participant evidence has been collected.
Issues #126 and #215–#218 do not block the beta or the bounded adaptation work
permitted by the closed-beta decision. Product payments and acquisition-scale
work remain deferred until a later commercial-priority decision.

## Architecture decision boundary

The accepted
[mobile client ADR](architecture/mobile-client-architecture.md) selects the
root Vite and React application inside a thin Capacitor 8 iOS shell. Expo plus
Firebase JS remains historical fallback evidence; Expo plus React Native
Firebase is reconsidered only if native attestation, telemetry, or another hard
requirement triggers the ADR's reopen rules.

The decision does not claim participant readiness. Issue #177 promoted the
production-shaped shell and #125 proved explicit beta selection. Internal
TestFlight build 9 now supports owner/operating-partner use and valid beta App
Check traffic is observable. Issues #122, #140, #161, #205, #206, #624, and
#691 retain external distribution, accessibility, enforcement, import-matrix,
and invitation-readiness gates. Failure of a binding gate can reopen the
framework choice or move the date.

The existing web application remains canonical. Do not relocate it or build a
generalized shared workspace. Keep only the minimum pure TypeScript contracts
and fixtures required across real boundaries. Android uses the same Capacitor
direction by default but remains in its holding milestone until #90 produces
separate Android evidence.

## Delivery waves

Each wave ends in observable evidence, not only merged code. Work may overlap
when it does not weaken the preceding gate. The targets below are the original
evidence checkpoints. The [capacity forecast](capacity-forecast.md) records
the current November 3 optimistic, likely, and conservative scenarios,
including automatic completed-run import and external provider timing.

| Wave | Target | Tracker | Required outcome |
| --- | --- | --- | --- |
| 00 Solo Delivery and Beta Contract | October 4, 2026 | [#54](https://github.com/marathoner-app/marathoner/issues/54) | One canonical beta promise, solo delivery workflow, issue hierarchy, and approved scope boundaries. |
| 01 Shared Mobile Foundation | October 18, 2026 | [#33](https://github.com/marathoner-app/marathoner/issues/33) | A physical iPhone can authenticate and exchange one typed training record with the preserved web application through the approved least-duplicated client boundary. |
| 02 Intake and Initial Plan | November 15, 2026 | [#65](https://github.com/marathoner-app/marathoner/issues/65) | A representative supported runner can complete intake, receive a pinned provisional deterministic plan or honest unsupported result, approve the plan, and identify the next workout. |
| 03 Track, Learn, and Adapt | December 6, 2026 | [#105](https://github.com/marathoner-app/marathoner/issues/105), [#106](https://github.com/marathoner-app/marathoner/issues/106) | A runner can log what happened, receive an authored explanation and deterministic adjustment recommendation, and approve or decline a material change. |
| 04 iOS Daily Companion | December 20, 2026 | [#108](https://github.com/marathoner-app/marathoner/issues/108) | The complete daily loop is usable on a physical iPhone; an individual Apple Developer Program membership supplies the paid-team signing path required for App Attest proof and a TestFlight candidate. |
| 05 Trust and External-Beta Readiness | January 8, 2027 | [#107](https://github.com/marathoner-app/marathoner/issues/107), [#109](https://github.com/marathoner-app/marathoner/issues/109) | Safety boundaries, privacy and deletion, accessibility, reliability, support, consent, instrumentation, and TestFlight operations satisfy the beta checklist. |
| 06A Founding Cohort Invitations | January 15, 2027 | [#129](https://github.com/marathoner-app/marathoner/issues/129) | Five to eight allowlisted invitations may open only when every invitation blocker passes. |
| 06B Four-Week Review | February 12, 2027 | [#131](https://github.com/marathoner-app/marathoner/issues/131) | Activation, comprehension, trust, safety, usefulness, and support burden produce a proceed, refine, or pause decision. |
| 06C Eight-Week Review | March 12, 2027 | [#128](https://github.com/marathoner-app/marathoner/issues/128) | Continued usefulness, adaptation trust, willingness to pay, and the next experiment receive a recorded decision. |

## Evidence gates

### Product evidence: prove a functional and responsible beta

The invitation gate tests whether the implemented product is complete enough,
understandable enough, and responsibly operated for a small allowlisted cohort.
It does not require pre-launch proof of demand or willingness to pay and does
not claim product-market fit. Optional commercial research remains documented
in the [dormant sprint](commercial-proof-sprint.md).

### October: prove the delivery and client foundation

By October 18:

- the beta contract is consistent across the roadmap, product vision, and
  cohort plan;
- issue #83 records Capacitor as the selected stack, the rejected alternatives,
  minimal repository boundary, migration sequence, and reopen triggers;
- a development build launches on a physical iPhone;
- the iOS client can authenticate against the Marathoner Firebase project;
- iOS and web can read and write the same typed sample training record without
  breaking ownership rules; and
- the owner can produce a repeatable local or hosted iOS development build.

If this evidence is missing, feature expansion pauses while the architecture or
schedule is corrected. Android external distribution is not substituted for
the iOS proof.

### November: prove the initial-plan journey

By November 15, supported, unsupported-base, unsafe-escalation, and infeasible
race-date fixtures must complete the appropriate path:

1. create or load an owned runner profile;
2. provide race, current-running, availability, and schedule context;
3. receive a feasible plan from the reviewed deterministic family or an honest
   unsupported result;
4. understand and approve the proposed plan; and
5. find the next scheduled workout.

The gate requires versioned contracts, rule tests, persistence, and an
explainable result. It does not require generative AI.

### December: prove the differentiating daily loop

By December 6, at least one representative scenario must work end to end on a
device:

1. view the intended workout;
2. log completion and perceived effort;
3. accumulate a pattern rather than overreact to one difficult run;
4. receive an authored explanation and deterministic recommendation;
5. approve or decline a material adjustment; and
6. see the resulting plan state consistently on iOS and web.

By December 20, that loop must run on a physical iPhone from an installable
internal or TestFlight candidate with honest loading, empty, offline, and
recoverable-error behavior. Offline material actions must show that a network
connection is required rather than appearing saved. Failure of either December
gate triggers scope or date review before external invitations are promised.

## Wave exit conditions

### Wave 00: Solo Delivery and Beta Contract

- Publish this plan and make the GitHub master tracker its execution view.
- Replace roadmap language that assumes a particular contributor or two-person
  capacity.
- Preserve zero required approving reviews while the repository has one active
  maintainer; the owner still performs the final diff review.
- Define the beta-supported clients and explicitly hold Android external release
  outside the critical path.
- Ensure CI, issue templates, and the issue-to-PR guide support review of
  complete, verifiable outcomes.

### Wave 01: Shared Mobile Foundation

- Compare the candidate Capacitor and Expo paths on a physical iPhone and
  approve issue #83 from evidence.
- Preserve the deployed web experience during any workspace migration.
- Establish a single source of truth for portable training contracts and
  cross-client fixtures.
- Prove authentication, ownership, read/write synchronization, local build
  instructions, and repeatable verification on a physical iPhone.
- Prove online-required material writes, honest reconnect behavior, and the
  minimum revision-based conflict policy.

### Wave 02: Intake and Initial Plan

- Persist the minimum runner profile needed for plan generation.
- Support the ratified consistent-runner segment and reject deferred starting
  groups honestly.
- Report when a requested race date cannot support a responsible progression.
- Generate plans only from explicit, versioned, tested rules.
- Let the runner understand and approve a plan before activation.
- Persist the plan and expose the next workout to both supported clients.

### Wave 03: Track, Learn, and Adapt

- Capture completion, perceived effort, pain/discomfort signal, optional notes,
  date, and shoes at the level required by the rules.
- Detect meaningful patterns without allowing one hard run to rewrite a plan.
- Produce deterministic recommendations with authored explanations.
- Require informed approval for material load, intensity, phase, feasibility,
  or goal changes.
- Introduce essential guidance when it becomes useful: easy effort, shoes,
  fueling, hydration, sleep, recovery, safety escalation, and why a plan
  changed.

### Wave 04: iOS Daily Companion

- Deliver the today, logging, feedback, guidance, and adjustment-approval loop
  on iOS.
- Meet core VoiceOver, Dynamic Type, contrast, touch-target, keyboard-entry, and
  reduced-motion expectations applicable to the interface.
- Exercise authentication, synchronization, offline boundaries, session
  recovery, and representative device states on a physical iPhone.
- Produce an installable candidate without requiring an Android external build.

### Wave 05: Trust and External-Beta Readiness

- Complete account recovery and the accepted
  [account/training-data deletion](architecture/account-deletion.md) request,
  operator-runner, and rehearsal paths.
- Publish truthful beta consent, privacy, data-use, limitations, and support
  language.
- Use the
  [founding-beta incident and support playbook](operations/founding-beta-incident-and-support.md)
  for incident triage, participant support, privacy-safe records, named pause
  decisions, communication, and resumption. Live rollback, feature-disable,
  deletion, export, and restore evidence remains in #124 after its dependencies
  pass.
- Instrument activation and cohort measures without placing participant records
  or private research notes in the public repository.
- Complete the TestFlight metadata, review, tester, feedback, and release
  checklist with schedule buffer.
- Require the machine-checked
  [closed-beta methodology parity record](operations/closed-beta-methodology-parity-and-readiness.md)
  so missing physical-iPhone evidence, rollback proof, or mismatched artifact
  versions block invitations rather than becoming an informal exception.
- Run accessibility, reliability, security-rules, and critical-flow checks.

### Wave 06: Founding Cohort

- Invite five to eight allowlisted participants initially.
- Keep no more than eight participants active throughout this closed experience
  beta.
- Review activation, comprehension, adaptation trust, safety, and support burden
  before making a new expansion decision.
- Pause invitations for unresolved critical recommendation, privacy,
  data-integrity, or safety failures.

## Safety and methodology status

Independent professional review is deferred for the first five-to-eight-person
closed experience beta. The exact provisional rules and guidance used by that
cohort must still be pinned, versioned, deterministic, source-backed, tested,
and clearly disclosed. A disclaimer is not the safety system.

The [qualified review protocol](methodology/README.md) defines the reviewer
roles, independence rules, versioning, decision evidence, and change control.
Its [founding-beta inventory](methodology/beta-review-inventory.md) enumerates
the future professional-review surface. The protocol is ready, but every
inventory row is currently unapproved. Closed-beta use under the November 7
decision does not change those statuses.

Before invitations open, the beta must:

- identify the provisional ruleset and content versions and describe the
  bounded beta as experimental and not professionally reviewed;
- avoid diagnosis, treatment claims, injury-prevention promises, and guaranteed
  outcomes;
- use conservative, authored escalation boundaries for pain, unusual symptoms,
  and race-date infeasibility;
- keep material recommendations versioned, testable, explainable, and subject
  to runner approval;
- make it possible to stop recruitment and disable unsafe guidance; and
- give participants a clear support and withdrawal path.

Additional starting segments, rules, guidance, or expansion beyond eight known
testers trigger a new decision and re-evaluation of qualified review. Beta
evidence may identify what needs review, but it does not convert provisional
guidance into professionally approved guidance.

## Creator Radar boundary

Creator Radar may help identify and research potential founding participants,
communities, or trusted connectors. It is an optional recruitment input, not a
runtime dependency or a gate for opening the Marathoner beta.

The existing inert Creator Radar event publisher remains outside the browser
graph and outside the critical path. Production attribution deployment,
creator outreach automation, and acquisition-scale integrations are deferred
until they have their own approvals. Participant consent, outreach records, and
private research data must not be placed in this public repository.

## Critical path and scope control

The critical path is:

```text
beta contract -> iOS/shared foundation -> bounded intake and initial plan
              -> guarded provisional rules and disclosure
              -> tracking and bounded adaptation
                         -> provider-neutral import -> iOS/HealthKit daily companion
                         -> direct Garmin and cross-provider proof
                         -> trust/readiness -> invitations
                         -> four/eight-week reviews
```

Android external distribution, generative AI, payments, social features, live
GPS recording, all-day health data, advanced analytics, multiple race
distances, and a broad public launch are outside that path. Automatic
completed-run import is now inside the path through #616 and #617.

When a gate is missed, choose explicitly among reducing nonessential scope,
moving the cohort date, or changing the product commitment. Do not silently
weaken the evidence gate or rename unfinished work as beta-ready.

## Working model

The technical roadmap is currently planned for one owner-developer working
around a full-time job, marathon training, and personal commitments. Group
related issues by the outcome a runner can experience and the team can
verify. A pull request may span several work sessions. Make dependencies,
risks, and verification evidence clear for owner review.

An operating partner now owns a non-engineering lane: in-person relationships,
potential-participant discovery, recruitment-channel learning, interviews, and
feedback synthesis. That work can run alongside product delivery and can
propose changes to any assumption. It does not add engineering throughput to
the forecast, authorize beta invitations, replace required provisional-
methodology controls, or make formal commercial proof a release gate.

The plan does not reserve Android or any other area for a hypothetical future
technical contributor. Android remains a post-founding-beta follow-on rather
than the operating partner's assigned implementation lane. If another technical
maintainer joins, ownership follows demonstrated capacity and an explicit issue
assignment; dates and gates remain unchanged until the roadmap is deliberately
revised.
