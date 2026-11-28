// Tests for the settings page's look (decision 0042, flag F17): each setting
// in a card named by its heading, the page's own stylesheet, and contrast
// computed from that stylesheet's colours, light and dark. How it looks in a
// browser is the Brave check's; this pins the structure and the numbers.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const HTML = readFileSync(new URL("../extension/settings/settings.html", import.meta.url), "utf8");
const CSS = readFileSync(new URL("../extension/settings/settings.css", import.meta.url), "utf8");

// The markup between a section's start and its end.
function sectionNamed(headingId) {
  const start = HTML.indexOf(`<section class="card" aria-labelledby="${headingId}">`);
  assert.ok(start !== -1, `a card named by ${headingId}`);
  const end = HTML.indexOf("</section>", start);
  assert.ok(end > start);
  return HTML.slice(start, end);
}

test("each setting is a card, a section named by its heading", () => {
  assert.equal((HTML.match(/<section class="card" aria-labelledby="/g) ?? []).length, 2);
  const blocked = sectionNamed("blocked-heading");
  assert.match(blocked, /<h2 id="blocked-heading">Blocked sites<\/h2>/);
  for (const id of ["add-form", "site-input", "message", "site-list", "empty", "actions"]) assert.ok(blocked.includes(`id="${id}"`), id);
  const downloads = sectionNamed("downloads-heading");
  assert.match(downloads, /<h2 id="downloads-heading">Downloads<\/h2>/);
  for (const id of ["downloads-state", "downloads-toggle", "downloads-note"]) assert.ok(downloads.includes(`id="${id}"`), id);
  assert.match(HTML, /<p id="downloads-note" class="downloads-note" role="status"><\/p>/);
});

test("the header band holds the brand and the page's heading", () => {
  assert.match(HTML, /<header class="masthead">\s*<div class="masthead-inner">\s*<p class="brand">WebSentinel<\/p>\s*<h1>Settings<\/h1>/);
});

test("the page links its own stylesheet only, and has no inline style", () => {
  assert.deepEqual(HTML.match(/<link rel="stylesheet" href="[^"]+">/g), ['<link rel="stylesheet" href="settings.css">']);
  assert.doesNotMatch(HTML, /\sstyle="|<style/);
});

test("the stylesheet draws the cards, the blue actions and the two state pills", () => {
  assert.match(CSS, /\.card \{[^}]*background: var\(--card\);[^}]*border-radius: 12px;/);
  assert.match(CSS, /form button, #downloads-toggle \{[^}]*color: var\(--on-accent\); background: var\(--accent\);/);
  assert.match(CSS, /#downloads-state\[data-state="on"\] \{ color: var\(--on-soft-text\); background: var\(--on-soft\); \}/);
  assert.match(CSS, /#downloads-state\[data-state="off"\] \{ color: var\(--off-soft-text\); background: var\(--off-soft\); \}/);
  assert.match(CSS, /#downloads-state\[hidden\] \{ display: none; \}/);
  assert.match(CSS, /input\[type="text"\] \{[^}]*border: 1px solid var\(--field-border\);/);
});

// Decision 0042 §2b: each listed site in a red-tinted row with a drawn
// no-entry mark, which has no text, so nothing extra is read aloud.
test("each blocked site has a red-tinted row and a drawn no-entry mark with no text", () => {
  assert.match(CSS, /\.site-list li \{[^}]*background: var\(--blocked-soft\); border-left: 3px solid var\(--blocked\);/);
  const mark = /\.site-list span::before \{([^}]*)\}/.exec(CSS)?.[1];
  assert.ok(mark, "the mark's rule");
  assert.match(mark, /content: "";/);
  assert.match(mark, /border: 2px solid var\(--blocked\); border-radius: 50%;/);
  assert.match(mark, /linear-gradient\(45deg,/);
});

// WCAG 2's relative luminance and contrast ratio.
function luminance(hex) {
  const channels = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255);
  const [r, g, b] = channels.map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

// The custom properties of a block of the stylesheet.
function palette(block) {
  return Object.fromEntries([...block.matchAll(/--([a-z-]+): (#[0-9a-f]{6});/g)].map(([, name, value]) => [name, value]));
}
const LIGHT = palette(CSS.slice(CSS.indexOf(":root {"), CSS.indexOf("@media (prefers-color-scheme: dark)")));
const DARK = { ...LIGHT, ...palette(CSS.slice(CSS.indexOf("@media (prefers-color-scheme: dark)"), CSS.indexOf("* { box-sizing"))) };

// Every pair of text and the background it's drawn on.
const TEXT_PAIRS = [
  ["text", "card"],
  ["text", "page"],
  ["muted", "card"],
  ["accent", "card"],
  ["on-accent", "accent"],
  ["on-accent", "accent-hover"],
  ["accent-soft-text", "accent-soft"],
  ["on-soft-text", "on-soft"],
  ["off-soft-text", "off-soft"],
  ["text", "field"],
  ["text", "blocked-soft"],
  ["accent", "blocked-soft"]
];

test("every text colour meets 4.5:1 on its background, light and dark", () => {
  for (const [name, colours] of [["light", LIGHT], ["dark", DARK]]) {
    for (const [text, background] of TEXT_PAIRS) {
      assert.ok(colours[text] && colours[background], `${name}: ${text} and ${background} are defined`);
      const ratio = contrast(colours[text], colours[background]);
      assert.ok(ratio >= 4.5, `${name}: ${text} on ${background} is ${ratio.toFixed(2)}:1`);
    }
  }
  // The figures decision 0042 states.
  assert.equal(contrast(LIGHT["on-accent"], LIGHT.accent).toFixed(2), "6.67");
  assert.equal(contrast(LIGHT["on-soft-text"], LIGHT["on-soft"]).toFixed(2), "6.70");
});

// WCAG 1.4.11: the edge that shows where the Site field is needs 3:1.
test("the Site field's edge meets 3:1 against the card and the field, light and dark", () => {
  for (const [name, colours] of [["light", LIGHT], ["dark", DARK]]) {
    for (const background of ["card", "field"]) {
      const ratio = contrast(colours["field-border"], colours[background]);
      assert.ok(ratio >= 3, `${name}: field-border on ${background} is ${ratio.toFixed(2)}:1`);
    }
  }
  assert.equal(contrast(LIGHT["field-border"], LIGHT.card).toFixed(2), "3.61");
  assert.equal(contrast(DARK["field-border"], DARK.field).toFixed(2), "4.94");
});

// WCAG 1.4.11 again: the no-entry mark is a graphic that means something.
test("the no-entry mark meets 3:1 on its row, light and dark", () => {
  for (const [name, colours] of [["light", LIGHT], ["dark", DARK]]) {
    const ratio = contrast(colours.blocked, colours["blocked-soft"]);
    assert.ok(ratio >= 3, `${name}: the mark is ${ratio.toFixed(2)}:1`);
  }
  assert.equal(contrast(LIGHT.blocked, LIGHT["blocked-soft"]).toFixed(2), "6.05");
  assert.equal(contrast(DARK.blocked, DARK["blocked-soft"]).toFixed(2), "5.73");
});
