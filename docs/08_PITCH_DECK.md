# ASHA Awaaz — Pitch Deck (Text Source)

**Team:** Neural Knights — Aryan Gautam, Devesh Koshta
**Event:** Scaler × Wispr Flow — Build for Bharat, Round 2 *(Extension of Round 1 idea "ASHA Awaaz")*
**Honesty note:** Prototype uses mock data only. Pilot numbers are *targets*, not measured field results. Clinical thresholds are marked **[VERIFY]** against MoHFW guidance.

---

## Slide 1 — Title
**ASHA Awaaz (आशा आवाज़)**
*Voice-first visit recording for India's ASHA community health workers — built voice-first with Wispr Flow.*
Speak once, in your own Hindi–English mix. Confirm hands-free by voice. Done.
- **Live Keyless HTTPS Demo:** https://asha-awaaz-production.up.railway.app
- **Public GitHub Repo:** https://github.com/ag2631897-arch/asha-awaaz
- **Voice-First Build Workflow:** Built using **Wispr Flow** for hands-free prompting, spec dictation, rural dialect test-case drafting, and rapid engineering iteration.

---

## Slide 2 — The Problem (Double Entry & Late Nights)
- ASHAs visit pregnant women, newborns (HBNC), and young children (HBYC) every day.
- After each visit, she records the **same facts multiple times**: paper registers & cards first, then English-menu mobile forms late at night.
- Evidence from literature:
  - UP observational study (*Indian Pediatrics*, 2014): ASHAs struggled to examine newborns and write records simultaneously, leaving assessment gaps.
  - MoHFW home-visit job aid & NHM incentive list: HBNC/HBYC cards are the basis for incentive payment — missing records cost her income.
  - CHW payment-process study (PMC): duplicated records create heavy administrative burden.
- Result: delayed entries, errors, and missed antenatal check-ups or danger follow-ups.

---

## Slide 3 — The Solution (Voice-First by Design): 1 Voice Note → 3 Ready Outputs
Tap one 120 px microphone button and speak naturally:
> *"Sunita ben, saatvaan mahina, BP 150 by 95, iron ki goli di, agli visit 15 tarikh."*

1. **Transcribes & Understands Code-Mixing:** Pause-tolerant mic + live audio meter. Understands **4 UI languages** (`hi`/`mr`/`bn`/`en`), **10 Indian scripts**, **12+ rural dialects**, and heavy code-mixing + phonetic slips (*"calshium"*, *"nabjaat"*, *"ironchi"*).
2. **Extracts Locally & Never Guesses:** Rule parser extracts fields in `< 1 ms` (~0.23 ms); missing/out-of-range fields stay yellow and ask 1 targeted question aloud (`"अगली विज़िट कब है?"`). Duplicate names (e.g., 2 *Sunitas*) disambiguate hands-free by voice (`"रमेश वाली"` / `"पूर्वी टोला"`) and show longitudinal BP trend alerts (`134/86 → 150/95 ↗`).
3. **Reads Back Whole Numbers Aloud** (`"बीपी एक सौ पचास बाई पचानवे। सही है?"`) and **auto-listens hands-free**:
   - Say `"नहीं, 140"` (or multi-field corrections) → patches only corrected fields and re-reads them.
   - Say `"हाँ"` → saves offline to IndexedDB (`sync pending`).
4. **Generates Multi-Outputs from 1 Recording:** printable **Register**, **App Form**, **Longitudinal Patient Cards**, **ANM Supervisor Dashboard** (with ANM Roster Admin + HBNC/HBYC Incentive Tracker), **RCH/ANMOL CSV & e-Kavach JSON**, and **AES-256-GCM** encrypted sync bundles.
5. **Non-Diagnostic Safety:** Configurable negation-aware rules catch vitals and rural idioms (ANC BP ≥ 140/90, *पसली चल रही* chest indrawing, *हाथ-पाँव सूजन*, *लाल पानी*, baby not feeding) and alert `"सावधान... तुरंत ANM को बताएँ"` — never a diagnosis.

---

## Slide 4 — Who It Is For & Scale
| Group | Role | Scale |
|---|---|---|
| **ASHA workers (Primary)** | Record daily visits & track due follow-ups | **~10.4 lakh** ASHAs nationally (Sep 2026 report) |
| **ANMs / Supervisors** | Monitor overdue visits & high-risk cases | Per health sub-centre / block |
| **Mothers & Children (Indirect)** | Benefit from timely follow-up & fewer missed visits | Several thousand families per 50-ASHA block pilot |

- Designed for a basic Android phone, Class 10 education, sunlight legibility (≥4.5:1 contrast, ≥56 px targets), and busy hands during home visits.

