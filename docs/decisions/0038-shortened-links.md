# WebSentinel — Shortened Links (MVP line 6)

**Date:** 2026-11-27
**Status:** Accepted 2026-11-27 by the maintainer ("go with A for all
five"): PeterDaveHello/url-shorteners' list as published, companies' short
domains reported too, Low, a finding of its own, and the lab's `s1` to `s4`
left without it. The maintainer had asked for it next ("start MVP line
6"), fifth in decision 0034 §5's order.

**What's open.** Release 1.0.0's checklist (`docs/release-1.0.0.md` §3),
line 6, "Shortened URL detection": "Not met. No code does it. The
text-mismatch rule names shorteners only in a comment, as an innocent
cause." The project proposal lists "Shortened URLs" among the suspicious URL
characteristics, and "Destination obscured by a shortened URL" among its
example explanations. Lesson 11.2.1 §6 ("What the Scan Does Not Say")
records the gap: "No signal for a shortened address, and no resolution",
from the links fixture's `s1` to `s4`.

**Why it needs a decision:** a new finding, a list of hosts bundled from
outside the project under its own licence, and new words.

---

## 1. What WebSentinel sees of short links now

- **Each link's address,** parsed and without credentials, query or
  fragment (`scanner/link-scanner.js`): its host and path are there for a
  rule to read. Nothing says "short".
- **Nothing follows a link.** A short address's destination is known only
  to the service, so learning it means asking the service. Lesson 11.2.1
  §5 ("Shortened URL Simulation") measured that a scan makes no request
  (0 requests to the lab's short routes in 5 of 5 scans) and reasoned that
  resolving would tell the service the link was seen. Hard boundary 2
  rules it out: no browsing activity or address goes to a third party. So
  WebSentinel can recognise a short link only by its host, from a list it
  carries.
- **The lab's short links,** `s1` to `s4` in `tests/fixtures/links-page.html`,
  are on `go.localhost`, a reserved name `tests/serve.js` answers. No real
  list holds it.

## 2. What was measured

**The list.** PeterDaveHello/url-shorteners
(https://github.com/PeterDaveHello/url-shorteners), read 2026-11-27:
- described as "A comprehensive, high-quality URL shorteners domain list
  for whitelist/allowlist or blacklist/blocklist purposes, utilized by
  NextDNS, ControlD, RethinkDNS, dnslow.me, and other OSINT projects";
- licence: Creative Commons Attribution-ShareAlike 4.0 International (its
  `LICENSE` file and the list's own header);
- the `list` file, as of commit `c0993928ba85` (2026-09-06): 1,454 domains,
  one per line, every line a plain lowercase domain. Entries found to be
  false or no longer working move to a second file, `inactive` (1,140
  entries), per the README;
- it gives no criteria for adding a domain, and doesn't tell general
  services from a company's own short domain. It holds `bit.ly`,
  `tinyurl.com`, `t.co`, `ow.ly`, `is.gd`, `rb.gy` and the like, and also
  `youtu.be`, `amzn.to`, `cnn.it`, `nyti.ms`, `aka.ms`, `apple.co`, and
  links to chats and invitations: `t.me` (Telegram), `wa.me` (WhatsApp),
  `discord.gg`. Of 11 large sites' own domains tried (`google.com`,
  `facebook.com`, `twitter.com`, `x.com`, `linkedin.com`, `medium.com`,
  `github.com`, `github.io`, `youtube.com`, `amazon.com`,
  `go.microsoft.com`), none is on it.

**Real pages.** On 2026-11-27, in headed Brave 1.98.62 with WebSentinel
loaded (its blocking on), a throwaway profile, the front pages of 25 sites
read 9 seconds after loading, every link's address read in the page and
nothing followed:

| What | Found |
| --- | --- |
| Pages | 25: §2 of decision 0037's 15, and news.ycombinator.com, github.com/trending, theverge.com, techcrunch.com, npr.org, aljazeera.com, washingtonpost.com, medium.com, producthunt.com, usatoday.com |
| http(s) links | 9,596 |
| Links to a host on the list | 3: two `cnn.it` on edition.cnn.com, one `amzn.to` on forbes.com |
| Of those, by a subdomain only, or with no path | 0 |

So:
- **On front pages, short links are rare,** and the three seen were company
  short domains, each to its own company's pages (CNN's on CNN, Amazon's on
  Forbes), as far as the host says.
- **Not measured:** where short links are common (social posts, video
  descriptions, newsletters, messages), pages behind a sign-in, and
  Chrome.

## 3. The change, and the maintainer's choices

**The list is bundled, never fetched by the extension** (as the filter
lists are, decision 0005 and §6's 2026-10-20 amendment): a converter in
`tools/` writes the hosts into a module the worker imports, with the
source, the version and the licence in its header, and a script run on
the maintainer's machine downloads a newer list and converts it. A licence
file beside it credits the source and states the licence and the changes,
as `extension/blocking/LICENSE-filter-lists.md` does.

**A new finding, "Link goes through a link shortener"** (detection, a link
rule, so Inspect Mode runs it on a selected link too). A link is reported
when:
- its address is http(s), and its host is a listed domain or a subdomain
  of one (`www.bit.ly` too);
- its path holds more than "/": a link to a service's own home page isn't
  a short link;
- its host isn't the page's, a subdomain of it or its parent
  (`detection/host-relations.js`): a service's own links on its own site
  aren't reported.

Proposed words (decision 0008), with Low as 3c recommends:
- **Label:** "Link goes through a link shortener".
- **Reason:** "The link goes to cnn.it, which is on a public list of
  link-shortening services. Its address doesn't name the page it leads to."
  For `t.me/<channel>` or `wa.me/<number>` the address names a channel or a
  number, though not a page; the second sentence holds for those too.
- **Context:** "A short link takes you on to another address, which you
  see only once it opens. They're common in social posts and newsletters,
  and companies use their own; they can also hide a page you wouldn't
  otherwise trust. WebSentinel doesn't open a short link to see where it
  goes: that would tell the service you'd seen it."

The choices:
- **3a, the list:**
  - **A (recommended): PeterDaveHello/url-shorteners' `list`, as
    published,** bundled under CC BY-SA 4.0 with its credit, refreshed on
    the maintainer's machine. It's kept up by others, used by DNS
    services, and moves false entries out. It includes chat and invitation
    links (`t.me`, `wa.me`, `discord.gg`) and company short domains, and we
    don't edit it;
  - **B: a short list we keep,** the general-purpose services only, each
    checked on its own site. Fewer findings, and nothing outside the
    project, but ours to keep up, and "general-purpose" is our judgment.
- **3b, company short domains** (`cnn.it`, `amzn.to`, `youtu.be`):
  - **A (recommended): reported like any other.** The address still doesn't
    name the page, and the reason names the short domain, so the reader can
    see whose it is. WebSentinel can't tell from the host which company a
    short domain belongs to: `cnn.it` and `cnn.com` aren't related by the
    host comparison;
  - **B: left out,** which needs a hand-kept list of which short domains are
    companies' own, and of their sites.
- **3c, the level:**
  - **A (recommended): Low.** A short link hides where it leads; on its own
    it says nothing about that place. The proposal's example shows short
    links in its lowest colour;
  - **B: Medium.**
- **3d, its own finding or a signal:**
  - **A (recommended): its own finding,** as above;
  - **B: a signal of "Unusual link address",** which says the address's
    structure is odd. A short link's structure isn't.
- **3e, the lab's `s1` to `s4`:**
  - **A (recommended): they stay without the finding,** as `f6` and `f9` did
    for decision 0037: `go.localhost` isn't a link-shortening service. The
    Node tests use the real list. The Brave check uses a page served from
    my scratch space on `127.0.0.1:19311`, not a fixture, with addresses on
    real services that are never opened (the scan sends nothing, as
    Lesson 11.2.1 §5 measured; whether the browser itself looks up the
    names on a page wasn't checked), and a real page that has one;
  - **B: `go.localhost` is added to the bundled list,** marked as the lab's,
    so `s1` to `s4` are reported in the fixture. A reserved name can't point
    off this machine, but a test name ships in real data.

**Unchanged:** the other link rules, the link scanner, the popup's and
panel's layout. The text-mismatch rule's comment that names shorteners as
an innocent cause of a mismatch stays true.

## 4. Hard boundaries

1. **Secrets:** nothing new is read. The rule reads the host and path the
   scanner already keeps.
2. **Local-first:** nothing is sent. No short link is resolved, opened or
   asked about, and the extension never downloads the list.
3. **Permissions:** none added.
4. **Claims:** the reason says the host is on a public list and the address
   doesn't name the page; never that the link is harmful, nor where it goes.

## 5. Testing

- **Node:**
  - the converter: comments and blank lines skipped, case folded, duplicates
    and anything not a plain domain refused, and its output loads;
  - the rule at each edge: a listed host, a subdomain, `www.`, a host that
    only ends in a listed name without a dot (`notbit.ly`), no path, `/`
    alone, a related page host, a non-http(s) address, credentials before
    the host, a port, and the list's own entries round-tripped;
  - every fixture page's scan unchanged, the links fixture's `s1` to `s4`
    included (3e A).
- **Predictions hashed first,** a control on `main`'s files, and mutation
  checks.
- **Measured again** with the built code on the same 25 front pages: the
  finding only where a listed host was found (CNN's and Forbes', if still
  there).
- **Brave:** the scratch page by page scan and in Inspect Mode, and a real
  page with a short link.

## 6. Not in it

- **Resolving a short link** in any way, or a request to any service.
- **Redirects a page makes** (same-tab navigation pairing: out of scope,
  decision 0004 and `CLAUDE.md`).
- **Short links in text** that isn't a link's address, and links a script
  opens.
- **A short domain the list doesn't have,** or recognising one by its
  shape (a short host and a code-like path): guessing, and the list's
  `inactive` file shows how often such guesses go wrong.

## Build notes, 2026-11-27

- **The change, as §3** (3a A to 3e A):
  - `tools/shortener-list/sources/url-shorteners.txt`: the list as
    downloaded, byte for byte (SHA-256 beginning `60db5c2034b8fff2`);
    `tools/shortener-list/convert.js` writes its 1,454 domains, lowercased,
    sorted and without duplicates, into `extension/detection/shortener-hosts.js`
    (20 KB, in the worker only), and stops on any line that isn't a plain
    domain of two labels or more; `tools/shortener-list/refresh.js`
    downloads it on the maintainer's machine, checks its header, its lines
    and its size, and when its SHA-256 differs writes the source, the
    module and the notice's date and digest, or puts all three back;
  - `extension/detection/LICENSE-shortener-hosts.md`: the source, the
    credit ("the PeterDaveHello/url-shorteners project and its
    contributors"), CC BY-SA 4.0, and the changes (comments left out,
    nothing added, removed or edited), as for the filter lists;
  - `detection/shortened-link-rule.js`, the fifth of `LINK_RULES`, so Inspect
    Mode runs it on a selected link too. The label and the reason are §3's.
- **One change from §3's words:** the context line. The reports allow 300
  characters of their own words for a finding's name and its line together
  (`models/report.js`), and §3's line made 351, so the report builder
  refused the Findings section and the Session Activity report came out
  empty (a test caught it on the first run). Now, 293 with the name: "A
  short link takes you on to an address you see only once it opens.
  They're common in posts and newsletters, and companies use their own;
  they can also hide a page you wouldn't trust. WebSentinel doesn't open
  one, which would tell the service you'd seen it."
- **One change outside §3, which it needed:** a report section may now hold
  100 facts, not 80 (`MAX_FACTS_PER_SECTION`, `models/report.js`). Decision
  0014 sized the limit from the largest Findings section the reader can
  give, every kind of finding at every level, unknown ones included; a
  fourteenth kind made it 83, and the report model refused it, so a stored
  record holding odd levels or types would have left the Session Activity
  report empty. 100 leaves room for three more kinds. The notes limit, 16,
  holds 15 now (one more kind fits), and the 20 sections a Page Scan Report
  may have hold 18. A test now writes that largest section as plain text,
  Markdown and PDF.
- **Tests:** 24 new: the rule (11), the list's tools (11, on scratch copies,
  nothing downloaded), the links fixture (1: `s1` to `s5`, on
  `go.localhost`, get no finding) and the worker (1). In
  `tests/report-builders.test.js` the finding-type count is 14, and the
  largest section's test also writes it in the three formats (added after
  the predictions).
- **Predictions,** hashed before the first run (SHA-256 of the predictions
  beginning `5a18f558`, 2026-11-27 15:11 UTC):
  - **with the change:** 1872 tests, all predicted to pass; 1870 passed. The
    two failures were the faults above, the context line's length (both
    report-builder tests) and, once it was shortened, the 80 facts (one).
    After both fixes, 1872 pass;
  - **positive control** (`main`'s whole tree, this branch's tests): the 5
    predicted failures and nothing else;
  - **mutation checks,** each on a scratch copy, with a 3-minute limit: 16
    of 16 caught, 15 by exactly the predicted tests. Matching by the end of
    the host with no dot boundary failed 2, not 1: it also returns the
    wrong entry for some of the list's own hosts.
- **Measured again** with the built code (headed Brave 1.98.62, a throwaway
  profile, scans asked for from inside the real popup, the stored record
  read from the worker), as predicted:
  - **the 25 front pages of §2:** "Link goes through a link shortener" on
    two, edition.cnn.com (Low, 2 parts, `cnn.it`) and forbes.com (Low, 1
    part, `amzn.to`), and on no other. Other findings on the pages are
    other rules': "Unusual link address" on en.wikipedia.org and
    dailymail.com, as in decision 0037's measurement; on the ten pages
    added here, findings of the text, opener and notification rules, with no
    run before this change to compare them with;
  - **the scratch page** (`short-links-server.mjs`, 127.0.0.1:19311, links
    never opened): "Link goes through a link shortener", Low, 5 parts,
    10/100 and nothing else; the reasons named `bit.ly`, `tinyurl.com`,
    `www.bit.ly`, `amzn.to` and `wa.me`, in that order; `bit.ly/`,
    `bit.ly.example` and `www.example.com` weren't reported. The server saw
    one request, for the page.
- **Left for release 1.0.4:** the README's "Known limitations" and its count
  of MVP lines, and the release checklist's lines 6 and 10.
- **Not verified:** the Brave check; Inspect Mode on a short link in Brave;
  whether the browser itself looks up the names on a page; pages where
  short links are common; Chrome.

## Brave check, 2026-11-27

By the maintainer, in Brave with this branch's extension reloaded, read from
screenshots:

- **The scratch page** (`http://127.0.0.1:19311/short-links.html`): the popup
  "Highest severity: Low", "Risk score: 10/100.", "Link goes through a link
  shortener", "Low · 5 parts of the page". The full report: "Checked 25
  parts of the page, including 8 links, 0 buttons, 0 forms and 0 embedded
  frames.", the context line as built, and the five reasons word for word,
  naming `bit.ly`, `tinyurl.com`, `www.bit.ly`, `amzn.to` and `wa.me` in
  that order.
- **Inspect Mode on the scratch page:** a press on "A general service"
  selected the link and the page stayed; the side panel showed `<a>` "A
  general service", "Link goes through a link shortener" (Low) with its
  reason, and "A different site" `bit.ly/3AbCdEf`. A press on "A service's
  home page (not a short link)": no finding, "A different site" `bit.ly/`.
- **The lab's short group** (`links-page.html?group=short`): no findings,
  0/100, as before.
- **edition.cnn.com:** "Link goes through a link shortener", Low, 2 parts,
  10/100, with the reason naming `cnn.it` in the full report; the same with
  WebSentinel's blocking on for the site (3 requests blocked) and off.
- **bbc.com:** no findings, 0/100.
- **Not seen:** a Page Scan Report of these pages; Chrome.

## Sources

- PeterDaveHello/url-shorteners, https://github.com/PeterDaveHello/url-shorteners,
  its README and `LICENSE`, read 2026-11-27; the `list` and `inactive`
  files downloaded the same day (`list` SHA-256 beginning `60db5c2034b8fff2`,
  commit `c0993928ba85` of 2026-09-06).
- Lesson 11.2.1 §5 ("Shortened URL Simulation") and §6 ("What the Scan Does
  Not Say").
- The project proposal (`curriculum/WebSentinel_Revised_Project_Proposal.docx.txt`),
  its lists of characteristics and example explanations.
