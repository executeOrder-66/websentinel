// Unit tests for extension/detection/download-indicator-rule.js.
//
// Fixtures follow scanLinks()'s shape, including the hasDownloadAttribute /
// downloadFilename fields link-scanner.js now records. The same-origin /
// blob: / data: cases encode MDN's rule that `download` is ignored
// cross-origin -- see the rule's header for the citation.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { detectDownloadIndicator } from "../extension/detection/download-indicator-rule.js";

function link({ href, sameOrigin = false, hasDownloadAttribute = false, downloadFilename = null }) {
  const url = new URL(href);
  const isHttp = url.protocol === "http:" || url.protocol === "https:";

  return {
    text: "Download",
    url: {
      href: url.href,
      protocol: url.protocol,
      hostname: url.hostname,
      port: url.port,
      pathname: url.pathname,
      hasQuery: url.search !== "",
      hasHash: url.hash !== ""
    },
    destination: {
      category: !isHttp ? "special-scheme" : sameOrigin ? "same-origin" : "cross-origin",
      isHttp,
      sameOrigin
    },
    signals: [],
    hasDownloadAttribute,
    downloadFilename
  };
}

test("an ordinary link produces no finding", () => {
  assert.equal(detectDownloadIndicator(link({ href: "https://example.com/about" })), null);
});

test("a document link without a download attribute produces no finding", () => {
  assert.equal(detectDownloadIndicator(link({ href: "https://example.com/report.pdf" })), null);
});

test("a same-origin download attribute with no value is low severity", () => {
  const result = detectDownloadIndicator(
    link({ href: "https://example.com/report.pdf", sameOrigin: true, hasDownloadAttribute: true })
  );

  assert.equal(result.type, "download-indicator-link");
  assert.equal(result.severity, "low");
  assert.equal(result.score, 10);
  assert.deepEqual(result.reasons, [
    "The link has a download attribute, so the browser treats its destination as a file to save."
  ]);
});

test("a cross-origin download attribute is ignored, as the browser ignores it", () => {
  assert.equal(
    detectDownloadIndicator(
      link({ href: "https://other.example/report.pdf", hasDownloadAttribute: true, downloadFilename: "report.pdf" })
    ),
    null
  );
});

test("cross-origin, the path's file name is used, not the ignored suggestion", () => {
  const result = detectDownloadIndicator(
    link({ href: "https://other.example/files/report.pdf", hasDownloadAttribute: true, downloadFilename: "setup.exe" })
  );

  assert.equal(result, null);
});

test("an executable path is medium severity even without a download attribute", () => {
  const result = detectDownloadIndicator(link({ href: "https://other.example/setup.exe" }));

  assert.equal(result.severity, "medium");
  assert.equal(result.score, 25);
  assert.deepEqual(result.reasons, [
    'The destination file name "setup.exe" ends in ".exe", an executable, installer, or script file type.'
  ]);
});

test("a same-origin suggested executable name reports both the attribute and the type", () => {
  const result = detectDownloadIndicator(
    link({ href: "https://example.com/get", sameOrigin: true, hasDownloadAttribute: true, downloadFilename: "setup.msi" })
  );

  assert.equal(result.severity, "medium");
  assert.deepEqual(result.reasons, [
    'The link has a download attribute suggesting the file name "setup.msi".',
    'The suggested file name "setup.msi" ends in ".msi", an executable, installer, or script file type.'
  ]);
});

test("the download attribute takes effect on blob: and data: URLs", () => {
  const blob = detectDownloadIndicator(
    link({ href: "blob:https://example.com/0f1e2d3c", hasDownloadAttribute: true, downloadFilename: "export.csv" })
  );
  const data = detectDownloadIndicator(
    link({ href: "data:application/octet-stream;base64,AAAA", hasDownloadAttribute: true, downloadFilename: "tool.exe" })
  );

  assert.equal(blob.severity, "low");
  assert.equal(data.severity, "medium");
});

test("a data: URL's payload is never mistaken for a file name", () => {
  const result = detectDownloadIndicator(link({ href: "data:text/plain,hello.exe" }));

  assert.equal(result, null);
});

test("an archive path is low severity", () => {
  const result = detectDownloadIndicator(link({ href: "https://other.example/release/source.zip" }));

  assert.equal(result.severity, "low");
  assert.deepEqual(result.reasons, [
    'The destination file name "source.zip" ends in ".zip", an archive or disk-image file type.'
  ]);
});

test("a document extension disguising an executable is high severity", () => {
  const result = detectDownloadIndicator(link({ href: "https://other.example/invoice.pdf.exe" }));

  assert.equal(result.severity, "high");
  assert.equal(result.score, 40);
  assert.deepEqual(result.reasons, [
    'The destination file name "invoice.pdf.exe" ends in ".exe", an executable, installer, or script file type.',
    'The destination file name "invoice.pdf.exe" puts a document-style extension (".pdf") before an executable one (".exe").'
  ]);
});

test("percent-encoded dots are decoded before the extension check", () => {
  const result = detectDownloadIndicator(link({ href: "https://other.example/Invoice%2Epdf%2Eexe" }));

  assert.equal(result.severity, "high");
});

test("malformed percent-encoding falls back to the raw segment, not a crash", () => {
  const result = detectDownloadIndicator(link({ href: "https://other.example/%E0%A4%A.exe" }));

  assert.equal(result.severity, "medium");
});

test("extension matching is case-insensitive", () => {
  assert.equal(detectDownloadIndicator(link({ href: "https://other.example/SETUP.EXE" })).severity, "medium");
});

test("ordinary multi-part names are not treated as disguises", () => {
  const tarball = detectDownloadIndicator(link({ href: "https://other.example/backup.tar.gz" }));

  assert.equal(tarball.severity, "low");
  assert.equal(tarball.reasons.length, 1);
  assert.equal(detectDownloadIndicator(link({ href: "https://other.example/app.min.js" })), null);
});

// .com is omitted from the executable list on purpose -- see the rule.
test("a path segment ending in a domain name is not an executable", () => {
  assert.equal(detectDownloadIndicator(link({ href: "https://other.example/redirect/example.com" })), null);
});

test("hidden-file names and extensionless paths produce no finding", () => {
  assert.equal(detectDownloadIndicator(link({ href: "https://other.example/.bashrc" })), null);
  assert.equal(detectDownloadIndicator(link({ href: "https://other.example/downloads/" })), null);
  assert.equal(detectDownloadIndicator(link({ href: "https://other.example/get?file=setup.exe" })), null);
});

test("an observation without the download fields is not a crash", () => {
  const legacy = {
    text: "Old shape",
    url: { href: "https://other.example/setup.exe", protocol: "https:", hostname: "other.example", pathname: "/setup.exe" },
    destination: { category: "cross-origin", isHttp: true, sameOrigin: false },
    signals: []
  };

  assert.equal(detectDownloadIndicator(legacy).severity, "medium");
  assert.equal(detectDownloadIndicator({ text: "x", url: null }), null);
  assert.equal(detectDownloadIndicator(undefined), null);
});
