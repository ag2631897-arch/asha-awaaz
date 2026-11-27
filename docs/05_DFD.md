# Data Flow Diagrams (DFD) — ASHA Awaaz

Diagrams use [Mermaid](https://mermaid.js.org/) and render on GitHub, VS Code (with a Mermaid extension) and most Markdown viewers.

**Notation**
- Rectangle = external entity
- Rounded box = process
- Cylinder = data store
- Arrows = data flows, labelled with the data that moves

---

## 1. Context diagram (Level 0)

```mermaid
flowchart LR
    ASHA["ASHA worker"]
    SUP["ANM / Supervisor"]
    BSR["Browser speech services<br/>recognition + synthesis"]
    LLM["Optional LLM provider"]

    SYS(("0. ASHA Awaaz<br/>system"))

    ASHA -- "spoken visit note, spoken answers, taps" --> SYS
    SYS -- "spoken read-back, confirm card, danger prompt, today list" --> ASHA
    SYS -- "audio stream" --> BSR
    BSR -- "transcript + confidence, synthesised speech" --> SYS
    SYS -- "transcript text, only if key configured" --> LLM
    LLM -- "structured fields JSON" --> SYS
    SYS -- "dashboard, register view, CSV export" --> SUP
```

---

## 2. Level 1 DFD

Processes
1.0 Capture speech · 2.0 Parse and extract · 3.0 Validate and safety check · 4.0 Confirm and correct · 5.0 Store record · 6.0 Generate views and reports

Data stores
D1 Visit records (IndexedDB) · D2 Rules and dictionaries (static JSON) · D3 Draft session state (in memory)

```mermaid
flowchart TB
    ASHA["ASHA worker"]
    SUP["ANM / Supervisor"]
    BSR["Browser speech services"]
    LLM["Optional LLM provider"]

    P1("1.0 Capture speech")
    P2("2.0 Parse and extract")
    P3("3.0 Validate and safety check")
    P4("4.0 Confirm and correct")
    P5("5.0 Store record")
    P6("6.0 Generate views and reports")

    D1[("D1 Visit records<br/>IndexedDB")]
    D2[("D2 Rules and dictionaries<br/>JSON files")]
    D3[("D3 Draft session state<br/>memory")]

    ASHA -- "speech, mic tap, sample phrase" --> P1
    P1 -- "audio" --> BSR
    BSR -- "transcript, confidence" --> P1
    P1 -- "retry or fallback prompt" --> ASHA
    P1 -- "accepted transcript" --> P2

    D2 -- "number words, keywords, date rules" --> P2
    P2 -- "transcript text, optional" --> LLM
    LLM -- "fields JSON" --> P2
    P2 -- "raw fields" --> P3

    D2 -- "ranges, required fields, danger rules" --> P3
    P3 -- "validated fields, missing_fields, danger_flags" --> D3
    D3 -- "draft record" --> P4

    P4 -- "spoken read-back, confirm card, questions" --> ASHA
    ASHA -- "haan, nahin, corrections, answers" --> P4
    P4 -- "field patch" --> D3
    P4 -- "confirmed record" --> P5

    P5 -- "new or updated record" --> D1
    D1 -- "records" --> P6
    P6 -- "today list, register view, app form view" --> ASHA
    P6 -- "dashboard, CSV, print view" --> SUP
```

---

## 3. Level 2 DFD — Process 2.0 Parse and extract

```mermaid
flowchart TB
    IN["accepted transcript"]
    D2[("D2 Dictionaries<br/>numbers, keywords, months")]
    LLM["Optional LLM provider"]

    P21("2.1 Normalise<br/>script, case, synonyms")
    P22("2.2 Convert number words")
    P23("2.3 Resolve dates")
    P24("2.4 Extract fields by rules")
    P25("2.5 Optional LLM extraction")
    P26("2.6 Merge and mark uncertain")

    OUT["raw fields + field_status"]

    IN --> P21
    D2 --> P21
    P21 -- "normalised tokens" --> P22
    D2 --> P22
    P22 -- "tokens with numeric values" --> P23
    P23 -- "tokens with dates" --> P24
    D2 --> P24
    P24 -- "rule-based fields" --> P26
    P21 -- "transcript text" --> P25
    P25 -- "request, if key set" --> LLM
    LLM -- "JSON, schema-validated" --> P25
    P25 -- "LLM fields or none" --> P26
    P26 -- "fields, uncertain markers, parser_source" --> OUT
```

Merge rule: the rule-based result is the baseline; an LLM value is used only if it validates and passes range checks; conflicting values become `uncertain` (yellow) and are asked again.

---

## 4. Level 2 DFD — Process 4.0 Confirm and correct

```mermaid
flowchart TB
    D3[("D3 Draft session state")]
    ASHA["ASHA worker"]
    BSR["Browser speech services"]

    P41("4.1 Build read-back text<br/>whole-number speech")
    P42("4.2 Speak summary and ask Sahi hai")
    P43("4.3 Listen and classify answer")
    P44("4.4 Apply correction to one field")
    P45("4.5 Ask one missing-field question")
    OUT["confirmed record to 5.0"]

    D3 -- "draft" --> P41
    P41 -- "text" --> P42
    P42 -- "text to speak" --> BSR
    BSR -- "synthesised audio" --> ASHA
    ASHA -- "answer speech" --> P43
    P43 -- "yes" --> OUT
    P43 -- "no: discard draft" --> D3
    P43 -- "correction phrase" --> P44
    P44 -- "patched field" --> D3
    D3 -- "missing required field" --> P45
    P45 -- "question" --> ASHA
    ASHA -- "answer" --> P45
    P45 -- "field value" --> D3
```

---

## 5. Data dictionary

| Data flow / item | Description | Composition |
|---|---|---|
| Spoken visit note | Worker's speech in Hindi-English mix | Audio |
| Transcript | Text from speech recognition | `text`, `confidence`, `is_final` |
| Accepted transcript | Transcript that passed the confidence/word rule | `text`, `confidence` |
| Raw fields | Parser output before validation | All visit fields, nullable |
| Validated fields | Fields after range checks | Raw fields + `field_status` |
| missing_fields | Names of required fields still empty | `string[]` |
| danger_flags | IDs of matched danger rules | `string[]` |
| Draft record | In-memory record being confirmed | `VisitRecord` (partial) |
| Field patch | One-field update from a correction | `{ field, value }` |
| Confirmed record | Record approved by "haan" | `VisitRecord` |
| Today list | Records created today and due items | `VisitRecord[]` |
| Register view | Register-style layout of records | Rendered HTML / print |
| App-form view | Form-style layout of one record | Rendered HTML / print |
| Dashboard data | Counts per worker, overdue, danger cases | Aggregates |
| LLM request / response | Optional extraction call | See TRD §8 |

| Data store | Content | Technology | Retention |
|---|---|---|---|
| D1 Visit records | All saved `VisitRecord`s, settings | IndexedDB (Dexie) | Until the user clears browser data |
| D2 Rules and dictionaries | Number words, keywords, months, danger rules, required fields | JSON files bundled in the app | Versioned in the repo |
| D3 Draft session state | Current draft, fail count, session state | In-memory reducer | Cleared when the session ends |

---

## 6. Trust boundaries (privacy view)

```mermaid
flowchart LR
    subgraph Device["User device (browser)"]
        APP["ASHA Awaaz SPA"]
        DB[("IndexedDB<br/>visit records")]
    end
    subgraph Vendor["Browser vendor cloud"]
        STT["Speech recognition"]
    end
    subgraph Server["App container"]
        API["Express API"]
    end
    subgraph Ext["External, optional"]
        LLM["LLM provider"]
    end

    APP <--> DB
    APP -- "audio" --> STT
    STT -- "transcript" --> APP
    APP -- "transcript, only if key set" --> API
    API -- "transcript, only if key set" --> LLM
```

- Audio leaves the device in Chrome speech recognition. Acceptable for mock data only.
- Records never leave the device in v1.
- The LLM path is off by default.
