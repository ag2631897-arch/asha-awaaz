# ASHA Awaaz — Project Overview

> Voice-first visit recording for India's ASHA community health workers.
> Speak once, in your own Hindi-English mix. Confirm by voice. Done.

| | |
|---|---|
| **Team** | Neural Knights — Aryan Gautam, Devesh Koshta |
| **Event** | Scaler × Wispr Flow — Build for Bharat, Round 2 |
| **Theme** | Healthcare access |
| **Status** | Extension of the Round 1 idea "ASHA Awaaz" |
| **Document set** | 01 Overview · 02 PRD · 03 SRS · 04 TRD · 05 DFD · 06 UML · 07 UI/UX |

> **Honesty note.** This is a hackathon prototype. It uses mock data only. Numbers marked *target* are goals we set, not results we measured. Items marked **[VERIFY]** are assumptions that must be checked against official sources before any real-world use.

---

## 1. Hackathon context and submission checklist

Round 2 brief: build a working voice-first prototype for India. One core flow that works end to end, not a full product.

| # | Deliverable | Rule (from the dashboard) | Our plan |
|---|---|---|---|
| 1 | Code on GitHub | Public repo; `docker-compose.yml`; app on a mapped port showing the real app; must start **without secret keys**; `.env.example` with placeholders; ~300+ lines of own code | Single container on port 3000; keyless by default; optional LLM key |
| 2 | Demo video (YouTube) | Public or unlisted, 3 minutes or less, product working | Script in section 12 |
| 3 | Pitch deck (PDF) | Read as **text**. Cover: problem and solution; who it is for and how many; what it depends on and what happens if it gets costly or stops; launch plan | Content outline in section 11 |
| 4 | Live link | Optional, small bonus, hosted by us | Keyless static deployment only |

- **Deadline:** 30 Nov, 11:59 pm. **One submission only.** Internal freeze: Monday 6 pm.
- **Tip from the rules:** before submitting, ask a friend to clone the repo and run it from scratch.
- State in the submission form that this is an **extension of Round 1**.

---

## 2. The problem

An ASHA (Accredited Social Health Activist) visits homes daily: pregnant women, newborns, young children, patients needing follow-up. After each visit she records the same facts more than once: by hand in paper registers and cards, then again in one or more apps and forms. Those forms often use English menus and long screens, and many workers finish this second shift late at night. Errors and delays mean a missed antenatal check-up or vaccination can go unnoticed.

Evidence we found while preparing this (full list in section 10):

- An observational study of ASHAs in Uttar Pradesh found they struggled to ask questions, examine a newborn and record information at the same time, which left gaps in assessment.
- The official home-visit job aid says HBNC/HBYC cards are the basis for ASHA incentive payment, so records matter to her income too.
- A study of how community health workers get paid reports duplicated records and administrative burden in the payment process.

## 3. Who it is for

| Group | Role | Scale |
|---|---|---|
| **ASHA workers** (primary) | Record visits, track who is due | About 10.4 lakh ASHAs nationally (news report, Sep 2026) |
| **ANMs / supervisors** | Need timely, complete data on who needs follow-up | Per-block |
| **Families** (indirect) | Benefit from fewer missed visits | Large; depends on ASHA coverage |

Illustrative persona: *Kamla Devi*, 34, Class 10, basic Android phone, speaks Hindi with English words and a Bundeli accent, visits 6–10 homes a day. (Illustrative, not a real person.)

## 4. The solution

ASHA Awaaz is a mobile-first web app. The worker taps one large microphone button and speaks one visit note:

> "Sunita ben, saatvaan mahina, BP 150 by 95, iron ki goli di, agli visit 15 tarikh."

The app then:

1. **Transcribes** the speech (browser speech recognition, Hindi).
2. **Extracts** structured fields: patient, visit type, month or day, vitals, medicines, advice, next visit date.
3. **Checks** for missing values and danger-sign prompts. It never guesses; unclear fields stay blank.
4. **Reads back** a short Hindi summary aloud and asks "Sahi hai?".
5. **Accepts** "haan" to save, "nahin" to redo, or a one-field correction such as "nahin, 140".
6. **Saves** the record on the device (works offline) and shows it in today's list.
7. **Produces** register-style and app-form-style views, plus CSV, from the one recording; a supervisor dashboard shows overdue visits and danger cases (seeded demo data).

## 5. Why voice

- Her hands and attention are on the mother or baby, not on a screen.
- Typing in a regional script on a small phone is slow, but she already speaks fluently.
- A spoken read-back catches mistakes before they enter a health record, which typing does not.
- No training on menus or English terms.

## 6. Scope of version 1

**In scope:** one end-to-end voice flow; Hindi/Hinglish; read-back and voice confirmation; corrections; missing-field questions; danger prompts; offline save; today's list; printable register view; app-form view; supervisor dashboard on seeded data; keyless start; sample-phrase mode.

**Out of scope for v1:** real patient data; integration with government apps or ABDM; languages beyond Hindi and English; on-device speech recognition; user accounts and sync server; voice reminders (stretch).

## 7. How it works (summary)

```
Browser (React PWA-style SPA)                Server (Node/Express, same container)
  Mic → Web Speech API (hi-IN)                 GET  /api/health
  → Rule-based Hinglish parser  ──optional──▶  POST /api/extract  → LLM provider
  → Confirm card + read-back (speechSynthesis)        (only if a key is configured)
  → IndexedDB (offline records)
  → Register / App-form / Dashboard views
```

Details: see **04_TRD.md** (architecture), **05_DFD.md** (data flow), **06_UML.md** (diagrams).

## 8. Safety, privacy and honesty rules

