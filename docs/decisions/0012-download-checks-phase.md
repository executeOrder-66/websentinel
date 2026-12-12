# WebSentinel — Download Checks Phase (does the file that arrived match its name and address?)

**Date:** 2026-10-26
**Status:** Accepted 2026-10-26 by the maintainer ("approved"), as
drafted. The draft was revised the same day to add tab attribution, at the
maintainer's request ("add the tab attribution").

It rests on Lessons 10.13.1 ("Browser Download Architecture") and
10.13.2 ("Contextual Download Analysis"), read in full 2026-10-26.
- Lesson 10.13.1 measured what an extension can learn about a download and
  what the permission costs.
- Lesson 10.13.2 built a download check for the course's codebase and
  measured it in Chromium 141.

The lessons are authoritative for what they measured. This record
recommends a smaller design than Lesson 10.13.2's, and §3 says where and
why. Nothing here has been measured in Brave yet.

---

## 1. What it is

When a download finishes, WebSentinel compares the file that arrived with
two things that suggested what it would be:
- **the address it was downloaded from**, such as a link to
  `…/video.mp4` that delivers `player.exe`;
- **the first extension in a double extension**, such as a file saved as
  `report.pdf.exe`.

When a program, script, shortcut or disk image arrives where a document,
image, audio/video file or archive was suggested, the popup's Downloads
section shows a finding. When exactly one tab had a click or key press in
the 5 seconds before the download started, the finding also appears in
that page's own scan (§4a). Either alone is ordinary: a link to `/download?id=7` that
delivers `setup.exe` promised nothing and gets no finding (Lesson 10.13.2
§5, the T26 case).

**What WebSentinel can see today, and why this adds to it.** The page scan
already flags a link whose own name has a double extension
(`download-indicator-link`, decision 0008). It reads only the link, and
Lesson 10.13.1 §7 measured where that falls short: the server names the
file, so a link to `video.mp4` that delivers `player.exe` gives the page a
`.mp4` hint. Only the browser sees what arrived.

**What it never does:** open, cancel, pause, delete or block a download
(Lesson 10.13.1 §13: not in Chapter 10.13). It doesn't check what the
file does.

---

## 2. What the lessons measured, which this rests on

Chromium 141, headless, through the raw DevTools protocol:
- **The API is one switch.** The `downloads` permission covers the whole
  API, including `cancel`, `erase` and `removeFile`, and shows "Manage your
  downloads." It's undefined in content scripts (Lesson 10.13.1 §4).
- **The name comes late.** `filename` is `""` at `onCreated` and arrives
  in a later change, and `mime` can change after creation. A finished
  download has `state: "complete"` (§5).
- **`onDeterminingFilename` holds the download** for as long as its
  listener takes, so a watcher must not use it (§5).
- **A stopped worker wakes for a download event** with empty memory, so
  listeners go at the top level (§5).
- **The address isn't the file.** For a path ending `video.mp4` whose
  server named the file `player.exe`, the URL said `.mp4` and the saved
  name `.exe` (§6). Chrome's `danger` was `"safe"` for that file, so
  `danger` isn't a verdict (§6).
- **The file-type table** (Lesson 10.13.2 §4) is already in
  `detection/download-indicator-rule.js`, without `com` and `app`, which
  are also top-level domains.
- **Medium, not high** (Lesson 10.13.2 §5): the evidence is a mismatch
  between a name and a type, and nothing observes what the file does.
- **What it misses** (§5, §9):
  - a request that promised nothing, such as a path with no extension;
  - a server that legitimately answers a `.zip` path with an installer,
    which would be flagged;
  - the type table is partial and partly single-sourced.

**Read 2026-10-26, Chrome for Developers:**
- **Optional permissions.** `downloads` isn't on the permissions
  reference's list of those that "can not be specified as optional".
  Requests "must be requested from inside a user gesture". `onAdded` and
  `onRemoved` report changes. And "Chrome won't disable it for your users
  if the upgrade adds optional rather than required permissions."
- **`DownloadItem.url`:** "The absolute URL that this download initiated
  from, before any redirects."
- **`downloads.show(id)`:** "Show the downloaded file in its folder in a
  file manager." Only `open()` needs `downloads.open`, and a user gesture.
- **The downloads reference:** "You must declare the "downloads"
  permission in the extension manifest to use this API." The permissions
  reference names no permission for `chrome.permissions` itself.

