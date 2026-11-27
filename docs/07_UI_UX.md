# UI/UX Specification — ASHA Awaaz

| | |
|---|---|
| **Platform** | Mobile-first web app (Chrome on Android first; desktop supported) |
| **Languages** | Hindi (Devanagari) default, English toggle |
| **Related** | 02 PRD (stories), 03 SRS (requirements), 04 TRD (state machine) |

> Design targets are goals to verify in testing, not measured results.

---

## 1. Design principles

1. **Voice is the product.** One huge microphone button on the home screen; typing is never required.
2. **One thing at a time.** One primary action per screen; one question at a time.
3. **Never guess, always show.** Unclear values are yellow and blank; confirmed values are green with a tick.
4. **Hear it, see it.** Everything important is both spoken and shown, in large type.
5. **Hindi first, no jargon.** Short plain Hindi; English words only where she already says them (BP, ANM, iron).
6. **Calm in failure.** Noise and misrecognition produce friendly retry messages, never errors.
7. **Safe by design.** Danger prompts tell her to contact the ANM; no diagnosis. A banner always says the data is fake.

## 2. Users and context of use

| Factor | Implication |
|---|---|
| Hands busy during a visit | Big targets, voice control, minimal taps |
| Basic Android phone, sunlight, small screen | High contrast, large type, simple layouts |
| Low comfort with typing and English menus | Hindi labels with icons; no menus to learn |
| Noisy homes and villages | Retry flow, confidence rule, large-button fallback |
| Intermittent connectivity | Offline save; clear explanation that speech needs internet |

## 3. Information architecture

```
Bottom tabs
├─ आज (Home)              → today's visits + mic
├─ रजिस्टर (Records)       → list → record detail → Register view / App-form view / CSV / print
├─ सुपरवाइज़र (Supervisor) → dashboard (seeded demo data)
└─ ⚙ सेटिंग (Settings)     → language, sample phrases, voice test, debug panel
```

Overlay screens (full screen, from Home): Listening, Missing-field question, Retry/fallback, Confirm card, Saved.

## 4. Primary user flow

```
Home ─tap mic→ Listening ─speech→ Processing
   ├─ unclear audio → Retry (twice) → Fallback buttons
   ├─ missing field → Question → answer → back to Processing
   └─ complete → Confirm card (+ danger banner if needed) → spoken read-back
          ├─ "haan"       → Saved → Home (list updated)
          ├─ "nahin"      → Home (draft discarded)
          └─ "nahin, 140" → Confirm card (one field updated, re-read)
```

## 5. Screen specifications and wireframes

### S1. Home — "आज की विज़िट"

```
┌──────────────────────────────┐
│ आशा आवाज़            ⚙  हिं/EN│
│ ▓ डेमो — नकली डेटा ▓          │
├──────────────────────────────┤
│  आज की विज़िट           (3)   │
│  ┌────────────────────────┐  │
│  │ ✓ सुनीता · गर्भवती · 7वाँ  │  │
│  │   अगली: 15 दिसं.   ⚠      │  │
│  ├────────────────────────┤  │
│  │ ✓ रीता · नवजात · दिन 7   │  │
│  │   सिंक बाकी है           │  │
│  └────────────────────────┘  │
│                              │
│         ╭────────╮           │
│         │   🎤   │           │
│         ╰────────╯           │
│    बोलने के लिए दबाएँ          │
│  [ नमूना वाक्य ]              │
├──────────────────────────────┤
│  आज    रजिस्टर    सुपरवाइज़र  │
└──────────────────────────────┘
```

- Mic button: about 120 px circle, centered, thumb-reachable.
- List cards show name, visit type, month/day, next visit, and badges (⚠ danger, "सिंक बाकी है").
- Empty state: "आज की कोई विज़िट नहीं। माइक दबाकर शुरू करें।"
- The sample-phrase link appears when the mic is unavailable and is always reachable from Settings.

### S2. Listening

