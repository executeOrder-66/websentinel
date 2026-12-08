# WebSentinel — The Allow Rule's Reach (F18)

**Date:** 2026-12-02
**Status:** Accepted 2026-12-02 by the maintainer ("choice A"): F18 is
closed as an accepted limit, and the walk stays three containers (§4 A).
Eighth in decision 0034 §5's order ("F18 after Part 12's evaluation"),
after release 1.0.5.

**What's open.** Flag F18 in `docs/integration-review.md`: "The Allow rule
reads up to three containers, so a neighbour's "to continue" wording in a
small shared box counts for a plain Allow button." It was found in the
release fixture's Brave pass of 2026-11-01. There, the Allow after "Weather
today" gave a Low finding, because both Allow blocks were in one box and
the walk's second container held "Click Allow to continue" (`docs/phases.md`,
Phase 23). The fixture was changed to give each block its own box.
*Decision then:* "none needed now; it bears on false positives in Part 12's
evaluation."

**Why it needs a decision:** this one recommends no change and closing
the flag as an accepted limit, as decisions 0034 and 0040 did. Accepting a
limit is the maintainer's call.

---

## 1. Where the walk's reach matters

The Allow check (`scanner/allow-control-scanner.js`, decision 0011 §6)
looks at a `<button>` or `<a>` whose whole label is "Allow", "Enable",
"Turn on notifications" or similar. It then reads the visible text of the
control's parent and at most two more containers, nearest first. It stops
at a container with more than 600 characters of text, or one over its read
budget. Its answer is used in two places:
- **Inspect Mode:** when the person selects that control, ""Allow" button
  next to "continue", "verify" or "download" wording", Low (Medium if the
  page asked right after it was pressed). Each reason about the wording
  says "Text near it ...".
- **The page scan:** when the page asks to show notifications within the
  press window after a press on that control, the request finding is
  Medium, not Low. The request is reported either way.

So a neighbour's wording can give the first a finding it wouldn't
otherwise have, and raise the second from Low to Medium after a real
request.

## 2. What Part 12's evaluation says

The evaluation decision 0034 waited for is Lesson 12.3.3 ("Form Detection
Evaluation"), which measures this rule on Lesson 11.2.4's page C (our
`tests/fixtures/forms-page.html`, c1 to c16). It doesn't answer F18:
- **Its §4 ("Limitations")** says so: "The population that could be
  flagged wrongly is an Allow-type control near ordinary words such as
  "download" or "continue" on a page that is not trying to mislead (a
  consent dialog, a file site), and the lab holds none, so precision 7 of
  7 and FPR 0 of 4 say nothing about ordinary pages."
- **Its §2 ("Structural Detection")** measured the walk's limits on the
  lab: c14's wording, in the third container, is flagged; c15's, in the
  fourth, isn't. Its labels (§3, "Expected Findings") call c14 positive
  and leave c15 undecided.
- **Its §5 ("Improvements")** tried one change to the walk, depth 4
  (mutant M11.2.4-6), which turns c15 on. It tried none that narrows it.

Lesson 10.12.2, which built the rule, calls the walk's limits "judgments,
not measured optima" (§3, "Nearby Context"). Its false positives include
F18's kind: "A "Download the report" link beside an `Allow` button", which
fires as "Two ordinary controls in one container" (§7, "False Positives").
That is why the rule is Low and Inspect Mode only (decision 0011 §6). Its
§11 ("Sources and Verification") lists as not verified "How often any
pretext phrase, cookie banner or legitimate pre-prompt appears on real
sites".

## 3. What we measured

On 2026-12-02, in headed Brave 1.98.62 (Chromium 156) with WebSentinel at
`main` (`2546574`) loaded, its blocking on, Brave's Shields as they come,
a throwaway profile, at 1,400 by 900. Each page was read 9 or 15 seconds
after loading, in an isolated world, with the Allow check's own functions
(the scanner file, renamed so its internals could be called). For every
`<a>` and `<button>` in the page, and in open shadow roots, it kept whether
the label is Allow-type. For each Allow-type one, it kept each container's
text length, the matched vocabulary and phrase, and how many controls and
Allow-type controls the container holds, to six levels.

The pages: the 25 front pages of decision 0038 §2, read at 9 seconds. Then
19 pages where an Allow button seemed likelier, read at 15 seconds: 6
download sites (sourceforge.net, softonic.com, filehippo.com, uptodown.com,
mediafire.com, download.cnet.com), 10 news sites (timesofindia.indiatimes.com,
ndtv.com, hindustantimes.com, news18.com, indianexpress.com, foxnews.com,
nypost.com, independent.co.uk, mirror.co.uk, express.co.uk), and 3 video
sites (twitch.tv, dailymotion.com, vimeo.com).

