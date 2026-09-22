# WebSentinel — Instructions for Claude Code

This file is read automatically by Claude Code sessions working in this repository,
including review sessions. It exists so that a reviewer — human or Claude — doesn't
have to reconstruct project constraints from scratch each time.

## What this project is

An explainable browser-security extension (Chrome, Manifest V3) that analyzes
individual webpage interactions and explains what they're likely to do, rather than
issuing bare safe/malicious verdicts. Full context: `README.md`, `docs/architecture.md`,
`docs/decisions/`.

## Hard boundaries — do not propose around these

These come from `docs/decisions/0001-mvp-scope-decisions.md` ("Preserved hard
boundaries") and apply to every change, not just new features:

1. **Never collect or store user passwords, tokens, or session secrets.** Never read
   `input[type=password].value` from a page, under any feature framing.
2. **Local-first processing.** No browsing activity, URLs, or page content is
   transmitted to any third party or remote service. (The one narrow exception —
   HIBP's k-anonymity Pwned Passwords range API, sending only a 5-character hash
   prefix — is documented in decision 0001 §4 and is not yet implemented.)
3. **Minimum necessary data, minimum necessary permissions.** Every permission in
   `manifest.json` must trace to an implemented feature — record the trace in
   `docs/architecture.md`'s permission ledger in the same commit.
4. **No claims beyond what browser-observable evidence supports.** Findings say
   "external destination", "opens a new tab", "appears download-related" — never
   unqualified "safe" or "malicious". If a change adds user-facing copy, check it
   against this before proposing it.

If a task seems to require crossing one of these, stop and flag it rather than
finding a workaround — these were deliberately decided, not overlooked.

## Constraint envelope

Chrome only, MV3 only, local/unpacked install only (no Web Store submission this
phase). Full reasoning: `docs/decisions/0002-constraint-envelope.md`. Don't add
cross-browser polyfills, MV2 fallbacks, or store-listing assets — they solve
problems this phase doesn't have yet.

## Directory architecture

`extension/` is the Chrome-loadable root (`manifest.json` lives there). Subdirectories
are responsibility-oriented (`scanner/`, `detection/`, `risk/`, `models/`, `popup/`,
`content/`, `background/`, `storage/`) and are created when a phase first puts a real
file in them — not speculatively. Full reasoning: `docs/architecture.md`.

Pipeline: `scanner (observe)` → `detection (apply heuristics → Findings)` →
`risk (combine Findings)` → `popup (present)`. Data shapes for each stage are
pinned in `docs/models.md` — read it before writing a scanner or detection rule
so shapes stay consistent across phases. Keep the pipeline separation:

- **Scanners collect observations. They do not render UI, score risk, or make
  security judgments.** A scanner returning `{ opacity: 0.02 }` is correct; a scanner
  returning `{ suspicious: true }` has taken on detection's job.
- **Detection rules produce `Finding`s with reasons.** A risk score or severity with
  no accompanying reasons is a bug, not a simplification — explainability is the
  project's core differentiator (see `README.md`).
- **The popup presents. It does not scan, score, or detect.** If popup.js grows a
  DOM-scanning function, that's a sign it drifted from its job.

## Build phases

This codebase is generated and reviewed in phases, each mapped to specific lesson
numbers in the project's course curriculum (tracked in the Claude Project, not in
this repo). Current phase list:

0. Constraint envelope decisions — done (`docs/decisions/0002-constraint-envelope.md`)
1. Repo + tooling setup — done
2. Manifest + skeleton components — done (`extension/manifest.json`, popup/content/
   service-worker stubs; JSON validated and JS syntax-checked, but **not yet smoke-
   tested by loading unpacked in an actual Chrome** — do that first when reviewing
   this phase, per the review workflow below)
3. Data model contracts — done, as **documentation** (`docs/models.md`), not code.
   Lessons 7.2.1/7.2.2 are Foundation Lessons that explicitly say not to add
   production model files until an implementation lesson needs them — so the
   `Finding`/`Observation`/`Risk Assessment` shapes are pinned in `docs/models.md`
   and become real files where Phases 4 and 6 first produce them.
4. Scanners — done. Course-corrected from the original plan: Lesson 10.3.1
   (scanner architecture) assumes a working popup→service-worker→content-script
   message path already exists, which is Lesson 10.2.x, not something deferred to
   the last phase. Actual curriculum order followed here: 10.2.1 (popup interface)
   → 10.2.2 (message passing) → 10.3.1 (scanner architecture) → 10.3.2 (link
   scanner) → 10.3.3 (button scanner) → 10.3.4 (form/iframe scanner). Four
   scanner modules exist (`link-scanner.js`, `button-scanner.js`,
   `form-scanner.js`, `iframe-scanner.js`), coordinated by `scanner.js`'s
   `scanPage()`. Each is pure observation — see the scanner/detection
   separation rule above. Notably: `form-scanner.js` never reads form control
   values (no `input.value` for any field), and `iframe-scanner.js` observes
   only the iframe element, not the embedded document, and reports `hasSrcdoc`
   rather than the full `srcdoc` content — both are direct applications of
   hard boundary #1/#3 above, not just this lesson's advice. Not yet smoke-
   tested in real Chrome — flag for the human reviewer, same as Phase 2.
