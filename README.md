# आशा आवाज़ · ASHA Awaaz

> Voice-first visit recording for India's ASHA community health workers.
> Speak once, in your own Hindi–English mix. Confirm by voice. Done.

**Team:** Neural Knights — Aryan Gautam, Devesh Koshta
**Event:** Scaler × Wispr Flow — Build for Bharat, Round 2 *(extension of Round 1 idea "ASHA Awaaz")*
**Live HTTPS Demo (test voice on mobile/desktop):** https://asha-awaaz-production.up.railway.app
**GitHub Repository:** https://github.com/ag2631897-arch/asha-awaaz
**Pitch Deck & Demo Script PDFs:** [`ASHA_Awaaz_Pitch_Deck.pdf`](./docs/ASHA_Awaaz_Pitch_Deck.pdf) · [`ASHA_Awaaz_Demo_Script.pdf`](./docs/ASHA_Awaaz_Demo_Script.pdf)
**Workflow:** Built **voice-first** with **Wispr Flow** (hands-free prompting, spec dictation & dialect test drafting), bringing Wispr Flow's frictionless spoken-dictation philosophy directly to India's rural frontline health workers.

> **Demo & Safety Notice.** This is a hackathon prototype using **mock/fake data only**. Do not enter real patient information. Danger prompts are configurable rules reminding the worker to contact the ANM — they are **not** medical advice or a diagnosis. Items marked **[VERIFY]** in `docs/` must be validated against official MoHFW guidance before any real-world deployment.

---

## Visual preview (live app)

| 1. Voice-First Home & Sample Drawer | 2. Confirm Card · High-BP Alert · 2-Sunita Disambiguation · BP Trend | 3. Supervisor Dashboard & HBNC/HBYC Incentive Tracker |
| :---: | :---: | :---: |
| ![ASHA Awaaz Home](./docs/screenshots/01-home-voice.png) | ![ASHA Awaaz Confirm Card](./docs/screenshots/02-confirm-danger-trend.png) | ![ASHA Awaaz Supervisor](./docs/screenshots/03-supervisor-incentives.png) |

---

## Quick start (zero API keys, no `.env` required)

### Option 1: Docker Compose (recommended)
```bash
docker compose up --build
```
Open **http://localhost:3000** in Chrome or Edge.

No `.env` file or secret keys are needed. Optional LLM extraction stays cleanly disabled (`501 LLM_KEY_NOT_SET` / *"key not set"* in Settings) while the entire voice + rule-based parser + read-back + offline storage flow runs out of the box.

### Option 2: Run locally with Node.js 20+
```bash
cd client && npm install && npm run build
cd ../server && npm install && npm start
```
Open **http://localhost:3000**.

### Optional LLM extraction
To enable optional LLM assistance alongside the rule-based parser, copy `.env.example` to `.env` and configure any OpenAI-compatible chat endpoint (`LLM_PROVIDER`, `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`). If the LLM times out, fails schema/range checks, or disagrees with the rule-based parser, the app either falls back silently to rules or marks conflicting fields yellow (`uncertain`) for confirmation.

---

## Core features implemented

