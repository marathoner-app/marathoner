# Founding cohort recruitment and validation plan

- **Status:** Active founding-beta plan
- **Last updated:** November 7, 2026
- **Product owner:** Kevin Tulloch
- **Related issue:** [#35](https://github.com/marathoner-app/marathoner/issues/35)
- **Invitation milestone:** [06A Founding Cohort Invitations](https://github.com/marathoner-app/marathoner/milestone/2)
- **Four-week milestone:** [06B Founding Cohort Four-Week Review](https://github.com/marathoner-app/marathoner/milestone/10)
- **Eight-week milestone:** [06C Founding Cohort Eight-Week Review](https://github.com/marathoner-app/marathoner/milestone/11)
- **Delivery plan:** [Marathoner zero-to-beta plan](zero-to-beta-plan.md)
- **Automatic completed-run import:** [Accepted boundary and delivery order](architecture/automatic-run-import.md)
- **Capacity forecast:** [Owner-session and gate forecast](capacity-forecast.md)
- **Product strategy:** [Product-first free-beta decision](product-first-beta-decision.md)
- **Data-integrity evidence:**
  [Firestore rules acceptance record](security/firestore-rules-acceptance.md)
- **Closed-beta decision:**
  [Individual TestFlight enrollment and provisional methodology](closed-beta-gate-decision.md)
- **Optional commercial discovery:** [Dormant commercial proof sprint](commercial-proof-sprint.md)

## Purpose

This document describes a potential approach for finding Marathoner's first
external participants and learning whether the product creates meaningful
value for them.

It is a working hypothesis rather than a committed marketing plan. GitHub
issues and milestones define scheduled work. Recruitment channels, targets,
and timing should change when participant evidence shows that a different
approach would be more responsible or effective.

January 15, 2027 remains the invitation floor and scope-or-date checkpoint. The
November 3 [capacity forecast](capacity-forecast.md) places capacity readiness
at December 27 optimistic, the invitation decision at February 28 likely, and
the conservative capacity date at August 8. Garmin approval has no published
completion bound and can move those dates later. Cohort timing follows the
product, provider, and responsibility gates rather than a forecast alone.

## Objective

Recruit a deliberately small founding cohort of first-time marathoners, support
them closely, and determine whether Marathoner helps them understand their
training and feel prepared and in control.

The first objective is learning, not download volume or revenue. A small group
that uses the product for several weeks and provides honest feedback is more
valuable than a large number of unqualified registrations.

## Operating responsibilities

- **Product owner and technical maintainer:** Kevin owns the implemented
  product, repository and release workflow, security and privacy posture,
  invitation-readiness decision, and final decisions under the current
  governance model.
- **Operating partner:** leads trusted in-person relationship development,
  local-channel learning, potential-participant discovery, face-to-face
  interviews and feedback, expectation testing, and privacy-safe synthesis of
  recurring themes.
- **Shared work:** challenge the participant definition, value proposition,
  cohort offer, recruitment sequence, feedback questions, and roadmap; convert
  proposed changes into focused GitHub issues before they become commitments.

This is an operating split, not an assignment of Android or other engineering
work. It does not add technical throughput to the capacity forecast, grant
production or participant-data access, or open invitations before the product
and responsibility gates pass.

## Product use before commercial proof

The [product-first decision](product-first-beta-decision.md) allows founding
beta invitations after the functional, provisional-methodology, safety,
privacy, security, integrity, support, and distribution gates pass. Formal interviews,
refundable reservations, and a paid concierge experiment are optional future
commercial research, not prerequisites for the cohort.

Relationship building and non-prescriptive field discovery may begin before
the cohort. Those conversations may test problems, language, expectations,
prototype comprehension, and channel fit, but they do not count as beta use,
professional methodology review, demand proof, or a release gate. Identifiable or
systematically collected responses require the approved private operating and
consent boundary.

The live cohort supplies product evidence: defects, onboarding completion,
comprehension, usefulness, adaptation trust, safety signals, engagement, and
support burden. It does not by itself prove willingness to pay, repeatable
acquisition, or product-market fit. Any later commercial study remains separate
from beta eligibility and cannot turn a provisional training boundary into
professional approval.

## Founding participant

The initial participant must be an English-speaking adult in the United States
who:

- is preparing for a first marathon within approximately six to twelve months;
- already runs consistently under the pinned provisional eligibility boundary;
- has recent training, availability, and a race horizon supported by the
  provisional plan family;
- wants structured guidance rather than only an activity tracker;
- is willing to log training and complete brief check-ins;
- is willing to discuss confusing, unhelpful, or missing parts of the product;
  and
- understands that the beta is not medical care or a substitute for an
  individual professional coach.

The founding beta does not support runners starting from no running, returning
after an inconsistent period, presenting a pain or unusual-symptom escalation,
or requesting a race horizon outside the provisional rules. Those runners receive
an honest unsupported result and may join later research; they do not receive
an improvised beta plan.

The cohort should include variation inside the provisional segment without trying
to represent every future Marathoner user. Numeric mileage, frequency,
duration, and progression thresholds are methodology decisions governed by the
disclosure, versioning, test, and change-control requirements in the closed-beta
decision.

## Cohort size and expansion

- Invite five to eight allowlisted participants in the first batch.
- Keep no more than eight participants active before the two-week operating
  review.
- Keep the closed experience beta at no more than eight active participants.
- Expansion requires a new recorded decision and re-evaluation of professional
  review, entity, support, safety, and privacy triggers.
- Pause invitations whenever a critical recommendation, privacy,
  data-integrity, safety, or support-capacity threshold fails.

## Participant offer

The initial invitation can be summarized as:

> Marathoner is being built for people preparing for their first marathon. We
> are looking for a small group of adults who already run consistently and want
> a structured, understandable first-marathon journey. Participation is free
> during the beta. In return, we ask for honest feedback, regular training logs,
> and a short weekly check-in.

The offer must describe the product's actual readiness. It must not promise a
race result, injury prevention, individualized medical advice, or features that
have not been tested.

## Readiness before recruitment

Participant invitations should not begin until Marathoner can:

- explain exactly what the beta includes and excludes;
- provide a usable mobile experience for the supported beta platforms;
- complete onboarding, plan acceptance, automatic completed-run import, manual
  fallback, and feedback flows;
- support account and data deletion requests;
- collect consent for the information required by the beta;
- respond to participant questions and product failures;
- provide conservative authored escalation guidance for pain or unusual
  discomfort; and
- explain how feedback and training data will be used.

Before invitations open, the exact provisional eligibility, progression,
hold/repeat, race-date rejection, pain escalation, fueling, hydration, sleep,
and recovery slice must be pinned, source-backed, versioned, tested, disclosed,
and covered by the closed-beta change-control and retirement path. Marathoner
must also avoid medical or guaranteed-outcome claims, explain material
recommendations, support participant withdrawal, and provide a process for
pausing recruitment or disabling unsafe guidance.

If that guarded provisional path is unavailable, the fallback is a
non-prescriptive research beta using participant-supplied or individually
human-reviewed plans.

## Supported beta clients

- iOS is required and is expected to use external TestFlight distribution.
- The responsive web application is primary for account creation, consent,
  intake, plan result/review/approval, configuration, history, and detailed
  analysis.
- The iOS application is primary for session recovery, today's workout, manual
  fallback, automatic completed-run import, perceived effort, optional notes,
  shoes, provisional guidance, bounded recommendation decisions, support, and
  deletion initiation.
- Every participant's actual device ecosystem must have a verified automatic
  import path before invitation. HealthKit and direct Garmin are the intended
  paths; a Garmin-to-Apple-Health summary bridge may cover only a specifically
  verified bounded iPhone case while direct access is pending.
- Both clients may expose support, withdrawal, deletion initiation, the daily
  loop, and provisional-plan context when doing so does not create conflicting
  records.
- Material writes require a network connection. The clients must say when the
  runner must reconnect rather than appearing to save an offline mutation.
- Android external distribution is not required for the founding cohort and
  has no committed date.

## Supported planning and adaptation

- Use one pinned provisional first-marathon plan family or a small set of
  deterministic variants for the eligible segment.
- Limit beta adaptation to rescheduling a provisional workout, holding
  progression, repeating a provisional period, or making no change.
- Require runner approval before a material plan revision.
- Do not autonomously increase intensity or training load, change the race or
  goal, predict a finish time, diagnose injury, or improvise outside the
  pinned rules.
- Deliver automatic completed-run import through #617. Defer Android external
  distribution, payments, AI planning, live GPS recording, push notifications,
  Android Health Connect, and all-day health data.

## Recruitment sequence

Channels should be tested in this order. Each stage should teach the team what
language, concerns, and product promises resonate before a broader stage
begins.

The operating partner leads relationship development and in-person learning
across these channels. The product owner confirms that any invitation,
prototype claim, data collection, or public material matches the current
product, consent, privacy, safety, and readiness boundaries.

### 1. Personal network and introductions

Start with runners, friends, colleagues, and people who know potential
first-time marathoners. Ask for a direct introduction rather than a general
social-media share.

A useful question is:

> Who do you know who already runs consistently, is preparing for a first
> marathon, and wants more structure and explanation than a static plan?

This channel should produce the earliest conversations because trust already
exists and feedback can be candid.

### 2. Local clubs and first-marathon programs

Participate in local running communities before asking to recruit from them.
Contact organizers directly and position Marathoner as a supplemental beta
tool, not a replacement for their coaches or community.

Potential collaboration includes:

- inviting a few eligible, consistently running first-marathon members into
  the cohort;
- presenting a free first-marathon planning session;
- collecting feedback from organizers about first-marathon confusion; and
- supporting a small group preparing for the same race.

### 3. Independent running stores

Running stores regularly meet customers buying their first proper shoes or
preparing for an unfamiliar distance. An in-person conversation may lead to:

- introductions to eligible first-marathon training groups;
- a small QR-code card for the cohort waitlist;
- an educational first-marathon session; or
- expert feedback about shoe education and replacement guidance.

Marathoner should provide useful education and should not imply that a store
endorses Marathoner or any guidance outside the reviewed beta boundary.

### 4. Race organizers

Begin with smaller races where a direct relationship is practical. Possible
offers include a beginner readiness checklist, an educational webinar, or a
limited number of beta invitations that the organizer distributes.

Organizers should communicate with their registrants. Marathoner should not ask
for participant contact lists or receive registration data without an explicit,
appropriate agreement and participant consent.

### 5. Online running communities

Relevant spaces may include first-marathon and beginner-running communities on
Reddit, Facebook, Discord, and race-specific group chats.

Marathoner outreach should contribute useful information, follow each
community's rules, and obtain moderator permission before recruiting. The
message should invite people to shape a focused first-marathon system rather
than ask for anonymous app downloads.

### 6. Creator research and founder-led content

Creator Radar may be used to identify relevant creators, communities, and
trusted connectors for thoughtful outreach. It is a research and recruitment
input, not a dependency of the Marathoner product or a substitute for consent.
Production attribution and automated outreach remain outside the beta critical
path.

Public content should use the founder's real training experience to answer
specific beginner questions. Potential topics include:

- what happens before a conventional marathon plan begins;
- why an easy run may feel too hard;
- how Couch to 5K, base building, and marathon training fit together;
- what first-time marathoners should understand about shoes and mileage;
- how fueling, hydration, pacing, and sleep affect preparation; and
- how a plan should respond when training no longer matches the schedule.

Each useful piece can point to one founding-cohort waitlist. Content should
teach first and recruit second.

### 7. Marathoner Strava club

A Marathoner Strava club may provide cohort events, updates, and encouragement
without adding a social feed to the product. It should complement the private,
focused Marathoner experience rather than become a prerequisite for using it.

### 8. Participant referrals

After a participant has received meaningful value for approximately two weeks,
ask whether they know one other first-time marathoner who may benefit. A simple
personal invitation is enough for the first cohort. A complex referral system
is unnecessary.

### 9. Small paid experiments

Paid acquisition should begin only after organic participants demonstrate that
they can complete onboarding, understand the plan, and remain engaged.

Early experiments should test a specific message with a small budget and a
defined learning question. Broad app-install campaigns should not substitute
for evidence that the experience works.

## Initial funnel and operating limits

The first recruitment funnel is a directional learning target, not an industry
benchmark or growth quota:

| Stage | Initial target |
| --- | ---: |
| First invitation batch | 5–8 |
| Maximum active during the closed experience beta | 8 |
| Expansion above eight | New recorded decision required |

Every difference from these numbers is evidence. High interest with poor
onboarding indicates a product or expectation problem, while weak commitment
after focused conversations may indicate an unclear or undifferentiated value
proposition.

## Validation signals

The versioned definitions, formulas, evidence owners, and Proceed / Refine /
Pause cutoffs are precommitted in the
[founding-cohort decision thresholds](founding-cohort-decision-thresholds.md).
That document is the authority when a narrative description here is less
specific.

### Activation

A participant is activated when they:

1. complete onboarding;
2. understand and accept the initial plan;
3. identify the next scheduled workout; and
4. log a first activity or required check-in.

### Four-week use

A four-week active participant has used Marathoner during at least three of the
first four weeks and can explain what they are doing next and why.

The first review should examine:

- where onboarding was abandoned;
- whether the plan was understood and trusted;
- whether logging became part of the participant's routine;
- which guidance changed a decision or behavior;
- whether the participant felt more prepared and in control; and
- which confusing or unsafe behaviors require correction.

Ask runners to open Training summary in Analyze before explaining the figures.
“What does this tell you about your week? Which dates and runs count, and
what is unclear?” If they have a shortened outing or a lighter week, ask
how it appears in the log and the plan. Note whether they can tell an
unconfirmed workout from a skipped one.

### Eight-week use

An eight-week active participant has used Marathoner during at least six of the
first eight weeks and still considers it useful to their preparation.

The second review should examine:

- whether the plan remained realistic as life and training changed;
- whether adjustments were understood and approved;
- whether effort, shoe, sleep, fueling, hydration, and pacing guidance arrived
  at useful times;
- whether participants would recommend the experience to another first-time
  marathoner; and
- why participants reduced or stopped using the product.

Ask “When did you last use this summary, and what did you want to know?
How would you answer that question with your watch or training log?”
Record when another tool already answers it just as well. Summarize the
feedback without copying individual training records into the review.

### Safety and trust

Acquisition should pause when a critical training recommendation, safety
escalation, privacy, or data-integrity failure remains unresolved. Growth is not
evidence of success when participants cannot safely understand or rely on the
product.

## Decision gates

At the two-week, four-week, and eight-week reviews, choose one of three paths:

- **Proceed:** Participants activate, return, understand the guidance, and
  report increasing preparedness. Recruit a slightly larger cohort or test the
  next channel.
- **Refine:** People want the outcome but onboarding, comprehension, or ongoing
  use is weak. Correct the experience and repeat a small cohort.
- **Pause:** Trust, safety, product value, or support capacity is inadequate.
  Stop recruitment until the underlying problem is resolved.

The owner should not increase paid acquisition merely to compensate for weak
activation or retention.

## Activities to defer

Until the initial cohort produces dependable evidence, avoid:

- broad Instagram, TikTok, or app-install campaigns;
- paid influencer sponsorships;
- expensive race-expo booths;
- large public launch announcements;
- complex referral rewards; and
- purchasing large, low-intent email or waitlist audiences.

## Public and private information

The public repository may contain:

- this strategy and its revisions;
- aggregate funnel counts;
- anonymized themes and product learnings;
- public recruitment materials; and
- decisions produced from cohort evidence.

The public repository must not contain:

- participant names, email addresses, phone numbers, or account identifiers;
- individual health or training records;
- private interview notes or recordings, if optional research later occurs;
- credentials, consent records, or access tokens;
- private partner conversations or contracts; or
- sensitive budgets and acquisition-account information.

Participant operations require a private system with appropriate access,
retention, consent, and deletion practices. Anonymization means removing enough
context that a person cannot reasonably be identified, not merely deleting
their name.

## Open questions

- What beta evidence should shape the later professional review packet, and
  which qualified experts should review it before broader use?
- When should the current private research boundary expand beyond one operator,
  and what access, consent, retention, and live-product controls must be proved
  first?
- Which local clubs, stores, and races are appropriate first partners?
- What evidence should permit the first paid acquisition experiment?
- How should participation end when a runner graduates, withdraws, or changes
  their marathon goal?