```
┌──────────────────────────────┐
│                              │
│        ◉ ◉ ◉  (pulsing)      │
│         ╭────────╮           │
│         │   ■    │  ← stop   │
│         ╰────────╯           │
│     बोलिए, हम सुन रहे हैं        │
│ ┌──────────────────────────┐ │
│ │ सुनीता बेन सातवां महीना    │ │
│ │ बीपी 150 बाय 95 …         │ │  ← live transcript
│ └──────────────────────────┘ │
│  आवाज़ पहचानने के लिए इंटरनेट चाहिए │
└──────────────────────────────┘
```

- Live transcript updates as she speaks.
- Pulse animation only when `prefers-reduced-motion` is not set.
- After 8 s of silence: "कुछ सुनाई नहीं दिया। बोलिए।" and return to Home.

### S3. Confirm card

```
┌──────────────────────────────┐
│ ← वापस           जाँच कीजिए    │
├──────────────────────────────┤
│ ✓ मरीज़ का नाम     सुनीता       │
│ ✓ विज़िट           गर्भवती (ANC)│
│ ✓ महीना            7           │
│ ✓ BP               150 / 95    │
│ ✓ दवा              आयरन की गोली  │
│ ! अगली विज़िट       — बताइए —    │ ← yellow
├──────────────────────────────┤
│ ┌──────────────────────────┐ │
│ │ ⚠ सावधान: BP ज़्यादा है।    │ │ ← red
│ │   तुरंत ANM को बताएँ।      │ │
│ └──────────────────────────┘ │
│   सही है?                     │
│  [   हाँ   ]    [  नहीं  ]    │
│  🎤 एक चीज़ बदलने के लिए बोलिए    │
└──────────────────────────────┘
```

- Each row: status icon (✓ green, ! yellow), label, value in 22 px.
- Tap a row to correct that field by voice (or number pad for numbers).
- Spoken read-back runs automatically; a speaker button repeats it.
- "हाँ" is primary (filled); "नहीं" is secondary (outlined). Both at least 56 px tall.

### S4. Missing-field question

```
┌──────────────────────────────┐
│     अगली विज़िट कब है?          │
│         ╭────────╮           │
│         │   🎤   │           │
│         ╰────────╯           │
│   जैसे: "15 तारीख" या "कल"      │
│   [ तारीख चुनें ]  [ छोड़ें ]    │
└──────────────────────────────┘
```

- One question per screen. Examples under the question teach what to say.
- "छोड़ें" (skip) leaves the field blank and yellow; skipping is explicit.

### S5. Retry and fallback

```
Retry:                           Fallback after two failures:
┌────────────────────────┐       ┌────────────────────────────┐
│ आवाज़ साफ़ नहीं आई        │       │ थोड़ी शांत जगह पर जाकर बोलिए     │
│ दोबारा बोलिए            │       │ [ गर्भवती जाँच (ANC) ]         │
│  [  🎤 दोबारा  ]         │       │ [ नवजात (HBNC) ]             │
└────────────────────────┘       │ [ छोटा बच्चा (HBYC) ]         │
                                 │ [ दूसरी विज़िट ]              │
                                 │  1 2 3 / 4 5 6 / 7 8 9 / 0 ⌫ │
                                 └────────────────────────────┘
```

### S6. Saved

- Full-screen green check, "सेव हो गया", short chime, auto-return to Home after 1.5 s.
- Badge on the new list item: "सिंक बाकी है" (offline or v1 simulated sync).

### S7. Records and record detail

- List of all records with filters (today, due, danger).
- Detail shows all fields, transcript, and three buttons: **रजिस्टर दृश्य**, **ऐप फ़ॉर्म दृश्य**, **CSV / प्रिंट**.

### S8. Register view and App-form view

```
Register view (table, printable)          App-form view (one record)
┌───────────────────────────────────┐     ┌──────────────────────────┐
│ क्र. │ नाम │ प्रकार │ महीना/दिन │ BP │…│     │ नाम: ______  विज़िट: ____ │
│ 1   │ सुनीता │ ANC │ 7 │150/95│ …    │     │ महीना: __  BP: __/__      │
└───────────────────────────────────┘     │ दवा: ______  सलाह: _____   │
                                          │ अगली विज़िट: ____          │
                                          └──────────────────────────┘
```

