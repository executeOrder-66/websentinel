// Presentation helpers shared by the popup (popup.js) and the full-report
// page (report/report.js), so the two always describe a finding the same
// way. Labels, wording, ordering, and how a page's own text is shown only:
// nothing here detects, scores, or decides severity -- those arrive with
// the Finding (CLAUDE.md: the popup presents; it does not scan, score, or
// detect).
//
// A classic script, loaded with a <script> tag before each page's own
// script; its functions are globals on that page. Inspect Mode's panel in
// the browser's side panel (inspect/side-panel.html, decision 0026) loads
// it too, so it words findings the same way.

// Human-readable labels for finding types. Falls back to the raw type
// string for any type not in this map, so a future finding type doesn't
// silently disappear or crash a page.
// Plain-language names (decision 0008 §2).
const FINDING_TYPE_LABELS = {
  "suspicious-url-structure": "Unusual link address",
  "text-destination-mismatch": "Link text names a different site",
  "download-indicator-link": "Download with a misleading file name",
  "new-tab-opener-access": "Link lets the new tab redirect this page",
  "form-new-tab-opener-access": "Form lets the new tab redirect this page",
  "shortened-link": "Link goes through a link shortener",
  "unencrypted-form-submission": "Form sends information unencrypted",
  "sensitive-form-other-host": "Password or payment form sends to another site",
  "possible-click-interception": "Invisible layer may catch your clicks",
  "other-site-frame-over-page": "Another site's frame covers this page",
  "new-tab-after-press": "New tab opened right after a click",
  "notification-permission-request": "Asked to show you notifications",
  "notification-allow-pretext": '"Allow" button next to "continue", "verify" or "download" wording',
  "download-type-mismatch": "Downloaded file doesn't match its name or address"
};

// The file check's findings (decision 0047 §4.4), in a table of their own:
// they're shown only on the file check page and never recorded, so the
// activity record, the dashboard and the reports, which read
// FINDING_TYPE_LABELS, don't name them. describeFindingType() and
// describeFindingContext() read both.
const FILE_FINDING_TYPE_LABELS = {
  "file-name-mismatch": "File doesn't match its name",
  "archive-name-mismatch": "Archive holds a file with a misleading name",
  "archive-password": "Archive is protected with a password",
  "office-macros": "Office file contains macros",
  "hidden-archive": "File holds an archive after its own data"
};

// One fixed line per kind of finding on why it's worth a look (decision
// 0008 §7), shown in the report and Inspect Mode's panel. Each says what
// such a pattern *can* be used for, never what this one is (CLAUDE.md hard
// boundary #4).
const FINDING_CONTEXT = {
  "suspicious-url-structure":
    "Addresses like this can be used to disguise where a link goes, though some ordinary services use them too.",
  "text-destination-mismatch":
    "Links that show one site and go to another can be used to trick people into trusting the wrong page.",
  "download-indicator-link": "A program named to look like a document is a common way to get one opened by mistake.",
  "new-tab-opener-access":
    "A new tab with this access can quietly replace this page with another one while you're looking at the new tab.",
  "form-new-tab-opener-access":
    "A new tab with this access can quietly replace this page with another one while you're looking at the new tab.",
  "shortened-link":
    "A short link takes you on to an address you see only once it opens. They're common in posts and newsletters, and companies use their own; they can also hide a page you wouldn't trust. WebSentinel doesn't open one, which would tell the service you'd seen it.",
  "unencrypted-form-submission": "Anything sent unencrypted can be read by others on the same network.",
  "sensitive-form-other-host": "A form can send details anywhere; this one sends them away from the site you're on.",
  "possible-click-interception": "A layer like this can make a click do something other than what you see.",
  "other-site-frame-over-page":
    "Cookie and sign-in dialogs from other services often look like this. A page can also use one to show another site's page, or an invisible one, where you expect this page. WebSentinel can't see inside the frame.",
  "new-tab-after-press": "Some pages open ad or pop-up tabs on any click.",
  "notification-permission-request":
    "Allowing notifications can let a site send you messages even after its page is closed; you can change this in the browser's settings for the site.",
  "notification-allow-pretext":
    "Wording like this can be used to get people to allow notifications, which can let a site message them after its page is closed, though cookie banners use the same words.",
  "download-type-mismatch": "A program named or linked like a document is a common way to get one opened by mistake."
};

const FILE_FINDING_CONTEXT = {
  "file-name-mismatch": "A program named to look like a document is a common way to get one opened by mistake.",
  "archive-name-mismatch": "A program named to look like a document is a common way to get one opened by mistake.",
  "archive-password": "Chrome's help names a password on an archive as a way a file can avoid detection.",
  "office-macros":
    "Macros are code that can run when you open the document and allow them. On Windows, Office blocks them in files from the internet unless you unblock the file; Office on a Mac doesn't.",
  "hidden-archive": "A file can carry another inside it. MITRE ATT&CK lists embedding files in others as a way to hide them."
};