1. **Mock data only.** A visible banner says "Demo — fake data". No real patient information is collected or stored.
2. **Never guess.** Unclear or missing fields stay blank and the app asks one targeted question.
3. **Read back names and numbers** every time.
4. **Not medical advice.** Danger prompts are configurable rules that tell the worker to contact the ANM. The app does not diagnose. One study found ASHAs misclassified many infants when using colour-coded assessment tools, so the app must not add its own classification. Thresholds **[VERIFY]** against current MoHFW guidance.
5. **Audio privacy.** Chrome's speech recognition sends audio to a cloud service. Acceptable for a mock-data prototype; a real deployment needs an STT arrangement that meets the Digital Personal Data Protection Act, 2023 and health-data consent rules (legal review required).
6. **No secrets in the repo.** Keys live only in environment variables; `.env.example` has placeholders.

## 9. Design lessons borrowed from related research

While comparing ideas we read a 2010 field trial of a voice-feedback record system for self-help groups. Three lessons carry over:

- Speak **whole numbers**, not digit by digit, and mind local number reading.
- Give users a **printable paper record**; people trust paper.
- Don't allow saving until required fields are complete or explicitly skipped.

## 10. Evidence base and what it changed

| Source | Finding | Design decision |
|---|---|---|
| Indian Pediatrics (2014), UP observational study of ASHA home visits | Hard to examine and record at the same time; repetitive formats | Voice-first single entry |
| MoHFW home-visit job aid for ASHAs | Visit days: HBNC 3, 7, 14, 21, 28, 42 (+ day 1 for home births); young-child visits at 3, 6, 9, 12, 15 months; cards are the basis for incentives | Visit-type schedule; due-visit logic; record structure |
| NHM ASHA incentive list 2025-26 | HBNC six visits and HBYC five visits carry fixed incentives | "Visits completed" tracking (stretch) |
| PMC study on CHW payment processes | Duplicated records and admin burden; mixed views on digitisation | Position as a helper that reduces duplicate entry; keep paper-compatible exports |
| Social Science & Medicine (2025) ASHA diary usability | Documents difficulties documenting and retrieving data (abstract only read) | Quick retrieval: today's list, due list |
| 2010 SHG digital-slate field trial | Spoken feedback valued by users; paper copy preferred | Read-back; printable view |

Full URLs are in **03_SRS.md**, Appendix B.

## 11. Pitch deck outline (written as text)

1. **Problem and solution:** double entry, late nights, missed visits; speak once, confirm by voice.
2. **Who and how many:** about 10.4 lakh ASHAs; one-district pilot with about 50 ASHAs reaching several thousand families.
3. **What it depends on:** browser speech recognition and synthesis (free, needs internet and Chrome-class browsers); optional LLM for extraction. If any service becomes costly or stops, the rule-based parser and typed or tap fallback keep the core flow alive. Estimated variable cost is zero in the default configuration.
4. **Launch plan:** partner with a block health office or NGO; train ASHAs through their ANM or facilitator; one district, 8 weeks; measure four metrics (below); extend only after measured results.

**Pilot targets** (targets, not results): time to record under 60 s; at least 90% of visits recorded within 24 h; at least 90% of fields correct; at least 70% of pilot ASHAs still using it weekly in week 8.

## 12. Three-minute demo script

| Time | Content |
|---|---|
| 0:00–0:20 | The double-entry problem in one sentence and one image of paper plus phone |
| 0:20–1:30 | One live visit: speak, transcript, structured card, spoken read-back, "haan", saved |
| 1:30–2:15 | A correction ("nahin, 140"), a noisy-input failure handled gracefully, the danger prompt |
| 2:15–2:45 | Register view, app-form view, supervisor dashboard, offline "sync pending" |
| 2:45–3:00 | Pilot targets, clearly labelled as targets; the benchmark result we measured |

## 13. Plan to the deadline

| Day | Goal |
|---|---|
| Fri 27 Nov | Repo, Docker, keyless start; mic → transcript → parser → confirm card → read-back → save |
| Sat 28 Nov | Corrections, missing-field questions, danger prompts, offline; test with friends and family using fake patients; start benchmark |
| Sun 29 Nov | Dashboard, register and app-form views; deploy live link; clean-clone test by a friend; record demo; write deck |
| Mon 30 Nov | Buffer, fix, final checks, submit by 6 pm |

## 14. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Hindi recognition errors (dialect, noise) | Wrong fields | Confidence rule, read-back, corrections, sample mode, benchmark |
| Judge's browser or mic unsupported | Cannot test voice | Sample phrases; clear message; demo video |
| Domain error (e.g. what an ASHA actually measures) | Credibility | Mark **[VERIFY]**; BP optional; source-based visit schedule |
| Scope creep | Unfinished core | Priority tags (MoSCoW) in the PRD; cut Could-haves first |
| Docker fails on the judge's machine | Build cannot move ahead | Clean-clone test; single container; no required env |

## 15. Open items to verify

- Whether ASHAs routinely measure BP at home (the Round 1 example does). The job aid we read lists other maternal checks. Keep BP optional until confirmed.
- Exact danger-sign list and thresholds from current MoHFW guidance.
- Which state-specific forms the "app-form" view should mimic; v1 uses a generic layout.
- Current LLM provider pricing and base URL if the optional LLM is enabled.

## 16. Glossary

| Term | Meaning |
|---|---|
| ASHA | Accredited Social Health Activist, village-level community health worker |
| ANM | Auxiliary Nurse Midwife; supervises and supports ASHAs |
| ANC | Antenatal care |
| HBNC | Home-Based Newborn Care visits (days 3, 7, 14, 21, 28, 42) |
| HBYC | Home-Based care for Young Child visits (3, 6, 9, 12, 15 months) |
| Hinglish | Hindi mixed with English words |
| STT / TTS | Speech-to-text / text-to-speech |
| IndexedDB | Browser database used for offline storage |