- Both layouts are generic in v1 and clearly marked as examples, not the official state forms.
- Print stylesheet hides navigation and banners except the "fake data" mark.

### S9. Supervisor dashboard

```
┌──────────────────────────────────┐
│ सुपरवाइज़र              ▓डेमो डेटा▓ │
│ ┌──────┐ ┌──────┐ ┌──────┐        │
│ │  8   │ │  3   │ │  2   │        │
│ │ विज़िट│ │ देर  │ │ ख़तरे │        │
│ └──────┘ └──────┘ └──────┘        │
│ आशा के अनुसार                      │
│  कमला   ████████  5               │
│  सीमा    ███       3               │
│ देर से बाकी विज़िट                  │
│  • रीता (नवजात, दिन 14) — 2 दिन देर   │
│ ख़तरे के संकेत                      │
│  • सुनीता — BP 150/95               │
└──────────────────────────────────┘
```

- All names and numbers are seeded fake data.

### S10. Settings

- Language: हिंदी / English.
- Sample phrases list (tap to run the full pipeline).
- Voice test: "सुनिए" plays a Hindi sentence; shows whether a Hindi voice is available.
- Debug panel toggle: shows transcript, confidence, parsed JSON, parser source.
- About: version, fake-data notice, sources link.

## 6. Components

| Component | Behaviour |
|---|---|
| MicButton | 120 px, states: idle, listening (pulse and stop icon), disabled (explained), error |
| FieldRow | Icon + label + value; green ✓ or yellow ! ; tap to correct |
| DangerBanner | Red background, ⚠ icon, short text, optional vibration; never diagnostic |
| TranscriptBox | Live region (`aria-live="polite"`), large type |
| ListCard | Name, type, day/month, next visit, badges |
| BigButton | Min height 56 px, full width, filled or outlined |
| NumberPad | 3×4 grid, 64 px keys, used only in fallback or correction |
| StatusBadge | "सिंक बाकी है", "डेमो", "देर से" |
| Toast | Short confirmation or error with icon and text |
| LanguageToggle | हिं / EN |

## 7. Visual design system

### Colour tokens (verify contrast with a checker; target at least 4.5:1 for text)

| Token | Value | Use |
|---|---|---|
| `--bg` | `#FFFFFF` | Page background |
| `--surface` | `#F4F7F6` | Cards |
| `--text` | `#111827` | Body text |
| `--primary` | `#0F766E` | Mic, primary buttons (white text on top) |
| `--success` | `#15803D` | Confirmed ticks |
| `--warn-bg` / `--warn-text` | `#FEF3C7` / `#78350F` | Missing or uncertain fields |
| `--danger-bg` / `--danger-text` | `#FEE2E2` / `#7F1D1D` | Danger banner |
| `--border` | `#CBD5E1` | Dividers |

Never use colour alone: every state also has an icon and text.

### Typography
- Font: *Noto Sans Devanagari* with system sans-serif fallback (include a fallback stack and avoid blocking on font load).
- Body 18 px minimum; field values 22 px; headings 26–28 px; line height 1.5.
- Numbers shown in Latin digits (BP 150/95) to match what she says and sees in forms.

### Spacing and layout
- 8 px grid; 16 px screen padding; touch targets at least 56 px with 8 px gaps.
- Mobile width 360–414 px; on wider screens centre a column (max 480 px), with the dashboard allowed up to 720 px.

### Motion and sound
- Soft pulse while listening; short chime for start, stop, saved; vibration only on danger.
- Respect `prefers-reduced-motion`.

## 8. Copy deck (Hindi, with English)

