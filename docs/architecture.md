# WebSentinel — Architecture Notes

This file is the running record of structural decisions — where things live and why.
It complements `docs/decisions/` (which records *scope and product* decisions) with
*code organization* decisions.

## Directory layout decision

The curriculum introduces two directory-architecture lessons that describe slightly
different structures:

- **Lesson 1.2.2 (Initial Project Structure)** establishes, at repo setup time:
  `extension/`, `src/`, `tests/`, `docs/` at the project root, with `extension/`
  described as "browser-extension-specific material" and `src/` as "main
  implementation/source code" — while explicitly noting the exact relationship
  between the two "will become clearer later."
- **Lesson 7.3.1 (Directory Architecture)** and **Lesson 10.1.1 (Creating the
  Manifest, "Common Mistake: Wrong Extension Root")** clarify it: `manifest.json`
  and everything it references (`popup/`, `content/`, `background/`) must live
  together at the directory Chrome loads via *Load unpacked* — and by the time
  detection logic exists, that same tree gains responsibility-oriented directories:
  `scanner/`, `analyzer/`, `detection/`, `risk/`, `models/`, `storage/`.

**Decision:** this build resolves the ambiguity 1.2.2 leaves open by not creating a
separate `src/`. WebSentinel has no non-extension source code — every module that
isn't documentation or a test is either the manifest, an extension entry point
(popup/content/background), or logic that entry point imports. Splitting that into
"extension files" and "source files" would be organizing by a distinction the project
doesn't have, which Lesson 7.3.1 §32–36 names directly as a mistake ("Directory Names
Should Have Meaning," "Mistake: Duplicate Responsibilities").

So:

```text
WebSentinel/                  (repo root)
├── extension/                 ← Chrome "Load unpacked" points here
│   ├── manifest.json
│   ├── popup/
│   ├── content/
│   ├── background/
│   ├── scanner/
│   ├── analyzer/               (only if/when interpretation logic needs its own layer)
│   ├── detection/
│   ├── risk/
│   ├── models/
│   └── storage/
├── tests/
└── docs/
    └── decisions/
```

Per Lesson 7.3.1 §27 ("Avoid Creating Directories Too Early") and Lesson 1.2.2's own
rule ("create a directory when there is a meaningful responsibility for it"), each
subdirectory under `extension/` is created in the phase that first puts a real file
in it — not upfront. `tests/` is created when Phase 6 (detection + risk engine) adds
its first test file, since that's the first module worth unit-testing in isolation
from the DOM.

## Pipeline

```text
Webpage DOM
     │
     ▼
scanner/        — collects observations only (no verdicts)
     │
     ▼
(analyzer/)     — interprets observations into signals, if that layer earns its keep
     │
     ▼
detection/      — applies heuristics to signals/observations → Findings
     │
     ▼
risk/           — combines Findings into an overall assessment
     │
     ▼
popup/          — presents results to the user
```

`analyzer/` is listed as optional: Lesson 7.3.1 introduces it conceptually, but the
MVP's detection rules (Lessons 10.5.1–10.5.3) operate directly on scanner output plus
URL/destination analysis (Lessons 10.4.1–10.4.3). A separate analyzer layer is added
only if a detection rule accumulates enough interpretation logic to justify pulling it
out — not created speculatively.

## Tooling

No Node.js/npm build step for the extension itself (Lesson 1.2.1, "Mistake 7").
Plain JavaScript, loaded as-is by Chrome. A minimal Node-based test runner may be
introduced in Phase 6 specifically to unit-test `detection/` and `risk/` — those
modules take plain data in and return plain data out, so they don't need a browser
or DOM to test. That choice is deferred to Phase 6 and will be recorded here when
made.

## Manifest permission ledger

Every permission in `manifest.json` must trace to an implemented feature. This file
tracks that trace so a reviewer doesn't have to reverse-engineer it from the manifest
alone.

| Permission | Added in phase | Feature that requires it |
|---|---|---|
| *(none yet)* | — | — |

Update this table in the same commit that adds a permission to the manifest.