5. URL/destination analysis — done (10.4.1–10.4.3). `extension/scanner/`
   gained `url-utils.js` (parseUrl/toUrl: string → structured URL data,
   privacy-minimized — no raw search/hash/credentials), `destination-
   classifier.js` (same-origin/cross-origin/special-scheme/invalid,
   compared by origin, never hostname alone), and `url-heuristics.js`
   (six independent structural signal detectors — IP-address hostname,
   explicit port, long hostname, deep hostname, punycode, special scheme
   — plus `analyzeUrl()` to collect them). All three are pure functions
   with no DOM access, reusable across scanners. Wired into
   `link-scanner.js` (`url`/`destination`/`signals` fields) and
   `form-scanner.js` (`action`/`destination` fields, per Lesson 10.4.2's
   own worked example — 10.4.3's heuristics were not extended to forms,
   since the lesson's practice exercises only integrate them into the
   link scanner). Every function verified against the lessons' own
   worked test cases before committing. Not yet smoke-tested in real
   Chrome — same flag as Phases 2 and 4.
6. Detection + risk engine — in progress. 10.5.1 (Detection Engineering
   Fundamentals) is a Foundation Lesson and landed as a docs/models.md update
   only (the "Explanation" concept), not code. 10.5.2 (Risk Scoring) is done:
   `extension/risk/risk-engine.js` exports `calculateRisk(findings)`, which
   sums per-finding severity weights (`low: 10, medium: 25, high: 40`,
   configurable in one place) and caps the total at 100, returning
   `{score, contributions}` — never just a bare number, so the evidence
   behind a saturated score isn't lost (see docs/models.md's Risk Assessment
   section, course-corrected from Phase 3's placeholder guess). Has its own
   test suite (`tests/risk-engine.test.js`, run via
   `node --test "tests/**/*.test.js"` — Node's built-in test runner; the
   glob is required, `node --test tests` fails in this environment, see
   docs/architecture.md), all 10 cases passing, matching the lesson's own
   worked examples.

   10.5.3 (Creating Findings) is also done: `extension/detection/` gained
   `create-finding.js` (the shared `createFinding(type, severity, score,
   reasons)` factory, so every rule produces the same shape rather than
   inventing its own ad hoc fields) and `url-structure-rule.js` — the
   project's first real detection rule, `detectSuspiciousUrlStructure(link)`.
   It's deliberately scoped to what Phase 5's scanner already collects: it
   turns a link's non-empty `signals` array (from url-heuristics.js) into a
   Finding of type `suspicious-url-structure`, with severity `high` for a
   `javascript:` destination (Lesson 10.4.3 Sec. 19-20 treats that
   distinctly — it executes code on navigation), `medium` for 2+ combined
   signals, `low` for one. `score` is stamped from `risk-engine.js`'s
   exported `getSeverityWeight()` rather than a second copy of the 10/25/40
   table, so the two stay in sync by construction. Deliberately NOT
   implemented this pass: the other four MVP finding types docs/models.md
   lists (external destination, new-tab navigation, download-indicator
   link, mismatched visible-text-vs-destination) — each needs an
   observation the scanner doesn't collect yet (link `target`, file-
   extension heuristics, text-vs-destination comparison), and "external
   destination" specifically is not a standalone cross-origin-only rule
   because Lesson 10.4.2 Sec. 35 explicitly warns that's too noisy alone.
   Both new modules have their own tests (`tests/create-finding.test.js`,
   `tests/url-structure-rule.test.js`, fixtures using the exact shape
   `scanLinks()` really produces), all passing (20/20 across the full
   suite).

   Note for whoever reviews this: 10.5.3's own "What's Next" section
   points to a **Lesson 10.5.4 — Integrating the Risk Engine**, but no
   such document exists in the project's knowledge base (confirmed via
   `project_info`'s full doc list — it jumps from 10.5.3 straight to
   10.6.1). This is flagged to the human, not silently worked around.
   Phase 7 below already covers what 10.5.4's teaser describes (wiring
   detection + risk into the real message-passing pipeline and the
   popup), so this gap doesn't block the build — but if the missing
   lesson doc turns up later, it should be read and reconciled against
   however Phase 7 actually gets built, in case it specifies something
   more precise than this project's own synthesis.

   Nothing in the extension calls `detectSuspiciousUrlStructure()` or
   `calculateRisk()` from the real messaging pipeline yet — content.js
   still only returns raw observations. That wiring, plus replacing the
   popup's placeholder status text with real Finding-based explanations,
   is Phase 7.
7. Final integration: real findings replace the popup's placeholder status text,
   plus `chrome.storage` (9.5.2) for whatever needs to persist across popup opens.
   Messaging itself is already built by Phase 4 above.

Explicitly out of scope for this pass (see decision 0002): overlay/clickjacking
detection, inspect mode, destination blocking ruleset, credential hygiene advisor.

## Review workflow

Each phase lands as its own branch and commit(s), reviewed before merging to `main`
— not all at once at the end. When reviewing a phase:

1. Check it against the four hard boundaries above before anything else.
2. Check the manifest permission ledger is updated if `manifest.json` changed.
3. Check scanner/detection/risk separation wasn't blurred (see above).
4. Check any new user-facing copy against the calibrated-language rule.
5. Load unpacked in Chrome and smoke-test before approving — a phase that doesn't
   load is not done, regardless of how the code reads.
6. Only then: normal code review (naming, duplication, test coverage, etc).

## Style

Plain JavaScript, no build step, no framework (per the curriculum's own scope —
Node/React/Vue are explicitly out of scope for this milestone). A Node-based test
runner may be introduced in Phase 6 for `detection/`/`risk/` unit tests specifically,
since those modules are pure functions with no DOM dependency; that's a testing-only
dependency, not a build step for the extension itself.
