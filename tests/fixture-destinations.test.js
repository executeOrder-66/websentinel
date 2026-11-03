// The fixtures' destination guard (decision 0018 §3; Lesson 11.1.1 §2, "Safe
// Destinations"). A test page may name a network address only on this
// machine or under a name no one can register: localhost, 127.0.0.1, or a
// name ending in .localhost, .test, .example or .invalid. Every
// "scheme://host" and "//host" in every file of tests/fixtures/ is checked,
// as the browser would parse it. Addresses with no network behind them
// (brave://, chrome://, chrome-extension://) are left alone.
//
// Two differences from the lesson's guard:
//   - a user name before the host is allowed on a reserved host only: the
//     release fixture's credentials link exists to show the scanner drops it;
//   - EXCEPTIONS names, by file and text, what isn't an address a click
//     could use, and checks each one is still needed and still harmless.
// Like the lesson's, it reads literal text: an address a script assembles
// from pieces isn't seen.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, extname } from "node:path";
import { fileURLToPath } from "node:url";

const FIXTURES = fileURLToPath(new URL("./fixtures/", import.meta.url));
const BINARY = new Set([".gif", ".jpg", ".jpeg", ".png", ".mp4"]);

const ALLOWED_EXACT = new Set(["localhost", "127.0.0.1"]);
const ALLOWED_SUFFIXES = [".localhost", ".test", ".example", ".invalid"];
const NO_NETWORK = new Set(["brave", "chrome", "chrome-extension"]);
const STOP = " \\t\\r\\n\"'<>)(`,;|";
const ABSOLUTE = new RegExp(`([a-z][a-z0-9+.\\-]*):[/\\\\]{2,}([^/\\\\?#${STOP}]*)`, "gi");
const RELATIVE = new RegExp(`(?<![:A-Za-z0-9/.\\\\])//([^\\s/\\\\?#${STOP}]+)`, "g");

function hostAllowed(host) {
  const name = host.toLowerCase().replace(/\.$/, "");
  return ALLOWED_EXACT.has(name) || ALLOWED_SUFFIXES.some((suffix) => name.endsWith(suffix));
}

// The host the browser would contact for this authority, or null.
function hostOf(authority) {
  try {
    return new URL(`http://${authority.replace(/\\/g, "/")}`).hostname;
  } catch {
    return null;
  }
}

// [{ line, found }] for each address in `text` the guard refuses.
function checkText(text) {
  const problems = [];
  text.split("\n").forEach((line, index) => {
    const found = [
      ...[...line.matchAll(ABSOLUTE)].map((m) => ({ scheme: m[1].toLowerCase(), authority: m[2], found: m[0] })),
      ...[...line.matchAll(RELATIVE)].map((m) => ({ scheme: null, authority: m[1], found: m[0] }))
    ];
    for (const { scheme, authority, found: text } of found) {
      if (scheme !== null && NO_NETWORK.has(scheme)) continue;
      const host = hostOf(authority);
      if (host === null || !hostAllowed(host)) problems.push({ line: index + 1, found: text });
    }
  });
  return problems;
}

// What the guard refuses that isn't an address anything follows. Each says
// why, and `check` proves it on the file.
const EXCEPTIONS = [
  {
    file: "smoke-page.html",
    found: "https://chase.com",
    why: "link text the text-mismatch rule reads, as a real site name: the link itself goes to evil.example (decision 0018 §2)",
    check: (source) => source.includes('<a href="https://evil.example/login">https://chase.com/login</a>')
  },
  {
    file: "blocked-sites-cases.js",
    found: "http://${host}:8000",
    why: "a template: landing() is given only .localhost names",
    check: (source) => {
      const hosts = [...source.matchAll(/landing\("([^"]*)"/g)].map((m) => m[1]);
      return hosts.length > 0 && hosts.every(hostAllowed);
    }
  }
];

function files(directory) {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return files(path);
    return BINARY.has(extname(name).toLowerCase()) ? [] : [path];
  });
}

test("the guard refuses the lesson's seeded defects, and lets their clean twins pass", () => {
  const refused = [
    '<a href="https://real-site.com/x">',
    '<img src="//cdn.real-site.com/a.png">',
    '<a href="https://user:pw@real-site.com/">',
    '<a href="HTTP://REAL-SITE.COM/">',
    "background: url(https://real-site.com/bg.png);",
    'fetch("https://real-site.com/api");',
    '<img srcset="a.png 1x, https://real-site.com/b.png 2x">',
    '<meta http-equiv="refresh" content="0;url=https://real-site.com/">',
    '<form action="https://real-site.com/">',
    '<div data-target="https://real-site.com">',
    'new WebSocket("ws://real-site.com/");',
    '<a href="http://127.0.0.1.example.com/">',
    '<a href="https://example.com/">',
    '<a href="http://[::1]:8000/">',
    '<a href="http:\\\\real-site.com/">',
    '<a href="http://localhost.real-site.com/">',
    '<a href="https://192.168.0.1:8080/">',
    '<a href="https://notlocalhost/">',
    '<a href="https://contest/">',
    '<a href="https://myexample/">'
  ];
  const passed = [
    "<p>example.com, written as text with no scheme</p>",
    '<a href="leaf.html">',
    '<a href="http://127.0.0.1.evil.test/">',
    '<a href="https://shop.example/">',
    '<a href="http://elsewhere.localhost:8001/">',
    '<a href="http://127.0.0.1:8080/">',
    '<a href="https://user:pw@other.example/">',
    "<code>brave://extensions</code>",
    '<a href="mailto:someone@partner.example">',
    '<a href="HTTP://LOCALHOST:8000/">'
  ];
  for (const line of refused) assert.equal(checkText(line).length, 1, line);
  for (const line of passed) assert.deepEqual(checkText(line), [], line);
  // Its known limit, as the lesson says: a split string passes.
  assert.deepEqual(checkText('const a = "https:/" + "/real-site.com";'), []);
});

// { problems, unused } over files given as [name, source]: an address the
// guard refuses, or an exception whose check fails on its file, is a problem.
function audit(sources) {
  const unused = new Set(EXCEPTIONS);
  const problems = [];
  for (const [name, source] of sources) {
    for (const problem of checkText(source)) {
      const exception = EXCEPTIONS.find((entry) => entry.file === name && problem.found.startsWith(entry.found));
      if (exception && exception.check(source)) {
        unused.delete(exception);
      } else {
        problems.push(`${name}:${problem.line} ${problem.found}${exception ? ` (${exception.why}: not so here)` : ""}`);
      }
    }
  }
  return { problems, unused: [...unused].map((entry) => entry.file) };
}

test("an exception counts only where its check holds", () => {
  const brand = audit([["smoke-page.html", '<a href="https://chase.com/login">https://chase.com/login</a>']]);
  assert.equal(brand.problems.length, 2, "both the address and the text are refused");
  const template = audit([["blocked-sites-cases.js", 'const landing = (host) => `http://${host}:8000/`;\nlanding("real-site.com");']]);
  assert.equal(template.problems.length, 1, "a template given a real name");
});

test("every fixture names only this machine or a reserved name", () => {
  const { problems, unused } = audit(files(FIXTURES).map((path) => [path.slice(FIXTURES.length), readFileSync(path, "utf8")]));
  assert.deepEqual(problems, []);
  assert.deepEqual(unused, [], "every exception is still needed");
});
