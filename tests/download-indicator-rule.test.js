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

// Lesson 10.13.2 §11: flagging every risky file type "would fire on every
// software download". Decided 2026-10-05.
test("a lone executable, archive, or download attribute produces no finding", () => {
  const lone = [
    link({ href: "https://other.example/setup.exe" }),
    link({ href: "https://other.example/release/source.zip" }),
    link({ href: "https://example.com/report.pdf", sameOrigin: true, hasDownloadAttribute: true }),
    link({ href: "https://example.com/get", sameOrigin: true, hasDownloadAttribute: true, downloadFilename: "setup.msi" }),
    link({ href: "data:application/octet-stream;base64,AAAA", hasDownloadAttribute: true, downloadFilename: "tool.exe" })
  ];

  for (const candidate of lone) {
    assert.equal(detectDownloadIndicator(candidate), null, candidate.url.href);
  }
});

test("a document extension in front of an executable one is a medium finding", () => {
  const result = detectDownloadIndicator(link({ href: "https://other.example/invoice.pdf.exe" }));

  assert.equal(result.type, "download-indicator-link");
  assert.equal(result.severity, "medium");
  assert.equal(result.score, 25);
  assert.equal(result.count, 1);
  assert.deepEqual(result.reasons, [
    'The file name "invoice.pdf.exe" ends in ".exe", which is a program or installer, though the ".pdf" before it makes it look like a document.'
  ]);
});

test("each promise category in front of each risky category is reported", () => {
  const cases = [
    ["photos.zip.scr", "an archive", "a program or installer"],
    ["holiday.jpg.js", "an image", "a script"],
    ["song.mp3.lnk", "an audio or video file", "a shortcut"],
    ["scan.pdf.iso", "a document", "a disk image"]
  ];

  for (const [name, innerPhrase, outerPhrase] of cases) {
    const [reason] = detectDownloadIndicator(link({ href: `https://other.example/${name}` })).reasons;

    assert.ok(reason.includes(`makes it look like ${innerPhrase}`), reason);
    assert.ok(reason.includes(`which is ${outerPhrase}`), reason);
  }
});

test("the reverse order, an executable extension in front of a document one, is not reported", () => {
  assert.equal(detectDownloadIndicator(link({ href: "https://other.example/report.exe.pdf" })), null);
});

test("ordinary multi-part names are not treated as disguises", () => {
  for (const name of ["backup.tar.gz", "app.min.js", "styles.css.map", "photo.jpg.html"]) {
    assert.equal(detectDownloadIndicator(link({ href: `https://other.example/${name}` })), null, name);
  }
});

// "com" and "app" are left out of the lesson's table on purpose -- see the rule.
test("a path segment ending in a domain name is not a disguised executable", () => {
  for (const path of ["redirect/example.com", "out/mp3.com", "go/photos.zip.app"]) {
    assert.equal(detectDownloadIndicator(link({ href: `https://other.example/${path}` })), null, path);
  }
});

test("names that collide with Object.prototype properties find no category", () => {
  assert.equal(detectDownloadIndicator(link({ href: "https://other.example/a.pdf.constructor" })), null);
  assert.equal(detectDownloadIndicator(link({ href: "https://other.example/a.__proto__.exe" })), null);
});

test("a same-origin suggested name is used, and said to be suggested", () => {
  const result = detectDownloadIndicator(
    link({ href: "https://example.com/get", sameOrigin: true, hasDownloadAttribute: true, downloadFilename: "invoice.pdf.exe" })
  );

  assert.deepEqual(result.reasons, [
    'The suggested file name "invoice.pdf.exe" ends in ".exe", which is a program or installer, though the ".pdf" before it makes it look like a document.'
  ]);
});

test("the download attribute takes effect on blob: and data: URLs", () => {
  const blob = detectDownloadIndicator(
    link({ href: "blob:https://example.com/0f1e2d3c", hasDownloadAttribute: true, downloadFilename: "export.csv.bat" })
  );
  const data = detectDownloadIndicator(
    link({ href: "data:application/octet-stream;base64,AAAA", hasDownloadAttribute: true, downloadFilename: "notes.txt.vbs" })
  );

  assert.equal(blob.severity, "medium");
  assert.equal(data.severity, "medium");
});

test("cross-origin, the ignored suggestion is not used; the path is", () => {
  assert.equal(
    detectDownloadIndicator(
      link({ href: "https://other.example/files/report.pdf", hasDownloadAttribute: true, downloadFilename: "report.pdf.exe" })
    ),
    null
  );
  assert.equal(
    detectDownloadIndicator(
      link({ href: "https://other.example/report.pdf.exe", hasDownloadAttribute: true, downloadFilename: "report.pdf" })
    ).severity,
    "medium"
  );
});

test("a data: URL's payload is never mistaken for a file name", () => {
  assert.equal(detectDownloadIndicator(link({ href: "data:text/plain,hello.pdf.exe" })), null);
});

test("percent-encoded dots are decoded before the extension check", () => {
  assert.equal(
    detectDownloadIndicator(link({ href: "https://other.example/Invoice%2Epdf%2Eexe" })).severity,
    "medium"
  );
});

test("malformed percent-encoding falls back to the raw segment, not a crash", () => {
  assert.equal(
    detectDownloadIndicator(link({ href: "https://other.example/%E0%A4%A.pdf.exe" })).severity,
    "medium"
  );
});

test("extension matching is case-insensitive", () => {
  assert.equal(detectDownloadIndicator(link({ href: "https://other.example/INVOICE.PDF.EXE" })).severity, "medium");
});

test("hidden-file names and extensionless paths produce no finding", () => {
  assert.equal(detectDownloadIndicator(link({ href: "https://other.example/.pdf.exe" })), null);
  assert.equal(detectDownloadIndicator(link({ href: "https://other.example/downloads/" })), null);
  assert.equal(detectDownloadIndicator(link({ href: "https://other.example/get?file=a.pdf.exe" })), null);
});

test("an observation without the download fields is not a crash", () => {
  const legacy = {
    text: "Old shape",
    url: { href: "https://other.example/a.pdf.exe", protocol: "https:", hostname: "other.example", pathname: "/a.pdf.exe" },
    destination: { category: "cross-origin", isHttp: true, sameOrigin: false },
    signals: []
  };

  assert.equal(detectDownloadIndicator(legacy).severity, "medium");
  assert.equal(detectDownloadIndicator({ text: "x", url: null }), null);
  assert.equal(detectDownloadIndicator(undefined), null);
});
