# WebSentinel — Constraint Envelope Decision

**Date:** 2026-09-22
**Status:** Accepted; §1 amended 2026-09-29 (verification browser); scope
amended 2026-10-10 by decision 0003 (overlay detection)
**Resolves:** the "Open items" entry in `WebSentinel_MVP_Scope_Decisions.md` —
"Constraint envelope not yet pinned."

This record pins the four variables that Section "Open items" of the prior decision
log flagged as materially affecting earlier decisions (target browsers, MV3-only vs.
MV2 fallback, distribution channel, solo vs. team). Where anything below conflicts
with an assumption baked into an earlier lesson or decision, this record is the
later, authoritative one.

---

## 1. Target browser

**Decision: Chrome only.**

No Firefox/Safari/Edge-specific compatibility layer (`browser.*` polyfill,
`browser_specific_settings`, etc.) is in scope for the MVP. If cross-browser support
is added later, it is a distinct phase with its own review — not something the MVP
code should try to anticipate now.

Reasoning:

- The course curriculum (Lessons 9.x–10.x) is written against Chrome's
  `chrome.*` APIs and Manifest V3 as implemented by Chromium. Writing
  cross-browser abstractions now would add a layer the learner-facing lessons
  don't teach yet, for a requirement that doesn't exist yet.
- Every downstream MV3 decision in the prior scope-decisions log (DNR limits,
  `declarativeNetRequest` behavior, `chrome.storage` warnings) was already
  researched against Chrome's documentation specifically. Generalizing those
  citations to "browsers" without re-verifying against Firefox's WebExtensions
  implementation would reintroduce the "invented data" problem this project
  explicitly avoids.

### Amendment (2026-09-29): Brave is the verification browser

The code target above is unchanged: `chrome.*` APIs, Manifest V3 as
implemented by Chromium, no cross-browser layer. What changes is where smoke
tests run. The maintainer does not have Google Chrome installed, and every
smoke test to date was run in Brave, loaded unpacked via `brave://extensions`.
Brave is built on Chromium and uses its extension platform, so for this phase
**Brave is the verification browser**.

What that does and does not establish:

- A pass in Brave shows the extension working in a Chromium browser. It does
  not show the same in Chrome. Brave changes some Chromium defaults for
  privacy, and whether any of those changes touch the APIs this extension
  uses (`content_scripts`, `chrome.runtime` messaging, `chrome.tabs.query`, the
  MV3 service worker) has not been checked against Brave's documentation. No
  difference has been observed; none has been ruled out.
- Smoke tests are recorded as Brave runs. Docs must not describe them as
  Chrome runs.
- This does not make Brave a supported target. No Brave-specific code, and no
  workarounds for Brave-only behavior: if a smoke test fails in a way that
  looks Brave-specific, flag it rather than coding around it.
- A pass in Chrome itself becomes a hard gate before any distribution beyond
  local/unpacked install, alongside the items under "Deferred, not resolved"
  below.

**Note (2026-12-07):** Google Chrome has been on the maintainer's machine
since 2026-10-06. Decision 0046 checked WebSentinel 1.0.5 in Chrome 158 on
macOS, once, by hand, and found one fault (F39). Brave stays the
verification browser. A pass in Chrome of the version to be distributed is
still the gate before any distribution.

## 2. Manifest version

**Decision: Manifest V3 only. No MV2 fallback.**

Reasoning:

- Chrome disabled MV2 extensions for most users starting mid-2024, with narrow
  enterprise-policy exceptions; building an MV2 fallback path targets a platform
  Chrome is actively removing.
- MV2 fallback would require maintaining two permission/background models
  (persistent background page vs. service worker) for no current audience.

## 3. Distribution channel

**Decision: Local / unpacked install only. No Chrome Web Store submission for
the MVP.**

Consequences for scope:

