// An element's tag in everyday words, for findings' reasons (decision 0008
// §4): `<img>` is "an image", `<div>` "a part of the page". Reasons never
// show a bare tag name; Inspect Mode's panel still shows the tag itself,
// for those who want it.

const WORDS = [
  [["a"], "a link"],
  [["button"], "a button"],
  [["input", "select", "textarea"], "a form field"],
  [["img", "picture", "svg"], "an image"],
  [["video", "audio"], "a video or audio player"],
  [["iframe"], "an embedded frame"],
  [["p", "span", "h1", "h2", "h3", "h4", "h5", "h6", "li", "label"], "some text"],
  [["body", "html"], "the page itself"]
];

const BY_TAG = new Map(WORDS.flatMap(([tags, words]) => tags.map((tag) => [tag, words])));

export function describeElement(tagName) {
  return BY_TAG.get(String(tagName).toLowerCase()) ?? "a part of the page";
}

// The kinds of control the hit tests can name (scanner/overlay-scanner.js's
// INTERACTIVE_SELECTOR), in the order they're counted. Shared by the overlay
// rule and the frame rule (decision 0037), so both count the same way.
const CONTROL_KINDS = [
  ["link", "links", (tag) => tag === "a"],
  ["button", "buttons", (tag) => tag === "button"],
  ["form field", "form fields", (tag) => tag === "input" || tag === "select" || tag === "textarea"]
];

// Only the tags that are links, buttons or form fields.
export function controlTagsOnly(tags) {
  return tags.filter((tag) => CONTROL_KINDS.some(([, , matches]) => matches(tag)));
}

// ["a", "a", "button"] -> "2 links and 1 button".
export function describeControls(tags) {
  const parts = CONTROL_KINDS.map(([singular, plural, matches]) => {
    const count = tags.filter(matches).length;
    return count === 0 ? null : `${count} ${count === 1 ? singular : plural}`;
  }).filter(Boolean);

  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}