- **Voice-first home screen (`आज की विज़िट`)**: 120 px microphone button with **live progressive captions**, real-time RMS audio bars, **adaptive noise-floor VAD** (auto-stops cleanly even in noisy rooms with background chatter + 1-tap `✓ Done Speaking`), today's visits, due/overdue visits, and spoken due reminders.
- **Sample-phrase mode (evaluator-friendly)**: 16 tap-to-run utterances grouped by filter pills (**Core & MCP**, **Regional & Code-Mix**, **Safety & Errors**, **All**) run through the exact same parser, rules, read-back, and confirmation flow when no microphone or Hindi STT is available.
- **Guided ASHA Home-Visit Questions & MoHFW MCP Card Clinical Fields**: Built-in 18-question MoHFW guide for **ANC (6)**, **HBNC (7)**, and **HBYC (5)** (readable aloud via TTS in 4 languages), plus voice & 1-tap structured capture for **Hemoglobin (`Hb`, severe anemia `< 7 g/dL`)**, **IFA tablet count**, **Vaccines (`TD-1/2/Booster`, `BCG`, `OPV`, `Hep-B`, `Penta`, `Rota`, `MR`)**, **Fetal Movement**, **Breastfeeding**, **Umbilical Cord status**, **Low Birth Weight (`< 2.5 kg`)**, **Newborn Jaundice**, **Arm MUAC (`< 11.5 cm` SAM)**, and **Special Pregnancy High-Risk Alerts (10th-month post-term `DR-POSTTERM` & premature/preterm labor or newborn `DR-PRETERM`)** — all exported to Register, App Form, RCH/ANMOL CSV & e-Kavach JSON.
- **Script-aware Hinglish & Devanagari parser**: table-driven Hindi numbers (`0–99`, `sau`, `hazaar`, fractions `dedh sau = 150`, `dhai sau = 250`, `sava sau = 125`, `paune do sau = 175`, ordinals `पहला–दसवाँ`), relative dates (`15 tarikh`, `kal`, `parso`, `7 din baad`, `agle hafte`), full voice support for all 4 visit types including `"Other visit"` across Hindi/English/Marathi/Bengali & Whisper Devanagari spellings, honorific stripping for storage (kept for read-back), and a strict **never-guess** rule.
- **Validation & non-diagnostic danger prompts**: clinical range checks (out-of-range values like `BP 900`, `Hb 45`, or `Month 15` are cleared and asked again) and configurable `danger-rules.json` prompts (`"सावधान: ... तुरंत ANM को बताएँ"`), respecting negations (`"bukhar nahin hai"`, `"premature nahin hai"`).
- **Whole-number spoken read-back & hands-free voice confirmation**: reads names and whole numbers aloud (`"एक सौ पचास बाई पचानवे"`, never digit-by-digit), auto-listens after `"सही है?"` (toggleable in Settings), accepts `"हाँ"` to save, bare `"नहीं"` / `"No"` → asks *"What should I change?"* aloud and auto-listens for the fix (2nd `"No"` discards), or direct corrections like `"नहीं, 140"` / `"BP 140 tha"` (re-reading only the changed field), plus a keyboard voice-reply box for testing without a mic.
- **Calm failure handling**: rejects transcripts with `< 3` words or confidence `< 0.6` without saving; after two consecutive failures suggests a quieter spot and opens large visit-type buttons + 64 px number pad (still confirming before save).
- **Offline-first IndexedDB + Service Worker**: Dexie wrapper (with private-mode memory fallback), code-split PWA Service Worker for full offline reload, `"सिंक बाकी है"` (simulated v1 sync badge), edit/delete, and 9 seeded demo visits across 9 village beneficiaries.
- **1 Voice → 3 Outputs**: Right after saving, 1-tap shortcuts open the newly captured record directly in the printable **Register table**, printable **App-form view**, or **Supervisor (ANM) dashboard** (+ **HBNC/HBYC Incentive Tracker** & UTF-8 CSV export).
- **Pan-India Languages, Dialects & Wild Code-Mix Engine**: 4 full UI languages (`हिंदी`, `मराठी`, `বাংলা`, `English`), 8 Indic digit scripts, 10 Indian languages & 12+ rural dialects, rural health idioms (*पाँव भारी*, *पसली चल रही*, *हाथ-पाँव सूजन*, *लाल/सफ़ेद गोली*, *साढ़े तीन किलो*), and 3-stage code-mix recovery (glued suffix stripping, Indian phonetic skeleton, guarded fuzzy match for slips like *calshium*, *nabjaat*, *bajan*, *ironchi*).
- **Browser-independent, DPDP-ready Indic STT adapter (`POST /api/transcribe`) with automatic 429 fallback**: Keyless Chrome Web Speech by default, plus a pluggable `MediaRecorder → POST /api/transcribe` adapter ready for Sarvam AI (India-hosted), Whisper, or on-prem AI4Bharat IndicConformer (works across Firefox, Safari, Brave & embedded browsers when `STT_*` env vars are set; returns `501 STT_KEY_NOT_SET` keyless). If server STT ever hits a `429` rate limit or provider outage in `Auto` mode, the client automatically routes to keyless Chrome/Edge Web Speech for 60 s and surfaces 1-tap Sample Phrases.
- **Longitudinal Patient Cards, Hands-Free Voice Duplicate-Name Disambiguation & ANM Roster**: Seeded village roster with two women named *Sunita* (disambiguated by tap OR hands-free voice — e.g. `"रमेश वाली"`, `"पूर्वी टोला"`, `"दूसरी"` — on the Confirm card), automatic longitudinal BP upward-trend alerts (`134/86 → 150/95 ↗`), ANM roster admin (add/verify/close beneficiaries), and ASHA voice quick-add (`pending_anm`).
- **State Schema Exports (`[VERIFY]`) & AES-256-GCM Encrypted Sync**: Standard CSV, **RCH / ANMOL CSV**, **e-Kavach JSON**, and real browser Web Crypto **AES-256-GCM (PBKDF2-SHA256)** encrypted sync bundles.
- **In-App Live Human Audio & WER Benchmark Kit**: Record real speakers with accents/noise in Settings to measure live Word Error Rate (WER %) and end-to-end time (`< 30 s`), with JSON export.
- **Developer Debug Panel**: Raw transcript, confidence, parser source, and parsed JSON.