---

## 3. Where this differs from Lesson 10.13.2, and why

| Lesson 10.13.2 | Recommended here | Why |
| --- | --- | --- |
| `downloads` **required**, with the lesson's own caution: don't ship before a reader exists, or make it optional (its §8) | **Optional**, turned on from the settings page (§4) | Minimum permissions (hard boundary 3). Off by default, the install asks for nothing new, and only people who want the check grant "Manage your downloads." |
| What the request promised comes from a **page-side recorder**: a new `document_start` content script on every page, and the worker **asks every open tab** when a download starts | From the **download's own address** (`DownloadItem.url`), read once in the worker, reduced to a category and dropped | No new content script, and no messages to tabs. It also works where the lesson's route failed or couldn't reach: a server slower than 5 s, several busy tabs (T9's mismatch was missed with four pages open), and downloads started by hidden iframes |
| **Context labels** (`user-input`, `script-only`, …) are stored, read by no rule and shown nowhere | **Not collected** | Minimum data. The lesson kept them for a dashboard that doesn't exist, and found they can't tell a landing page from a drive-by (its §5) |
| Records are written at `complete` **or** `interrupted`, and a resumed download is missed (its §9) | **At `complete` only** | One check per file that exists. An interrupted download that resumes is checked when it finishes |
| **Which tab:** the worker asks every open tab when a download starts, and a tab counts when exactly one had trusted input in the last 5 s | **The same question and the same rule** (§4a), answered by the click recorder WebSentinel already runs on every page (`scanner/new-tab-observer.js`) | Used only to place the finding in that page's scan. The check itself doesn't depend on it |
| A record of eight labels per download, **no reader** | Only findings are kept, with a count of downloads checked, and **the popup shows them** (§5) | The lesson's own concern: data collected and never shown is hard to justify |

**What the lesson's route still adds here, and what it doesn't.** The tab
question is kept (§4a). Its other two outputs are not: the four context
labels, which the lesson found can't tell an ordinary "your download will
start shortly" page from one that starts downloads unasked, and the
`download` attribute's promise, below.

**What the address route misses that the lesson's catches.** A same-origin
`<a href="/get?id=1" download="report.pdf">` whose server renames the file
`report.exe`. The address promises nothing, and the lesson read the
promise from the `download` attribute. The saved name has no double
extension, so neither signal fires. Accepted as a gap: it needs a page
whose own markup promises a document and a server that overrides it.

