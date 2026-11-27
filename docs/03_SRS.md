# Software Requirements Specification (SRS) — ASHA Awaaz

| | |
|---|---|
| **Version** | 1.0 |
| **Standard** | Structured after IEEE 830 / ISO 29148 headings (lightweight) |
| **Priority key** | **M** Must · **S** Should · **C** Could |

---

## 1. Introduction

### 1.1 Purpose
This document specifies the functional and non-functional requirements of ASHA Awaaz, a voice-first web application that lets an ASHA community health worker record a home visit once by speaking, confirm it by voice, and obtain the formats she needs.

### 1.2 Scope
ASHA Awaaz v1 is a single-page web app served from one Docker container. It runs fully without API keys. It stores records on the device (IndexedDB). It uses the browser's speech recognition and speech synthesis. An optional server endpoint can call an LLM when a key is configured.

### 1.3 Definitions
See glossary in **01_PROJECT_OVERVIEW.md §16**.

### 1.4 References
Appendix B.

### 1.5 Intended readers
Developers, judges/evaluators, and anyone reviewing the product design.

---

## 2. Overall description

### 2.1 Product perspective
Standalone prototype. No dependency on government systems. Exports (CSV, print) allow manual transfer into other systems.

### 2.2 Product functions (summary)
Voice capture → parse → validate and safety prompts → confirm and correct → store → views (today's list, register, app form, dashboard, CSV).

### 2.3 User classes
| Class | Description |
|---|---|
| ASHA worker | Primary user; limited typing comfort; speaks Hinglish |
| ANM / supervisor | Reads dashboard and exports |
| Evaluator / developer | Runs from source or Docker; may use sample mode |

### 2.4 Operating environment
- Client: current Chrome or Chromium-based browsers on Android and desktop. Other browsers: UI works; speech features may be limited (sample mode available).
- Server: Node.js 20 in a container; Docker Compose v2.
- Network: speech recognition needs internet; everything else works offline once loaded.

### 2.5 Constraints
- Must start with no secret keys and no `.env` file.
- Public GitHub repository with `docker-compose.yml` mapping a port that serves the real app.
- Mock data only.
- About 300+ lines of original code written during the hackathon.
- Browser speech APIs behave differently across devices and browsers.

### 2.6 Assumptions and dependencies
See **02_PRD.md §9–10**.

---

## 3. Functional requirements

### 3.1 Voice capture

| ID | Pri | Requirement |
|---|---|---|
| FR-01 | M | The home screen shall show one large microphone button and a list titled "Aaj ki visit". |
| FR-02 | M | On tap, the system shall start speech recognition with language `hi-IN` and show interim text live. |
| FR-03 | M | The system shall stop listening after 8 seconds of silence and prompt gently ("Kuch sunai nahin diya. Boliye."). |
| FR-04 | M | If recognition confidence is below 0.6, or the transcript has fewer than 3 words, the system shall not parse or save; it shall say "Awaaz saaf nahin aayi, dobara boliye" and show a retry button. |
| FR-05 | M | After two consecutive failures the system shall suggest a quieter spot and offer large-button input (visit type choices and a number pad). |
| FR-06 | S | A **sample-phrase mode** shall let the user tap predefined phrases to feed the same pipeline when the mic or speech recognition is unavailable. |
| FR-07 | M | If speech recognition is unsupported, the system shall say so in Hindi and English and offer sample mode. |

### 3.2 Parsing and extraction

| ID | Pri | Requirement |
|---|---|---|
| FR-10 | M | A rule-based parser shall extract: `patient_name`, `visit_type`, `hbnc_day`, `pregnancy_month`, `child_age_months`, `bp_systolic`, `bp_diastolic`, `temperature_c`, `weight_kg`, `medicines_given`, `advice`, `next_visit_date`, `danger_flags`, `missing_fields`. |
| FR-11 | M | The parser shall accept transcripts in Devanagari, Roman (Hinglish) or mixed script, and numbers as digits or Hindi/Hinglish words. |
| FR-12 | M | Hindi number words shall be converted to digits, including forms such as *dedh sau* (150), *dhai sau* (250), *saatvaan* (7th) and compounds up to 9999. |
| FR-13 | M | Dates such as "15 tarikh" shall resolve to the next upcoming 15th relative to today; "kal", "parso", "N din baad" and "agle hafte" shall be supported. The resolved date shall be read back. |
| FR-14 | M | Honorifics in names (ben, behen, didi, ji, devi) shall be stripped for storage and kept for read-back. |
| FR-15 | M | The parser shall **never guess**: a field it cannot determine shall be null and listed in `missing_fields`. |
| FR-16 | S | If an LLM key is configured, the server shall offer `POST /api/extract`; the client may use it to improve extraction. LLM output shall be accepted only if it validates against the schema and range checks; otherwise the rule-based result stands. |
| FR-17 | S | If values from the parser and the LLM conflict, the field shall be marked uncertain (yellow) for the user to confirm. |

### 3.3 Validation and safety prompts

| ID | Pri | Requirement |
|---|---|---|
| FR-20 | M | Values shall be range-checked (e.g. systolic 60–260, diastolic 30–160, pregnancy month 1–9, HBNC day in {1, 3, 7, 14, 21, 28, 42}); out-of-range values are treated as missing and asked again. |
| FR-21 | M | A configurable rule set shall produce `danger_flags`. Default: BP with systolic ≥ 140 or diastolic ≥ 90 for ANC visits; keyword rules for heavy bleeding, fever, foul-smelling discharge, baby not feeding, fast breathing, convulsions. **[VERIFY]** list and thresholds against MoHFW guidance. |
| FR-22 | M | When a danger flag exists, a red banner shall say "Savdhan: ... Turant ANM ko batayein." The app shall not show a diagnosis or treatment advice. |
| FR-23 | M | A visible banner shall state the prototype uses fake data. |

### 3.4 Confirmation and correction

| ID | Pri | Requirement |
|---|---|---|
| FR-30 | M | A confirmation card shall show each field in large type, green tick for parsed values, yellow for missing or uncertain. |
| FR-31 | M | The system shall read back the summary in Hindi with speech synthesis, always including patient name and numeric values, speaking numbers as whole numbers (not digit by digit). |
| FR-32 | M | The system shall then ask "Sahi hai?" and listen for: **haan / ha / sahi / theek** (save), **nahin / nahi / galat** (redo). |
| FR-33 | M | A correction phrase such as "nahin, 140" or "BP 140 tha" shall update only the targeted field, then the changed field shall be read back. |
| FR-34 | M | For the first missing required field the system shall ask one targeted question aloud (priority: patient name, visit type, month/day/age, next visit date). |
| FR-35 | M | Yes/No and retry shall also be available as large buttons. |

### 3.5 Storage and offline behaviour

| ID | Pri | Requirement |
|---|---|---|
| FR-40 | M | On confirmation the record shall be saved to IndexedDB with `id`, timestamps, `sync_status = pending`, the original transcript and recognition confidence. |
| FR-41 | M | Saving, listing and viewing shall work offline. The UI shall show a "sync pending" badge and state that speech recognition needs a connection. |
| FR-42 | S | The user shall be able to edit or delete a saved record. |
| FR-43 | S | There shall be no real sync target in v1; the "sync" state is simulated and clearly labelled. |

### 3.6 Views and reports

| ID | Pri | Requirement |
|---|---|---|
| FR-50 | M | The home list shall show today's visits. |
| FR-51 | S | The system shall compute next-due visits from visit type and recorded day/age (HBNC 3, 7, 14, 21, 28, 42; HBYC 3, 6, 9, 12, 15 months) and show due and overdue items. |
| FR-52 | S | A register-style view and an app-form-style view shall render from the same record; both printable. |
| FR-53 | S | CSV export of records. |
| FR-54 | S | A supervisor dashboard shall show overdue visits, danger cases and counts per worker, using 8 seeded sample records. |
| FR-55 | S | A language toggle shall switch UI labels between Hindi and English. |
| FR-56 | C | Spoken reminders for due visits. |

### 3.7 Operations and developer features

| ID | Pri | Requirement |
|---|---|---|
| FR-60 | M | `docker compose up` shall start the app on port 3000 showing the main screen with no `.env` file and no keys. |
| FR-61 | M | Features that need a key shall show a "key not set" message instead of failing. |
| FR-62 | S | A benchmark script shall run a labelled set of utterances through the parser and print field-level and record-level accuracy. |
| FR-63 | S | A debug panel shall show the raw transcript, confidence and parsed JSON. |
| FR-64 | S | `GET /api/health` shall report server status and whether an LLM is configured. |

---

## 4. External interface requirements

### 4.1 User interface
See **07_UI_UX.md**. Mobile-first, Hindi (Devanagari) default with English toggle, touch targets of at least 56 px, high contrast.

### 4.2 Software interfaces
| Interface | Description |
|---|---|
| Web Speech API — SpeechRecognition | Input transcript, confidence; locale `hi-IN` |
| Web Speech API — SpeechSynthesis | Spoken read-back; Hindi voice if available |
| IndexedDB | Local persistence |
| `GET /api/health` | Returns `{ "status": "ok", "llm_configured": boolean }` |
| `POST /api/extract` | Body `{ transcript, locale, today }`; returns `{ fields, source }` or `501 { "error": "LLM_KEY_NOT_SET" }` |
| LLM provider (optional) | OpenAI-compatible chat endpoint configured by env vars |

### 4.3 Hardware interfaces
Device microphone and speaker.

### 4.4 Communication interfaces
HTTPS or localhost; speech recognition in Chrome uses the browser vendor's cloud service.

---

## 5. Data requirements

### 5.1 Visit record (logical model)

| Field | Type | Notes |
|---|---|---|
| id | string (UUID) | |
| created_at, updated_at | ISO datetime | |
| worker_id | string | Mock worker |
| patient_name | string or null | Honorifics stripped |
| visit_type | `ANC` \| `HBNC` \| `HBYC` \| `OTHER` or null | |
| hbnc_day | 1, 3, 7, 14, 21, 28, 42 or null | |
| pregnancy_month | 1–9 or null | |
| child_age_months | integer or null | |
| bp_systolic, bp_diastolic | integer or null | Optional |
| temperature_c, weight_kg | number or null | Optional |
| medicines_given | string[] | |
| advice | string or null | |
| next_visit_date | ISO date or null | |
| danger_flags | string[] | Rule IDs matched |
| missing_fields | string[] | |
| field_status | map field → `confirmed` \| `missing` \| `uncertain` | |
| transcript | string | Audit |
| confidence | number or null | 0–1 |
| parser_source | `rules` \| `llm` \| `merged` | |
| sync_status | `pending` \| `synced` | |
| language | `hi` \| `en` | |

### 5.2 Required fields by visit type
| Visit type | Required |
|---|---|
| ANC | patient_name, visit_type, pregnancy_month, next_visit_date |
| HBNC | patient_name, visit_type, hbnc_day, next_visit_date |
| HBYC | patient_name, visit_type, child_age_months, next_visit_date |
| OTHER | patient_name, visit_type |

### 5.3 Data retention and privacy
Records live only in the user's browser. No server database. Demo data is fake. Real deployment would require a privacy design review.

---

## 6. Non-functional requirements

| ID | Category | Requirement | Verification |
|---|---|---|---|
| NFR-01 | Performance | Rule-based parsing of a transcript shall complete in under 100 ms on a mid-range phone | Unit benchmark |
| NFR-02 | Performance | From end of speech to the confirmation card shall take under 2 s without LLM | Manual timing |
| NFR-03 | Performance | Initial page load under 3 s on a throttled 4G profile; JS bundle kept small | Lighthouse / DevTools |
| NFR-04 | Usability | A new user shall record and confirm a visit in under 30 s without typing | Usability test with 3 volunteers |
| NFR-05 | Usability | Touch targets at least 56 px; one primary action per screen | Design review |
| NFR-06 | Accessibility | Text contrast ratio at least 4.5:1; never rely on colour alone (icons plus text) | Contrast checker |
| NFR-07 | Reliability | No data loss on reload or going offline after a save | Manual test |
| NFR-08 | Reliability | Misrecognition shall never silently create a record: every save follows explicit confirmation | Test cases TC-05, TC-06 |
| NFR-09 | Security | No secrets in the repository; keys only via environment variables | Repo scan |
| NFR-10 | Security | Server validates request bodies, limits payload size and rate; does not log transcripts | Code review |
| NFR-11 | Privacy | Mock data only; banner visible; audio privacy limitation documented | Review |
| NFR-12 | Portability | Start with one command via Docker Compose; no required `.env` | Clean-clone test |
| NFR-13 | Compatibility | Works in current Chrome on Android and desktop; degrades gracefully elsewhere | Manual |
| NFR-14 | Maintainability | Parser and rules are pure functions with unit tests; rule and number data in JSON files | Test run |
| NFR-15 | Localisation | All UI strings in locale files (hi, en) | Review |
| NFR-16 | Observability | Debug panel for developers; server logs contain no personal data | Review |
| NFR-17 | Accuracy | Parser field accuracy on the labelled test set reported honestly; target 90% or better | Benchmark script |
| NFR-18 | Legal/ethical | Danger prompts are not medical advice; stated in UI and deck | Review |

---

## 7. Acceptance tests (selected)

| ID | Scenario | Expected |
|---|---|---|
| TC-01 | Clean utterance: "Sunita ben, saatvaan mahina, BP 150 by 95, iron ki goli di, agli visit 15 tarikh" | patient Sunita; ANC; month 7; BP 150/95; medicine iron; next visit = next 15th; danger flag raised |
| TC-02 | Hindi number words: "dedh sau" in a numeric slot | 150 |
| TC-03 | Missing next visit date | Field blank; app asks "Agli visit kab hai?" |
| TC-04 | Correction: "nahin, 140" after BP read-back | Systolic becomes 140; only BP re-read |
| TC-05 | Transcript with 2 words | Not parsed; retry prompt; nothing saved |
| TC-06 | Confidence 0.4 | Not parsed; retry prompt |
| TC-07 | 8 s of silence | Listening stops; gentle prompt |
| TC-08 | Offline save | Record stored; "sync pending" shown |
| TC-09 | No keys, fresh clone | App starts; LLM feature says "key not set" |
| TC-10 | Speech API unsupported | Message shown; sample mode available |
| TC-11 | Out-of-range BP "BP 900" | Treated as missing; asked again |
| TC-12 | Two failures in a row | Quiet-spot suggestion and large-button fallback |

---

## 8. Traceability (requirements to user stories)

| User story | Requirements |
|---|---|
| US-01 | FR-01–03 |
| US-02 | FR-10–15, FR-30 |
| US-03 | FR-31–32, FR-40 |
| US-04 | FR-33 |
| US-05 | FR-34 |
| US-06 | FR-04–05 |
| US-07 | FR-21–22 |
| US-08 | FR-40–41 |
| US-09 | FR-60–61 |
| US-10 | FR-06–07 |
| US-11 | FR-50–51 |
| US-12 | FR-52–53 |
| US-13 | FR-54 |
| US-14 | FR-55 |

---

## Appendix A — Open items
1. **[VERIFY]** Whether ASHAs routinely record BP; keep BP optional.
2. **[VERIFY]** Danger-sign list and thresholds.
3. **[VERIFY]** State-specific app-form layout.
4. Browser speech behaviour on evaluator machines is not controllable; sample mode and the video cover this.

## Appendix B — References (read while preparing; some as abstracts only)

1. Home-based newborn care in Uttar Pradesh, observational study of ASHAs — https://indianpediatrics.net/feb2014/142.pdf
2. MoHFW Job Aid for ASHA on home visits (HBNC and HBYC) — https://hbnc-hbyc.mohfw.gov.in/assets/document/English-Job%20Aid%20for%20ASHA%20on%20HBYC.pdf
3. NHM ASHA incentives 2025-26 — https://www.nhm.gov.in/New-Update-2025-26/ASHA-incentive/ASHA%20Incentives.pdf
4. Community health worker payment processes in two Indian states — https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11979585/
5. Patel and Tandon (2025), usability of the ASHA diary (abstract only) — https://ideas.repec.org/a/eee/socmed/v382y2025ics0277953625007014.html
6. Instruction manual for ANMs, RCH register — https://upnrhm.gov.in/assets/site-files/downloads/Instruction_manual_for_ANM_to_record_information_in_RCH_register_version_1.1.pdf
7. Managing microfinance with paper, pen and digital slate (SHG field trial) — https://sunchak.pages.iu.edu/publications/92-dig-slates-microfinance-ictd2010-final.pdf
8. News report on the number of ASHAs — https://www.newkerala.com/news/a/over-1040-lakh-ashas-1058-lakh-anganwadi-workers-427.htm