| Key | Hindi | English |
|---|---|---|
| app_name | आशा आवाज़ | ASHA Awaaz |
| home_title | आज की विज़िट | Today's visits |
| mic_hint | बोलने के लिए दबाएँ | Press to speak |
| listening | बोलिए, हम सुन रहे हैं | Speak, we are listening |
| processing | समझ रहे हैं… | Understanding… |
| silence | कुछ सुनाई नहीं दिया। बोलिए। | Didn't hear anything. Please speak. |
| low_conf | आवाज़ साफ़ नहीं आई, दोबारा बोलिए | Couldn't hear clearly, please repeat |
| quiet_spot | थोड़ी शांत जगह पर जाकर बोलिए | Move somewhere quieter and speak |
| confirm_q | सही है? | Is this correct? |
| yes / no | हाँ / नहीं | Yes / No |
| retry | दोबारा बोलिए | Speak again |
| ask_name | मरीज़ का नाम बताइए | Tell me the patient's name |
| ask_type | विज़िट किस तरह की है? | What type of visit is it? |
| ask_next | अगली विज़िट कब है? | When is the next visit? |
| skip | छोड़ें | Skip |
| saved | सेव हो गया | Saved |
| sync_pending | सिंक बाकी है | Sync pending |
| offline_note | आवाज़ पहचानने के लिए इंटरनेट चाहिए | Speech recognition needs internet |
| demo_banner | डेमो — नकली डेटा | Demo — fake data |
| danger | सावधान: ख़तरे का संकेत। तुरंत ANM को बताएँ। | Warning: possible danger sign. Tell the ANM immediately. |
| danger_bp | सावधान: BP ज़्यादा है। तुरंत ANM को बताएँ। | Warning: BP is high. Tell the ANM immediately. |
| key_not_set | यह सुविधा बंद है (key not set) | This feature is off (key not set) |
| unsupported | इस ब्राउज़र में आवाज़ पहचान नहीं चलती। नमूना वाक्य आज़माएँ। | Speech recognition isn't available here. Try sample phrases. |

Copy should be reviewed by a Hindi speaker before submission.

## 9. Spoken read-back script

Pattern (numbers spoken as whole numbers, not digit by digit):

> "सुनीता बेन। सातवाँ महीना। BP एक सौ पचास बाई पचानवे। आयरन की गोली दी। अगली विज़िट पंद्रह तारीख। सही है?"

- Always include patient name and every number.
- Speak at a slightly slower rate (about 0.9) for clarity.
- If no Hindi voice exists, show the same text prominently and say so in Settings.

## 10. States and edge cases

| State | UI behaviour |
|---|---|
| Mic permission denied | Explanation in Hindi and English; open sample mode |
| Speech API unsupported | Same |
| No Hindi voice | Visual read-back only, notice shown |
| Offline | Banner "ऑफ़लाइन"; saving works; speech message shown |
| Parser found nothing | "समझ नहीं आया, दोबारा बोलिए"; no save |
| Out-of-range number | Treated as missing and asked again |
| Duplicate patient name | Show both visits; no merging in v1 |
| Danger flag + missing field | Show danger banner first |

## 11. Accessibility

- Text contrast target at least 4.5:1; focus outlines visible; semantic landmarks.
- Colour is never the only signal.
- `aria-live` for the live transcript and status changes.
- Language attribute `lang="hi"` on Hindi content; `lang="en"` on English.
- Fully operable by touch with large targets; keyboard operable on desktop.
- Reduced-motion support.

## 12. Usability test plan

| Item | Plan |
|---|---|
| Participants | 3 friends or family members (not ASHAs), speaking Hindi-English; clearly stated as untested with real ASHAs |
| Tasks | 1) Record a fake visit and confirm. 2) Correct one number by voice. 3) Handle a deliberately noisy attempt. 4) Open the register view |
| Measures | Time to confirm (target under 30 s), number of retries, errors, comments |
| Method | Observe silently, note confusion points, collect raw failures |
| Use of results | Fix top issues; include one real failure and the fix in the demo; report numbers honestly |

## 13. Demo-friendly design notes

- Keep the debug panel one tap away so judges can see transcript and parsed JSON.
- Seed 8 fake records so the dashboard is never empty.
- Make the sample-phrase button obvious for evaluators without a mic.
- Show a short visual cue when the app is reading back, so the video makes sense without sound.
