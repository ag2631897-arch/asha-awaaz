# Technical Requirements Document (TRD) — ASHA Awaaz

| | |
|---|---|
| **Version** | 1.0 |
| **Audience** | Developers (Aryan, Devesh), evaluators reading the repo |
| **Related** | 03 SRS (what), 05 DFD, 06 UML, 07 UI/UX |

---

## 1. Technical goals

1. Start from `docker compose up` with **no keys and no `.env`**.
2. Core flow works with **browser speech APIs + a rule-based parser** only.
3. Optional LLM extraction behind a server endpoint, never required.
4. Offline-first storage (IndexedDB).
5. Small, testable, pure-function core (parser, rules, schedule).

## 2. Architecture

```
┌────────────────────────── Browser (React SPA) ──────────────────────────┐
│  UI screens ── state machine (voice session) ── services                │
│   ├─ speech/recognition.ts  (Web Speech API, hi-IN)                     │
│   ├─ speech/synthesis.ts    (speechSynthesis, Hindi voice)              │
│   ├─ core/parser/*          (normalise → numbers → dates → fields)      │
│   ├─ core/rules/*           (range checks, danger rules, required)      │
│   ├─ core/schedule.ts       (HBNC / HBYC due dates)                     │
│   └─ db/ (Dexie → IndexedDB) visits, settings                           │
└───────────────┬─────────────────────────────────────────────────────────┘
                │ optional: POST /api/extract
┌───────────────▼────────────── Node/Express (same container) ────────────┐
│  serves static build · /api/health · /api/extract → LLM adapter          │
└───────────────┬──────────────────────────────────────────────────────────┘
                │ only if LLM_API_KEY is set
        OpenAI-compatible LLM endpoint (e.g. Sarvam or Gemini via adapter)
```

**Key decision:** one container serves both static files and the small API. This avoids a reverse proxy, cuts failure modes for evaluators, and keeps a single mapped port (3000).

## 3. Technology stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | React 18 + TypeScript + Vite | Fast build, typed core |
| Styling | Tailwind CSS (utility classes) | Quick, consistent touch-friendly UI |
| Local DB | Dexie (IndexedDB wrapper) | Simple offline store |
| Speech in | Web Speech API `SpeechRecognition` / `webkitSpeechRecognition` | No key needed |
| Speech out | `speechSynthesis` | No key needed |
| Server | Node.js 20 + Express | Tiny API + static hosting |
| Validation | Zod | Schema validation for LLM output and API input |
| Tests | Vitest | Parser and rules unit tests, benchmark script |
| Packaging | Docker (multi-stage) + Compose | Rule requirement |

Pin versions in `package.json`; commit the lockfile.

## 4. Repository structure

```
asha-awaaz/
├─ README.md                    # how to run, limitations, sources
├─ docker-compose.yml
├─ Dockerfile
├─ .env.example                 # placeholders only
├─ docs/                        # these .md documents
├─ client/
│  ├─ src/
│  │  ├─ app/                   # routes, layout, i18n
│  │  ├─ screens/               # Home, Listening, Confirm, Register, Form, Dashboard, Settings
│  │  ├─ components/            # MicButton, FieldCard, DangerBanner, NumberPad
│  │  ├─ speech/                # recognition.ts, synthesis.ts
│  │  ├─ core/
│  │  │  ├─ parser/             # normalise.ts, numbers.ts, dates.ts, extract.ts
│  │  │  ├─ rules/              # ranges.ts, danger.ts, required.ts
│  │  │  ├─ schedule.ts
│  │  │  └─ session.ts          # voice-session state machine
│  │  ├─ db/                    # dexie.ts, repo.ts, seed.ts
│  │  └─ data/                  # numbers.json, keywords.json, danger-rules.json, samples.json
│  └─ tests/                    # parser, rules, schedule, benchmark
└─ server/
   └─ src/ index.ts, extract.ts, llm-adapter.ts, schema.ts
```

## 5. Voice session state machine

States: `idle → listening → processing → confirming → awaiting_answer → saved`, plus `retry`, `asking_missing`, `fallback_input`, `error`.

| From | Event | To | Action |
|---|---|---|---|
| idle | mic tap | listening | start recognition |
| listening | final result OK | processing | run parser |
| listening | silence 8 s | idle | prompt "Kuch sunai nahin diya" |
| listening | confidence < 0.6 or words < 3 | retry | prompt, `failCount++` |
| retry | `failCount >= 2` | fallback_input | suggest quieter spot; show buttons |
| processing | required fields missing | asking_missing | ask one question; listen for answer |
| processing | complete | confirming | show card; read back |
| confirming | read-back done | awaiting_answer | ask "Sahi hai?" |
| awaiting_answer | "haan" / button | saved | write IndexedDB |
| awaiting_answer | "nahin" | idle | discard draft; restart |
| awaiting_answer | correction phrase | confirming | patch one field; read it back |