- Chrome Web Store's single-purpose policy, permission-justification review,
  and Limited Use disclosure requirements (all cited in the prior decisions log)
  remain good practice to follow, but are **not a hard gate** on shipping the
  MVP — there is no review process to pass yet.
- No listing copy, promotional images, or privacy-practices disclosure form are
  in scope for this phase.
- The manifest should still request the minimum permission set the MVP actually
  uses (this was already a hard boundary in the prior decisions log,
  independent of store review), since minimum-permissions is a security property
  of the extension itself, not just a store-approval requirement.

Reasoning:

- Per the user's own instructions, this build is explicitly a portfolio/reference
  project at this stage, evaluated by loading it unpacked via
  `chrome://extensions` in developer mode.
- Deferring store submission avoids scope creep into review-driven work
  (privacy policy hosting, verified publisher identity, listing assets) before
  the detection logic itself is validated — consistent with the existing
  sequencing decision that blocking/tuning work waits for false-positive data
  from the core detectors.

## 4. Solo-learner vs. team

**Decision: Solo learner, hybrid build mode.**

The user is both the primary author (working through the curriculum) and the
requester of a working reference implementation. Practical effect on workflow:

- Code is generated in small, reviewable phases (see the phased workflow
  below) rather than as one large delivery, so the user can read and understand
  each phase before the next is built on top of it.
- Each phase maps to specific lesson numbers already in the curriculum, so the
  generated code and the lessons stay traceable to each other.
- No CI/multi-contributor tooling (PR templates, CODEOWNERS, branch protection
  rules) is in scope — those solve coordination problems a solo project doesn't
  have yet.

---

## Deferred, not resolved

**Nepali data-protection law and GDPR applicability.** The prior decisions log
flagged this as unverified. It remains unverified here. Because this phase
commits to local/unpacked distribution only, with no telemetry, no remote
data transmission, and no public user base, the question is **moot for now**,
not resolved. It must be revisited before any public distribution (Web Store
or otherwise) is considered, at which point it becomes a hard gate rather than
a deferred item.

---

## Scope for this build pass

**Decision: Core MVP only — the pipeline through Lesson 10.5 (scanner →
URL/destination analysis → detection → risk scoring → findings), plus the
popup UI and messaging/storage needed to display results end-to-end.**

Explicitly out of scope for this pass (deferred to later phases, matching the
curriculum's own Version 2+ roadmap in `WebSentinel_Project_Context.md`):

- Overlay/clickjacking detection and inspect mode (Lessons 10.6–10.8).
  **Amended 2026-10-10:** hidden-overlay detection (Lessons 10.6.1–10.6.4) is
  now in scope, per `0003-overlay-detection-phase.md`. Inspect mode and the
  element panel (Lessons 10.7–10.9) stay deferred.
  **Amended 2026-10-17:** Inspect Mode and its panel (Lessons 10.7.1–10.9.3)
  are now in scope, per `0007-inspect-mode-phase.md`.
- Destination Blocking Ruleset / DNR rules (from the prior decisions log, §1).
  **Amended 2026-10-13:** broad filter-list blocking of network requests
  (EasyList and EasyPrivacy) is now in scope, per
  `0005-filter-list-blocking-phase.md`. The user-managed Destination
  Blocking Ruleset itself stays deferred.
  **Amended 2026-10-20:** the user-managed list is now in scope, per
  `0010-blocked-sites-phase.md`.
- Credential Hygiene Advisor (from the prior decisions log, §4)
- Any threat-intelligence or reputation lookups

---

## Sources

- Chrome for Developers — Manifest V3 migration and MV2 phase-out timeline:
  https://developer.chrome.com/docs/extensions/develop/migrate
- Chrome for Developers — Load an unpacked extension:
  https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked
- Chrome Web Store Program Policies — Limited Use (already cited in the prior
  decisions log; re-confirmed as inapplicable to the local-only phase):
  https://developer.chrome.com/docs/webstore/program-policies/limited-use
