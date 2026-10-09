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
// sensitive-form rule: text naming "google.com" on a link to
// "mail.google.com" is related, not a mismatch.

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";
import { normalizeHost, hostsAreRelated } from "./host-relations.js";
import { TOP_LEVEL_DOMAINS } from "./top-level-domains.js";

const FINDING_TYPE = "text-destination-mismatch";

// Whole-text host or URL: an optional scheme, an optional "www.", a
// dotted host, and an optional path/query/fragment. Anchored at both ends,
// which is what enforces the "entire text" rule described above.
const WHOLE_TEXT_HOST = /^(?:https?:\/\/)?(?:www\.)?((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,})(?:[/?#].*)?$/i;

// The shape above is not enough on its own: "720p.BluRay", a video-quality
// label, matched it, and the 2026-10-06 real-site scans showed it scoring a
// YTS movie page 25/100 (docs/phases.md). So text names a host only if its
// final label is a real top-level domain (top-level-domains.js, IANA's root
// zone list). Text ending in a label that isn't one can't name a site a
// reader could be misled about.
//
// Real TLDs are also ordinary words: "web", "film", "video" and "rip" are
// all TLDs, so the TLD check alone still let "1080p.WEB" through. Hence
// writtenLikeAHost() below.
//
// "index.html" and "report.pdf" match the host pattern too, and filenames
// are ordinary link text. The TLD check now excludes most of them, but
// "zip", "mov" and "md" are both file extensions and TLDs, so this list is
// still the guard for those. Kept whole rather than cut to the overlap, so
// a file extension that later becomes a TLD stays excluded.
const FILENAME_ENDINGS = new Set([
  "htm", "html", "php", "asp", "aspx", "jsp", "js", "mjs", "css", "json",
  "xml", "csv", "txt", "md", "pdf", "doc", "docx", "xls", "xlsx", "ppt",
  "pptx", "zip", "gz", "tar", "png", "jpg", "jpeg", "gif", "svg", "webp",
  "ico", "mp3", "mp4", "mov", "avi", "exe", "dmg", "apk"
]);

// How the text is written, as a second check (decided with the user
// 2026-10-06). People write a domain's final label in lowercase ("PayPal.com")
// unless the whole thing is in capitals ("PAYPAL.COM"). A final label with
// capitals after lowercase letters earlier on -- "1080p.WEB", "Socket.IO" --
// is a label or a product name, not a host as anyone would type it.
//
// This is a judgment about writing convention, not something a lesson or a
// standard says. Its costs, both pinned in tests:
//   - a page can write "paypal.COM" to avoid the rule. Avoiding it is
//     already easy (text reading just "PayPal"), so little is lost;
//   - title-cased text ("Amazon.Com") is missed too.
// Only the host's labels are considered: a scheme or "www." in front, or a
// path after, doesn't count.
function writtenLikeAHost(writtenHost) {
  const labels = writtenHost.split(".");
  const finalLabel = labels.at(-1);

  if (finalLabel === finalLabel.toLowerCase()) {
    return true;
  }

  return !labels.slice(0, -1).some((label) => /[a-z]/.test(label));
}

function claimedHostFromText(text) {
  const trimmed = (text ?? "").trim();
  const match = WHOLE_TEXT_HOST.exec(trimmed);

  if (!match) {
    return null;
  }

  const host = match[1].toLowerCase();
  const finalLabel = host.slice(host.lastIndexOf(".") + 1);

  if (!TOP_LEVEL_DOMAINS.has(finalLabel) || FILENAME_ENDINGS.has(finalLabel)) {
    return null;
  }

  if (!writtenLikeAHost(match[1])) {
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
