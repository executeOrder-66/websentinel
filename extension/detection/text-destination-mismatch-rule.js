// Detection rule: text-destination-mismatch. The "mismatched
// visible-text-vs-destination" entry in docs/models.md's MVP finding types.
//
// The pattern: a link whose visible text names one host while its href
// points at another -- text reading "paypal.com" on a link to
// "account-verify.example". This is the one MVP finding type that needs no
// new scanner observation; scanLinks() already collects both `text` and a
// parsed `url` (Phase 4/5).
//
// Deliberately narrow: the rule only fires when the link's ENTIRE visible
// text is itself a host or URL. "Go to paypal.com to continue" is not
// flagged, even though the same claim is embedded in it. Matching inside
// running prose would fire on ordinary sentences that happen to mention a
// domain, and a rule that cries wolf on normal pages is worse than one that
// misses a case -- the project's value is explainable findings a user can
// trust, not maximum recall (README.md).
//
// Not implemented here, on purpose: any notion of a "registrable domain"
// or eTLD+1. destination-classifier.js already explains why the project
// does not invent one the browser's own origin model doesn't provide. The
// consequence is spelled out in host-relations.js, shared with the
// password-form rule: text naming "google.com" on a link to
// "mail.google.com" is related, not a mismatch.

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";
import { normalizeHost, hostsAreRelated } from "./host-relations.js";

const FINDING_TYPE = "text-destination-mismatch";

// Whole-text host or URL: an optional scheme, an optional "www.", a
// dotted host, and an optional path/query/fragment. Anchored at both ends,
// which is what enforces the "entire text" rule described above.
const WHOLE_TEXT_HOST = /^(?:https?:\/\/)?(?:www\.)?((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,})(?:[/?#].*)?$/i;

// "index.html" and "report.pdf" match the host pattern above -- "html" and
// "pdf" are perfectly good final labels as far as the regex is concerned --
// and filenames are ordinary link text. There is no way to tell a filename
// from a hostname by shape alone, so this list is the guard. It is a
// heuristic with an obvious maintenance cost, kept because the alternative
// is flagging every file-listing page on the web.
const FILENAME_ENDINGS = new Set([
  "htm", "html", "php", "asp", "aspx", "jsp", "js", "mjs", "css", "json",
  "xml", "csv", "txt", "md", "pdf", "doc", "docx", "xls", "xlsx", "ppt",
  "pptx", "zip", "gz", "tar", "png", "jpg", "jpeg", "gif", "svg", "webp",
  "ico", "mp3", "mp4", "mov", "avi", "exe", "dmg", "apk"
]);

function claimedHostFromText(text) {
  const trimmed = (text ?? "").trim();
  const match = WHOLE_TEXT_HOST.exec(trimmed);

  if (!match) {
    return null;
  }

  const host = match[1].toLowerCase();
  const finalLabel = host.slice(host.lastIndexOf(".") + 1);

  if (FILENAME_ENDINGS.has(finalLabel)) {
    return null;
  }

  return host;
}

export function detectTextDestinationMismatch(link) {
  const protocol = link?.url?.protocol;

  // "The destination host" is only a meaningful comparison for http(s).
  // A mailto: or javascript: destination has no host to disagree with the
  // text about; url-structure-rule.js is what covers those.
  if (protocol !== "http:" && protocol !== "https:") {
    return null;
  }

  const claimed = claimedHostFromText(link.text);

  if (!claimed) {
    return null;
  }

  const claimedHost = normalizeHost(claimed);
  const actualHost = normalizeHost(link.url.hostname);

  if (!actualHost) {
    return null;
  }

  if (hostsAreRelated(claimedHost, actualHost)) {
    return null;
  }

  // Calibrated per CLAUDE.md hard boundary #4: this states what the text
  // says and what the href says. It does not call the link phishing, and
  // it does not say the destination is malicious -- a mismatch has
  // legitimate causes (link shorteners, tracking redirectors, a CMS
  // rewriting hrefs) and the user is the one positioned to judge.
  const severity = "medium";

  return createFinding(
    FINDING_TYPE,
    severity,
    getSeverityWeight(severity),
    [
      `The link text reads "${claimedHost}", but the destination host is "${actualHost}".`
    ]
  );
}
