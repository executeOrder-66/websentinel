// Text a page chose, made fit for a report (decision 0015 §3). A finding's
// reasons quote the page: site names, link text, file names. A report may be
// saved, shared and opened in a reader or a chat app, so that text is
// prepared once, here, before any format sees it:
//   1. whitespace runs become one space;
//   2. every character outside printable ASCII is written as its code,
//      "[U+202E]", so a right-to-left override (MITRE ATT&CK T1036.002),
//      a zero-width character or a lookalike letter shows instead of acting;
//   3. addresses are defanged, as threat reports write them: "example.org"
//      becomes "example[.]org", "http://" becomes "hxxp://" and "@" becomes
//      "[@]", so no reader turns them into links. GitHub-flavoured
//      Markdown links "www." and "http(s)://" only before a domain with a
//      period, and an email only with one;
//   4. cut to MAX_PAGE_TEXT_LENGTH characters, ending in "...".
// What comes out is printable ASCII. Markdown escapes it further
// (report-formats.js). Pure.

export const MAX_PAGE_TEXT_LENGTH = 300;
export const PAGE_TEXT = /^[\x20-\x7e]+$/;

// "[U+202E]", "[U+1F600]": uppercase, at least four digits.
function codeOf(character) {
  return `[U+${character.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}]`;
}

function defang(text) {
  return text
    .replace(/\bhttp(s?):\/\//gi, "hxxp$1://")
    .replace(/\b(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\b/g, "$1[.]$2[.]$3[.]$4")
    .replace(/([A-Za-z0-9])\.(?=[A-Za-z])/g, "$1[.]")
    .replace(/([A-Za-z0-9._%+-])@(?=[A-Za-z0-9])/g, "$1[@]");
}

// The prepared text, or null when there's none.
export function preparePageText(raw) {
  if (typeof raw !== "string") return null;
  let text = "";
  // Only ASCII whitespace is collapsed and trimmed: trim() would also drop a
  // leading or trailing U+FEFF, U+00A0 or U+2028, hiding it instead of
  // showing its code.
  for (const character of raw.replace(/[\t\n\v\f\r ]+/g, " ").replace(/^ | $/g, "")) {
    text += /^[\x20-\x7e]$/.test(character) ? character : codeOf(character);
  }
  text = defang(text);
  if (text.length > MAX_PAGE_TEXT_LENGTH) {
    let cut = text.slice(0, MAX_PAGE_TEXT_LENGTH - 3);
    // Don't leave half a "[U+202E]" or "[.]" before the dots.
    if (cut.lastIndexOf("[") > cut.lastIndexOf("]")) cut = cut.slice(0, cut.lastIndexOf("["));
    text = `${cut.trimEnd()}...`;
  }
  return text === "" ? null : text;
}

export function isPageText(value) {
  return typeof value === "string" && value.length <= MAX_PAGE_TEXT_LENGTH && PAGE_TEXT.test(value);
}