---

## Architecture

```
Browser (Code-split React 18 + TS + Tailwind + Dexie/IndexedDB + PWA SW)
  Mic / Sample phrase → Pluggable SpeechAdapter (Web Speech OR MediaRecorder → /api/transcribe)
  → Pure-function Pan-India Code-Mix Parser & Rules Engine (0.23 ms)
  → Voice Session State Machine (pure reducer + voice duplicate-name disambiguation)
  → Confirm Card + Whole-number Spoken Read-back (speechSynthesis)
  → IndexedDB (offline visits, longitudinal patient cards, ANM roster, settings)
  → Today / Patients / Register / App-Form / Supervisor + Incentives / RCH & AES-256-GCM Exports
        │ (optional: POST /api/transcribe if STT_* set; POST /api/extract if LLM_* set)
Node 20 + Express (same Docker container, port 3000)
  Static SPA · GET /api/health · POST /api/transcribe · POST /api/extract (Zod + rate limit)
```

Full documentation & printable pitch deck live in [`docs/`](./docs/):
`01_PROJECT_OVERVIEW.md` · `02_PRD.md` · `03_SRS.md` · `04_TRD.md` · `05_DFD.md` · `06_UML.md` · `07_UI_UX.md` · `08_PITCH_DECK.md` · `pitch-deck.html`.

---

## Testing & parser benchmark

Run all **50 client unit tests**, **5 server tests**, and the **76-utterance** Pan-India, MoHFW MCP & code-mix benchmark:

```bash
cd client && npm test && npm run benchmark
cd ../server && npm test
```

### Measured parser benchmark (76 labelled Pan-India, MoHFW MCP & Code-Mix utterances)

| Run | Field-level accuracy | Exact-record match | Danger-rule accuracy | Mean parse latency |
|---|---|---|---|---|
| Initial baseline (32 Hindi/Hinglish utterances, before fixes) | 208 / 219 (95.0%) | 24 / 32 (75.0%) | 9 / 10 (90.0%) | 0.19 ms |
| Pan-India + MoHFW MCP clinical + rural idioms + wild code-mix (76 utterances) | **534 / 534 (100.0%)** | **76 / 76 (100.0%)** | **34 / 34 (100.0%)** | **< 1 ms** |

*(Note: this CLI benchmark measures text-to-fields extraction; use the built-in **Settings → Live Human Audio & WER Benchmark** panel to record real human audio trials and export real spoken WER % & confirmation times.)*

---

## Known limitations & privacy

1. **Audio privacy**: Chrome's Web Speech API sends microphone audio to the browser vendor's cloud service. This is acceptable only for a mock-data prototype; any real deployment requires a DPDP Act 2023 compliant STT and consent architecture.
2. **Browser support**: Speech recognition works in Chrome/Chromium-based browsers with an internet connection. Saving, viewing, Register/App-form/Dashboard views, and sample-phrase mode work offline and in any modern browser.
3. **Domain verification**: Danger thresholds, BP recording scope, and state-specific register/app-form layouts are marked **[VERIFY]** pending review against official MoHFW / state forms.
4. **No backend database or real sync**: Records remain in local IndexedDB; the `"sync pending"` / `"synced"` badge is simulated in v1.

## References

See [`docs/03_SRS.md` Appendix B](./docs/03_SRS.md) for the full list of public health studies, MoHFW HBNC/HBYC job aids, NHM incentive schedules, and voice-feedback research that informed this design.
