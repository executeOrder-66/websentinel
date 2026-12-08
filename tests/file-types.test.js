// Tests for the shared name table, extension/detection/file-types.js, as
// decision 0048 §3.1 (flag F37) widened it: each addition in its category,
// each name left out on purpose, and the new names reaching the page scan's
// link rule, the download check and the file check.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  categoryOf,
  describeFileKind,
  CATEGORY_PHRASES,
  PROMISE_CATEGORIES,
  RISKY_CATEGORIES
} from "../extension/detection/file-types.js";
import { TOP_LEVEL_DOMAINS } from "../extension/detection/top-level-domains.js";
import { detectDownloadIndicator } from "../extension/detection/download-indicator-rule.js";
import { detectDownloadTypeMismatch } from "../extension/detection/download-type-mismatch-rule.js";
import { observeDownload } from "../extension/downloads/download-watch.js";

const ADDED = {
  program: ["appx", "application", "cpl", "jnlp", "msu", "xll", "msix", "dll", "mpkg"],
  script: ["ksh", "csh", "pyw", "wsh", "command", "scpt", "applescript"],
  shortcut: ["url", "scf", "settingcontent-ms", "appref-ms"],
  "disk-image": ["vhd", "vhdx"],
  document: ["docm", "xlsm", "pptm", "odt", "ods", "odp", "epub"],
  image: ["heic", "heif", "avif", "tif", "tiff", "psd"],
  media: ["m4v", "flac", "aac", "wma", "wmv", "flv", "3gp", "mpg", "mpeg", "opus", "mka", "caf"],
  archive: ["tar", "gz", "tgz", "bz2", "xz", "zst", "cab"],
  "web-page": ["html", "htm"]
};

test("decision 0048 §3.1's names are each in their category", () => {
  for (const [category, extensions] of Object.entries(ADDED)) {
    for (const extension of extensions) assert.equal(categoryOf(extension), category, extension);
  }
  assert.ok(PROMISE_CATEGORIES.has("web-page"));
  assert.equal(CATEGORY_PHRASES["web-page"], "a web page");
});

test("the names left out stay out, and no risky name is also a web address ending, but the old ones", () => {
  for (const extension of ["ws", "one", "chm", "mht", "mhtml", "tool", "appinstaller", "psm1", "ts", "com", "app"]) {
    assert.equal(categoryOf(extension), null, extension);
  }
  // Decision 0048 §3.1: names added on the risky side aren't top-level
  // domains. "sh" and "py" were in the table before it (decision 0012).
  const risky = Object.entries(ADDED).filter(([category]) => RISKY_CATEGORIES.has(category)).flatMap(([, list]) => list);
  assert.deepEqual(risky.filter((extension) => TOP_LEVEL_DOMAINS.has(extension)), []);
  // "cab" is a domain ending too, on the data side.
  assert.ok(TOP_LEVEL_DOMAINS.has("cab"));
  assert.equal(categoryOf("cab"), "archive");
});

test("a web page's own extension still gives Inspect Mode no file kind (decision 0008 §5)", () => {
  assert.equal(describeFileKind("html"), null);
  assert.equal(describeFileKind("HTM"), null);
  assert.equal(describeFileKind("vhd"), "a disk image");
  assert.equal(describeFileKind("flac"), "an audio or video file");
});

function link(href) {
  const url = new URL(href);
  return { text: "Download", url: { href: url.href, protocol: url.protocol, hostname: url.hostname, pathname: url.pathname }, destination: { sameOrigin: false }, hasDownloadAttribute: false };
}

test("the page scan's link rule and the download check read the new names", () => {
  const vhd = detectDownloadIndicator(link("https://files.example/invoice.pdf.vhd"));
  assert.ok(vhd, "invoice.pdf.vhd");
  assert.match(vhd.reasons[0], /ends in "\.vhd", which is a disk image, though the "\.pdf" before it makes it look like a document/);
  assert.ok(detectDownloadIndicator(link("https://files.example/report.html.exe")), "report.html.exe");
  assert.match(detectDownloadIndicator(link("https://files.example/report.html.exe")).reasons[0], /look like a web page/);
  // Two data names, or a name the table doesn't know: nothing.
  for (const href of ["https://files.example/archive.tar.gz", "https://files.example/photo.heic.jpg", "https://files.example/app.min.js", "https://files.example/index.html"]) {
    assert.equal(detectDownloadIndicator(link(href)), null, href);
  }

  const download = detectDownloadTypeMismatch(observeDownload({ url: "https://files.example/get?id=1", filename: "/Users/someone/Downloads/photo.heic.exe" }));
  assert.ok(download);
  assert.match(download.reasons[0], /though the "\.heic" before it makes it look like an image/);
  const video = detectDownloadTypeMismatch(observeDownload({ url: "https://files.example/clip.flac", filename: "/Users/someone/Downloads/player.command" }));
  assert.ok(video);
  assert.match(video.reasons[0], /address ends in "\.flac", which is an audio or video file, but the file that arrived ends in "\.command", which is a script/);
});
