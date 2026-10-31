// Every source file writes hidden characters as escapes, never raw: control
// characters, zero-width and direction marks, and lookalike letters
// (decisions 0011 and 0015). A raw one is invisible in an editor and in a
// review, which is the trick the report's page text guards against. Phase 18
// and Phase 22 each found some written raw by a tool.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
// Invisible everywhere: controls, no-break and zero-width spaces, direction marks.
const HIDDEN = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u00A0\u061C\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/u;
// Lookalike letters, in code, tests and fixtures. A document may show one
// beside its code point, as decision 0011 does.
const LOOKALIKE = /[\u0370-\u03FF\u0400-\u04FF]/u;

function sources(directory) {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return name === "node_modules" || name === "curriculum" ? [] : sources(path);
    return /\.(js|html|css|md)$/.test(name) ? [path] : [];
  });
}

test("no source file holds a raw control, hidden, direction or lookalike character", () => {
  const files = ["extension", "tests", "tools", "docs"].flatMap((directory) => sources(join(ROOT, directory)));
  assert.ok(files.length > 100);
  const found = [];
  for (const file of files) {
    readFileSync(file, "utf8")
      .split("\n")
      .forEach((line, index) => {
        const match = HIDDEN.exec(line) ?? (file.includes("/docs/") ? null : LOOKALIKE.exec(line));
        if (match) found.push(`${file.slice(ROOT.length)}:${index + 1} U+${match[0].codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}`);
      });
  }
  assert.deepEqual(found, []);
});
