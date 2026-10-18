# WebSentinel — Plain-Language Wording

**Date:** 2026-10-18
**Status:** Accepted 2026-10-18 by the maintainer, as written, with §7's context lines included.

The maintainer found the findings hard to read, in the popup as well as in
the Inspect Mode panel (`docs/phases.md`, 2026-10-18). This record proposes
new wording for everything a person reads: finding names, the reasons each
rule writes, the panel's labels, and the popup's and report's notes. It
changes words, not what is detected, how severe it is, or how the score
adds up.

---

## 1. Rules for every sentence

1. **Everyday words first.** "Link address", "site", "file", "form field",
   "click". A technical term appears only in brackets after the plain one,
   for those who want it: "an unusual port (8443)", "rel=\"opener\"".
2. **Describe what was seen, never judge.** CLAUDE.md hard boundary #4
   stands. No "safe", "malicious", "dangerous", "scam" or "attack" about a
   page or element. The empty result keeps its caveat: "That doesn't mean
   the page is safe."
3. **Timing, not cause.** Lesson 10.14.2 §7: never "caused" or "because"
   for something WebSentinel only saw happen after something else.
4. **Keep the evidence.** Every reason still names the host, file name,
   percentage, port or count it's based on. A plainer sentence that drops
   the evidence isn't more explainable.
