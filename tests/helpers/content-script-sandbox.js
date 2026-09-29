// Test helper: runs the extension's scanner files the way the browser does,
// against a minimal fake DOM.
//
// The scanner files are classic scripts, not ES modules (docs/phases.md,
// "Post-Phase 7 fix"), so they can't be imported. The browser loads them in
// manifest.json's content_scripts order into one shared scope; this helper
// does the same with node:vm, reading that order from the manifest itself so
// the two can't disagree. content/content.js is skipped -- it only wires
// scanPage() to chrome.runtime messaging, which Node doesn't have.
//
// No new dependency: node:vm is built in. The fake DOM is deliberately
// minimal and is NOT an HTML parser -- see parseElements() for exactly what
// it handles. The browser smoke tests in docs/phases.md remain the check
// that the scanner works against a real DOM.

import { readFileSync } from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const EXTENSION_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../extension"
);

export function loadScannerScripts(globals) {
  const context = vm.createContext({ console, URL, ...globals });
  const manifest = JSON.parse(
    readFileSync(path.join(EXTENSION_ROOT, "manifest.json"), "utf8")
  );

  for (const file of manifest.content_scripts[0].js) {
    if (!file.startsWith("scanner/")) {
      continue;
    }

    vm.runInContext(readFileSync(path.join(EXTENSION_ROOT, file), "utf8"), context, {
      filename: file
    });
  }

  return context;
}

// Evaluates `expression` in the sandbox and returns the result as plain
// data from this realm. Objects created inside a vm context have that
// context's Object.prototype, which assert.deepStrictEqual treats as a
// mismatch; a JSON round trip removes that. It is also a fair model of the
// real path: scan results reach the service worker and popup through
// extension messaging, which only carries serializable data.
export function evaluate(context, expression) {
  return JSON.parse(JSON.stringify(vm.runInContext(expression, context)));
}

const ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"' };

function decodeEntities(text) {
  return text.replace(/&(amp|lt|gt|quot);/g, (entity) => ENTITIES[entity]);
}

// Fake elements for every <tagName>...</tagName> in `html`, exposing only
// what the scanners read: getAttribute, hasAttribute, textContent.
//
// Handles: double-quoted or valueless attributes, attribute names in any
// case, text content with nested inline tags stripped, and the four
// entities above. Does NOT handle: single-quoted or unquoted attribute
// values, nested elements of the same tag, or comments. Fixture HTML that
// needs those is a sign the fixture has outgrown this helper, not that the
// helper should grow into a parser.
export function parseElements(html, tagName) {
  const pattern = new RegExp(`<${tagName}\\b([^>]*)>([\\s\\S]*?)</${tagName}>`, "gi");

  return [...html.matchAll(pattern)].map(([, rawAttributes, inner]) => {
    const attributes = new Map();

    for (const [, name, value] of rawAttributes.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) {
      attributes.set(name.toLowerCase(), decodeEntities(value ?? ""));
    }

    return {
      getAttribute: (name) => (attributes.has(name) ? attributes.get(name) : null),
      hasAttribute: (name) => attributes.has(name),
      textContent: decodeEntities(inner.replace(/<[^>]*>/g, ""))
    };
  });
}
