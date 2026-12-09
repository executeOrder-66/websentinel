# WebSentinel — The Settings Page's Download Sentence (F39)

**Date:** 2026-12-09
**Status:** Accepted 2026-12-09 by the maintainer ("approve"), taken as
§6's recommended choices, A for all three. Built and measured in headed
Brave the same day (Build notes, below). Brave-checked by the maintainer
the same day, as predicted: no prompt when the checks were turned on again,
and the prompt on a new profile's first turn-on (Brave check, below).

**What's open.** Flag F39, found in the Chrome pass (decision 0046,
2026-12-07). The settings page's Downloads card says "Brave will ask to let
WebSentinel "Manage your downloads"." In Chrome, it's Chrome that asks.

The maintainer chose a neutral wording then, "Your browser will ask ...",
over a browser-name variable:
- a variable needs per-browser detection, which decision 0002 §1 rules out
  ("No Brave-specific code");
- a wrong guess would name the wrong browser.

The maintainer asked: "draft decision for F39".

**Why it needs a decision:**
- **It changes what a person reads** (decision 0008).
- **"Will ask" is wrong too,** from the second time the checks are turned
  on. Reading Chromium's code for this draft showed that the browser asks
  only for a permission the extension hasn't been granted before (§2.2).
  So the wording chosen on 2026-12-07 needs one more change.
- **Two smaller lines** from the same pass: the download test page's stale
  steps, and a context line that names Chrome as its source.

---

## 1. What the page says today

In `settings/settings.html`, under "Downloads":

> Brave will ask to let WebSentinel "Manage your downloads". WebSentinel
> only reads each finished download's address and file name, once, to
> compare their file types. It never opens, cancels or deletes a download.

- **Why it's there:** decision 0012 §4 put the text above the switch to
  say "what the prompt will say, and what WebSentinel does with it".
- **The only one of its kind:** searched 2026-12-09, it's the one place
  WebSentinel's own pages and scripts, outside code comments, name the
  browser the person is using. The one other browser name is a source in a
  file check context line (§3.3).
- **The README** says the same in its own words: "(the browser then asks
  to let WebSentinel "Manage your downloads")".

---

## 2. What was read and measured, 2026-12-09

### 2.1 The prompt's words

- **Chrome for Developers, the Permissions list** (last updated
  2026-09-09): "downloads": "Gives access to the chrome.downloads API.
  Warning displayed: Manage your downloads."
- **Measured:**
  - Chrome 158: '"WebSentinel" has requested additional permissions. It
    could: Manage your downloads' (decision 0046 §7);
  - Brave: its permission prompt showed "Manage your downloads" (the Brave
    check of 2026-11-03, `docs/phases.md`).

So the quoted words hold in both browsers. Only the name is wrong.

### 2.2 When the browser asks

- **Chrome for Developers, `chrome.permissions`** (last updated
  2026-12-01): "Chrome prompts the user if adding the permissions results
  in different warning messages than the user has already seen and
  accepted."
- **Chromium's code** (`extensions/browser/api/permissions/permissions_api.cc`,
  main branch):
  - `permissions.request()` prompts only for permissions not already
    granted: "We don't prompt for already-granted permissions since these
    were either granted to an earlier extension version or removed by the
    extension itself (using the permissions.remove() method)."
  - `permissions.remove()` uses `RemoveType::kSoft`.
    `extensions/browser/permissions/permissions_updater.h` defines it:
    "Permissions will be removed from the active set of permissions, but
    not the stored granted permissions. This allows the extension to
    re-add the permissions without further prompting."

**So, in the same installation:**
- the first "Turn on download checks" shows the prompt;
- after "Turn off download checks", which calls `remove()`, the next turn
  on is granted without one;
- a person who declined is asked again, since nothing was granted.

**Not measured in Brave.** In a throwaway headed Brave 1.98.62, the first
press left the request waiting on a prompt that a script can't answer, and
a switch I tried for accepting it automatically had no effect. Chromium's
code is today's main branch, not exactly Brave 1.98's Chromium 156. The
maintainer's Brave check confirms it by hand (§5).

