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
//   4. if longer than MAX_PAGE_TEXT_LENGTH characters, shortened in the
//      middle to that length: its start and its end, with "..." between
//      (decision 0041). A rule writes the page's words in the middle of a
//      reason and its own explanation last, so the explanation stays.
// What comes out is printable ASCII. Markdown escapes it further
// (report-formats.js). Pure.

export const MAX_PAGE_TEXT_LENGTH = 300;
export const PAGE_TEXT = /^[\x20-\x7e]+$/;
// What a long text keeps of its start and its end: 148 + "..." + 149.
const KEPT_START = 148;
const KEPT_END = MAX_PAGE_TEXT_LENGTH - KEPT_START - 3;
// The longest bracketed piece the preparation writes, "[U+10FFFF]", less
// one: the most of one that can lie on either side of a cut.
const MAX_BRACKET_PIECE = 9;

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
    text = shortenInTheMiddle(text);
  }
  return text === "" ? null : text;
}

// Its first KEPT_START and last KEPT_END characters, with "..." between.
// Neither side keeps half of a "[U+202E]", "[.]" or "[@]": a piece cut in
// two is left out, so the text can be shorter than the limit.
function shortenInTheMiddle(text) {
  let start = text.slice(0, KEPT_START);
  const open = start.lastIndexOf("[");
  if (open > start.lastIndexOf("]") && start.length - open <= MAX_BRACKET_PIECE) start = start.slice(0, open);

  let end = text.slice(text.length - KEPT_END);
  const close = end.indexOf("]");
  const firstOpen = end.indexOf("[");
  if (close !== -1 && (firstOpen === -1 || close < firstOpen) && close < MAX_BRACKET_PIECE) end = end.slice(close + 1);

  return `${start.trimEnd()}...${end.trimStart()}`;
}

export function isPageText(value) {
  return typeof value === "string" && value.length <= MAX_PAGE_TEXT_LENGTH && PAGE_TEXT.test(value);
}