**Reading the address.** `url` can hold a query with tokens. It's read in
the worker when the download finishes, and only its path's last extension
is kept, as a category. It's never stored, logged or sent anywhere. The
same holds for the file name, as in the lesson (its §7, "The name is read
once").

---

## 4. Turning it on and off

**Settings page, a new "Downloads" section:**
- **"Check finished downloads"**, off by default. Pressing it calls
  `chrome.permissions.request({ permissions: ["downloads"] })`, inside the
  click. Brave then shows its own prompt.
- **The text above the switch says what the prompt will say, and what
  WebSentinel does with it:** "Brave will ask to let WebSentinel "Manage
  your downloads". WebSentinel only reads each finished download's address
  and file name, once, to compare their file types. It never opens,
  cancels or deletes a download."
- **Turning it off** removes the permission (`chrome.permissions.remove`)
  and clears what was kept.

**Note (2026-12-09):** decision 0050 (flag F39) changed the sentence above
the switch to "Turning this on asks your browser to let WebSentinel
"Manage your downloads". Your browser may ask you to allow it." It named
Brave in every browser, and the browser doesn't ask again after a
turn-off: `permissions.remove()` keeps the grant (Chromium's code).

**Why the settings page and not the popup:** a permission prompt takes
focus, and a popup closes when it loses focus. Whether the request's
answer then still arrives wasn't checked. The settings page is a tab.

**Note (2026-12-09):** decision 0051 put the switch in the popup too, at
the maintainer's request, the settings page keeping its own. Checked with
the maintainer in Brave: a request from the popup closes it, the prompt
stays, and Allow grants the permission. The popup shows "On" when it's
opened again. After a turn-off there's no prompt, so the popup stays open.
The popup's Off line is now "Off. Turn it on to check each finished
download's file type. Your browser may ask you to allow it.", and its
Settings button is the popup's one, beside "Open dashboard".

**The worker:**
- registers its listener at the top level when `chrome.downloads` exists,
  as Lesson 10.13.1 §5 requires;
- registers it on `permissions.onAdded`, so it works without a restart;
- clears the records on `permissions.onRemoved`.

---

## 4a. Which page started it

**When a download starts** (`onCreated`), the worker asks each open tab's
top frame one question, as Lesson 10.13.2 §3 does: was there a click or key
press on this page in the last 5 seconds?
- **The answer comes from the click recorder WebSentinel already runs** on
  every page from the moment it starts loading
  (`scanner/new-tab-observer.js`, decision 0004): trusted presses only,
  never a key or any text.
- **A tab answers only when it had one.** It sends how long ago it was, in
  ms, what was pressed (the tag name, as the new-tab finding already
  uses), and when the page started (`performance.timeOrigin`, which the
  blocking panel already reads). Other tabs answer nothing.
- **As in the lesson:**
  - active tabs are asked first;
  - at most 50 tabs;
  - each answer waits at most 500 ms;
  - private-window tabs aren't asked.
- **Exactly one tab must answer** for the download to be placed. With none,
  or more than one, it isn't.

**What's kept until the download finishes:** the download's id, the tab's
id, the page's start time, and that press's age and tag. It's kept in
`chrome.storage.session`, because the worker can stop in between (Lesson
10.13.1 §5), and dropped when the download finishes.

**Where it shows:** the next scan of that same page, in that tab, includes
the finding, which then counts in the page's risk score like any other
finding. The scan reply carries the page's start time, so a page that has
since been replaced by another doesn't get it. One more reason is added:
"It started within {120} ms of a click on {a link} on this page." That's
timing, not cause (decision 0008 rule 3), as the new-tab finding words it.

**When it can't place a download,** the finding is in the Downloads section
only. The lesson measured the common cases:
- **A "your download will start shortly" page.** It's a new page, and it
  has no click of its own (its L1–L3).
- **A server slower than 5 s** (its T18b).
- **Two tabs with recent clicks** (its "ambiguous" runs).
- **A download from the address bar or another extension.**

**What it can get wrong** (its T4 and T20):
- A page that starts a download on the next click anywhere gets that
  click.
- So does a hidden frame that starts a download right after a click.

The reason says only that a click came first, never that it started the
download.

---

## 5. What the person sees

**A "Downloads" section in the popup,** after "Blocked sites":

| State | Line |
| --- | --- |
| Off | "Off. Turn it on in settings to check each finished download's file type." and a Settings button |
| On, nothing finished yet | "On. No downloads have finished since the browser started." |
| On, none matched | "Checked 3 downloads since the browser started. None was a different kind of file than its name or address suggested. That doesn't mean they're safe." |
| A finding | One entry per finding: the name, the severity badge, the reasons, "Finished at 14:32", and **Show in folder** when the file still exists (`downloads.show`) |

**Amended 2026-10-26, from Phase 20's Brave check:**
- **"Since the browser started" was wrong in three cases.** The count is
  kept in session storage, and "The storage is cleared if the extension
  is disabled, reloaded, updated, and when the browser restarts"
  (developer.chrome.com, the `chrome.storage` reference). Turning the
  checks off empties it too (`clearDownloadChecks`). The Brave check
  showed it: WebSentinel had just been reloaded, and the count was 0.
- **"Finished" said more than the count.** A download from a private
  window finishes but isn't checked.
- **The lines now say:**

  | State | Line |
  | --- | --- |
  | On, nothing checked yet | "On. No download has been checked since the browser or WebSentinel last started, or the checks were turned on." |
  | On, none matched | "Checked 3 downloads since the browser or WebSentinel last started, or the checks were turned on. None was a different kind of file than its name or address suggested. That doesn't mean they're safe." |

- **One sentence for both pages.** `describeDownloadChecks()` in
  `popup/presentation.js` builds it, for the popup and the dashboard.

**No file name is shown or kept.** The finding names extensions from the
fixed table only (".mp4", ".exe"), and the time. "Show in folder" lets the
person find the file in their own file manager. A page can't write
anything that reaches the popup.

**The Downloads section lists every finding,** placed on a page or not.
One placed on a page also appears in that page's scan (§4a), and only
there does it count in a risk score. One that isn't placed counts in no
page's score.

**Finding name** (decision 0008): "Downloaded file doesn't match its name
or address", type `download-type-mismatch` (the lesson's name). Medium.

**Reasons:**

| When | Reason |
| --- | --- |
| In the page's scan only, first | It started within {120} ms of a click on {a link} on this page. (Or "of a key press on this page".) |
| The address promised another kind of file | The download's address ends in ".{mp4}", which is {an audio or video file}, but the file that arrived ends in ".{exe}", which is {a program or installer}. |
| Double extension | The file that arrived ends in ".{exe}", which is {a program or installer}, though the ".{pdf}" before it makes it look like {a document}. |
| Always, last | WebSentinel didn't open the file or check what it does. |

**Context line:** "A program named or linked like a document is a common
way to get one opened by mistake."

---

## 6. Data, permissions and the hard boundaries

**Kept, in `chrome.storage.session`** (in memory, cleared when the
browser closes):
- the number of downloads checked;
- for each finding, at most 20: the browser's download id (a small
  integer, for "Show in folder"), the time it finished, and the finding;
- for a download placed on a page: the tab's id, the page's start time,
  and the press's age and tag, while the download runs and, if there's a
  finding, with the finding.

Never kept: a file name, a path, an address, a MIME type, Chrome's
`danger` label, or a page's address or site. Private-window downloads are
skipped (`item.incognito`).

**The hard boundaries:**
1. **Secrets:** nothing typed is read. An address's query is never kept.
2. **Local only:** nothing leaves the browser. The question to the tabs
   carries nothing, and a tab's answer is an age, a tag and a time.
3. **Minimum data and permissions:**
   - `optional_permissions: ["downloads"]` is the only manifest change,
     recorded in `docs/architecture.md`'s ledger;
   - the API calls used are `onChanged`, `search` and `show`. Never
     `onDeterminingFilename`, `open`, `cancel`, `pause`, `erase`,
     `removeFile` or `download`.
4. **Claims:** the reasons say what the address and the file's name
   showed, and the last line says what wasn't checked.

---

## 7. Testing

**Unit tests (Node, with a fake `chrome.downloads`):**
- **The rule:**
  - both signals and each reason;
  - no finding for a risky file with no promise, a promise kept, or a
    `data:`/`blob:` address;
  - `x.constructor`, `com` and `app`;
  - Chrome's `name (1).exe` copy naming;
  - a banned-word check over every reason.
- **Which page (§4a):**
  - a tab answers only with a trusted press in the last 5 s;
  - exactly one answering tab places the download, and none or two don't;
  - active tabs first, the cap and the timeout;
  - the pending entry survives a worker restart and is dropped when the
    download finishes;
  - the scan shows the finding only for the same tab and the same page
    start time, and counts it in that page's score.
- **The worker:**
  - only `complete` is acted on;
  - private-window items are skipped;
  - listeners registered at start and on `onAdded`, once each;
  - records cleared on `onRemoved`;
  - the cap of 20.
- **Privacy:** a hostile item, with a path under a user's account folder,
  an address with a token, a MIME type and markup, leaves none of its
  strings in storage, messages or the console.
- **Settings and popup:**
  - the switch and each popup state;
  - "Show in folder" only when the file exists.

Mutation checks on each guard, as for every phase.

**The fixture:** `tests/fixtures/download-page.html` with
`download-cases.js`, on the plain fixture server.
- **How:** the saved names come from `download` attributes on same-origin
  links, so the repository holds no file with a program's extension. Every
  served file is short text.
- **Cases:**
  - `files/sample.mp4` saved as `player.exe`, a mismatch;
  - `files/sample.txt` saved as `report.pdf.exe`, a double extension;
  - a link with no extension in its path saved as `setup.exe`, nothing;
  - `files/sample.jpg` saved as `photo.jpg`, nothing.
- **Brave may hold a `.exe` download** as dangerous until "Keep" is
  pressed. The check runs when it completes.
- **Placing it on a page:** after a case, scan the fixture page. Its
  finding should be there, with "It started within … ms of a click on a
  link on this page." The same case with a second tab clicked within 5
  seconds should appear in the Downloads section only.

---

## 8. Open questions, settled by measurement in Brave

- **The prompt:** what Brave's optional-permission prompt says, and that
  turning the switch off removes the permission.
- **After a grant:** whether the listener works at once, and after the
  worker stops and the browser restarts.
- **The values:** `url` and `filename` at `complete`, for the fixture's
  cases, and Brave's handling of the `.exe` names.
- **Show in folder:** that it shows the file, and is hidden once the file
  is deleted.
- **Placing it:** how long after the click Brave reports the download
  (the lesson measured 10–32 ms in Chromium for a link).

**Measured in Brave, 2026-10-26** (`docs/phases.md` has the full record):
- **After a grant:** the check worked at once, with no restart, so
  `permissions.onAdded` registering the listeners in the running worker
  works. It still worked after restarting Brave (reported).
- **The values:** `url` and `filename` gave the expected findings for
  all four cases, the two findings placed on the fixture page.
- **`.exe` names:** Brave didn't warn about or hold them.
- **Not recorded:** the prompt's wording and the click-to-download time.
  Show in folder and a deleted file were reported working, not shown.

---

## 9. Alternatives, not recommended

- **B, the lesson's design:** a required permission, a separate page
  recorder, the tab query and stored context labels. More code and more
  data, for the `download`-attribute case in §3.
- **No tab attribution** (the draft before this revision): no question to
  the tabs, and findings in the Downloads section only.
- **C, required permission with this design:** the install would ask
  everyone for "Manage your downloads".
- **D, show the file name in the popup,** read live and never stored. The
  person would see which download it is. But the name is page- and
  server-chosen text, and "Show in folder" answers the same question.

---

## 10. Still out of scope

- **Blocking, cancelling, pausing or opening a download.** Lesson 10.13.1
  §13 left it out, and decision 0001 §2 limits blocking to what the person
  adds.
- **Context labels and a separate page-side recorder** (§3). The tab
  question in §4a uses the existing click recorder.
- **Checking file contents, or Chrome's `danger` label.**
- **The `download` attribute's promise** (§3).
- **Activity events** (Chapter 10.10).

---

## Build notes, 2026-10-26

- **The file-type table moved** from `detection/download-indicator-rule.js`
  to `detection/file-types.js`, shared by both rules. The link rule's
  behaviour is unchanged, and its tests pass as they were.
- **Files:**
  - `downloads/download-watch.js`, the worker's side;
  - `detection/download-type-mismatch-rule.js`;
  - `scanner/download-press-reply.js`, the page's answer, in the
    `document_start` entry after the click recorder;
  - `popup/downloads-line.js`;
  - `settings/download-setting.js`.
- **The scan reply carries the page's start time** (`performance.timeOrigin`)
  beside its observations, and the worker adds the downloads placed on
  that page. A reply without it gets none.
- **What was pressed, in the press reason,** is the link or form control on
  the press's path if there was one, else the pressed element. So a click
  on text inside a link reads "a click on a link".
- **A completed download is checked once.** Later changes to it, such as
  its file being deleted, don't count it again.
- **The double-extension fixture case links to the extensionless file.** A
  `.txt` address is itself a promise, so linking to `sample.txt` raised
  both signals.
- **Tests:** 741 pass. 37 of 37 mutation checks caught, after two tests
  were added for the two that first survived:
  - a risky inner extension in front of a risky last one;
  - a later change to a completed download.

---

## Sources

- **The curriculum:**
  - Lesson 10.13.1 §3 ("What Extensions Can Observe"), §4 ("Download
    Permissions"), §5 ("Download Events"), §6 ("File Metadata"), §7 ("What
    WebSentinel Can See Today") and §13 ("WebSentinel Connection");
  - Lesson 10.13.2 §1, §4 to §9, from "File Type" to "Limitations".

  The measurements cited are the lessons' own, in Chromium 141 headless.
- **Chrome for Developers, read 2026-10-26:** the `chrome.downloads` and
  `chrome.permissions` references, and the Permissions list ("downloads":
  "Manage your downloads.").
- **Decisions:**
  - 0001 §2 (blocking only what the person adds);
  - 0005 (the popup's sections);
  - 0008 (wording);
  - 0010 (the settings page).
- **Code read 2026-10-26:**
  - `detection/download-indicator-rule.js` (the type table,
    `describeFileKind()`);
  - `scanner/new-tab-observer.js` (`lastPressOnThisPage()`);
  - the worker's `blockingTarget()` and `content/content.js` (the page's
    start time).
