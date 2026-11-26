# WebSentinel — A Name Before a Link's Site (F4)

**Date:** 2026-11-26
**Status:** Accepted 2026-11-26 by the maintainer ("approved, go with A for
3a and 3b"): reported under "Unusual link address", at Medium.

**What's open.** Flag F4 in `docs/integration-review.md`: "A link's
embedded credentials give no finding." An address can put a user name, and
a password, before its site: in `https://trusted.example@other.example/`
everything before the `@` is a user name, and the link goes to
`other.example`. Someone who reads the address from the left can take it
for `trusted.example`. The scanner records whether a link's address has
one (`hasUrlCredentials`), and the Inspect panel adds a note when it does,
but no scan rule reports it.

**Why it needs a decision:** it changes a detection rule and what a scan
reports, and three fixtures' predictions change with it.

---

## 1. What the lessons say

- **Lesson 10.4.1 §3** ("Credentials and Query Strings: What Not to
  Collect"): WebSentinel "must not store, log, transmit, or display the
  password component"; a credentialed address is recorded "as a boolean —
  `hasUrlCredentials: true` — never as the values themselves". That's how
  the scanner records it now (`scanner/url-utils.js`).
- **Lesson 10.4.3 §4** ("Two Cases Handled by Existing Work, Not New
  Code"): "if a heuristic ever needs it, it reads that existing field
  rather than re-deriving it from `url.username`/`url.password`."
- **Lesson 12.3.1 §6** ("Evasion: Forms the Signals Do Not See"), case
  `x27`, `http://example.test@partner.test/`: "The hostname is the part
  after `@`; `hasUrlCredentials` is stored and no detector reads it, which
  is the proposal's "Misleading URL syntax" line." The lesson doesn't call
  it a false negative, since no label says it should be flagged.
- **Lesson 10.5.1 §4** ("Why One Signal Is Rarely Enough"): a rule that
  fires on one signal alone usually fires constantly on ordinary pages.
  The present rule makes one exception, a `javascript:` link that runs
  code (Lesson 10.4.3 §3).

## 2. What Brave does

Measured 2026-11-26, headless Brave 1.98.62 (Chromium 156), a throwaway
profile, a page of my own on `127.0.0.1:19311`:

| Link | The page's own reading of the link | A click |
| --- | --- | --- |
| `http://bank.example@127.0.0.1:19311/landing` | `hostname` `127.0.0.1`, `username` `bank.example` | Went to `127.0.0.1`, with no warning, prompt or dialog. The server got no `Authorization` header. The landing page's `location.href` had no name in it |
| `http://bank.example:secretpw@127.0.0.1:19311/landing` | the same, `password` `secretpw` | The same |
| `http://127.0.0.1:19311/landing` | no name | The same, as a control |

So in Brave the link goes where the part after the `@` says, without a
word. **Not measured:** what a headed Brave's address bar shows while it
loads, a server that asks for a password, and Chrome.

## 3. The change, and the maintainer's choices

- **The rule reads `hasUrlCredentials`** on an http(s) link, as Lesson
  10.4.3 §4 says, and reports it on its own, without another signal: the
  second case after a `javascript:` link that a single fact is enough for.
  It's reported whether the link goes to another site or this one: a
  page that puts a bank's name before its own address is the trick itself.
- **The reason never shows the name or password,** which WebSentinel
  doesn't keep (Lesson 10.4.1 §3; hard boundary 1): "The address has a
  user name or password before the site's name, ending in "@". The link
  goes to other.example, not to whatever comes before the "@"." With
  other signals on the same link (a port, a numeric address), their
  reasons come first, as now.
- **3a, where it's reported:**
  - **A (recommended): under "Unusual link address"** (`suspicious-url-
    structure`). Its explanation already reads "Addresses like this can be
    used to disguise where a link goes, though some ordinary services use
    them too." The popup, reports, dashboard and activity record need
    nothing new;
  - **B: a finding of its own,** with its own label and explanation. That
    adds a type to every surface that names findings, for one fact.
- **3b, its level:**
  - **A (recommended): Medium,** what the rule gives two signals together.
    It misleads about the destination; it doesn't run code, which is what
    a `javascript:` link's High is for;
  - **B: Low,** if names in addresses might be common on ordinary pages.
    How common they are wasn't measured: the scan records don't keep it.
- **Unchanged:** forms and frames. A form's address and a frame's `src` are
  stored without the name, and no `hasUrlCredentials` is kept for them, so
  no rule can see one there. A later flag if wanted.

## 4. What changes for the person

- A link like `https://bank.example@other.example/` makes Scan Page report
  "Unusual link address" at Medium (with 3b A), and the Inspect panel shows
  the finding as well as its present note.
- On a page that already has an "Unusual link address" finding, the count
  of parts goes up; the score doesn't, since each kind counts once.

## 5. Hard boundaries

1. **Secrets:** no name or password is read beyond the existing boolean,
   and none appears in a reason, a report or the panel. The release
   fixture's leak test covers it with its `MARKERPASSWORD` link.
2. **Local-first:** nothing is sent.
3. **Permissions:** none.
4. **Claims:** the reason says what the address holds and where the link
   goes, not that it's a trick.

## 6. Testing

- **Node:** the rule with a name, a name and password, a same-site link, a
  name plus a port (both reasons, one finding), a `mailto:` address (no
  name, as the parser reads it), and no name; no reason holds the name or
  password (marker strings). Predictions hashed first, a control on
  `main`'s files, and mutation checks.
- **Fixtures, changed by this decision:**
  - the links fixture gains a group of its own: a name before another
    site's address, a name and password, and a name before this same site
    (decision 0018 §3 allows a name on a reserved host). Each is
    predicted to give "Unusual link address" at Medium, with its click's
    landing line;
  - the release fixture: "Address with secrets" now gives the finding, so
    the scan's count for it goes from 2 parts to 3 (the score stays 65,
    and 100 with the veil), step 7's line for that link changes, and step
    11's finding events go from 8 to 9 (medium 3 to 4).
- **Brave:** Scan Page on the new group, its full report, Inspect Mode on
  one of its links, what the address bar shows after a click, and the
  release fixture's step 4.

## 7. Not in it

Showing the name, forms' and frames' addresses (§3), and Chrome.

## Build notes, 2026-11-26

- **The change, as §3 A and A:** `detection/url-structure-rule.js` reports
  an http(s) link whose `url.hasUrlCredentials` is true, with or without
  other signals, at Medium, adding "The address has a user name or
  password before the site's name, ending in "@". The link goes to …, not
  to whatever comes before the "@"." after any signals' reasons. Nothing
  else in the extension changes.
- **Fixtures, by this decision:**
  - the links fixture gains the group `credentials` (c1 to c3), and each
    record a `credentials` field (default false);
  - the release fixture: step 4's count for "Unusual link address" is 3,
    step 7's line for "Address with secrets" names the finding, and step
    11's finding events are 9 (medium 4).
- **Predictions,** hashed with six test and fixture files (SHA-256 of the
  predictions beginning `97a1048b`, 2026-11-26 11:47:01 UTC). The
  predictions file shows my count being worked out before it settles on
  1710:
  - **with the change:** 1710 tests, as predicted. On the first run 2
    failed that I hadn't predicted: my new step 7 line in the release
    fixture had three `<code>` elements where the old one had two, so the
    page held 154 elements where its own table and steps say 153. The
    line went back to two; the page's counts stand. Then 1710 of 1710
    pass;
  - **positive control:** on `main`'s files exactly the 7 predicted failed;
  - **mutation checks,** each on a scratch copy: 5 of 5 caught, each
    failing exactly the predicted tests (a name needing company: 7; a
    same-site link skipped: 3; High: 5; the full address in the reason: 5;
    a non-web address counted: 1).
- **Not verified:** the Brave check; what a headed Brave's address bar
  shows for such a link; Chrome.

## Brave check, 2026-11-26

The maintainer, Brave, WebSentinel reloaded (screenshots):
- **`links-page.html?group=credentials`:** the popup gave "Highest
  severity: Medium", "Risk score: 25/100.", and "Unusual link address" at
  Medium on 3 parts of the page. The full report ("including 3 links, 0
  buttons, 0 forms and 0 embedded frames") gave four reasons: the ports
  8001 and 8000, and the name sentence for `elsewhere.localhost` and for
  `localhost`. No reason held `bank.example`, the password or `visitor`.
- **Inspect Mode on c1:** the side panel showed `<a>` "a name before
  another site's address", the finding at Medium with the port and the
  name reasons, "A different site",
  `elsewhere.localhost:8001/links-landing.html`, and "The address included
  a username or password, which WebSentinel doesn't show."
- **A click on c1, Inspect Mode off:** Brave went to
  `elsewhere.localhost:8001/links-landing.html` without a warning (the
  maintainer). The address bar showed that address with no name in it,
  and the landing page wrote `{"opener":false,"referrer":"cross-origin",
  "windowName":"","type":"navigate","redirectCount":0}`, as predicted.
- **`release-page.html`:** "Unusual link address" at High on 3 parts,
  65/100, and the full report's reasons include the name sentence for
  `other.example`, with no word starting `MARKER`.

All as predicted. F4 is resolved.
