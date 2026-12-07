// Every extension page carries the same Content Security Policy, as a
// <meta> before anything it loads (decision 0017 C; the dashboard's and the
// report page's since decisions 0013 and 0015). Chrome's default for
// extension pages, "script-src 'self'; object-src 'self';", doesn't block
// network requests; this one does. The page also holds nothing the policy
// would block: no inline script, inline style or inline handler.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const EXTENSION = fileURLToPath(new URL("../extension/", import.meta.url));
const POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'";

function pages(directory) {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return name === "_metadata" ? [] : pages(path);
    return name.endsWith(".html") ? [path] : [];
  });
}

const found = pages(EXTENSION).map((path) => [path.slice(EXTENSION.length), readFileSync(path, "utf8")]);

test("the extension's pages are the seven this test expects", () => {
  assert.deepEqual(found.map(([name]) => name).sort(), [
    "dashboard/dashboard.html",
    "file-check/file-check.html",
    "inspect/side-panel.html",
    "popup/popup.html",
    "report/report.html",
    "settings/settings.html",
    "warning/warning.html"
  ]);
});

test("every page carries the policy once, before any script or stylesheet", () => {
  for (const [name, html] of found) {
    const policies = [...html.matchAll(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"\s*>/gi)];
    assert.equal(policies.length, 1, name);
    assert.equal(policies[0][1], POLICY, name);
    const first = html.search(/<script\b|<link\b/i);
    assert.ok(first === -1 || policies[0].index < first, `${name}: the policy comes first`);
  }
});

test("no page holds what the policy would block", () => {
  for (const [name, html] of found) {
    assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i, `${name}: an inline script`);
    assert.doesNotMatch(html, /<style\b/i, `${name}: an inline stylesheet`);
    assert.doesNotMatch(html, /\sstyle="/i, `${name}: a style attribute`);
    assert.doesNotMatch(html, /\son[a-z]+="/i, `${name}: an inline handler`);
  }
});