The machine is a pure reducer (`core/session.ts`) so it can be unit-tested without a browser.

## 6. Parsing pipeline

```
transcript
  → normalise()        script + case + punctuation + synonym map
  → extractNumbers()   words → digits; ranges; "150 by 95"
  → extractDates()     tarikh / kal / parso / N din baad
  → extractFields()    patient, visit type, month/day/age, vitals, medicines, advice
  → validate()         ranges, required-by-type → missing_fields
  → danger()           rule engine → danger_flags
  → result { fields, field_status, missing_fields, danger_flags }
```

### 6.1 Normalisation
- Chrome `hi-IN` returns mostly **Devanagari** even for English words (e.g. बीपी, आयरन) and often returns digits for numbers. The parser must therefore handle Devanagari, Roman and mixed script.
- Lowercase Roman; collapse whitespace; map common variants (`nahi`/`nahin`/`नहीं`, `haan`/`han`/`हाँ`).
- Keep a transliteration/synonym table in `keywords.json` (both scripts) instead of hard-coding in code.

### 6.2 Numbers
- Hindi numbers 1–99 are irregular. Use a **lookup table of 0–99** in `numbers.json` (Roman and Devanagari forms), not compositional rules.
- Compose with multipliers: `sau` (100), `hazaar` (1000).
- Fractions: `dedh` = 1.5, `dhai` = 2.5 (e.g. *dedh sau* = 150, *dhai sau* = 250); `sava` = +0.25, `paune` = −0.25 (e.g. *paune do sau* = 175).
- BP pattern: `<n> by <m>` / `<n> बाय <m>` / `<n>/<m>`; allow words on either side.
- Ordinals for months: *saatvaan/सातवाँ* = 7 and so on (`months.json`).
- Output always digits; read-back converts digits to **whole spoken numbers** (not digit by digit).

Sample entries (illustrative; the full table lives in the JSON file):

| Roman | Devanagari | Value |
|---|---|---|
| pandrah | पंद्रह | 15 |
| pachas | पचास | 50 |
| pachanve | पचानवे | 95 |
| sau | सौ | 100 |
| dedh sau | डेढ़ सौ | 150 |
| dhai sau | ढाई सौ | 250 |
| saatvaan | सातवाँ | 7 (ordinal) |

### 6.3 Dates
- `N tarikh` → next occurrence of day N on or after today (roll to next month if passed).
- `kal` = +1, `parso` = +2, `N din baad` = +N, `agle hafte` = +7 (state the assumption in read-back).
- Always read the resolved date aloud and keep it in `field_status = confirmed` only after "haan".

### 6.4 Field extraction (rules)
| Field | Rule |
|---|---|
| patient_name | Token(s) before the first keyword (month, BP, visit type), minus honorifics. If no clear name → null |
| visit_type | Keywords: *mahina / garbhvati / pregnant / ANC* → ANC; *din / navjaat / bachcha / newborn / HBNC* → HBNC; *mahine ka bachcha / HBYC / teeka* → HBYC; else null |
| hbnc_day | A number next to *din* in HBNC context, snapped to {1, 3, 7, 14, 21, 28, 42} or flagged uncertain |
| pregnancy_month | Ordinal + *mahina* |
| child_age_months | Number + *mahine* in HBYC context |
| bp | "x by y" pattern; range-checked |
| temperature_c, weight_kg | Number + unit keywords (*bukhar/degree*, *kilo/kg*); optional |
| medicines_given | Keyword list (*iron, IFA, calcium, ORS, zinc*, …) near *di/diya/goli* |
| advice | Text after *salah / samjhaya / bataya*; otherwise null |
| next_visit_date | Phrase after *agli visit* |

If two interpretations are possible, set the field to null and let the app ask. **Never guess.**

### 6.5 Required fields and questions
`required.ts` maps visit type → required fields (see SRS §5.2). `asking_missing` asks one question at a time in this order: patient name → visit type → month/day/age → next visit date. Questions come from i18n files.

### 6.6 Danger rules
`danger-rules.json` holds rules:

```json
[
  { "id": "DR-BP", "type": "bp", "visit_types": ["ANC"], "systolic_gte": 140, "diastolic_gte": 90 },
  { "id": "DR-BLEED", "type": "keyword", "terms": ["bleeding", "ब्लीडिंग", "khoon zyada", "खून ज्यादा"] },
  { "id": "DR-FEVER", "type": "keyword", "terms": ["bukhar", "बुखार", "fever"] },
  { "id": "DR-DISCHARGE", "type": "keyword", "terms": ["badbu", "बदबू"] },
  { "id": "DR-NOFEED", "type": "keyword", "terms": ["doodh nahi", "दूध नहीं"] },
  { "id": "DR-BREATH", "type": "keyword", "terms": ["saans tez", "सांस तेज"] },
  { "id": "DR-FITS", "type": "keyword", "terms": ["jhatke", "झटके", "daura", "दौरा"] }
]
```

> **[VERIFY]** All rules and thresholds against current MoHFW guidance before any real use. They are prompts for the worker to contact the ANM, not diagnoses. Only the maternal checks (bleeding, high temperature, foul-smelling discharge) were confirmed in the job aid we read; the newborn items come from general knowledge.

### 6.7 Schedule logic (`schedule.ts`)
- HBNC visit days: 3, 7, 14, 21, 28, 42 (extra day 1 for home births).
- HBYC months: 3, 6, 9, 12, 15.
- Given `visit_type` and the last recorded day/age, return the next scheduled visit; mark overdue if the recorded `next_visit_date` is in the past.
- v1 does not know the birth date; it uses the recorded day/age and `next_visit_date` only.

## 7. Data design

### 7.1 TypeScript model

```ts
export type VisitType = 'ANC' | 'HBNC' | 'HBYC' | 'OTHER';
export type FieldStatus = 'confirmed' | 'missing' | 'uncertain';

export interface VisitRecord {
  id: string;
  created_at: string;           // ISO
  updated_at: string;
  worker_id: string;            // mock
  patient_name: string | null;
  visit_type: VisitType | null;
  hbnc_day: 1 | 3 | 7 | 14 | 21 | 28 | 42 | null;
  pregnancy_month: number | null;
  child_age_months: number | null;
  bp_systolic: number | null;
  bp_diastolic: number | null;
  temperature_c: number | null;
  weight_kg: number | null;
  medicines_given: string[];
  advice: string | null;
  next_visit_date: string | null; // ISO date
  danger_flags: string[];
  missing_fields: string[];
  field_status: Record<string, FieldStatus>;
  transcript: string;
  confidence: number | null;
  parser_source: 'rules' | 'llm' | 'merged';
  sync_status: 'pending' | 'synced';
  language: 'hi' | 'en';
}
```

### 7.2 IndexedDB (Dexie)
- Table `visits`: primary key `id`; indexes `created_at`, `next_visit_date`, `visit_type`, `sync_status`.
- Table `settings`: key/value (language, selected voice, debug flag).
- Seed on first load: 8 mock records for the dashboard, clearly labelled fake.

## 8. API specification

### `GET /api/health`
`200 { "status": "ok", "llm_configured": false }`

### `POST /api/extract` (optional feature)
Request:
```json
{ "transcript": "string (max 1000 chars)", "locale": "hi-IN", "today": "2026-11-28" }
```
Responses:
- `200 { "fields": { ...schema... }, "source": "llm" }` after schema validation
- `501 { "error": "LLM_KEY_NOT_SET" }` when no key
- `422` on invalid body; `429` on rate limit; `502` on provider failure (client falls back to rules)

Server rules: validate with Zod; reject oversized bodies; per-IP rate limit; never log transcripts; request timeout 8 s; prompt instructs "JSON only; null for unknown; do not guess".

### LLM adapter
Environment-driven: `LLM_PROVIDER`, `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`. Any OpenAI-compatible chat endpoint can be used; confirm the base URL and model name from the provider's current docs. Output must pass the Zod schema and range checks or it is discarded.

## 9. Docker and configuration

**Dockerfile (multi-stage, sketch)**
```dockerfile
FROM node:20-alpine AS build
WORKDIR /app
COPY client/package*.json client/
RUN cd client && npm ci
COPY client client
RUN cd client && npm run build

FROM node:20-alpine
WORKDIR /app
COPY server/package*.json server/
RUN cd server && npm ci --omit=dev
COPY server server
COPY --from=build /app/client/dist server/public
ENV NODE_ENV=production PORT=3000
EXPOSE 3000
CMD ["node", "server/src/index.js"]
```

**docker-compose.yml (no `.env` needed)**
```yaml
services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      LLM_PROVIDER: ${LLM_PROVIDER:-}
      LLM_BASE_URL: ${LLM_BASE_URL:-}
      LLM_API_KEY: ${LLM_API_KEY:-}
      LLM_MODEL: ${LLM_MODEL:-}
```