5. **One idea per reason.** Short sentences.
6. **No tag names as words.** `<img>`, `<div>`, `<p>` become "an image",
   "a part of the page", "some text" (§4's table). The panel's Element
   section keeps the tag in code type, for those who want it.

The course's own copy precedent, "Possible Click Interception — Medium
concern — Why WebSentinel flagged this: …" (Lesson 7.2.1 §5), is the
same structure as below: name, severity, reasons.

---

## 2. Finding names

Shown in the popup, the report and the panel (`popup/presentation.js`).

| Finding | Now | Proposed |
| --- | --- | --- |
| `suspicious-url-structure` | Potentially suspicious URL structure | Unusual link address |
| `text-destination-mismatch` | Link text does not match its destination | Link text names a different site |
| `download-indicator-link` | Link appears download-related | Download with a misleading file name |
| `new-tab-opener-access` | New tab can reach back to this page | Link lets the new tab redirect this page |
| `unencrypted-form-submission` | Form's destination isn't encrypted | Form sends information unencrypted |
| `sensitive-form-other-host` | Sensitive form's destination is another host | Password or payment form sends to another site |
| `possible-click-interception` | Nearly invisible layer may catch clicks | Invisible layer may catch your clicks |
| `new-tab-after-press` | New tab opened after a press on this page | New tab opened right after a click |

---

## 3. Reasons

`{…}` marks a value filled in from the evidence.

### Unusual link address (`scanner/url-heuristics.js`, `detection/url-structure-rule.js`)

| Now | Proposed |
| --- | --- |
| The destination uses an IPv4 address as its hostname. | The link goes to a numeric address ({192.0.2.10}) instead of a named site. |
| The destination uses port {8443}. | The address names a port ({8443}), which ordinary site addresses usually don't. |
| The destination hostname is unusually long. | The site name is unusually long ({63} characters). |
| The hostname contains {6} labels. | The site name has {6} dot-separated parts. |
| The hostname contains a punycode label. | The site name is spelled with a special encoding (it contains "xn--"), which can make it look like a different site. |
| The destination uses the {javascript:} scheme. | The link isn't an ordinary web address: it starts with "{javascript:}". |
| The link runs script code when followed, rather than being an empty placeholder such as javascript:void(0). | Clicking it would run code on this page instead of opening a page. |

### Link text names a different site (`detection/text-destination-mismatch-rule.js`)

| Now | Proposed |
| --- | --- |
| The link text reads "{paypal.com}", but the destination host is "{evil.example}". | The link text says "{paypal.com}", but the link goes to {evil.example}. |

### Download with a misleading file name (`detection/download-indicator-rule.js`)

| Now | Proposed |
| --- | --- |
| The destination file name "{invoice.pdf.exe}" has two extensions: ".{pdf}" looks like {a document}, and ".{exe}" is for {a program or installer}. | The file name "{invoice.pdf.exe}" ends in ".{exe}", which is {a program or installer}, though the ".{pdf}" before it makes it look like {a document}. |

The "suggested file name" variant changes the same way.

### Link lets the new tab redirect this page (`detection/new-tab-opener-rule.js`)

| Now | Proposed |
| --- | --- |
| The link opens {partner.example} in a new tab with rel="opener", giving that page a window.opener reference back to this one. Browsers withhold that reference from target="_blank" links unless the page opts in like this. | The link opens {partner.example} in a new tab and lets that site change what this tab shows. Browsers block this by default; this page turned it back on (rel="opener"). |

"Change what this tab shows" is what `window.opener` allows a cross-origin
page to do (navigate the opener). It's the plain form of the reference the
current sentence names.

### Form sends information unencrypted (`detection/unencrypted-form-rule.js`)

| Now | Proposed |
| --- | --- |
| The form's action resolves to {collector.example} over http:, which is not encrypted. | The form sends what's typed into it to {collector.example} over an unencrypted connection (http:). |
| A submit button sends the form to {collector.example} over http:, which is not encrypted. | One of the form's buttons sends it to {collector.example} over an unencrypted connection (http:). |
| The form declares {a password field}. | The form has {a field marked for a password}. |

### Password or payment form sends to another site (`detection/sensitive-form-other-host-rule.js`)

| Now | Proposed |
| --- | --- |
| The form declares {a password field}, and its action resolves to "{collector.example}", not to this page's host "{localhost}". | The form has {a field marked for a password}, and it sends to {collector.example}, not to this site ({localhost}). |
| …and one of its submit buttons sends it to "{x}", not to… | …and one of its buttons sends it to {x}, not to this site ({y}). |

Field names (`detection/sensitive-fields.js`): "a field marked for a
password", "a field marked for a card number", "a field marked for a
one-time code". "Marked" keeps what "declares" was chosen for: the markup
says what the field is for. WebSentinel never reads what's in it.

### Invisible layer may catch your clicks (`detection/click-interception-rule.js`)

| Now | Proposed |
| --- | --- |
| An element of type "{div}" has {99}% of the visible page's area. | An element ({a part of the page}) is as large as {99}% of the visible page. |
| Its opacity is {0.02}, so it is nearly invisible. | It's almost fully see-through (opacity {0.02}). |
| Its opacity is 0, so it can't be seen. | It's fully see-through (opacity 0). |
| It is set to receive clicks: its pointer-events value is "{auto}". | It's set to receive clicks. |
| At the centre of {2 links and 2 buttons} on this page, the browser would send a click to this element instead. | Clicking the middle of {2 links and 2 buttons} on this page would hit this layer instead. |

The three-part description stays three reasons, so each signal still has
its own line. "As large as" keeps decision 0003 §5's point: it's the box's
area, which may lie partly off screen, not what it visibly covers.

### New tab opened right after a click (`detection/new-tab-after-press-rule.js`)

| Now | Proposed |
| --- | --- |
| A new tab opened within {35} ms of a press on an element of type "{img}" on this page. | A new tab opened within {35} ms of a click on {an image} on this page. |
| …a key press while an element of type "{body}" had focus… | …a key press on this page… |
| The press wasn't on a link or a form control. | That click wasn't on a link, button or form field. |
| The press was on a link that opens in the same tab. | That click was on a link that opens in this same tab. |
| This records the timing, not the cause, and WebSentinel doesn't read the new tab's address. | This shows only the timing, not what opened the tab. WebSentinel doesn't see the new tab's address. |

---

## 4. Element names

Used in the overlay and new-tab reasons, from the element's tag:

| Tag | Words |
| --- | --- |
| `a` | a link |
| `button`, `input type=submit/button` | a button |
| other `input`, `select`, `textarea` | a form field |
| `img`, `picture`, `svg` | an image |
| `video`, `audio` | a video or audio player |
| `iframe` | an embedded frame |
| `p`, `span`, `h1`–`h6`, `li`, `label` | some text |
| `body`, `html` | the page itself |
| anything else | a part of the page |

---

## 5. Inspect Mode panel

| Where | Now | Proposed |
| --- | --- | --- |
| Section | What WebSentinel's checks found | What WebSentinel found |
| Empty | None of WebSentinel's checks matched this element. That is not the same as the element being safe. | WebSentinel didn't find anything it checks for on this element. That doesn't mean it's safe. |
| Destination | Same origin as this page | This same site |
| | Different origin (cross-origin) | A different site |
| | Not a web address | Not an ordinary web address |
| | Couldn't be read as an address | The address couldn't be read |
| | This element has no destination WebSentinel can classify. | Clicking this doesn't lead anywhere WebSentinel can tell. |
| | This destination belongs to a link the selected element is inside, not the element itself. | This is where the link around it goes. |
| | This is where the button sends its form. | (unchanged) |
| | Query string and fragment not shown. | The part after "?" or "#" isn't shown: it can hold personal details. |
| | Download indicators: it has a download attribute, its path ends in .{zip}. | The link is marked as a download. The file ends in ".{zip}" ({an archive}). |
| | This link contains other controls; the page alone doesn't show which one a click activates. | This link has other buttons or links inside it, so it isn't clear which one a click would use. |

**Download notes for ordinary pages go away.** On Pirate Bay the panel
said "its path ends in .php", and on the fixture ".html": page addresses,
not downloads. The extension note is shown only for an extension in the
download rule's file-type table (programs, scripts, archives, disk images,
documents, media), with its kind in brackets. The download attribute note
stays.

