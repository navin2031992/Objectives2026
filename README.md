# Dev Assistant CLI

Internal OpenAI-compatible developer utility routed through **ncproxy1:8080**.

Reduces manual engineering effort by **≥30%** across three automated workflows:

| Command | Alias | Purpose | Who Uses It |
|---|---|---|---|
| `generate-tests` | `gt` | Unit + edge tests (Jest/Vitest, pytest) | Developers, QA Engineers |
| `generate-code` | `gc` | Code generation from plain-English requirements | Developers |
| `qa-boost` | `qab` | Gherkin BDD user stories from requirements | BAs, QA Leads, POs |

---

## Table of Contents

1. [Project File Guide](#1-project-file-guide)
2. [Setup & Installation](#2-setup--installation)
3. [Real-World Usage Scenarios](#3-real-world-usage-scenarios)
   - [Scenario A — Developer: New Service, Full TDD Cycle](#scenario-a--developer-new-service-full-tdd-cycle)
   - [Scenario B — QA Engineer: Sonar Coverage Gate Failing](#scenario-b--qa-engineer-sonar-coverage-gate-failing)
   - [Scenario C — Business Analyst: Sprint Story Creation](#scenario-c--business-analyst-sprint-story-creation)
   - [Scenario D — DevOps: CI/CD Pipeline Integration](#scenario-d--devops-cicd-pipeline-integration)
   - [Scenario E — Python Microservice: End-to-End](#scenario-e--python-microservice-end-to-end)
4. [Command Reference](#4-command-reference)
5. [Architecture Deep-Dive](#5-architecture-deep-dive)
6. [Proxy Configuration](#6-proxy-configuration)
7. [Effort Savings Reporting](#7-effort-savings-reporting)
8. [Troubleshooting](#8-troubleshooting)

---

## 1. Project File Guide

Every file has a specific role. Here is what each one does and when you would change it.

### Root Files

| File | What it does | When to change |
|---|---|---|
| `package.json` | Declares the `dev-assistant` CLI binary, npm scripts (`build`, `dev`, `start`), and all runtime dependencies | Add a new dependency or rename the CLI binary |
| `tsconfig.json` | TypeScript compiler config — targets ES2022, outputs to `./dist/`, strict mode on | Change output target or add path aliases |
| `.env.example` | Template showing every environment variable the tool reads | Add a new env var; copy to `.env` for local use |
| `.env` | Your local secrets — **never commit this file** | Set `OPENAI_API_KEY`, override proxy URL or model |

---

### `src/index.ts` — CLI Entry Point

The main file that boots the program. It wires together all three commands using [Commander](https://www.npmjs.com/package/commander).

**What it contains:**
- `generate-tests` command definition with all flags (`--sonar`, `--pattern`, `--output`, `--dry-run`)
- `generate-code` command definition with flags (`--language`, `--out-file`, `--context`, `--style`)
- `qa-boost` command definition with flags (`--domain`, `--persona`, `--batch`, `--req-file`)
- `info` utility command that prints current proxy/model/output config

**When to change:** Add a new top-level command, rename an alias, or add a new global flag.

---

### `src/config.ts` — Environment Configuration

Reads `.env` via `dotenv` and exposes a typed `config` object used by every other module. Fails fast with a clear message if a required variable is missing.

```
config.baseURL    → http://ncproxy1:8080/v1   (OpenAI-compatible endpoint)
config.apiKey     → from OPENAI_API_KEY
config.model      → gpt-4o  (or OPENAI_MODEL override)
config.proxyUrl   → http://ncproxy1:8080
config.outputDir  → ./dev-assistant-output
```

**When to change:** Add a new config value such as max retries, request timeout, or org ID.

---

### `src/client.ts` — AI API Client

The single place where the OpenAI SDK is initialised. Injects `HttpsProxyAgent` into Node's fetch layer so **every** API call automatically routes through `ncproxy1:8080` — no system-level proxy env required.

Also exposes a `chat(systemPrompt, userPrompt, options)` helper used by all three commands.

**Key behaviours:**
- Singleton pattern — one client instance per process lifecycle
- Sends `X-Source: dev-assistant-cli` header for proxy-side audit/logging
- Default `temperature: 0.3` (deterministic output), overrideable per command
- Default `max_tokens: 4096`

**When to change:** Switch to streaming responses, add retry/backoff logic, or change default model parameters globally.

---

### `src/commands/generate-tests.ts` — Test Generation Command

Orchestrates the full test-generation flow for one or many source files:

1. Resolves file list (direct paths or glob pattern)
2. Detects language from extension (`.ts/.tsx` → TypeScript, `.js/.mjs` → JavaScript, `.py` → Python)
3. Reads source code, builds prompts, calls AI
4. Derives the test file name automatically (`UserService.ts` → `UserService.test.ts`)
5. Writes the test file to the output directory
6. Calls `metrics.ts` to print an effort savings report

**When to change:** Add support for a new language (Java, C#), change the test file naming convention, or add a `--framework` flag to switch between Jest and Vitest.

---

### `src/commands/generate-code.ts` — Code Generation Command

Reads a plain-text requirement (inline string or loaded from context file) and generates production-ready code:

1. Optionally loads an existing code file as context (interfaces, types, base classes)
2. Optionally loads a style guide file to enforce team conventions
3. Builds language-specific prompts
4. Calls AI and writes output to a named file
5. Appends an effort savings annotation in comments and prints a savings report

**When to change:** Add a `--req-file` option to read requirements from file, add multi-file output support, or integrate with your ticketing system to pull requirements from Jira automatically.

---

### `src/commands/qa-boost.ts` — QA Boost / Gherkin Generator

Intellimatch-specific command that converts requirements into Gherkin `.feature` files:

1. Supports three input modes: inline string, single `--req-file`, or `--batch` (one requirement per line)
2. Loads optional existing stories file to avoid duplicating scenarios
3. Calls AI with the Gherkin system prompt
4. Counts generated scenarios to calculate effort saved vs the 4 min/scenario manual baseline
5. Writes one `.feature` file per requirement, tagged with `@smoke`, `@edge`, `@negative`

**When to change:** Add Jira story format output alongside Gherkin, push generated stories to Confluence automatically, or add a `--language` flag for non-English output.

---

### `src/prompts/test-prompts.ts` — Test Generation Prompts

Contains the AI instruction templates for test generation. Two exported functions:

- `buildTestSystemPrompt(language, sonarFocus)` — sets the AI role, selects the correct test framework (Jest/Vitest vs pytest), and defines test quality rules. In Sonar mode adds ≥80% branch coverage targets and Sonar rule-key comments (e.g. `// Sonar: S2259`).
- `buildTestUserPrompt(opts)` — feeds the actual source code to the AI and specifies the exact test categories required (happy path, edge cases, error paths, async rejection).

**When to change:** Tune test quality, add a new test category (performance tests, contract tests), or update the Sonar rule set.

---

### `src/prompts/code-prompts.ts` — Code Generation Prompts

Contains AI instruction templates for code generation:

- `buildCodeSystemPrompt(language)` — sets SOLID principles, clean code rules, explicit error handling expectations, and the effort-annotation comment format that appears at the bottom of every generated file.
- `buildCodeUserPrompt(opts)` — assembles requirement text + context code + style guide into a single prompt.

**When to change:** Enforce company-specific coding standards, update the effort annotation format, or add security guidance (OWASP, input validation rules).

---

### `src/prompts/story-prompts.ts` — Gherkin Story Prompts

Contains AI instruction templates for BDD story generation:

- `buildStorySystemPrompt()` — defines the exact Gherkin output format (Feature, Background, Scenario, Scenario Outline, Examples table), enforces minimum scenario counts, tag conventions (`@smoke/@edge/@negative`), and the rule that language must be business-readable (no technical jargon in Given/When/Then).
- `buildStoryUserPrompt(opts)` — injects requirement text, domain, persona, and existing story context for deduplication.

**When to change:** Add acceptance criteria sections, change tag taxonomy, add Jira story format as a second output block, or support multi-language Gherkin output.

---

### `src/utils/file-utils.ts` — File Utilities

Shared helpers used by all three commands. No business logic — pure I/O and path manipulation.

| Function | What it does |
|---|---|
| `detectLanguage(filePath)` | Maps `.ts/.tsx/.js/.mjs/.py` extension to a `SourceLanguage` type value |
| `deriveTestFileName(source, lang)` | Computes the paired test file name (`foo.ts` → `foo.test.ts`, `bar.py` → `bar_test.py`) |
| `readSourceFile(path)` | Reads a source file as UTF-8 string |
| `writeOutput(dir, name, content)` | Creates output directory if missing, then writes the file |
| `resolveSourceFiles(glob)` | Expands a glob pattern to a sorted list of file paths |
| `relPath(absPath)` | Returns a cwd-relative path for clean terminal output |

**When to change:** Add support for a new file extension, change the test file naming convention, or add file size / line count limits before sending to the AI.

---

### `src/utils/metrics.ts` — Effort Savings Calculator

Tracks and prints the manual vs AI effort comparison after each command run. This is the module that surfaces the ≥30% reduction target.

**How the calculation works:**
- Manual baseline: developer writes ~**8 lines of code per minute**
- AI baseline: generates ~**120 lines per minute**
- For QA Boost: manual baseline is **4 minutes per BDD scenario** written by a BA
- Reduction % = `(manualMinutes - aiMinutes) / manualMinutes × 100`
- Prints `✓ TARGET MET` when reduction ≥ 30%

**When to change:** Adjust the LoC-per-minute constants to match your team's measured velocity, or add story-point tracking for management dashboards.

---

## 2. Setup & Installation

### Prerequisites
- Node.js ≥ 18.0.0
- Network access to `ncproxy1:8080`
- API key for the OpenAI-compatible endpoint behind the proxy

### Step-by-step

```bash
# 1. Navigate to the project root
cd c:/NewInitiatives/Objectives

# 2. Install all dependencies
npm install

# 3. Create your local environment file
cp .env.example .env
```

Edit `.env` with your actual values:
```env
OPENAI_BASE_URL=http://ncproxy1:8080/v1
OPENAI_API_KEY=your-actual-api-key
OPENAI_MODEL=gpt-4o
HTTP_PROXY=http://ncproxy1:8080
HTTPS_PROXY=http://ncproxy1:8080
OUTPUT_DIR=./dev-assistant-output
```

```bash
# 4. Compile TypeScript to JavaScript
npm run build

# 5. Verify the setup — prints proxy/model/output config
node dist/index.js info

# 6. (Optional) Install globally so 'dev-assistant' works from any directory
npm link
dev-assistant info
```

---

## 3. Real-World Usage Scenarios

### Scenario A — Developer: New Service, Full TDD Cycle

**Situation:** You have written a new `PaymentService.ts` with `charge()`, `refund()`, and `reconcile()` methods. The PR cannot merge until unit tests exist and the Sonar gate (80% branch coverage) passes.

```bash
# Step 1: Generate tests targeting Sonar branch coverage
dev-assistant gt src/services/PaymentService.ts --sonar -o ./src/services/__tests__

# Output:
#   ✓ src/services/PaymentService.ts → src/services/__tests__/PaymentService.test.ts
#
# The generated file contains:
#   - describe('charge') with happy-path, null-card, negative-amount, network-error tests
#   - describe('refund') with full-refund, partial-refund, already-refunded, unknown-id tests
#   - describe('reconcile') with empty-set, mismatch, async-reject tests
#   - // Sonar: S2259 comments on null-dereference paths

# Step 2: Run the tests
npx jest src/services/__tests__/PaymentService.test.ts --coverage

# Step 3: Push — Sonar gate passes
```

**Time saved:** Writing 80+ lines of test code manually (~10 min) → 30 seconds with Dev Assistant.

---

### Scenario B — QA Engineer: Sonar Coverage Gate Failing

**Situation:** The CI pipeline is failing. `src/utils/` has 62% branch coverage and the Sonar quality gate requires 75%. You need to boost coverage across 12 utility files before the release build.

```bash
# Generate tests for the entire utils folder at once
dev-assistant gt --pattern "src/utils/**/*.ts" --sonar -o ./src/utils/__tests__

# Live output:
#   ✓ src/utils/dateFormatter.ts    → src/utils/__tests__/dateFormatter.test.ts
#   ✓ src/utils/currencyHelper.ts   → src/utils/__tests__/currencyHelper.test.ts
#   ✓ src/utils/stringParser.ts     → src/utils/__tests__/stringParser.test.ts
#   ... (12 files processed)
#
# Effort Savings Report:
#   Manual estimate : 96 minutes
#   AI-assisted     : 7 minutes
#   Effort reduction: 93% ✓ TARGET MET

# Run all newly generated tests
npx jest src/utils/__tests__ --coverage
```

Each generated file covers every `if/else` branch (Sonar S1065), every thrown exception (Sonar S2259), and every null/undefined parameter path (Sonar S2583).

---

### Scenario C — Business Analyst: Sprint Story Creation

**Situation:** Sprint planning is tomorrow. You have 15 raw requirements from the Product Manager sitting in a plain text file. Each needs proper Gherkin BDD scenarios before the dev team can estimate story points.

```bash
# requirements/sprint-24.txt (one requirement per line):
# User can search for candidates by skill tag and experience level
# Recruiter receives email notification when a top match applies
# Job seeker can save a job and return to it later
# Admin can bulk-deactivate expired job postings
# ... (15 requirements total)

# Generate all 15 feature files in one batch command
dev-assistant qab \
  --batch requirements/sprint-24.txt \
  --domain "Intellimatch" \
  --persona "recruiter" \
  -o ./features/sprint-24

# Live output:
#   ✓ req_001 → ./features/sprint-24/req_001.feature  (4 scenarios)
#   ✓ req_002 → ./features/sprint-24/req_002.feature  (3 scenarios)
#   ✓ req_003 → ./features/sprint-24/req_003.feature  (5 scenarios)
#   ... (15 files)
#
# QA Boost — Story Writing Effort Savings:
#   Requirements processed : 15
#   Manual estimate        : 210 minutes (3.5 hours)
#   AI-assisted actual     : 8 minutes
#   Effort reduction       : 96% ✓ TARGET MET
```

Each `.feature` file contains:
- `@smoke` happy-path scenario with concrete, testable values
- `@edge` boundary and edge-case scenarios
- `@negative` error and invalid-input scenarios
- `Scenario Outline` with `Examples` table for data-driven variations

**Sample output** (`req_001.feature`):
```gherkin
Feature: Candidate Search by Skill and Experience

  As a recruiter
  I want to search for candidates by skill tag and experience level
  So that I can quickly find the most relevant talent for a role

  @smoke
  Scenario: Recruiter searches by a single skill tag
    Given the recruiter is on the candidate search page
    When they enter "React" in the skill tag field and select "3-5 years" experience
    Then a list of candidates matching "React" with 3 to 5 years experience is displayed
    And the result count is shown above the list

  @edge
  Scenario: Search returns no results for a rare skill combination
    Given the recruiter searches for "COBOL" with "10+ years" experience
    When the search is executed
    Then an empty state message "No candidates found for your search criteria" is shown
    And a "Broaden your search" suggestion link is displayed

  @negative
  Scenario Outline: Invalid experience range is rejected
    Given the recruiter enters "<value>" in the experience field
    When they submit the search
    Then a validation error "<message>" is displayed
    Examples:
      | value | message                          |
      | -1    | Experience must be a positive number |
      | abc   | Please enter a valid number          |
```

---

### Scenario D — DevOps: CI/CD Pipeline Integration

**Situation:** You want test generation to run automatically on every PR that adds new source files, so tests are never missed before merge.

Add this job to your pipeline (GitHub Actions shown; adapt for Azure DevOps or Jenkins):

```yaml
# .github/workflows/dev-assistant.yml
name: Dev Assistant — Auto Test Generation

on:
  pull_request:
    paths:
      - 'src/**/*.ts'
      - 'src/**/*.py'

jobs:
  generate-tests:
    runs-on: ubuntu-latest
    env:
      OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
      OPENAI_BASE_URL: http://ncproxy1:8080/v1
      HTTPS_PROXY: http://ncproxy1:8080

    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0   # needed to compare with base branch

      - uses: actions/setup-node@v4
        with:
          node-version: '20'

      - name: Install & build Dev Assistant
        run: npm ci && npm run build

      - name: Generate tests for new/changed source files
        run: |
          CHANGED=$(git diff --name-only origin/main HEAD -- 'src/**/*.ts' 'src/**/*.py' | tr '\n' ' ')
          if [ -n "$CHANGED" ]; then
            node dist/index.js gt $CHANGED --sonar -o ./generated-tests
          else
            echo "No source files changed — skipping test generation"
          fi

      - name: Upload generated tests as PR artifact
        uses: actions/upload-artifact@v4
        with:
          name: generated-tests-pr-${{ github.event.number }}
          path: ./generated-tests/
          if-no-files-found: ignore
```

---

### Scenario E — Python Microservice: End-to-End

**Situation:** You are building a new data-pipeline microservice in Python. You need the service skeleton, its tests, and the Gherkin story — all before the sprint starts.

```bash
# Step 1: Generate the service code from a requirement description
dev-assistant gc \
  "Create a DataPipelineService class that reads records from a CSV file,
   validates each row against a Pydantic schema, and writes valid rows
   to PostgreSQL using psycopg2. Include retry logic with exponential
   backoff for transient DB failures. Log invalid rows to a separate file." \
  --language python \
  --out-file data_pipeline_service.py \
  -o ./services

# → ./services/data_pipeline_service.py  (80–120 lines, production-ready)

# Step 2: Generate pytest tests for the generated service
dev-assistant gt ./services/data_pipeline_service.py --sonar -o ./tests

# → ./tests/data_pipeline_service_test.py
# Contains:
#   - Mock for psycopg2 connection and cursor
#   - Mock for file I/O (valid CSV, malformed CSV, empty CSV)
#   - Test for schema validation failure logging
#   - Test for retry exhaustion raising a final exception
#   - Parametrised tests for row validation edge cases

# Step 3: Generate the Gherkin user story for the feature
dev-assistant qab \
  "Data pipeline service reads CSV, validates rows against schema,
   writes valid rows to PostgreSQL, retries on transient DB failures,
   and logs invalid rows separately" \
  --domain "Data Platform" \
  --persona "data engineer" \
  -o ./features

# → ./features/requirement.feature  (ready for sprint review)
```

All three outputs — working code, full test suite, and BDD story — are ready in under 2 minutes.

---

## 4. Command Reference

### `generate-tests` (alias: `gt`)

```
dev-assistant generate-tests [files...] [options]

Arguments:
  files                    One or more source file paths

Options:
  -p, --pattern <glob>     Glob pattern (e.g. "src/**/*.ts") — wrap in quotes
  -o, --output <dir>       Output directory (default: ./dev-assistant-output)
  --sonar                  Sonar-focused prompts: branch coverage + exception paths
  --dry-run                Preview files that would be processed, no API call
  -h, --help               Show help
```

### `generate-code` (alias: `gc`)

```
dev-assistant generate-code <requirement> [options]

Arguments:
  requirement              Plain-text description of what to build (quote it)

Options:
  -l, --language <lang>    typescript | javascript | python | java | csharp
                           (default: typescript)
  -o, --output <dir>       Output directory (default: ./dev-assistant-output)
  --out-file <name>        Output file name (default: generated.<ext>)
  --context <file>         Existing code file to provide as context (interfaces, types)
  --style <file>           Coding style guide file to enforce conventions
  --dry-run                Preview without calling the API
  -h, --help               Show help
```

### `qa-boost` (alias: `qab`)

```
dev-assistant qa-boost [requirement] [options]

Arguments:
  requirement              Inline requirement text (omit if using --req-file or --batch)

Options:
  -o, --output <dir>       Output directory for .feature files (default: ./dev-assistant-output)
  --req-file <file>        Path to a text file containing one requirement
  --batch <file>           File with one requirement per line — generates one .feature per line
  --domain <domain>        Business domain / module name (e.g. "Intellimatch Search")
  --persona <persona>      Primary user persona (e.g. "recruiter", "job seeker")
  --existing-stories <f>   Existing .feature file — AI avoids duplicating these scenarios
  --dry-run                Preview without calling the API
  -h, --help               Show help
```

### `info`

```
dev-assistant info
# Prints: Base URL, Proxy, Model, Output Dir, API Key (masked)
```

---

## 5. Architecture Deep-Dive

```
c:/NewInitiatives/Objectives/
│
├── .env.example                ← Copy to .env before first use
├── .env                        ← Your secrets (never commit)
├── package.json                ← CLI binary + dependencies
├── tsconfig.json               ← TypeScript compiler settings
│
└── src/
    │
    ├── index.ts                ← ENTRY POINT: Commander CLI wires all commands
    ├── config.ts               ← Reads .env, exports typed config object
    ├── client.ts               ← OpenAI SDK singleton + HttpsProxyAgent (ncproxy1:8080)
    │
    ├── commands/               ← ONE FILE PER COMMAND — orchestration only
    │   ├── generate-tests.ts   (files → language detect → prompt → AI → test file)
    │   ├── generate-code.ts    (requirement → prompt → AI → code file)
    │   └── qa-boost.ts         (requirement(s) → prompt → AI → .feature files)
    │
    ├── prompts/                ← AI INSTRUCTIONS — edit to change AI behaviour
    │   ├── test-prompts.ts     (system + user prompt builders for test generation)
    │   ├── code-prompts.ts     (system + user prompt builders for code generation)
    │   └── story-prompts.ts    (system + user prompt builders for Gherkin stories)
    │
    └── utils/                  ← SHARED HELPERS — no business logic
        ├── file-utils.ts       (language detection, file I/O, glob resolution)
        └── metrics.ts          (effort savings calculation + report printer)
```

### Request flow — `generate-tests` example

```
User: dev-assistant gt src/UserService.ts --sonar
          │
          ▼
      src/index.ts                  (parse args, call runGenerateTests)
          │
          ▼
  commands/generate-tests.ts
    ├── utils/file-utils.ts         detectLanguage("UserService.ts") → "typescript"
    ├── utils/file-utils.ts         readSourceFile("src/UserService.ts") → sourceCode
    ├── prompts/test-prompts.ts     buildTestSystemPrompt("typescript", sonar=true)
    ├── prompts/test-prompts.ts     buildTestUserPrompt({ language, sourceCode, ... })
    │
    ▼
  src/client.ts                     chat(systemPrompt, userPrompt)
    │
    └── OpenAI SDK
          └── HttpsProxyAgent ──► ncproxy1:8080 ──► AI endpoint (gpt-4o)
                                                          │
                                                    testCode (string)
    │
    ▼
  utils/file-utils.ts               writeOutput(outputDir, "UserService.test.ts", testCode)
  utils/metrics.ts                  printEffortSummary([{ task, manualMinutes, aiMinutes }])
```

---

## 6. Proxy Configuration

All HTTP requests route through `ncproxy1:8080` automatically. The `HttpsProxyAgent` is injected directly into the OpenAI SDK's internal `fetch` call — no browser proxy settings, no OS-level configuration required.

**How it is wired in `src/client.ts`:**
```typescript
const agent = new HttpsProxyAgent('http://ncproxy1:8080');
// Every API call passes through the agent:
fetch(url, { agent, dispatcher: agent, ...init })
```

**Override the proxy** in `.env`:
```env
HTTPS_PROXY=http://different-proxy:3128
```

**Disable the proxy** (direct connection, e.g. when the AI endpoint is internal):
```env
HTTPS_PROXY=
HTTP_PROXY=
```

**Test proxy connectivity:**
```bash
curl -x http://ncproxy1:8080 -I http://example.com
# Should return HTTP/1.1 200 OK
```

---

## 7. Effort Savings Reporting

Every command prints a savings report at the end. Powered by `src/utils/metrics.ts`.

**Calculation baselines:**

| Metric | Value | Basis |
|---|---|---|
| Manual coding speed | 8 lines / minute | Industry average for developers |
| AI generation speed | 120 lines / minute | Measured average for GPT-4o |
| Manual BDD scenario | 4 minutes / scenario | BA team baseline |
| AI BDD scenario | ~0.1 minutes / scenario | Near-instant |

**Sample report output:**
```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 Dev Assistant — Effort Savings Report
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Task                                     Manual       AI
──────────────────────────────────────────────────────────
src/services/PaymentService.ts             24m       2m
src/utils/dateFormatter.ts                 10m       1m
──────────────────────────────────────────────────────────
TOTAL                                      34m       3m

  Time saved : 31 minutes
  Effort reduction : 91% ✓ TARGET MET
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

To adjust the speed constants for your team's actual velocity, edit lines 13–14 in `src/utils/metrics.ts`:
```typescript
const LINES_PER_MINUTE_MANUAL = 8;   // change to your team's measured rate
const LINES_PER_MINUTE_AI = 120;
```

---

## 8. Troubleshooting

### "Missing required env var: OPENAI_API_KEY"
```bash
cp .env.example .env
# Open .env and set OPENAI_API_KEY to your real key
```

### Proxy connection timeout / ECONNREFUSED
1. Confirm you are on the corporate network or connected to VPN
2. Test proxy directly: `curl -x http://ncproxy1:8080 -I http://example.com`
3. Check that `HTTPS_PROXY` in `.env` matches the live proxy address and port

### "No source files found"
```bash
# Wrap glob patterns in quotes to prevent shell expansion
dev-assistant gt --pattern "src/**/*.ts"
#                            ^ quotes required on bash/zsh/PowerShell
```

### Generated tests have wrong import paths
Provide a context file so the AI understands your module structure:
```bash
dev-assistant gc "..." --context src/types/index.ts
```

### Sonar coverage gate still failing after test generation
- Run `npx jest --coverage` and open the HTML report (`coverage/lcov-report/index.html`)
- Look for uncovered red branches and re-run with `--sonar` if you ran without it
- Ensure your `jest.config` `testMatch` includes the output directory:
  ```js
  testMatch: ['**/__tests__/**/*.test.ts', '**/dev-assistant-output/**/*.test.ts']
  ```

### TypeScript build errors
```bash
npm run build 2>&1 | head -40
# Fix the reported errors then re-run npm run build
```

### AI returns empty or truncated output
- The default `max_tokens` is 4096. For very large source files, the response may be cut.
- This can be extended in `src/client.ts` by raising the `max_tokens` default, or passing `{ maxTokens: 8192 }` in the command that calls `chat()`.

---

## Supported Languages

| Language | Extension(s) | Test Framework | Code Generation |
|---|---|---|---|
| TypeScript | `.ts`, `.tsx` | Jest / Vitest | Yes |
| JavaScript | `.js`, `.mjs` | Jest / Vitest | Yes |
| Python | `.py` | pytest | Yes |
| Java | `.java` | *(code gen only)* | Yes |
| C# | `.cs` | *(code gen only)* | Yes |

> **To add a new language for test generation:** update `EXTENSION_MAP` and `TEST_SUFFIX_MAP` in [src/utils/file-utils.ts](src/utils/file-utils.ts) and add a framework clause to `buildTestSystemPrompt` in [src/prompts/test-prompts.ts](src/prompts/test-prompts.ts).
