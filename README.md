<div align="center">

<img src="./src/assets/images/elyon_lab_banner_1797525563164.jpg" alt="Project ELYON — Autonomous Developmental Artificial Intelligence Laboratory" width="100%" />

<br /><br />

# ELYON
### Autonomous Developmental Artificial Intelligence Laboratory — v1.0

**An experimental developmental intelligence architecture that begins at Stage 0 (Birth) with precisely two identity records and grows through live public research, 6-layer SQLite memory, sandboxed skill synthesis, bounded multi-agent coordination, and empirical experimentation — with zero external AI API keys.**

<br />

**[Launch Live Laboratory ↗](https://ais-pre-pu2bux6p4hrrtqg77giezn-44949539893.asia-east1.run.app)** &nbsp;·&nbsp; [System Architecture](#system-architecture) &nbsp;·&nbsp; [Developmental Stages](#developmental-life-cycle-stages-0--5) &nbsp;·&nbsp; [Memory Architecture](#6-layer-persistent-memory-architecture) &nbsp;·&nbsp; [API Reference](#backend-rest-api-reference)

<br />

`Zero External API Keys` &nbsp;·&nbsp; `SQLite + FTS5 Persistence` &nbsp;·&nbsp; `6-Layer Memory & Knowledge Graph` &nbsp;·&nbsp; `Isolated VM Skill Sandbox` &nbsp;·&nbsp; `Local Computer Vision`

</div>

---

## Live Deployment

Explore the running **Project ELYON** laboratory directly in your browser:

| Environment | URL |
| :--- | :--- |
| **Published Live App** | [https://ais-pre-pu2bux6p4hrrtqg77giezn-44949539893.asia-east1.run.app](https://ais-pre-pu2bux6p4hrrtqg77giezn-44949539893.asia-east1.run.app) |

---

## Core Philosophy

Conventional assistants begin with static pretrained knowledge and simulate certainty. **ELYON** is engineered as a transparent digital intelligence laboratory grounded in progressive capability acquisition:

| Principle | Implementation in ELYON |
| :--- | :--- |
| **Minimal Birth Identity** | Initializes at **Stage 0 — Birth** with strictly two foundational identity facts (`NAME: ELYON`, `CREATOR: Aman Verma`) and zero preloaded encyclopedia. |
| **Epistemic Transparency** | Every knowledge record and response explicitly distinguishes `KNOWN`, `VERIFIED`, `LEARNED`, `INFERRED`, `UNVERIFIED`, and `UNKNOWN`. |
| **Zero External AI Credentials** | Runs 100% on locally implemented algorithms (tokenization, n-grams, TF-IDF cosine retrieval, semantic triple extraction, contradiction detection, Sobel CV, deterministic simulations) plus free public web sources. |
| **Measurable Progression** | Developmental stages advance strictly when verifiable SQLite counters, evaluation scores, experiments, and sandbox-tested skills cross defined thresholds. |
| **Security Over Autonomy** | SSRF network blocking, DNS private-IP checks, `robots.txt` compliance, static code validation, `node:vm` isolation, immutable audit logs, and explicit Creator approval gates. |

---

## System Architecture

<p align="center">
  <img src="./docs/architecture.svg" alt="ELYON System Architecture" width="100%" />
</p>

---

## Developmental Life Cycle (Stages 0 – 5)

Advancement is evaluated dynamically from live SQLite records—never simulated clocks or artificial age counters.

<p align="center">
  <img src="./docs/developmental-lifecycle.svg" alt="ELYON Developmental Life Cycle Stages 0 to 5" width="100%" />
</p>

| Stage | Name | Core Objective | Measurable Unlock Criteria |
| :---: | :--- | :--- | :--- |
| **Stage 0** | **Birth** | Establish identity, initialize empty memory layers, run 10-step first-boot diagnostic. | 2 foundational identity records (`ELYON`, `Aman Verma`). |
| **Stage 1** | **Early Learning** | Acquire foundational vocabulary, concept links, and basic question formation. | ≥ 15 vocabulary terms, ≥ 3 acquired records, ≥ 4 Knowledge Graph edges. |
| **Stage 2** | **Exploration** | Build a structured cross-domain world model from verified public sources. | ≥ 3 distinct domains explored, ≥ 5 verified records, ≥ 3 curiosity questions answered. |
| **Stage 3** | **Understanding** | Connect concepts, detect contradictions, explain provenance, and pass unseen tests. | ≥ 70% unseen capability evaluation score, ≥ 18 graph edges, ≥ 1 visual observation. |
| **Stage 4** | **Experimentation** | Form hypotheses, run controlled simulations, compare predictions with evidence. | ≥ 2 safe computational experiments completed, ≥ 1 sandbox-mastered skill. |
| **Stage 5** | **Autonomous Development** | Coordinate specialist agents, expand procedural skills, and benchmark optimizations. | ≥ 2 multi-agent runs, ≥ 3 mastered skills, ≥ 1 Creator-approved self-improvement. |

---

## Complete Feature Suite (14 Laboratory Modules)

### 1. Laboratory Dashboard
- Displays ELYON's identity, active developmental stage, initial learning objective, and real-time KPI telemetry (`Knowledge Records`, `Knowledge Graph`, `Vocabulary`, `Skills Mastered`, `Experiments`, `Evaluation Accuracy`, `Reinforcement Score`).
- Tracks all 6 developmental stages with live progress counters, an SVG Knowledge & Vocabulary growth curve, recent semantic memory discoveries, and coverage across all **15 Core Subject Exploration Priorities**.

### 2. Consciousness Interface
- Grounded Creator (`Aman Verma`) ↔ `ELYON` dialogue backed exclusively by SQLite semantic memory and local TF-IDF cosine retrieval.
- Displays visible epistemic classification markers (`KNOWN`, `VERIFIED`, `LEARNED`, `INFERRED`, `UNVERIFIED`, `UNKNOWN`), confidence scores, external source citations, and an expandable **"How ELYON derived this"** provenance trace.
- Supports natural queries plus direct laboratory commands:
  - `research <topic>` — Triggers live public web research and cross-source verification.
  - `teach: <Concept> = <explanation>` — Records Creator-taught knowledge as `LEARNED` and forms graph relations.
  - `run skill <name> <json>` — Executes an approved procedural skill inside the isolated VM sandbox.
- Honestly admits `UNKNOWN` when memory lacks sufficient evidence, automatically logging a curiosity question and queuing the topic for research.

### 3. Learning Center
- **Autonomous Learning Scheduler**: Start, Pause, Resume, and Stop controls with explicit Creator-configured **Learning Budget** (max cycles), **Max Research Depth**, and **Max Task Duration**.
- **Curiosity & Active Learning Queue**: Lists autonomous questions generated from knowledge gaps with rationale, missing knowledge, priority score, and one-click investigation.
- **Observational Text Ingestion**: Parses local notes and passages into semantic records, graph triples, and vocabulary terms.
- **Multilingual Vocabulary Database**: Tracks `Word → Meaning → Context → Examples → Sources → Frequency → Confidence` with native **English** and **Hindi (Devanagari)** tokenization and language detection.

### 4. Knowledge Graph (`M6`)
- Interactive concentric-ring SVG graph renderer with concept search, clickable node selection, and clean non-overlapping edge relation labels (`is_a`, `contains`, `causes`, `depends_on`, `part_of`, `belongs_to_domain`, `associated_with`).
- Side **Concept Inspector** showing record ID, epistemic status, verification state, source URL, acquisition timestamp, contradictions, and clickable connected relationships.
- Direct **Link Concepts** panel to persist custom weighted subject–predicate–object triples into SQLite.

### 5. Memory Explorer (6-Layer SQLite Architecture)
- Full inspection across all 6 memory layers with live record counts:
  - **M1 — Working Memory**: Active learning objectives, current knowledge gaps, and intermediate task state.
  - **M2 — Episodic Memory**: Chronological log of boot diagnostics, public research runs, experiments, and agent missions.
  - **M3 — Semantic Memory**: SQLite **FTS5 BM25** full-text searchable knowledge records tracking unique ID, source, URL, acquisition date, review date, confidence, verification status, related concepts, and contradictions. Includes duplicate merging and Creator verification controls.
  - **M4 — Procedural Memory**: Created skills, test outcomes, and deployed optimization versions.
  - **M5 — Metacognitive Memory**: Self-evaluation history, epistemic self-assessments, and consolidation reports.
  - **M6 — Knowledge Graph**: Filterable tabular index of all relationship triples and reinforcement weights.
- One-click **Memory Consolidation** pass synthesizing episodic and semantic records into metacognitive summaries.

### 6. Internet Research Subsystem (Zero API Keys)
- Acquires public knowledge strictly from free, accessible resources without commercial search keys or scraping services:
  - **Wikipedia** (OpenSearch + REST Summary API)
  - **Wikidata** (Structured Entity API for independent corroboration)
  - **OpenAlex** (Public scholarly literature & citation metadata)
  - **Direct Public URLs** via a deterministic local HTML-to-plain-text parser that strips `<script>`, `<style>`, and markup safely while extracting outbound citations.
- Automatically cross-checks sources to upgrade corroborated records to `VERIFIED` or flag polarity/date conflicts as `CONFLICTED` / `UNVERIFIED`.
- Honestly records `BLOCKED_ROBOTS`, `BLOCKED_POLICY`, `HTTP_ERROR`, and `NETWORK_ERROR` limitations rather than simulating access.

### 7. Visual Learning & Local Computer Vision
- Pure TypeScript RGBA pixel-analysis pipeline running locally in-browser with dual side-by-side canvases (**Input Pixel Buffer** + live **Sobel Gradient Edge Map**).
- Supports uploading local images plus three built-in calibration patterns (`Radial Orbital Diagram`, `Rectilinear Block Matrix`, `Chromatic Spectrum`).
- Directly measures dominant colors (quantized RGB clustering + perceptual naming), mean brightness, luminance contrast, Sobel edge density, Shannon entropy, connected foreground regions, and rectilinear vs. curved geometry estimates.
- Enforces strict epistemic separation between:
  1. **Directly Detected Pixel Features**
  2. **Contextual Inferences**
  3. **Model-Identified Objects & Unknown Content** (explicitly disclosing that no pretrained neural object detector is attached, with an extensible adapter slot).

### 8. Skill Laboratory
- **Autonomous Skill Synthesis**: Starter blueprints (`Statistical Distribution Analyzer`, `Prime Factorization Engine`, `Lexical Density & Text Analyzer`) plus a custom JavaScript skill author.
- **Sandboxed Execution (`node:vm`)**: Static security validator blocks `process`, `require`, `import`, `eval`, `Function`, `globalThis`, `fetch`, `fs`, prototype manipulation, and infinite loops; executes pure `function execute(input)` code inside an isolated VM context (`codeGeneration: { strings: false, wasm: false }`) with a strict 300ms CPU timeout.
- **Versioning, Testing & Approval**: Automated test-case runner with per-case pass/fail timing, Creator approval gate required before marking a skill `MASTERED`, and full version history with one-click rollback.

### 9. Agent Laboratory
- Internal **Multi-Agent Orchestration Framework** with bounded specialist allocation (maximum 5 agents per task; simple tasks execute directly without unnecessary agent spawning):
  - `COORDINATOR` · `RESEARCHER` · `SCIENCE_ANALYST` · `VERIFICATION_AGENT` · `SYNTHESIS_AGENT` · `CRITIC`
- Displays structured inter-agent messages, per-agent objectives and confidence scores, detected source conflicts, aggregated synthesis, reward score, and clean termination telemetry.

### 10. Self-Improvement Engine
- Follows the controlled lifecycle: `OBSERVE → IDENTIFY → PROPOSE → IMPLEMENT → TEST → BENCHMARK → APPROVE → DEPLOY`.
- Runs genuine local timing benchmarks (e.g., naive linear scans vs. pre-indexed inverted token sets) across ELYON's live SQLite corpus, measuring real baseline vs. candidate milliseconds and speedup factors.
- Requires explicit Creator approval to deploy and supports instant version rollback while locking all security invariants.

### 11. Experiments
- Hypothesis-driven experimental learning across five deterministic local simulations:
  1. **Orbital Inverse-Square Law** (`v = sqrt(M/r)`)
  2. **Logistic Population Carrying Capacity**
  3. **Monte Carlo Pi Convergence** (seeded deterministic PRNG)
  4. **Boolean Logic Truth-Table Verification** (De Morgan's Law)
  5. **Prime Number Theorem Density Check** (Sieve of Eratosthenes vs. `N / ln(N)`)
- Plots predicted vs. empirical observation curves in SVG, computes error margins, updates reinforcement scores, and writes empirical conclusions back into Semantic Memory and the Knowledge Graph.

### 12. Evaluation Center
- Dynamic **Unseen Capability Assessment Engine** testing:
  - Recall & Source Provenance (fails honestly at Stage 0 when zero external facts are learned)
  - Unseen Logical & Arithmetic Reasoning
  - Contradiction Detection
  - Epistemic Honesty (verifies ELYON returns `UNKNOWN` on fabricated concepts)
  - Source Verification Discipline
  - Procedural Skill Transfer
- Persists historical assessments to Metacognitive Memory with category breakdowns and item-level pass/fail transparency.

### 13. Development History
- Preserves the immutable **10-Step First Boot Sequence** diagnostic record, the chronological **Episodic Learning Timeline**, and the **Security & Execution Audit Log**.

### 14. Settings & Governance
- **Creator Profile (`Aman Verma`)**: Manage Creator notes and assigned learning objectives separately from empirical facts.
- **Security Boundaries**: Configure sandbox CPU timeout (100–800ms), max agents per task (1–5), and skill approval gates while keeping core safety policies permanently locked.
- **SQLite Backup, Restore & Lifecycle Reset**: Export full JSON memory snapshots, restore validated backups transactionally, or perform Creator-confirmed re-initialization back to Stage 0 (Birth).

---

## 6-Layer Persistent Memory Architecture

ELYON persists all cognitive state locally inside `data/elyon.sqlite` (`node:sqlite` in WAL mode with FTS5 full-text search) across six distinct memory layers, attaching explicit epistemic provenance to every acquired fact.

<p align="center">
  <img src="./docs/memory-layers.svg" alt="ELYON 6-Layer SQLite Memory Architecture and Epistemic Provenance" width="100%" />
</p>

### Epistemic Classification System

| Marker | Status | Meaning |
| :--- | :--- | :--- |
| `◆ KNOWN` | **Known** | Foundational birth identity (`ELYON`, `Aman Verma`) or verified system invariant. |
| `◆ VERIFIED` | **Verified** | Corroborated across 2+ independent public sources, empirical simulation, or Creator verification. |
| `◇ LEARNED` | **Learned** | Acquired from a single public source, visual analysis, or direct Creator teaching. |
| `△ INFERRED` | **Inferred** | Contextual or logical derivation not directly observed as a primary fact. |
| `▽ UNVERIFIED` | **Unverified** | Flagged contradiction across sources or insufficient reliability score. |
| `○ UNKNOWN` | **Unknown** | Absent from persistent memory; automatically triggers a curiosity & research task. |

---

## Security & Autonomy Boundaries

- **Zero External API Keys**: No OpenAI, Anthropic, Gemini, or paid search API keys are requested or used anywhere in the application.
- **SSRF & DNS Protection**: Outbound URLs are strictly restricted to `http:` / `https:`; loopback (`127.0.0.0/8`, `::1`), RFC 1918 private networks (`10/8`, `172.16/12`, `192.168/16`), link-local/cloud metadata (`169.254.169.254`), and `.local` / `.internal` targets are blocked both syntactically and after DNS resolution.
- **Respectful Public Fetching**: Checks and caches origin `robots.txt` directives, enforces per-host rate limiting, caps responses at 512 KB, enforces an 8-second timeout, and never executes downloaded scripts.
- **Parameterized SQLite Queries**: Every query uses prepared statements with bound parameters, and FTS5 queries pass through strict sanitization.
- **Isolated Skill Execution**: Static code inspection + isolated `node:vm` context with disabled dynamic code generation/WASM and hard execution timeouts.
- **Human-in-the-Loop Governance**: Creator approval is enforced for skill mastery, self-improvement deployment, and Stage 0 database re-initialization; all actions are logged in `audit_logs`.

---

## Project Structure

```text
├── server.ts                      # Express API server + Vite dev / production static server (port 3000)
├── server/
│   ├── db.ts                      # SQLite (node:sqlite) 6-layer schema, FTS5, First Boot Sequence, backup/restore
│   ├── research.ts                # Zero-API-key public researcher (Wikipedia, Wikidata, OpenAlex, HTML parser)
│   ├── sandbox.ts                 # Isolated node:vm skill executor, test runner, and starter blueprints
│   └── engine.ts                  # Cognitive dialogue, scheduler, multi-agent orchestrator, eval & self-improvement
├── src/
│   ├── core/
│   │   ├── types.ts               # Shared domain interfaces & Core Subject Priorities
│   │   ├── nlp.ts                 # Local tokenizer (English + Hindi), n-grams, TF-IDF, triples, contradiction detector
│   │   ├── developmental.ts       # Stage 0–5 milestone evaluator, reinforcement deltas, curiosity generator
│   │   ├── security.ts            # SSRF validator, robots.txt parser, safe HTML parser, skill static analyzer
│   │   ├── vision.ts              # Pure-TS RGBA pixel analysis, color naming, Sobel edges, segmentation
│   │   ├── experiments.ts         # 5 deterministic safe computational simulations
│   │   └── *.test.ts              # Node built-in unit test suites (14 deterministic tests)
│   ├── components/                # 14 modular laboratory views + Layout + EpistemicLabel
│   ├── api.ts                     # Typed frontend client for /api/*
│   ├── App.tsx                    # Root laboratory workspace shell
│   └── index.css                  # Obsidian scientific laboratory tokens & typography
├── docs/
│   ├── architecture.svg           # Vector system architecture schematic
│   ├── developmental-lifecycle.svg# Stage 0–5 milestone progression graphic
│   └── memory-layers.svg          # 6-layer SQLite memory & epistemic legend diagram
├── data/
│   └── elyon.sqlite               # Persistent local SQLite WAL database (auto-created on first boot)
├── index.html                     # Entry HTML with synced metadata & Google Fonts
├── README.md                      # Project documentation & laboratory guide
└── package.json                   # Scripts & minimal open-source dependencies
```

---

## Backend REST API Reference

| Endpoint | Method | Purpose |
| :--- | :---: | :--- |
| `/api/snapshot` | `GET` | Full live developmental snapshot, stage progress, KPIs, and core subjects |
| `/api/chat` | `GET` / `POST` | Retrieve dialogue history / send message or command to ELYON |
| `/api/knowledge` | `GET` | List semantic records or execute SQLite FTS5 BM25 search (`?q=...`) |
| `/api/knowledge/ingest` | `POST` | Ingest local text or direct Creator teaching into memory & graph |
| `/api/knowledge/:id` | `PATCH` | Revise summary, confidence, or verification status |
| `/api/graph` | `GET` | Retrieve all Knowledge Graph nodes and weighted edges |
| `/api/graph/edge` | `POST` | Add a weighted subject–predicate–object edge to the SQLite graph |
| `/api/memory` | `GET` | Query memory entries across `WORKING`, `EPISODIC`, `PROCEDURAL`, `METACOGNITIVE` |
| `/api/memory/consolidate` | `POST` | Run episodic-to-metacognitive memory consolidation pass |
| `/api/vocabulary` | `GET` / `POST` | Search or add English/Hindi vocabulary records |
| `/api/curiosity` | `GET` / `POST` | List or queue curiosity questions |
| `/api/research` | `GET` | View Research Queue and retrieved public source verification log |
| `/api/research/queue` | `POST` | Enqueue a topic or public URL for investigation |
| `/api/research/run` | `POST` | Execute live zero-API-key public research & HTML parsing |
| `/api/learning/cycle` | `POST` | Execute a single autonomous active-learning cycle |
| `/api/learning/scheduler` | `POST` | Control autonomous scheduler (`START`, `PAUSE`, `RESUME`, `STOP`) |
| `/api/visual` | `GET` / `POST` | List or persist local computer vision feature observations |
| `/api/skills` | `GET` / `POST` | List registry/blueprints or create a new sandboxed skill |
| `/api/skills/:id/{test,approve,rollback,execute}` | `POST` | Sandbox-test, Creator-approve, rollback, or execute an approved skill |
| `/api/agents` & `/api/agents/run` | `GET` / `POST` | View history or dispatch a bounded multi-agent mission |
| `/api/experiments` & `/api/experiments/run` | `GET` / `POST` | View history or execute a safe hypothesis-driven simulation |
| `/api/evaluations` & `/api/evaluations/run` | `GET` / `POST` | View history or run an unseen capability assessment |
| `/api/improvements` & `/api/improvements/benchmark` | `GET` / `POST` | View proposals or run live local optimization benchmarks |
| `/api/improvements/:id/action` | `POST` | Creator `APPROVE_DEPLOY` or `ROLLBACK` on a benchmarked proposal |
| `/api/history` | `GET` | Retrieve 10-step First Boot record, episodic timeline, and audit logs |
| `/api/settings/{creator,security}` | `PUT` | Update Creator profile or bounded security parameters |
| `/api/backup`, `/api/restore`, `/api/reset` | `GET` / `POST` | Export JSON backup, transactional restore, or Creator-confirmed Stage 0 reset |

---

## Running Locally & Testing

### Requirements
- **Node.js `>= 22.5`** (uses built-in `node:sqlite` with WAL and FTS5 — no native C++ build toolchain required)

### Commands

```bash
# Install dependencies
npm install

# Run the full-stack ELYON Laboratory (Express + SQLite + Vite on port 3000)
npm run dev

# Run all 14 core pure-logic & security unit tests
npm test

# Type-check with TypeScript
npm run lint

# Build frontend for production and start server
npm run build
NODE_ENV=production npm start
```

---

<div align="center">

**PROJECT ELYON** &nbsp;·&nbsp; Created for **Aman Verma** &nbsp;·&nbsp; Built for transparent, verifiable, locally grounded developmental intelligence.

</div>