---

## Slide 5 — Engineering & Honest Measured Results
- **Keyless & reproducible:** Single Docker container on port `3000`; starts with zero `.env` or secret keys; code-split React 18 bundle for fast rural 4G load.
- **Browser-independent DPDP STT architecture:** Default keyless Chrome Web Speech + pluggable `MediaRecorder → POST /api/transcribe` ready for India-hosted Sarvam AI, Whisper, or on-prem AI4Bharat IndicConformer (returns `501 STT_KEY_NOT_SET` keyless; never logs audio).
- **Pan-India Languages, Dialects & Code-Mix Recovery:** 4 full UI languages (`हिंदी`, `मराठी`, `বাংলা`, `English`), 8 Indic digit scripts, 10 Indian languages & 12+ rural dialects, rural health idioms (*पाँव भारी*, *पसली चल रही*, *हाथ-पाँव सूजन*, *साढ़े तीन किलो*), and phonetic/suffix/fuzzy recovery (*nabjaat*, *bajan*, *calshium*, *ironchi*).
- **Longitudinal Care & Encrypted State Readiness:** Village beneficiary roster with **voice/tap duplicate-name disambiguation** (e.g. 2 *Sunitas* by husband/hamlet), longitudinal **BP trend alerts (`134/86 → 150/95 ↗`)**, ANM Roster Admin + ASHA voice quick-add (`pending_anm`), **HBNC/HBYC Incentive Tracker (`6 HBNC / 5 HBYC`)**, RCH/ANMOL CSV & e-Kavach JSON exports (`[VERIFY]`), and client-side **AES-256-GCM (PBKDF2-SHA256)** encrypted sync bundles.
- **Guided ASHA Questions & MoHFW MCP Clinical Coverage:** Built-in 18-question visit guide (ANC 6 · HBNC 7 · HBYC 5, readable aloud via TTS) plus voice & 1-tap capture for **Hemoglobin (Hb < 7 severe anemia)**, **IFA tablet count**, **Vaccines (TD-1/2/Booster, BCG, OPV, Hep-B, Penta, Rota, MR)**, **Fetal Movement**, **Breastfeeding**, **Umbilical Cord**, **LBW (< 2.5 kg)**, **Jaundice**, and **MUAC (< 11.5 cm SAM)** — synced to Register, App Form, RCH/ANMOL CSV & e-Kavach JSON.
- **Parser Benchmark (76 labelled Pan-India, MoHFW MCP & Wild Code-Mix utterances):**
  - Initial baseline (32): 208/219 fields (95.0%), 24/32 exact records (75.0%), 9/10 danger rules (90.0%) — caught decimal regex splitting (`3.1 → 3`) and temperature label stealing preceding HBNC days.
  - Current Pan-India + MCP + Code-Mix suite (76): **534/534 fields (100%)**, **76/76 exact records (100%)**, **34/34 danger rules (100%)**, **`< 1 ms`/utterance** (plus 42 client unit tests & 5 server tests).
  - *Honest caveat:* CLI benchmark covers text & simulated STT slips; built-in **Settings → Live Audio & WER Benchmark** tool lets volunteers record real audio trials and measure live WER % and `< 30 s` confirmation time.
- **Built Voice-First with Wispr Flow:** We practiced what we preach — using **Wispr Flow** throughout development to dictate prompts, architecture specs, rural dialect/code-mix edge cases, and documentation hands-free, shipping a truly voice-first workflow from builder to frontline ASHA worker.

---

## Slide 6 — Dependencies, Cost & Resilience ("What if a dependency gets costly or stops?")
| Dependency | Role | Cost (Default) | If it gets costly or stops |
|---|---|---|---|
| **Pluggable SpeechAdapter** (Web Speech + DPDP `/api/transcribe`) | Speech in / spoken read-back across 4+ Indic languages | ₹0 (default keyless) | **Core flow stays alive:** sample-phrase mode, visual read-back card, and large-button + 64 px number-pad fallback need zero speech APIs. Setting `STT_PROVIDER` switches via `MediaRecorder` to India-hosted Sarvam AI, self-hosted Whisper, or on-prem AI4Bharat IndicConformer for all browsers & DPDP compliance. |
| **Pan-India Code-Mix Parser & Rules** | Field extraction, 8 Indic digit scripts, phonetic recovery, danger rules | ₹0 (runs on device) | Zero external dependency; pure functions + code-split JSON tables (~0.23 ms/parse). |
| **Optional LLM Endpoint** (`/api/extract`) | Secondary extraction assist | ₹0 (off by default) | Disabled without a key (`501 LLM_KEY_NOT_SET`); timeout or invalid schema falls back silently to rules. |
| **IndexedDB + Service Worker** | Offline storage & reload | ₹0 | Private-mode in-memory fallback keeps session usable. |