**Observations** keep their values and get plain labels:

| Now | Proposed |
| --- | --- |
| Size | Size |
| Position on screen | Position on screen |
| Opacity | See-through (opacity): 1 = solid, 0 = invisible |
| Visibility | Visible: yes / no |
| CSS position | Placement: normal / fixed to the window / sticks while scrolling / placed over the page |
| z-index | Stacking order (z-index) |
| Pointer events | Receives clicks: yes / no |

"Same site" is shorthand for same origin: the same scheme, name and port.
`http:` and `https:` addresses of one site count as different, which is
what the classifier has always done.

---

## 6. Popup and report

| Where | Now | Proposed |
| --- | --- | --- |
| No findings | None of the patterns WebSentinel checks for were detected in this scan. That is not the same as the page being safe. | WebSentinel didn't find any of the patterns it checks for. That doesn't mean the page is safe. |
| Under the findings | These are patterns in the page's code, not proof of harm. The full report explains why each one was flagged. | These are things worth a closer look, not proof of harm. The full report explains each one. |
| Report counts | Observed {300} elements, {42} links, {7} buttons, {13} forms, {1} iframe. | Checked {300} parts of the page, including {42} links, {7} buttons, {13} forms and {1} embedded frame. |
| Report count line | Matched {3} elements on this page. | Found on {3} parts of this page. |
| Report note | WebSentinel reports patterns it can see in this page's code. A finding is a reason to look more closely, not proof of harm, and no findings is not the same as the page being safe. | WebSentinel reports patterns it can see in this page's code. A finding is a reason to look more closely, not proof of harm. No findings doesn't mean the page is safe. |
| Score explanation | Each finding type adds points once, according to its severity. The score is the total, capped at 100. | Each kind of finding adds points once, by severity: Low 10, Medium 25, High 40. The score is the total, capped at 100. |

The blocking panel and the error messages already read plainly and are
left as they are.

---

## 7. Optional: a line on why each kind of finding is worth a look

**Accepted** (the maintainer, 2026-10-18). Proposed as optional because it
goes beyond describing what was seen.
Each finding type could carry one fixed sentence of context, shown in the
report and the panel only. Every sentence says what such a pattern *can*
be used for, never what this one is:

| Finding | Context line |
| --- | --- |
| Unusual link address | Addresses like this can be used to disguise where a link goes, though some ordinary services use them too. |
| Link text names a different site | Links that show one site and go to another can be used to trick people into trusting the wrong page. |
| Download with a misleading file name | A program named to look like a document is a common way to get one opened by mistake. |
| Link lets the new tab redirect this page | A new tab with this access can quietly replace this page with another one while you're looking at the new tab. |
| Form sends information unencrypted | Anything sent unencrypted can be read by others on the same network. |
| Password or payment form sends to another site | A form can send details anywhere; this one sends them away from the site you're on. |
| Invisible layer may catch your clicks | A layer like this can make a click do something other than what you see. |
| New tab opened right after a click | Some pages open ad or pop-up tabs on any click. |

Accept with §7, or without it.

**Build notes, 2026-10-18.**
- **The panel's file-type note comes from the service worker.** Its
  `inspect-result` reply carries `fileKind`, from the download rule's
  table (`describeFileKind()`), because the table lives in the worker's
  modules, not in the content scripts.
- **Popup counts read "· 3 parts of the page",** the popup form of §6's
  "Found on 3 parts of this page."
- **The new-tab finding's report line reads "Seen for 2 new tabs."**
- **The fixtures' expected-popup notes describe the headline as two
  parts:** the badge "Highest severity: High" and "Risk score: 40/100."

---

## 8. What changes in the code, and what doesn't

- **Changed:** the strings in `popup/presentation.js`,
  `scanner/url-heuristics.js`, the eight rules and
  `detection/sensitive-fields.js`, `inspect/panel.js` and the popup and
  report notes. Also the tests that check those strings word for word, and
  the fixtures' expected text (`smoke-page.html`, `base-page.html` and the
  others).
- **Unchanged:** finding types, severities, scores, what each rule detects,
  the data collected, and the order of reasons.
- **The rules' tests keep their structure:** each still checks the exact
  sentence, now the new one.
- **Brave check:** the fixtures and a real-site rescan, reading every
  sentence as written.

---

## Sources

- CLAUDE.md hard boundary #4; Lesson 7.2.1 §5 (the copy precedent), §6
  (absence of a finding); Lesson 10.14.2 §7 (no causation); Lesson 10.11.3
  §5, via `detection/sensitive-fields.js` ("declares", not "contains");
  decision 0003 §5 (area, not coverage).
- `docs/phases.md`, 2026-10-18: the maintainer's request, and the `.php`
  and `.html` download notes seen on Pirate Bay and the fixture.