function describeFindingContext(type) {
  return FINDING_CONTEXT[type] ?? FILE_FINDING_CONTEXT[type] ?? null;
}

// What a finding's count counts. Most rules run per element; the new-tab
// rule runs per tab opened, so "3 elements" would misdescribe it.
const FINDING_COUNT_NOUNS = {
  "new-tab-after-press": ["new tab", "new tabs"],
  "notification-permission-request": ["request", "requests"],
  "download-type-mismatch": ["download", "downloads"]
};

// "3 parts of the page", "1 new tab" (decision 0008 §6).
function describeFindingCount(finding) {
  const [singular, plural] = FINDING_COUNT_NOUNS[finding.type] ?? ["part of the page", "parts of the page"];
  return countOf(finding.count, singular, plural);
}

// The report's count line: "Found on 3 parts of this page." or "Seen for
// 2 new tabs."
function describeFindingCountLine(finding) {
  const count = finding.count;
  return Object.hasOwn(FINDING_COUNT_NOUNS, finding.type)
    ? `Seen for ${describeFindingCount(finding)}.`
    : `Found on ${countOf(count, "part", "parts")} of this page.`;
}

// Highest first. Severity values come from the risk engine's weights
// (risk/risk-engine.js); anything else sorts last.
const SEVERITY_ORDER = ["high", "medium", "low"];

// Deliberately not "no suspicious URL patterns": findings are not
// URL-structure-only. The second sentence is load-bearing -- CLAUDE.md hard
// boundary #4 and Lesson 7.2.1 §6 both rule out letting an empty list read
// as a clean bill of health.
const NO_FINDINGS_TEXT =
  "WebSentinel didn't find any of the patterns it checks for. That doesn't " +
  "mean the page is safe.";

function describeFindingType(type) {
  return FINDING_TYPE_LABELS[type] ?? FILE_FINDING_TYPE_LABELS[type] ?? type;
}

// "1 form", "2 forms". Every count goes through here so no line reads
// "1 iframes".
function countOf(n, singular, plural = `${singular}s`) {
  return `${n} ${n === 1 ? singular : plural}`;
}

// The download checks' count, in the popup and the dashboard (decision 0012
// §5). It's kept in session storage, which the browser empties when it
// restarts and when WebSentinel is reloaded, updated or turned off, and
// turning the checks off empties it too. So it counts from whichever came
// last, and the sentence names all three. "Checked", not "finished": a
// download from a private window isn't checked.
const DOWNLOAD_COUNT_SINCE = "since the browser or WebSentinel last started, or the checks were turned on";

function describeDownloadChecks(checked, findingCount) {
  if (checked === 0 && findingCount === 0) return `No download has been checked ${DOWNLOAD_COUNT_SINCE}.`;
  const counted = `Checked ${countOf(checked, "download")} ${DOWNLOAD_COUNT_SINCE}.`;
  return findingCount === 0
    ? `${counted} None was a different kind of file than its name or address suggested. That doesn't mean they're safe.`
    : counted;
}

// Host for web pages ("youtube.com", "localhost:8000"). Pages with no host
// fall back to their scheme, so the line is never blank.
function describePage(page) {
  return page?.host || page?.protocol || "Unknown page";
}

// "high" -> "High". Every page shows severity through this, so the headline,
// the finding lines and the score breakdown always read the same way
// (decided 2026-10-09: capitalised in the text, not uppercased by CSS). An
// unknown value is shown as it arrived rather than hidden.
function describeSeverity(severity) {
  return SEVERITY_ORDER.includes(severity)
    ? `${severity[0].toUpperCase()}${severity.slice(1)}`
    : String(severity);
}

// The severity badge every surface shows: the popup's finding lines and
// headline, the report, and Inspect Mode's panel (decided 2026-10-18). A
// filled pill with the level written in it, so colour is never the only
// signal. Yellow, orange and red, from least to most severe. No green: a
// finding of any severity is still something WebSentinel flagged, and
// green reads as "fine", which CLAUDE.md hard boundary #4 rules out. A
// page with no findings gets no badge. Text colours are chosen for
// contrast against each fill: dark on yellow and orange, white on red.
const SEVERITY_BADGE_COLORS = {
  low: { background: "#fbc02d", color: "#1f2328" },
  medium: { background: "#ef6c00", color: "#1f2328" },
  high: { background: "#c62828", color: "#ffffff" }
};
const UNKNOWN_SEVERITY_COLORS = { background: "#d0d7de", color: "#1f2328" };

