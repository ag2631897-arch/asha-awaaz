# Product Requirements Document (PRD) — ASHA Awaaz

| | |
|---|---|
| **Version** | 1.0 (hackathon prototype) |
| **Owner** | Team Neural Knights |
| **Last updated** | 27 Nov 2026 |
| **Related** | 01 Overview · 03 SRS · 04 TRD · 07 UI/UX |

---

## 1. Summary

ASHA Awaaz lets an ASHA worker record a home visit once, by speaking in her own Hindi-English mix, confirm it by voice, and get the formats she needs from that single recording. It targets the double-entry burden (paper, then apps), delayed or skipped entries, and missed follow-ups.

## 2. Background and problem

- ASHAs visit homes daily and record each visit more than once (paper registers and cards, then apps).
- Recording while examining a patient is hard; formats are repetitive (UP observational study, 2014).
- Cards and registers feed incentive claims, so incomplete records can cost her money (MoHFW job aid; payment process study).
- Delays and errors can hide a missed antenatal check-up or vaccination.

**Problem statement.** *An ASHA spends her evenings re-entering what she already saw and did, so records are late, incomplete or wrong. She needs a way to record each visit once, in her own language, and trust that it was captured correctly.*

## 3. Goals and non-goals

### Goals (prototype)
1. A new user records and confirms one visit in **under 30 seconds without typing**.
2. The whole core flow works with **no API keys** and starts from one Docker command.
3. The app **never guesses**: unclear fields are blank and asked about.
4. A measured, honest accuracy benchmark on a small set of test utterances.
5. A clear story for judges: problem, evidence, working demo, plan.

### Non-goals (v1)
- Real patient data, real accounts, or a real backend database.
- Integration with government apps or ABDM.
- Clinical decision support or diagnosis.
- More than Hindi and English.

## 4. Users and personas

| Persona | Description | Needs |
|---|---|---|
| **P1 Kamla, ASHA** (primary) | 34, Class 10, basic Android phone, Hindi + English words, dialect influence, 6–10 visits a day | Fast single entry in her language; confidence it was heard right; no English menus |
| **P2 Rekha, ANM / supervisor** | Supports 8–15 ASHAs (illustrative) | See overdue visits and danger cases at a glance |
| **P3 Evaluator** | Runs the repo via Docker, may lack Hindi voice or a mic | App starts without keys; sample-phrase mode; clear errors |

## 5. User stories and acceptance criteria

Priority uses MoSCoW: **M** Must, **S** Should, **C** Could.

| ID | Pri | Story | Acceptance criteria |
|---|---|---|---|
| US-01 | M | As Kamla, I tap one big mic button and speak a visit note | **Given** the home screen, **when** I tap the mic and speak, **then** I see live text and the app listens until I stop or 8 s of silence |
| US-02 | M | As Kamla, I see my words turned into fields | **Given** a transcript, **then** a card shows patient, visit type, month/day, vitals, medicines, advice, next visit; confirmed fields have a green tick, missing ones are yellow |
| US-03 | M | I hear a short summary and say "haan" to save | **Given** a card, **then** the app reads names and numbers aloud and asks "Sahi hai?"; **when** I say "haan", **then** the record saves |
| US-04 | M | I can fix one field by voice | **When** I say "nahin, 140", **then** only the pending numeric field updates and is read back again |
| US-05 | M | The app asks when it is unsure | **Given** a missing required field, **then** the app asks one targeted question aloud ("Agli visit kab hai?") |
| US-06 | M | Bad audio does not create bad data | **Given** confidence below 0.6 or fewer than 3 words, **then** nothing is saved; the app says to repeat and shows a retry button; after two failures it suggests a quieter spot and offers large-button input |
| US-07 | M | I am warned of a danger prompt | **Given** a configured rule matches (e.g. BP at or above 140/90 in ANC), **then** a red banner says to tell the ANM immediately; no diagnosis is shown |
| US-08 | M | I can work without internet for saving | **Given** no connection, **then** saving and viewing still work and records show "sync pending"; the screen explains speech recognition needs a connection |
| US-09 | M | Evaluators can run it without keys | **Given** a fresh clone and `docker compose up`, **then** the main screen loads; optional features show "key not set" |
| US-10 | S | I can use sample phrases if my mic or Hindi voice fails | **Given** the sample mode, **then** tapping a phrase runs the full pipeline |
| US-11 | S | I see today's visits and who is due | **Then** the home list shows today's records and due/overdue visits |
| US-12 | S | One recording gives me the register layout and app-form layout | **Then** both views render from one record; CSV export and print work |
| US-13 | S | Rekha sees a dashboard | **Then** overdue visits, danger cases and counts per worker appear, with 8 seeded sample records |
| US-14 | S | I can switch between Hindi and English labels | **Then** all UI labels switch; stored data is unchanged |
| US-15 | C | I get spoken reminders for due visits | Stretch only |

