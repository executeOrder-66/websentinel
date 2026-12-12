// WebSentinel's own copy never names the browser the person is using
// (decision 0050, flag F39): it says "your browser" or "the browser",
// since nothing detects which browser it is (decision 0002 §1). A source a
// line names may be a browser maker's page (decision 0050 §3.3).
//
// Pages: every HTML file in extension/, comments left out. Scripts: every
// line of extension/'s JavaScript that isn't a comment line, which is where
// the pages' strings are. Code comments, documents and test pages may name
// browsers.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../extension/", import.meta.url));
const BROWSER = /\b(Brave|Chrome|Chromium|Edge|Firefox|Safari)\b/;

function filesUnder(dir, extension) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return filesUnder(path, extension);
    return entry.name.endsWith(extension) ? [path] : [];
  });
}

test("no WebSentinel page names a browser", () => {
  const pages = filesUnder(ROOT, ".html");
  assert.ok(pages.some((page) => relative(ROOT, page) === join("settings", "settings.html")), "the settings page is among them");
  for (const page of pages) {
    const text = readFileSync(page, "utf8").replace(/<!--[\s\S]*?-->/g, "");
    assert.doesNotMatch(text, BROWSER, relative(ROOT, page));
  }
});

test("no script line outside comments names a browser, but the file check's named source", () => {
  const named = [];
  for (const script of filesUnder(ROOT, ".js")) {
    readFileSync(script, "utf8")
      .split("\n")
      .forEach((line, index) => {
        if (/^\s*(\/\/|\*|\/\*)/.test(line) || !BROWSER.test(line)) return;
        named.push({ at: `${relative(ROOT, script)}:${index + 1}`, line: line.trim() });
      });
  }
  assert.deepEqual(
    named.map((item) => item.line),
    ['"archive-password": "Chrome\'s help names a password on an archive as a way a file can avoid detection.",'],
    JSON.stringify(named, null, 2)
  );
});
