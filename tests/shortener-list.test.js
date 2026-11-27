// Tests for tools/shortener-list/ (decision 0038): the converter, the
// bundled module and its source, the licence notice, and the refresh, run on
// a scratch copy with a stand-in download. Nothing is downloaded here.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SOURCE_URL, isPlainDomain, parseShortenerList, moduleText, sha256, convertShortenerList } from "../tools/shortener-list/convert.js";
import { LIST_HEADER, checkShortenerList, noticeWithVersion, refreshShortenerList } from "../tools/shortener-list/refresh.js";
import { SHORTENER_HOSTS } from "../extension/detection/shortener-hosts.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => readFileSync(path.join(ROOT, relative), "utf8");
const SOURCE = read("tools/shortener-list/sources/url-shorteners.txt");
const MODULE = read("extension/detection/shortener-hosts.js");
const NOTICE = read("extension/detection/LICENSE-shortener-hosts.md");

test("the list's lines: comments and blanks skipped, case folded, duplicates kept once, sorted", () => {
  assert.deepEqual(parseShortenerList("# a comment\n\nBit.ly\r\nt.co\n  is.gd  \nbit.ly\n#t.ly\n"), ["bit.ly", "is.gd", "t.co"]);
  assert.deepEqual(parseShortenerList(""), []);
});