**Estimated variable cost in default configuration: ₹0 / worker / month.**

---

## Slide 7 — Safety, Privacy & Governance
- **Built-in guardrails already implemented:**
  - **Never guess:** Unclear or out-of-range inputs stay blank/yellow and ask 1 targeted question; nothing saves without confirmation.
  - **No silent misrecognition:** Low confidence (`< 0.6`) or `< 3` words rejected; whole-number read-back & voice duplicate-name disambiguation prevent wrong-patient records.
  - **DPDP privacy-by-design:** Client-side **AES-256-GCM (PBKDF2-SHA256)** encrypted sync bundle + pluggable India-resident/on-prem `/api/transcribe` adapter; server never logs audio or transcripts.
  - **Mock data & non-diagnostic:** Permanent *"डेमो — नकली डेटा"* banner on every screen and print view; danger prompts only alert to contact the ANM.
- **Required before real-world deployment:**
  - **Enable DPDP Indic STT in production:** Default keyless mode uses Chrome Web Speech (browser vendor cloud — demo data only). Production rollout sets `STT_PROVIDER` to India-hosted / on-prem Indic STT + consent flow + DPDP Act 2023 legal review.
  - **[VERIFY] Domain & State Schemas:** Confirm exact clinical danger thresholds, BP recording scope, and exported RCH / ANMOL / e-Kavach columns with MoHFW & state officials.
  - **Real field audio benchmark:** Collect real rural volunteer recordings via the built-in **Live Audio & WER Benchmark** tool across accents & noisy homes.

---

## Slide 8 — What It Rejects, Honest Limits & 3-Minute Demo Map
### What ASHA Awaaz Actively Rejects (Never Saves Garbage)
- **Out-of-range vitals:** `BP 900`, inverted BP (`80/120`), `Hb 45`, `Month 14`, `HBNC Day 5`, `Temp 50°C`, or `MUAC 40 cm` are cleared to yellow and re-asked aloud.
- **Short / noisy speech:** `< 3` words (`"hello bp"`) or confidence `< 0.6` are rejected without saving; 2 consecutive failures calmly open a 64 px manual keypad fallback.
- **Missing required fields:** Never guesses missing visit dates or pregnancy months — asks 1 targeted question aloud (`"अगली विज़िट कब है?"`).
- **Negated symptoms & unconfirmed drafts:** `"bukhar nahin hai"` / `"piliya nahin hai"` raise **0 false alerts**; saying bare `"No"` asks `"What should I change?"` and listens for the correction instead of losing data.
- **Medical diagnosis:** Never diagnoses or prescribes — red banners strictly prompt contacting the ANM (`[VERIFY]` thresholds).

### Honest Prototype Limitations (v1 Boundaries)
- Mock data only — no live government ABDM / RCH / ANMOL server credentials yet (`[VERIFY]` export schemas).
- Default keyless Docker uses Chrome/Edge Web Speech (internet + vendor cloud); all-browser/DPDP speech uses our built-in `/api/transcribe` adapter (Sarvam / Whisper / on-prem IndicConformer).
- 76/76 benchmark measures text-to-field extraction; real noisy rural WER must be measured with field speakers via our built-in **Live WER Bench**.
- Offline-first IndexedDB + client-side **AES-256-GCM** encrypted sync export; live multi-device server sync belongs to the Phase 2 pilot.

---

## Slide 9 — Launch Plan & 8-Week Pilot Targets
1. **Weeks 1–2 (Co-design & Verify):** Partner with one block health office or public-health NGO; validate **[VERIFY]** clinical thresholds and state register layout with ANMs; swap in DPDP-compliant Indic STT.
2. **Weeks 3–4 (Train the Trainer):** Train ~50 ASHAs through their existing ANM / block facilitators (1-hour hands-on session using Hindi voice read-back).
3. **Weeks 5–8 (Measured District Pilot):** Run alongside existing paper registers across ~50 ASHAs (reaching several thousand families); expand only after measured results hit targets.

**Pilot Targets *(goals to measure, not current results)*:**
- **Speed:** `< 60 s` to speak and confirm one visit (vs baseline evening double-entry).
- **Timeliness:** `≥ 90%` of visits recorded within 24 hours.
- **Accuracy:** `≥ 90%` of fields matching confirmed read-back & paper register audit.
- **Retention:** `≥ 70%` of pilot ASHAs using weekly in Week 8.