**.env.example**
```
LLM_PROVIDER=
LLM_BASE_URL=
LLM_API_KEY=
LLM_MODEL=
```

Compose substitutes empty defaults, so the app starts with no `.env`. The server treats empty values as "not configured".

## 10. Browser speech integration notes

- Use `window.SpeechRecognition || window.webkitSpeechRecognition`; `lang = 'hi-IN'`; `interimResults = true`; `continuous = false`.
- Read `results[0][0].confidence`. Chrome sometimes returns confidence 0 for interim or certain results; treat 0 on a final result as "unknown" and rely on the word-count rule plus read-back.
- Voice list loads asynchronously; wait for `voiceschanged`, prefer `hi-IN`, fall back to any `hi*`, else show a message and a visible text read-back.
- Stop synthesis before starting recognition (avoid hearing itself).
- Microphone permission works on `localhost` and HTTPS.
- Recognition needs internet in Chrome; document this.

## 11. Security and privacy

| Area | Measure |
|---|---|
| Secrets | Environment variables only; `.env` in `.gitignore`; pre-submit scan for keys |
| Server | Zod validation, body size limit, rate limit, timeouts, `helmet` headers |
| Logging | No transcripts or record contents in logs |
| Data | Mock data only; local storage only; banner shown |
| Audio | Browser vendor processes audio; documented limitation for real deployment |
| Compliance | Real deployment needs DPDP Act 2023 review, consent flow, ABDM alignment (future) |

## 12. Error handling

| Case | Behaviour |
|---|---|
| Mic permission denied | Hindi + English message; sample mode |
| Speech API unsupported | Same |
| No Hindi voice | Show text summary prominently; keep visual read-back |
| Parser exception | Show transcript, ask to repeat; log locally in debug panel |
| LLM timeout or invalid output | Silently fall back to rules (note in debug panel) |
| IndexedDB unavailable (private mode) | Warn; keep in-memory records for the session |

## 13. Testing strategy

| Level | Tools | Content |
|---|---|---|
| Unit | Vitest | numbers, dates, extract, ranges, danger, schedule, session reducer |
| Benchmark | Script | 30+ labelled utterances; field-level and record-level accuracy; report before and after fixes |
| Integration | Manual + scripted | Full flow in sample mode |
| Clean clone | A friend runs `git clone` and `docker compose up` | Required before submit |
| Usability | 3 volunteers | Record a fake visit without typing in under 30 s |
| Accessibility | Contrast checker, tap-target review | NFR-05/06 |

**Benchmark design.** Collect about 30 short utterances from friends and family speaking fake visits: clean, noisy, with corrections, with Hindi number words, with dialect-flavoured speech. Label expected JSON. Report per-field accuracy and exact-record match. Keep raw failures for the demo ("here is one that failed, here is the fix").

## 14. Build plan (to Monday)

| Block | Tasks |
|---|---|
| Fri | Repo, Docker, SPA shell, mic + transcript, parser v0 (numbers, BP, month, name), confirm card, read-back, save to IndexedDB |
| Sat | Session state machine, correction + missing-field flow, low-confidence rule, danger rules, offline badge, sample mode; unit tests; start benchmark |
| Sun | Today's list + due logic, register and app-form views, CSV/print, dashboard, language toggle, optional `/api/extract`, deploy live link, clean-clone test, record video, write deck |
| Mon | Fixes, README, final scan for secrets, submit by 6 pm |

Suggested split: one person on voice, parser and tests; one on UI, views, Docker and deployment. Both do testing and the video.

## 15. Definition of done

- [ ] `docker compose up` on a fresh clone shows the main screen with no `.env`
- [ ] Core flow works in Chrome on Android and desktop; sample mode works elsewhere
- [ ] Corrections, missing-field questions, low-confidence rule, danger prompt all pass TC-01…TC-12
- [ ] Unit tests pass; benchmark numbers recorded
- [ ] No secrets in repo; `.env.example` present
- [ ] README explains run steps, limitations, sources and that data is fake
- [ ] Video under 3 minutes uploaded; deck PDF is text-readable
- [ ] Live link (optional) is the keyless build

## 16. Technical risks

| Risk | Mitigation |
|---|---|
| Hindi STT quality on dialects | Benchmark, confidence rule, read-back, corrections |
| Chrome-only speech | Sample mode, clear messaging |
| Number words variety | Table-driven parser plus tests per entry |
| Time | Priority tags; cut Could-haves early |
| Hosting a live link burns an API key | Deploy keyless build only |