test("a line that isn't a plain domain stops the conversion, naming the line", () => {
  for (const bad of ["*.bit.ly", "bit.ly/x", "https://bit.ly", "bit.ly:80", "ly", "-bad.com", "bad-.com", "a..b", "bit ly", "bit.ly # note", "bé.com", `${"a".repeat(64)}.com`]) {
    assert.throws(() => parseShortenerList(`# header\nt.co\n${bad}\n`), new RegExp(`^Error: Line 3 isn't a plain domain`), bad);
  }
  assert.throws(() => parseShortenerList(null), /isn't text/);
  assert.equal(isPlainDomain("0.gp"), true);
  assert.equal(isPlainDomain("xn--80ak6aa92e.com"), true);
});

test("the bundled module is the converter's output for the bundled source, byte for byte", () => {
  assert.equal(MODULE, moduleText(parseShortenerList(SOURCE), sha256(SOURCE)));
  assert.deepEqual([...SHORTENER_HOSTS], parseShortenerList(SOURCE));
  assert.equal(SHORTENER_HOSTS.length, 1454);
});

test("the source is the list as downloaded on 2026-11-27, and the notice says so", () => {
  assert.ok(SOURCE.startsWith(LIST_HEADER));
  assert.equal(sha256(SOURCE), "60db5c2034b8fff20b0ca49054beae17488bac6348ce51922621f2d97cd12215");
  assert.ok(NOTICE.includes(`downloaded 2026-11-27, SHA-256 ${sha256(SOURCE)}`));
  assert.ok(MODULE.includes(`SHA-256 ${sha256(SOURCE)}`));
  assert.ok(NOTICE.includes(SOURCE_URL));
});

test("the notice credits the source, names CC BY-SA 4.0 and says what changed", () => {
  assert.match(NOTICE, /PeterDaveHello\/url-shorteners project and its contributors/);
  assert.match(NOTICE, /Attribution-ShareAlike 4\.0 International/);
  assert.match(NOTICE, /https:\/\/creativecommons\.org\/licenses\/by-sa\/4\.0\//);
  assert.match(NOTICE, /No domain was added,\nremoved or edited\./);
  assert.match(SOURCE, /^# Creative Commons Attribution-ShareAlike 4\.0 International License/m);
});

test("a download that isn't the list is refused", () => {
  assert.deepEqual(checkShortenerList(SOURCE).length, 1454);
  assert.throws(() => checkShortenerList("<!doctype html><title>Not found</title>"), /doesn't start with/);
  assert.throws(() => checkShortenerList(`${LIST_HEADER}\nbit.ly\n`), /isn't a plausible size/);
  assert.throws(() => checkShortenerList(`${LIST_HEADER}\n<p>bit.ly</p>\n`, { minHosts: 0 }), /Line 2 isn't a plain domain/);
  assert.throws(() => checkShortenerList(undefined), /doesn't start with/);
});

test("the notice's version row is updated, and a missing row is an error", () => {
  const updated = noticeWithVersion(NOTICE, { date: "2027-01-02", sha256: "a".repeat(64) });
  assert.ok(updated.includes(`downloaded 2027-01-02, SHA-256 ${"a".repeat(64)} |`));
  assert.equal(updated.split("\n").length, NOTICE.split("\n").length);
  assert.throws(() => noticeWithVersion("# no table\n", { date: "2027-01-02", sha256: "a".repeat(64) }), /no version row/);
});

// A scratch copy of the three files the refresh touches.
function scratch() {
  const dir = mkdtempSync(path.join(tmpdir(), "shortener-list-"));
  const toolsDir = path.join(dir, "tools");
  const extensionDir = path.join(dir, "extension");
  mkdirSync(path.join(toolsDir, "sources"), { recursive: true });
  mkdirSync(path.join(extensionDir, "detection"), { recursive: true });
  writeFileSync(path.join(toolsDir, "sources", "url-shorteners.txt"), SOURCE);
  writeFileSync(path.join(extensionDir, "detection", "shortener-hosts.js"), MODULE);
  writeFileSync(path.join(extensionDir, "detection", "LICENSE-shortener-hosts.md"), NOTICE);
  const files = () => ["tools/sources/url-shorteners.txt", "extension/detection/shortener-hosts.js", "extension/detection/LICENSE-shortener-hosts.md"].map((name) => readFileSync(path.join(dir, name), "utf8"));
  return { dir, toolsDir, extensionDir, files };
}

test("converting the bundled source again writes the same module", () => {
  const space = scratch();
  try {
    assert.deepEqual(convertShortenerList(space), { hosts: 1454, sha256: sha256(SOURCE) });
    assert.equal(space.files()[1], MODULE);
  } finally {
    rmSync(space.dir, { recursive: true, force: true });
  }
});

test("when the download is the same list, nothing is written", async () => {
  const space = scratch();
  const asked = [];
  try {
    const result = await refreshShortenerList({ ...space, fetchText: async (url) => (asked.push(url), SOURCE) });
    assert.deepEqual(asked, [SOURCE_URL]);
    assert.equal(result.updated, false);
    assert.deepEqual(space.files(), [SOURCE, MODULE, NOTICE]);
  } finally {
    rmSync(space.dir, { recursive: true, force: true });
  }
});

test("a changed list replaces the source, and the module and the notice follow", async () => {
  const space = scratch();
  const newer = `${SOURCE}lab-short.example\n`;
  try {
    const result = await refreshShortenerList({ ...space, fetchText: async () => newer, today: new Date("2027-01-02T10:00:00Z") });
    assert.deepEqual([result.updated, result.before, result.after], [true, 1454, 1455]);
    const [source, module, notice] = space.files();
    assert.equal(source, newer);
    assert.equal(module, moduleText(parseShortenerList(newer), sha256(newer)));
    assert.ok(notice.includes(`downloaded 2027-01-02, SHA-256 ${sha256(newer)} |`));
  } finally {
    rmSync(space.dir, { recursive: true, force: true });
  }
});

test("a refused download, or a failure while writing, leaves every file as it was", async () => {
  const space = scratch();
  try {
    await assert.rejects(refreshShortenerList({ ...space, fetchText: async () => "<html>error</html>" }), /doesn't start with/);
    assert.deepEqual(space.files(), [SOURCE, MODULE, NOTICE]);
    await assert.rejects(refreshShortenerList({ ...space, fetchText: async () => { throw new Error("offline"); } }), /offline/);
    assert.deepEqual(space.files(), [SOURCE, MODULE, NOTICE]);

    // A notice without its row fails after the source and module are written.
    writeFileSync(path.join(space.extensionDir, "detection", "LICENSE-shortener-hosts.md"), "# changed by hand\n");
    await assert.rejects(refreshShortenerList({ ...space, fetchText: async () => `${SOURCE}lab-short.example\n` }), /no version row/);
    assert.deepEqual(space.files(), [SOURCE, MODULE, "# changed by hand\n"]);
  } finally {
    rmSync(space.dir, { recursive: true, force: true });
  }
});