## 6. Scope and priorities

### Must have (build first)
Voice capture, parser, confirm card, read-back, voice confirm/correct, missing-field question, low-confidence rule, danger prompt, offline save, Docker keyless start, mock-data banner.

### Should have
Sample mode, today's list and due logic, register and app-form views, CSV/print, dashboard on seeded data, language toggle, benchmark script, optional LLM extraction.

### Could have
Spoken reminders, edit/delete polish, PWA install, more visit types.

### Cut line
If something is not working by Sunday midday, cut Could-haves, then thin out Should-haves. The Must-have flow must be flawless.

## 7. Success metrics

### Hackathon acceptance (we can measure now)
| Metric | Target |
|---|---|
| New user records and confirms a visit without typing | Under 30 s |
| Clean-clone Docker start | Works with no `.env` |
| Parser field accuracy on our labelled test set | Report before/after numbers honestly (aim 90% or better) |
| Danger prompt on rule match | 100% of test cases |

### Pilot targets (8 weeks, ~50 ASHAs, one district) — *targets, not results*
| Metric | Baseline | Target |
|---|---|---|
| Time to record one visit | Today's double-entry time, measured in week 0 | Under 60 s, spoken and confirmed |
| Timeliness | Measured in week 0 | Above 90% recorded within 24 h |
| Accuracy | Checked against what the worker confirms aloud and a sample of her paper register | At least 90% of fields correct |
| Adoption | n/a | At least 70% still using weekly in week 8 |

## 8. Competitive and alternative landscape

- Existing government and NGO frontline-worker apps exist and are typically form-based with menus. We do not replace them; v1 produces ready-to-copy records and exports, with integration a later step.
- Generic voice assistants do not know the visit structure, the schedule or the "never guess" rule.
- Our differentiators: a single spoken entry, field-level read-back, domain-specific schedule and structure, honest benchmark, and a keyless, reproducible build.

## 9. Assumptions

| # | Assumption | Status |
|---|---|---|
| A1 | The target user has a basic smartphone with Chrome and mobile data at least sometimes | Unverified |
| A2 | Browser speech recognition handles Hindi-English mix well enough with a confidence rule and read-back | To be benchmarked |
| A3 | The visit types and fields listed are a reasonable simplification of ASHA work | **[VERIFY]** against state forms |
| A4 | ASHAs may measure BP in some programmes | **[VERIFY]**; BP optional |
| A5 | Evaluators open the app in Chrome-class browsers | Sample mode covers others |

## 10. Dependencies

| Dependency | Use | If costly or unavailable |
|---|---|---|
| Browser Web Speech API (recognition, synthesis) | Speech in/out | Sample mode and tap fallback; document limitation |
| Docker | Evaluator start | Provide non-Docker run instructions as secondary |
| Optional LLM (OpenAI-compatible endpoint) | Extra extraction quality | Rule-based parser remains the default |

## 11. Release plan

| Milestone | Date | Content |
|---|---|---|
| M1 | Fri 27 Nov | Skeleton, Docker, voice → parser → card → read-back → save |
| M2 | Sat 28 Nov | Corrections, missing-field flow, danger prompt, offline, low-confidence rule, tests |
| M3 | Sun 29 Nov | Views, dashboard, benchmark, live link, clean-clone test, video, deck |
| Submit | Mon 30 Nov | Freeze 6 pm; submit well before 11:59 pm |

## 12. Risks

See **01_PROJECT_OVERVIEW.md §14**. Top three: speech accuracy, domain correctness, scope creep.

## 13. Open questions

1. Can we get any informal check from someone with ASHA-work knowledge before the deadline? (Not required; flagged in deck as untested with users.)
2. Which danger-sign list to ship by default?
3. Should the live link be a static keyless deployment only? (Recommended: yes.)