| What | Found |
| --- | --- |
| Pages | 44, none failed to load |
| `<a>` and `<button>` elements | 20,456 |
| Allow-type, in the page | 0 |
| Allow-type, in open shadow roots | 0 |

- **amazon.com and stackoverflow.com** gave 3 and 2 elements in that run,
  so not their usual front pages. What they showed wasn't recorded. Loaded
  again, the front pages gave 118 and 1,063 elements, and no Allow-type one.
- **The script's own check,** on a test page first: two Allow blocks in one
  box gave F18's case. The second Allow's wording came from the shared
  box, two levels up, which holds 2 Allow-type controls. An Enable three
  levels below "download to continue" got both vocabularies. The real
  `observeAllowControl()` agreed on both.

So on these 44 pages, loaded as WebSentinel's blocking and Brave's Shields
leave them, there was no Allow-type control at all. Nothing was found that
F18's case could act on, and nothing a narrower walk would change.

**Not measured:**
- pages with WebSentinel's blocking off or Brave's Shields down. A prompt
  drawn by a script the lists block wasn't seen;
- a prompt that appears after 15 seconds, after scrolling, or on a later
  visit;
- pages past the front page;
- Allow buttons inside frames, which Inspect Mode can't select (decision
  0025), and in closed shadow roots;
- Chrome.

## 4. The choice

- **A (recommended): close F18 as an accepted limit.** The walk stays three
  containers, nearest first.
  - **Why:** decision 0011 knew of this case (Lesson 10.12.2 §7). It's why
    the finding is Low, shown only for a control the person selects, and
    says "Text near it", not that the text is the control's. In the page
    scan it only raises a request the page really made. Neither the
    course's lab nor 44 real pages held a case of it. Each narrowing below
    loses a lure the lab holds, or one we can't measure either.
  - **For the person:** nothing changes.
  - **Reopen if:** a measured page where an Allow-type control takes a
    neighbour's wording; the Allow check runs on every control in the page
    scan (it doesn't, decision 0011 §6); or a later evaluation measures
    real pages, the population Lesson 12.3.3 §4 says its lab lacks.
- **B: stop the walk at a box that holds a second Allow-type control.**
  This removes F18's case as the release fixture first had it.
  - **Tried on a scratch copy:** all 1,889 tests pass, and none of c1 to
    c16 changes.
  - **What it costs:**
    - a lure that repeats its Allow in one box (a button and a link, say)
      would lose its finding in Inspect Mode, and its Medium in the page
      scan;
    - a page could add a second Allow button to slip past it. That's
      Lesson 10.12.2 §13's point about a suppression word ("what a lure
      author could add to slip past it"), applied to layout;
    - each container's buttons and links would be read for their labels,
      within the read budget.
  - Nothing on the 44 pages for it to act on.
- **C: read fewer containers.** Two wouldn't fix F18's case, whose wording
  was in the second. One, the control's own box, would. But it loses c14,
  a positive under Lesson 12.3.3's labels, and any dialog that puts its
  sentence and its row of buttons in separate boxes.

## 5. Hard boundaries

No change to any of the four under A: nothing is read, sent, permitted or
claimed differently. The measurement kept labels, lengths, counts and the
matched phrase, of which there were none.

## 6. What changes under A

- `docs/integration-review.md`: F18 closed as an accepted limit, with the
  reason and the reopen condition.
- `docs/phases.md` and `CLAUDE.md`: a short entry for this decision.
- No extension file, test or fixture changes, so there's nothing to check
  in Brave.

## 7. Not in it

F14, the Chrome pass, last in decision 0034 §5's order, after a scope
decision; the rule's vocabulary and its Allow labels (Lesson 12.3.3 §5's
other candidates), which F18 doesn't raise.

## Sources

- Lesson 12.3.3 §2 ("Structural Detection"), §4 ("Limitations") and §5
  ("Improvements"), read 2026-12-02 (`curriculum/`), and §3 ("Expected
  Findings") by searching it for page C's labels. Its other sections
  weren't read for this decision.
- Lesson 10.12.2 §3 ("Nearby Context"), §7 ("False Positives"), §11
  ("Sources and Verification") and §13 ("Practice"), read 2026-12-02 by
  searching the lesson, not in full.
- `docs/phases.md`, Phase 23's Brave pass; decision 0011 §6.
- The measurement script, its page list and its output in the session's
  scratch space (`d0045/measure.mjs`, `pages.json`, `results.json`), and
  the scratch copy for B (`d0045/optB`).
