# WebSentinel — Data Model Contracts

This is the conceptual contract for WebSentinel's data shapes, per Lessons 7.2.1
(Findings) and 7.2.2 (Other WebSentinel Models). It is documentation, not code —
those two lessons are explicitly Foundation Lessons that say not to add production
model files until an implementation lesson needs them. Concrete files land where
noted under "Implemented in."

The point of writing this down now, before any of it is code: every later phase
(scanner, detection, risk engine, popup) needs to agree on these shapes to talk to
each other. Deciding them once, here, means Phase 4's scanner and Phase 6's
detection rules aren't improvising incompatible shapes independently.

## The pipeline these models sit in

```text
Observation → Signal → Detection Rule → Finding → Risk Assessment → Explanation
                                                        ↓
                                              (Interaction / Navigation
                                               provide context alongside
                                               Observation where relevant)
```

- **Observation** — objectively observable, not yet interpreted.
- **Signal** (optional) — an observation interpreted as potentially security-relevant.
  Only introduced where a detection rule's interpretation logic is reused across
  more than one rule; not created speculatively (per 7.2.2 — don't over-model).
- **Interaction** — a user interaction event, when a rule needs that context.
- **Navigation** — a navigation event (from/to), when a rule needs that context.
- **Finding** — the structured, explainable result of a detection rule.
- **Risk Assessment** — the Risk Engine's combination of findings.
- **Explanation** — the human-readable presentation of a Finding, owned by
  popup/ (Phase 7), not a data model of its own. Per Lesson 10.5.1: a Finding
  is machine-readable evidence (`type`/`severity`/`reasons`); an Explanation
  is what the popup renders from it for a person to read. Keeping this
  distinction named matters for the same reason the scanner/detection
  separation matters — the popup turning `reasons` into prose is not the
  same job as detection deciding what `reasons` are, and conflating them
  would blur CLAUDE.md's "the popup presents; it does not scan, score, or
  detect" rule.

Every shape below is a **plain JavaScript object literal** — no classes, no
build step, consistent with the project's "no framework for the MVP" scope
(`docs/architecture.md`).

---

## Observation

**Purpose:** what was observed, with zero interpretation.
**Owner:** scanner/ (Phase 4).
**Consumed by:** detection/ (Phase 6).
**Implemented in:** Phase 4, as the scanner's actual return shape — the exact
fields depend on what each scanner (link/button/form) collects, so this is
finalized there rather than guessed here.

```javascript
{
  property: "opacity",   // what was measured
  value: 0.02            // its value -- no judgment attached
}
```

Rule: an Observation never contains a verdict field (`suspicious`, `malicious`,
`risky`). If a scanner needs to express that, it has drifted into detection's job
— see CLAUDE.md's scanner/detection separation rule.

---

## Finding

**Purpose:** the structured, explainable result of one detection rule.
**Owner:** detection/ (Phase 6).
**Consumed by:** risk/ (Phase 6) and popup/ (Phase 7).
**Implemented in:** Phase 6, per Lesson 10.5.3 (Creating Findings) — this is
the shape the whole MVP pipeline is built around, so it's pinned here first.

```javascript
{
  type: "possible-click-interception",   // detection category, not a verdict
  severity: "medium",                    // "low" | "medium" | "high"
  score: 65,                             // numeric contribution to risk (see below)
  reasons: [                             // evidence, in plain language
    "Element covers most of the viewport",
    "Element has very low opacity",
    "Element can receive pointer events"
  ]
}
```

Hard rules (from CLAUDE.md's calibrated-language boundary and the privacy
boundary in `docs/decisions/0001-mvp-scope-decisions.md`):

- `reasons` describes **observable evidence**, never a conclusion like "This page
  is dangerous" — that's not a reason, it's the thing `reasons` is supposed to
  justify.
- `type` is a detection category (`possible-click-interception`,
  `suspicious-form-destination`, `unexpected-navigation`) — never `"malicious"`.
- Never include the value of a sensitive field. If a rule needs to flag a
  password field, the finding says `"Form contains a password field"` — a
  structural fact — never the field's value.
- No UI concerns leak into a Finding (`popupColor`, `showPopup`, DOM references).
  The popup decides how to present `type`/`severity`/`reasons`; the Finding
  doesn't know popup.js exists.
- A rule returning `null` means "the evidence available didn't satisfy this
  heuristic" — not "this element is confirmed safe." Absence of a finding is not
  proof of absence of risk.

**MVP finding types** (scope: link/button/form scanning + URL/destination
analysis, per `docs/decisions/0002-constraint-envelope.md`'s Core MVP scope) —
finalized when Phase 6 writes the actual rules, but the working set is expected
to be drawn from things Phases 4–5 can actually observe: external destination,
new-tab navigation, download-indicator link, mismatched visible-text-vs-destination,
suspicious URL pattern. Overlay/clickjacking types (`possible-click-interception`)
are out of scope for this pass — deferred per decision 0002.

---

## Risk Assessment

**Purpose:** the Risk Engine's combination of findings into an overall result.
**Owner:** risk/ (Phase 6).
**Consumed by:** popup/ (Phase 7).
**Implemented in:** Phase 6, alongside Finding — they're designed together since
the Risk Engine's input shape (an array of Findings) and output shape need to be
pinned in the same pass.

```javascript
{
  score: 72,        // combined from constituent findings, per the risk model
  severity: "high",
  findingCount: 3
}
```

Rule: a Finding's `score` is its own contribution, not the same number as the
page's overall Risk Assessment `score` — don't assume `finding.score === overall
score` (7.2.2's explicit warning). The combination rule itself (sum? weighted?
capped?) is a Phase 6 design decision, not assumed here.

---

## Interaction (context model, used only where needed)

**Purpose:** what the user did, when a detection rule needs that context (e.g.
comparing expected vs. actual navigation after a click).
**Owner:** content/ (wherever the interaction is observed).
**Implemented in:** not needed for the MVP's link/button/form scanning, which
is static-page analysis, not interaction-tracking. Introduced only if a later
phase (e.g. a post-MVP "what just happened" timeline) actually needs it — per
7.2.2's warning against over-modeling. Listed here for completeness since the
lessons introduce it, and so a future phase doesn't invent an incompatible shape.

```javascript
{
  type: "click",
  timestamp: 1732000000000
}
```

## Navigation (context model, used only where needed)

**Purpose:** a navigation event's source and destination.
**Owner:** content/ or background/, wherever navigation is observed.
**Implemented in:** not needed for MVP static scanning; same status as
Interaction above.

```javascript
{
  from: "https://example.test/page",
  to: "https://example.test/next"
}
```

---

## Why this file exists instead of empty `.js` stubs

Lessons 7.2.1 and 7.2.2 are explicit: these are Foundation Lessons, and the
main codebase should not be modified until a Project Implementation Lesson
(10.5.3 for Finding, the scanner lessons for Observation) actually needs the
shape. Writing the contract down here means Phase 4 and Phase 6 build to an
agreed shape without either (a) guessing independently or (b) an empty
`extension/models/` directory sitting unused for two phases, which is exactly
the premature-structure mistake Lesson 7.3.1 warns against.