### 2.3 The download test page

`tests/fixtures/download-page.html`, "Before you start":
- **Step 2** says "Note what Brave's prompt says, and allow it." After an
  earlier turn-off, there's no prompt (§2.2).
- **Step 3** expects "On. No downloads have finished since the browser
  started." Since `04e1c1e` (2026-10-26), the popup says "On. No download
  has been checked since the browser or WebSentinel last started, or the
  checks were turned on." Found in the Chrome pass (decision 0046 §7).

---

## 3. The change

### 3.1 The settings sentence (6a)

**A (recommended):**

> Turning this on asks your browser to let WebSentinel "Manage your
> downloads". Your browser may ask you to allow it. WebSentinel only reads
> each finished download's address and file name, once, to compare their
> file types. It never opens, cancels or deletes a download.

- **It names no browser,** as the maintainer chose on 2026-12-07.
- **It's true the first time and after a turn-off:** WebSentinel always
  asks the browser, and the browser asks the person only sometimes.
- **It keeps the prompt's quoted words,** so the person can match them.

**The same change elsewhere:**
- **README:** "(your browser may first ask you to let WebSentinel "Manage
  your downloads")".
- **The code comment** in `settings/download-setting.js` ("the browser
  shows its own prompt") says when it does.

### 3.2 The download test page (6b)

- **Step 2:** "If Brave asks, note what its prompt says, and allow it. It
  doesn't ask again after WebSentinel gave the permission back."
- **Step 3:** the popup's line as it is: "On. No download has been checked
  since the browser or WebSentinel last started, or the checks were turned
  on."
- **Naming Brave elsewhere:** the page keeps doing so, since it's a test
  page for the verification browser (decision 0002 §1).

### 3.3 The file check's "Chrome's help" (6c)

The archive-password context line (decision 0047 §4.4) reads: "Chrome's
help names a password on an archive as a way a file can avoid detection."
- **It names its source,** Google's help page "Google Chrome blocks some
  downloads", as "MITRE ATT&CK lists ..." names its own.
- **It doesn't refer to the reader's browser.**

**A (recommended): kept,** with the rule written down: WebSentinel's copy
doesn't name the browser the person is using, and a source it names may be
a browser maker's page.

### 3.4 What doesn't change

- **No permission and no code path changes:**
  - the request, inside the click;
  - giving the permission back;
  - the note for a refusal, "The browser didn't grant the permission."
- **Decision 0012's record** stays as written, with a dated note pointing
  here, as decision 0002 got for the Chrome pass.
- **Browser names** in code comments, documents and test pages stay.

---

## 4. Hard boundaries

1. **Secrets:** nothing is read.
2. **Local-first:** nothing is sent.
3. **Permissions:** none added; `downloads` stays optional.
4. **Claims:**
   - the sentence says what WebSentinel asks for and that the browser may
     ask, which Chromium's code bears out;
   - it says nothing about which browser it is.

---

## 5. Testing

- **Node:**
  - the settings sentence, as written;
  - no extension page's text names a browser: Brave, Chrome, Chromium,
    Edge, Firefox or Safari;
  - the download page's step 3 equals the popup's line, built from
    `presentation.js`, so it can't go stale again.
- **The maintainer's Brave check:**
  - the settings page shows the new sentence;
  - **in your own Brave,** turn download checks off, then on. Predicted:
    no prompt the second time;
  - **in a new profile,** the first turn-on shows the prompt;
  - the download page's steps 2 and 3 read as §3.2 has them.

---

## 6. The maintainer's choices

- **6a, the settings sentence:**
  - **A (recommended): "Turning this on asks your browser to let
    WebSentinel "Manage your downloads". Your browser may ask you to allow
    it."**, then what WebSentinel reads;
  - **B: the wording chosen 2026-12-07,** "Your browser will ask to let
    WebSentinel "Manage your downloads"." It names no browser, but it's
    wrong after a turn-off (§2.2);
  - **C: no sentence about asking,** only what WebSentinel reads. The
    person meets the prompt's words without warning.
- **6b, the download test page:**
  - **A (recommended): steps 2 and 3 fixed here,** with a test tying step
    3 to the popup's line;
  - **B: left for later.**
- **6c, "Chrome's help":**
  - **A (recommended): kept as a named source,** with the rule written
    down;
  - **B: the name dropped:** "A password on an archive is one way a file
    can avoid being checked." The line loses its source.

---

## 7. Not in it

- **Detecting the browser** (decision 0002 §1).
- **Making the browser ask every time.** `permissions.remove()` always
  keeps the grant (§2.2), and asking for it differently is a change of its
  own.
- **Browser names** in code comments, documents and test pages.

---

## Build notes, 2026-12-09

**What was built:**
- **The sentence** (`settings/settings.html`), as §3.1 has it, and the
  README's line to match.
- **The code comment** in `settings/download-setting.js`: the browser
  prompts the first time and after a refusal, not after a turn-off.
- **The download test page,** steps 2 and 3, as §3.2 has them.
- **Decision 0012 §4** got a dated note pointing here. The permission
  ledger's `downloads` row in `docs/architecture.md` says when the browser
  asks.
- **6c's rule,** written in CLAUDE.md beside decision 0008's: WebSentinel's
  copy doesn't name the browser the person is using, and a source it names
  may be a browser maker's page.

**Tests:** 1,995 pass. Four new ones:
- the settings sentence, as written, with no "will ask";
- no WebSentinel page names a browser (`tests/browser-names.test.js`, the
  seven pages, comments left out);
- no script line outside comments names one, but "Chrome's help", the
  named source;
- the download page's step 3 equals the popup's line, built from
  `presentation.js`, and step 2 allows for no prompt.

**Mutation checks:** 7 single changes; the tests catch 7. They include
the old sentence, the wording of 6a B, a browser named in a heading and in
a script's string, and the download page's stale step 3.

**Measured in headed Brave 1.98.62,** a throwaway profile, predictions
hashed first (`21b4af5a95255aa1`). All six held:
- the settings page shows the new sentence, word for word;
- no browser's name anywhere on the page;
- "Off" and "Turn on download checks", as before;
- the first press left the request waiting on Brave's prompt, as a first
  request should;
- nothing in the console.

A second turn-on can't be measured this way, since no script can answer
the first prompt. It's the maintainer's Brave check.

---

## Brave check, 2026-12-09

By the maintainer, in Brave with this branch's extension loaded, from
screenshots and their account:
- **Their own profile:**
  - the Downloads card shows the new sentence, word for word, with "On"
    and "Turn off download checks";
  - turning the checks off and on again brought no prompt, as §2.2 has it
    from Chromium's code.
- **A new profile:** the first turn-on showed Brave's prompt, '"WebSentinel"
  has requested additional permissions. It could: Manage your downloads',
  with Deny and Allow. These are the words Chrome showed (decision 0046
  §7), so the sentence's quote holds in both browsers.
- **The download test page:** steps 2 and 3 read as §3.2 has them, and
  with the checks on, the popup's Downloads line was step 3's, word for
  word: "On. No download has been checked since the browser or WebSentinel
  last started, or the checks were turned on."
- **A fault outside this decision, flag F40:** after the popup's "Turn off
  for this site" or "Turn on for this site", the page reloaded, but
  "Reloading the page…" stayed until the popup was closed and opened
  again.

F39 is resolved.

---

## Sources

Read 2026-12-09.

- Chrome for Developers, "Permissions list"
  (developer.chrome.com/docs/extensions/reference/permissions-list, last
  updated 2026-09-09).
- Chrome for Developers, "chrome.permissions"
  (developer.chrome.com/docs/extensions/reference/api/permissions, last
  updated 2026-12-01).
- Chromium, `extensions/browser/api/permissions/permissions_api.cc` and
  `extensions/browser/permissions/permissions_updater.h`, main branch, from
  the chromium/chromium mirror on GitHub.
- Decision 0046 §7 (Chrome's prompt); `docs/phases.md`, the Brave check of
  2026-11-03 (Brave's prompt).
- **Measured:** one throwaway headed Brave 1.98.62 run, its first press
  waiting on the prompt.
