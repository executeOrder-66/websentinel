// What the two notification findings share (decision 0011 §4-§6): the
// press window, the sentences for the Allow-button check's labels, and the
// line about the site's notification permission. Fixed sentences in plain
// words (decision 0008): each says what was seen, never what the page
// intends (CLAUDE.md hard boundary #4).

// A request this soon after a press counts as following it. A judgment,
// like the new-tab rule's window (decision 0011 §4): a page that asks from
// its click handler does so within milliseconds.
export const NOTIFICATION_PRESS_WINDOW_MS = 1000;

// One sentence per vocabulary of scanner/allow-control-scanner.js. A label
// with no sentence here is ignored.
const PRETEXT_REASONS = {
  download: "Text near it mentions downloading.",
  verification: `Text near it mentions proving you're human (a CAPTCHA, "not a robot").`,
  "continue-gate": 'Text near it says something like "to continue", "to watch" or "to unlock".'
};

export function pretextReasons(labels) {
  if (!Array.isArray(labels)) return [];
  return [...new Set(labels)].filter((label) => Object.hasOwn(PRETEXT_REASONS, label)).map((label) => PRETEXT_REASONS[label]);
}

// "That button is labelled …": element-words.js's words without the
// article.
const CONTROL_NOUNS = { button: "button", a: "link" };

export function controlNoun(tagName) {
  return CONTROL_NOUNS[String(tagName).toLowerCase()] ?? "control";
}

// Two lines, not three (decision 0011 §5): a plain-http: page reads
// "denied" because it isn't secure, not because anyone blocked it, so
// "doesn't have permission" is the only line true of every other value.
// No line when the value is missing or unknown.
export function permissionReason(permission) {
  if (permission === "granted") return "This site already has permission to show you notifications.";
  if (permission === "denied" || permission === "default") return "This site doesn't have permission to show you notifications.";
  return null;
}

// "2.1", for "2.1 seconds".
export function inSeconds(ms) {
  return (ms / 1000).toFixed(1);
}
