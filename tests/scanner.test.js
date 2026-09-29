// Unit tests for extension/scanner/ -- the observation layer, which had no
// automated coverage before this file. Uses the same sandbox as
// smoke-page.test.js: the real scanner files, loaded as classic scripts in
// manifest order, over a minimal fake DOM.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { loadScannerScripts, evaluate, parseElements } from "./helpers/content-script-sandbox.js";

const PAGE_URL = "https://site.example/articles/index.html";

function scanLinksIn(html, pageUrl = PAGE_URL) {
  const anchors = parseElements(html, "a");
  const sandbox = loadScannerScripts({
    location: new URL(pageUrl),
    document: {
      baseURI: pageUrl,
      URL: pageUrl,
      querySelectorAll: (selector) => (selector === "a" ? anchors : [])
    }
  });

  return evaluate(sandbox, "scanLinks()");
}

test("relative hrefs resolve against the page and classify as same-origin", () => {
  const [link] = scanLinksIn('<a href="../about">  About us  </a>');

  assert.equal(link.text, "About us");
  assert.equal(link.url.href, "https://site.example/about");
  assert.equal(link.destination.category, "same-origin");
  assert.deepEqual(link.signals, []);
});

test("an anchor with no href yields a null url instead of an invented one", () => {
  const [link] = scanLinksIn("<a>Placeholder</a>");

  assert.equal(link.url, null);
  assert.equal(link.destination.category, "invalid");
  assert.deepEqual(link.signals, []);
});

test("the download attribute is recorded as authored", () => {
  const [bare, named, absent] = scanLinksIn(
    '<a href="/r.pdf" download>a</a><a href="/r" download="report.pdf">b</a><a href="/r">c</a>'
  );

  assert.deepEqual([bare.hasDownloadAttribute, bare.downloadFilename], [true, null]);
  assert.deepEqual([named.hasDownloadAttribute, named.downloadFilename], [true, "report.pdf"]);
  assert.deepEqual([absent.hasDownloadAttribute, absent.downloadFilename], [false, null]);
});

test("target is recorded raw and rel is split into lowercase tokens", () => {
  const [withBoth, without] = scanLinksIn(
    '<a href="https://x.example/" target="_blank" rel="  NoOpener   OPENER ">a</a><a href="/">b</a>'
  );

  assert.equal(withBoth.target, "_blank");
  assert.deepEqual(withBoth.rel, ["noopener", "opener"]);
  assert.equal(without.target, null);
  assert.deepEqual(without.rel, []);
});

test("observations carry facts, never verdicts", () => {
  const [link] = scanLinksIn('<a href="http://192.0.2.1:8080/x">x</a>');

  for (const key of ["suspicious", "malicious", "risky", "safe", "score", "severity"]) {
    assert.equal(key in link, false, `link observation has a verdict-like field: ${key}`);
  }
  assert.deepEqual(
    link.signals.map((signal) => signal.type),
    ["ip-address-hostname", "explicit-port"]
  );
});

// Hard boundary #1: the page line in the popup needs a host, and nothing
// more -- a URL's path and query string can carry session tokens.
test("scanPage identifies the page by host and protocol only", () => {
  const pageUrl = "https://bank.example/account?session=SECRET-TOKEN#frag";
  const sandbox = loadScannerScripts({
    location: new URL(pageUrl),
    document: { baseURI: pageUrl, URL: pageUrl, querySelectorAll: () => [] }
  });

  const result = evaluate(sandbox, "scanPage()");

  assert.deepEqual(result.page, { host: "bank.example", protocol: "https:" });
  assert.equal(JSON.stringify(result).includes("SECRET-TOKEN"), false);
});
