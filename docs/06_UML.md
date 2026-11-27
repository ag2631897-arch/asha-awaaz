# UML Diagrams — ASHA Awaaz

All diagrams are [Mermaid](https://mermaid.js.org/) and render on GitHub, VS Code (with a Mermaid extension) and most Markdown viewers. Mermaid has no native use-case diagram, so the use-case view uses a flowchart notation.

Contents
1. Use case diagram
2. Class diagram (domain and services)
3. Sequence diagram — record a visit (happy path)
4. Sequence diagram — correction and missing field
5. Sequence diagram — low confidence and fallback
6. Sequence diagram — optional LLM extraction
7. Activity diagram — voice recording flow
8. State diagram — voice session
9. State diagram — visit record lifecycle
10. Component diagram
11. Deployment diagram

---

## 1. Use case diagram

```mermaid
flowchart LR
    ASHA(["ASHA worker"])
    SUP(["ANM / Supervisor"])
    EVAL(["Evaluator"])

    subgraph SYS["ASHA Awaaz"]
        UC1["Record visit by voice"]
        UC2["Confirm by voice"]
        UC3["Correct one field by voice"]
        UC4["Answer missing-field question"]
        UC5["Receive danger prompt"]
        UC6["Use sample phrases"]
        UC7["View today list and due visits"]
        UC8["View register and app-form layouts"]
        UC9["Export CSV or print"]
        UC10["View supervisor dashboard"]
        UC11["Switch language"]
        UC12["Run app without keys"]
    end

    ASHA --> UC1
    ASHA --> UC2
    ASHA --> UC3
    ASHA --> UC4
    ASHA --> UC5
    ASHA --> UC6
    ASHA --> UC7
    ASHA --> UC8
    ASHA --> UC11
    SUP --> UC10
    SUP --> UC9
    SUP --> UC8
    EVAL --> UC6
    EVAL --> UC12

    UC1 -. "include" .-> UC2
    UC2 -. "extend" .-> UC3
    UC2 -. "extend" .-> UC4
    UC1 -. "include" .-> UC5
```

---

## 2. Class diagram

```mermaid
classDiagram
    class VisitRecord {
        +string id
        +string created_at
        +string worker_id
        +string patient_name
        +VisitType visit_type
        +int hbnc_day
        +int pregnancy_month
        +int child_age_months
        +int bp_systolic
        +int bp_diastolic
        +float temperature_c
        +float weight_kg
        +List~string~ medicines_given
        +string advice
        +string next_visit_date
        +List~string~ danger_flags
        +List~string~ missing_fields
        +Map field_status
        +string transcript
        +float confidence
        +ParserSource parser_source
        +SyncStatus sync_status
    }

    class VisitType {
        <<enumeration>>
        ANC
        HBNC
        HBYC
        OTHER
    }

    class FieldStatus {
        <<enumeration>>
        confirmed
        missing
        uncertain
    }

    class Transcript {
        +string text
        +float confidence
        +bool is_final
    }

    class Parser {
        +normalise(text) string
        +extractNumbers(tokens) tokens
        +extractDates(tokens, today) tokens
        +extractFields(tokens) RawFields
        +parse(transcript, today) ParseResult
    }

    class RulesEngine {
        +validateRanges(fields) fields
        +requiredFor(visit_type) List~string~
        +computeMissing(fields) List~string~
        +evaluateDanger(fields, transcript) List~string~
    }

    class ScheduleService {
        +nextDue(visit_type, last_day_or_age) string
        +isOverdue(record, today) bool
    }

    class VoiceSession {
        +SessionState state
        +int failCount
        +VisitRecord draft
        +dispatch(event) void
    }

    class RecognitionService {
        +start(lang) void
        +stop() void
        +onResult(cb) void
    }

    class SynthesisService {
        +speak(text, lang) Promise
        +cancel() void
    }

    class VisitRepository {
        +save(record) Promise
        +update(id, patch) Promise
        +remove(id) Promise
        +listToday() Promise
        +listAll() Promise
    }

    class ExtractClient {
        +isConfigured() bool
        +extract(transcript) Promise
    }

    class ExtractController {
        +health() HealthStatus
        +extract(request) Response
    }

    class LlmAdapter {
        +complete(prompt) Promise
    }

    VisitRecord --> VisitType
    VisitRecord --> FieldStatus
    VoiceSession o-- VisitRecord : draft
    VoiceSession --> RecognitionService
    VoiceSession --> SynthesisService
    VoiceSession --> Parser
    VoiceSession --> RulesEngine
    VoiceSession --> VisitRepository
    VoiceSession --> ExtractClient
    Parser ..> Transcript
    RulesEngine ..> VisitRecord
    ScheduleService ..> VisitRecord
    ExtractClient --> ExtractController : HTTP
    ExtractController --> LlmAdapter
```

---

## 3. Sequence diagram — record a visit (happy path)

```mermaid
sequenceDiagram
    autonumber
    actor W as ASHA worker
    participant UI as UI screens
    participant S as VoiceSession
    participant R as RecognitionService
    participant P as Parser
    participant E as RulesEngine
    participant T as SynthesisService
    participant DB as VisitRepository

    W->>UI: Tap mic
    UI->>S: dispatch(MIC_TAP)
    S->>R: start(hi-IN)
    W->>R: Speaks visit note
    R-->>S: final transcript and confidence
    S->>S: check confidence 0.6 and 3 words
    S->>P: parse(transcript, today)
    P-->>S: raw fields
    S->>E: validate and evaluate danger
    E-->>S: fields, missing_fields, danger_flags
    S->>UI: show confirm card and danger banner
    S->>T: speak summary and ask Sahi hai
    T-->>W: Spoken read-back
    W->>R: Says haan
    R-->>S: yes
    S->>DB: save(record)
    DB-->>S: saved
    S->>UI: show saved and update today list
```

---

## 4. Sequence diagram — correction and missing field

```mermaid
sequenceDiagram
    autonumber
    actor W as ASHA worker
    participant S as VoiceSession
    participant R as RecognitionService
    participant P as Parser
    participant T as SynthesisService
    participant UI as UI screens

    S->>T: Read back BP 150 by 95, ask Sahi hai
    W->>R: Says nahin, 140
    R-->>S: transcript
    S->>P: classify as correction
    P-->>S: patch systolic 140
    S->>UI: update only BP on card
    S->>T: Read back BP 140 by 95
    Note over S: Required field next_visit_date is empty
    S->>T: Ask Agli visit kab hai
    W->>R: Says 15 tarikh
    R-->>S: transcript
    S->>P: parse date
    P-->>S: next 15th
    S->>T: Read back the date
    S->>T: Ask Sahi hai
    W->>R: Says haan
    R-->>S: yes
    S->>UI: Save record
```

---

## 5. Sequence diagram — low confidence and fallback

```mermaid
sequenceDiagram
    autonumber
    actor W as ASHA worker
    participant R as RecognitionService
    participant S as VoiceSession
    participant T as SynthesisService
    participant UI as UI screens

    W->>R: Speaks, noisy audio
    R-->>S: transcript, confidence 0.4
    S->>S: failCount = 1
    S->>T: Awaaz saaf nahin aayi, dobara boliye
    S->>UI: show retry button
    W->>R: Speaks again, still noisy
    R-->>S: transcript, 2 words
    S->>S: failCount = 2
    S->>T: Suggest a quieter spot
    S->>UI: show large visit-type buttons and number pad
    W->>UI: Taps visit type and enters numbers
    UI->>S: dispatch(MANUAL_INPUT)
    Note over S: Nothing is saved until Sahi hai is answered
```

---

## 6. Sequence diagram — optional LLM extraction

```mermaid
sequenceDiagram
    autonumber
    participant S as VoiceSession
    participant X as ExtractClient
    participant C as ExtractController
    participant L as LlmAdapter
    participant M as LLM provider

    S->>X: extract(transcript)
    X->>C: POST /api/extract
    alt LLM key not configured
        C-->>X: 501 LLM_KEY_NOT_SET
        X-->>S: unavailable, use rules only
    else key configured
        C->>L: complete(prompt)
        L->>M: chat request, JSON only
        M-->>L: JSON text
        L-->>C: parsed JSON
        C->>C: validate schema and ranges
        alt valid
            C-->>X: 200 fields
            X-->>S: fields, merge with rules, mark conflicts uncertain
        else invalid or timeout
            C-->>X: 502
            X-->>S: fall back to rules only
        end
    end
```

---

## 7. Activity diagram — voice recording flow

```mermaid
flowchart TD
    A(["Start: home screen"]) --> B["Tap mic"]
    B --> C["Listen with live transcript"]
    C --> D{"Silence for 8 s?"}
    D -- "yes" --> D1["Prompt gently"] --> A
    D -- "no" --> E{"Confidence at least 0.6<br/>and 3 or more words?"}
    E -- "no" --> F["Say: repeat, show retry"]
    F --> G{"Two failures?"}
    G -- "no" --> C
    G -- "yes" --> H["Suggest quiet spot<br/>show large buttons and number pad"]
    H --> I
    E -- "yes" --> I["Parse and validate"]
    I --> J{"Required field missing?"}
    J -- "yes" --> K["Ask one question aloud"] --> L["Listen for answer"] --> I
    J -- "no" --> M{"Danger rule matched?"}
    M -- "yes" --> N["Show red banner:<br/>tell the ANM"] --> O
    M -- "no" --> O["Show confirm card<br/>read back, ask Sahi hai"]
    O --> P{"Answer"}
    P -- "nahin" --> A
    P -- "correction" --> Q["Patch one field"] --> O
    P -- "haan" --> R["Save to IndexedDB<br/>sync pending"]
    R --> S(["End: record in today list"])
```

---

## 8. State diagram — voice session

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Listening: mic tap
    Listening --> Idle: silence 8 s
    Listening --> Retry: low confidence or few words
    Retry --> Listening: retry tap
    Retry --> FallbackInput: second failure
    Listening --> Processing: accepted transcript
    Processing --> AskingMissing: required field missing
    AskingMissing --> Processing: answer received
    Processing --> Confirming: draft complete
    FallbackInput --> Confirming: manual input done
    Confirming --> AwaitingAnswer: read-back finished
    AwaitingAnswer --> Confirming: correction applied
    AwaitingAnswer --> Idle: nahin, discard
    AwaitingAnswer --> Saved: haan
    Saved --> Idle: back to list
    Idle --> [*]
```

---

## 9. State diagram — visit record lifecycle

```mermaid
stateDiagram-v2
    [*] --> Draft: parsed from transcript
    Draft --> Draft: field patched or answered
    Draft --> Discarded: user says nahin
    Draft --> Confirmed: user says haan
    Confirmed --> SyncPending: saved locally
    SyncPending --> Synced: simulated sync, v1 label only
    Confirmed --> Edited: user edits
    Edited --> Confirmed: re-confirm
    SyncPending --> Deleted: user deletes
    Discarded --> [*]
    Deleted --> [*]
    Synced --> [*]
```

---

## 10. Component diagram

```mermaid
flowchart TB
    subgraph Client["Client: React SPA"]
        UI["Screens and components"]
        SES["Session state machine"]
        SPE["Speech services<br/>recognition, synthesis"]
        COR["Core: parser, rules, schedule"]
        DAT["Data files<br/>numbers, keywords, danger rules"]
        REP["Visit repository<br/>Dexie"]
        I18["i18n strings hi, en"]
        EXC["Extract client"]
    end

    subgraph Srv["Server: Node and Express"]
        STA["Static file server"]
        HLT["Health endpoint"]
        EXT["Extract endpoint"]
        ADP["LLM adapter"]
    end

    IDB[("IndexedDB")]
    LLM["LLM provider, optional"]
    WSA["Web Speech API in browser"]

    UI --> SES
    UI --> I18
    SES --> SPE
    SES --> COR
    COR --> DAT
    SES --> REP
    REP --> IDB
    SPE --> WSA
    SES --> EXC
    EXC --> EXT
    EXC --> HLT
    EXT --> ADP
    ADP --> LLM
    STA --> UI
```

---

## 11. Deployment diagram

```mermaid
flowchart LR
    subgraph Phone["Worker's phone or laptop, Chrome"]
        BR["Browser: SPA + IndexedDB + Web Speech"]
    end

    subgraph Host["Docker host: judge machine or live-link host"]
        subgraph Ctr["Container app, port 3000"]
            NODE["Node 20 + Express<br/>serves static build and /api"]
        end
    end

    CLOUD1["Browser vendor speech cloud"]
    CLOUD2["LLM provider, optional"]

    BR -- "HTTP 3000" --> NODE
    BR -- "audio" --> CLOUD1
    NODE -- "HTTPS, only if key set" --> CLOUD2
```

**Run:** `docker compose up` then open `http://localhost:3000`.
