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