// A badge element: "Severity: High" in a red pill; the popup's and the
// report's headline pass "Highest severity". The word stays in the badge
// (the maintainer, 2026-10-18): a bare "High" doesn't say high what.
// `createElement` is the page's document.createElement unless a caller
// passes its own.
// Styles are inline, so the popup, the report and Inspect Mode's panel all
// draw it the same way without sharing a stylesheet.
function createSeverityBadge(severity, createElement = (tag) => document.createElement(tag), label = "Severity") {
  const badge = createElement("span");
  const { background, color } = SEVERITY_BADGE_COLORS[severity] ?? UNKNOWN_SEVERITY_COLORS;
  const styles = {
    display: "inline-block",
    padding: "2px 9px",
    "border-radius": "999px",
    "font-size": "13px",
    "font-weight": "700",
    "line-height": "1.4",
    background,
    color
  };

  badge.className = `severity-badge severity-${SEVERITY_BADGE_COLORS[severity] ? severity : "unknown"}`;
  for (const [property, value] of Object.entries(styles)) {
    badge.style.setProperty(property, value);
  }
  badge.textContent = `${label}: ${describeSeverity(severity)}`;
  return badge;
}

function severityRank(severity) {
  const rank = SEVERITY_ORDER.indexOf(severity);
  return rank === -1 ? SEVERITY_ORDER.length : rank;
}

// A copy, highest severity first. Array.prototype.sort is stable, so
// findings of equal severity keep the order the rules produced them in.
function bySeverity(findings) {
  return [...findings].sort((a, b) => severityRank(a.severity) - severityRank(b.severity));
}

// The headline (decided with the user 2026-10-06, a badge since
// 2026-10-18): the highest severity any finding reached, as a badge (null
// with no findings), then the score. No "risk level" label -- that would
// need score bands that no lesson or source defines. Both parts are things
// the rules and the risk engine already report; nothing is inferred here.
// Its plain-text form, describeHeadline(), had no caller and was removed
// (decision 0027, F2).
function headlineParts(findings, score) {
  return {
    severity: findings.length === 0 ? null : bySeverity(findings)[0].severity,
    text: `Risk score: ${score}/100.`
  };
}

const HIGHEST_SEVERITY_LABEL = "Highest severity";

// Text a page chose, as WebSentinel's own pages show it (decision 0019).
// It already goes in with textContent, so it can't become markup; these
// keep it from changing how the line around it reads. A right-to-left
// override (U+202E) reverses everything after it to the end of the
// paragraph (Unicode's bidirectional algorithm, rule X8), so a file name
// quoted in a reason would reverse the rest of WebSentinel's sentence.
//
// The code is models/page-text.js's, "[U+202E]". That file is a module,
// which the report page and the content scripts can't load, so
// tests/plain-language.test.js holds the two to the same output.
function codeOfCharacter(character) {
  return `[U+${character.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}]`;
}

// Runs of ASCII whitespace become one space, as in the saved reports, so a
// line break in a page's text isn't written as a code.
function collapseAsciiWhitespace(text) {
  return String(text).replace(/[\t\n\v\f\r ]+/g, " ").replace(/^ | $/g, "");
}

// A reason, which can quote a page's file name inside WebSentinel's own
// sentence. Every character outside printable ASCII is written as its code,
// as the saved reports write it, so a direction override can't reverse the
// words after it and a lookalike letter shows. { text, coded }.
function showReason(reason) {
  let text = "";
  let coded = false;
  for (const character of collapseAsciiWhitespace(reason)) {
    const printable = /^[\x20-\x7e]$/.test(character);
    text += printable ? character : codeOfCharacter(character);
    coded ||= !printable;
  }
  return { text, coded };
}

// Characters that don't show as themselves, or that change the direction of
// the text around them: controls (Cc), format characters (Cf, which hold
// the direction overrides, marks and isolates), line and paragraph
// separators (Zl, Zp), private-use (Co), unassigned (Cn) and lone surrogate
// (Cs) code points, and every default-ignorable one, such as a zero-width
// space or a variation selector.
const HIDDEN_CHARACTER = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}\p{Cn}\p{Cs}\p{Default_Ignorable_Code_Point}]/u;

// An element's own text, in Inspect Mode's panel. It tells the person which
// element they picked, so letters of every script stay as they are; only
// hidden and direction characters are written as codes. { text, coded }.
function showElementText(raw) {
  let text = "";
  let coded = false;
  for (const character of collapseAsciiWhitespace(raw)) {
    const hidden = HIDDEN_CHARACTER.test(character);
    text += hidden ? codeOfCharacter(character) : character;
    coded ||= hidden;
  }
  return { text, coded };
}

// Shown once below the reasons, or the element's text, when a code was
// written. The first is the saved reports' own sentence (dashboard/
// report-builders.js), so the page and the file explain it alike.
const REASON_CODES_NOTE =
  "Characters outside plain ASCII are written as their Unicode code point, so hidden and lookalike characters show.";
const ELEMENT_CODES_NOTE =
  "Characters that don't show, or that change the direction of text, are written as their Unicode code point.";

function describeCounts(counts) {
  return (
    `Checked ${countOf(counts.elements, "part", "parts")} of the page, including ` +
    `${countOf(counts.links, "link")}, ` +
    `${countOf(counts.buttons, "button")}, ` +
    `${countOf(counts.forms, "form")} and ` +
    `${countOf(counts.iframes, "embedded frame")}.`
  );
}
