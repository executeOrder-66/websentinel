# WebSentinel — No Page-Scan Rule for Buttons (F9's Second Half)

**Date:** 2026-11-28
**Status:** Accepted 2026-11-28 by the maintainer ("choice A"): F9's
buttons half is closed as an accepted limit, and no page-scan rule reads a
button's words. Seventh in decision 0034 §5's order ("F9's second half
(buttons)"), after release 1.0.4.

**What's open.** Flag F9 in `docs/integration-review.md`: "No rule reads
the button or iframe observations". Its frames half is done (decision
0037). The page scan records each `<button>`'s text, type and whether it's
disabled (`scanner/button-scanner.js`), and only the counts use them. MVP
line 11, "Fake or misleading button heuristics", is met in part, by one
rule: an "Allow" button beside "continue"-type wording, in Inspect Mode
(decision 0011).

**Why it needs a decision:** this one recommends not building a rule, and
closing the flag as an accepted limit, as decision 0034 did for F6, F12
and F13. Accepting a limit is the maintainer's call.

---

## 1. What a page scan can see of a control

- **Its words and its kind,** and for a link its address. A `<button>`'s
  action is in the page's script, which a scan can't see without pressing
  it, and it presses nothing.
- **Our own fixture's finding:** Lesson 11.2.3's deceptive controls
  (`docs/test-cases.md`, "What our code doesn't say, from 11.2.3"): "No step
  reads a label together with an action". 32 states gave one finding, about
  a layer, and two states with the same destination differed only in their
  words.

## 2. What the course measured, and what we measured

**The course.** Lessons 13.2.1 ("Fake Play Detection") and 13.2.2 ("Fake
Close Detection") both chose display only, a panel section and "no
finding, score, rule, event, store, report, permission or version change",
because their measurements didn't separate the cases:
- Lesson 13.2.1 §1: "8 of the 14 benign states I built have exactly that"
  (a button above a paused video), "as do 6 of the 12 states I built to
  mislead". In §8, controls of the same shape did different things: b3 and
  f10, "a `div` with a button role over a paused video; one starts the
  video and the other opens a tab";
- Lesson 13.2.2 §1: "a close mark is the rendered text of 8 of the 13
  benign controls I built, 5 of the 12 I built to mislead, and 4 of 4
  controls that are not close controls at all". Its §4 notes a close mark
  on a link to another site "read as a close mark and a layer, exactly as
  a harmless one does", because it reads no destination.

**Real pages, 2026-11-28.** In headed Brave 1.98.62 with WebSentinel 1.0.4
loaded (its blocking on), a throwaway profile, the 25 front pages of
decision 0038 §2, read 9 seconds after loading. For every drawn link,
`<button>` and `role="button"` element, only a label for its rendered text
was kept (a close mark or "close", a play mark or "play", "download") and,
for a link, whether its address is on another site:

| What | Found |
| --- | --- |
| Drawn controls | 6,091: 5,378 links, 662 `<button>`s, 51 with `role="button"` |
| With one of the labels | 15, all links: 4 "play" to the same site; 9 "download" to the same site, 1 to another; 1 close mark to another site |
| `<button>`s or role buttons with one of the labels | 0: close buttons here draw an icon and have no text |
| The two links to another site | techcrunch.com's "X": its link to `twitter.com/techcrunch`, the platform X's name; npr.org's "Download": a podcast episode, through a tracking redirector (`tracking.swap.fm`) |

So the one narrow candidate a scan could check, a close mark that's a link
to another site (Lesson 13.2.2's m1), matched once on 25 pages, and that
once was a social link named "X". Without "X", it matched nothing; with
it, it reports a "follow us" link.

**Not measured:** pages past the front page, ad-heavy pages with the
blocking off, and Chrome.

## 3. The choice

- **A (recommended): close F9's buttons half as an accepted limit.** No
  page-scan rule reads a button's words. Neither the course's labs nor 25
  real pages showed a signal a scan can see that tells a misleading control
  from an ordinary one, and a rule that can't would put findings on social
  and podcast links. MVP line 11 stays met in part, by the Allow rule. The
  scanner keeps recording buttons, for the counts.
  - **For the person:** the README's "Not checked" already lists "buttons
    other than "Allow"-style ones (in Inspect Mode)"; it stays.
  - **Reopen if:** Part 12's evaluation, or Lessons 13.2.1 and 13.2.2's
    display-only panel sections once built, show a combination of signals
    that separates misleading controls from ordinary ones on measured
    pages, or a control's action becomes visible without pressing it.
- **B: a narrow rule anyway:** a close mark (U+00D7, U+2715, U+2716, or the
  word "close") that's a link to another site, leaving out "X". Measured: no match on 25 front
  pages, so nothing says it would catch anything, and a look-alike or a
  picture defeats a fixed list (Lesson 13.2.2 §3).
- **C: build Lessons 13.2.1 and 13.2.2's panel sections** in Inspect Mode
  (play context, close mark), display only, no finding: Part 13 work, its
  own decision later in the course's order, and it would leave MVP line 11
  where it is.

## 4. Hard boundaries

No change to any of the four under A: nothing is read, sent, permitted or
claimed differently. The measurement kept labels and counts only.

## 5. What changes under A

- `docs/integration-review.md`: F9 closed, its buttons half as an accepted
  limit, with the reason and the reopen condition; F9 is no longer open.
- `docs/phases.md` and `CLAUDE.md`: a short entry for this decision.
- No extension file, test or fixture changes, so there's nothing to check
  in Brave.

## 6. Not in it

F10, F17 and F33, next in decision 0034 §5's order; the button scanner's
own scope (native `<button>` only, Lesson 10.3.3), which stays.

## Sources

- Lesson 13.2.1 §1 ("Where This Lesson Sits, and What It Is Allowed to
  Touch") and §8.1 ("Benign first"), and Lesson 13.2.2 §1 to §4 (to
  "Navigation Behavior: What the Section Leaves to Others"), read
  2026-11-28 (`curriculum/`). Their remaining sections weren't read for
  this decision.
- `docs/test-cases.md`, Lesson 11.2.3's gaps.
- The measurement script and its output in the session's scratch space
  (`d0040/buttons.mjs`, `look.mjs`).
