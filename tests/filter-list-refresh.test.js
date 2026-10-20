// Tests for tools/filter-lists/refresh.js, the maintainer's list refresh
// (decision 0005 §6, amended 2026-10-20). Nothing here touches the network
// or the repository's own lists: the refresh runs on small made-up lists in
// a temporary folder, with a fake download.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, readdirSync, statSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LISTS, convertAll } from "../tools/filter-lists/convert.js";
import { checkList, isNewerVersion, noticeWithVersions, refreshLists, describeRefresh } from "../tools/filter-lists/refresh.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NOTICE = readFileSync(path.join(ROOT, "extension/blocking/LICENSE-filter-lists.md"), "utf8");
const [EASYLIST, EASYPRIVACY] = LISTS;

const header = (title, version) => `[Adblock Plus 2.0]\n! Version: ${version}\n! Title: ${title}\n! Expires: 4 days (update frequency)\n`;
const easylist = (version, extra = "") =>
  `${header("EasyList", version)}||ads.example^\n||pop.example^$popup\nexample.com##.ad-box\n##.banner-slot\n${extra}`;
const easyprivacy = (version) => `${header("EasyPrivacy", version)}||track.example^\n`;

// A temporary copy of the layout refresh.js works on: the sources, the
// converter's outputs made from them, and the licence notice.
function workspace(version = "202610130000") {
  const dir = mkdtempSync(path.join(tmpdir(), "websentinel-refresh-"));
  const toolsDir = path.join(dir, "tools");
  const extensionDir = path.join(dir, "extension");
  mkdirSync(path.join(toolsDir, "sources"), { recursive: true });
  mkdirSync(path.join(extensionDir, "blocking"), { recursive: true });
  writeFileSync(path.join(toolsDir, "sources", EASYLIST.source), easylist(version));
  writeFileSync(path.join(toolsDir, "sources", EASYPRIVACY.source), easyprivacy(version));
  convertAll({ toolsDir, extensionDir });
  writeFileSync(
    path.join(extensionDir, "blocking/LICENSE-filter-lists.md"),
    noticeWithVersions(NOTICE, { easylist: version, easyprivacy: version })
  );
  return { dir, toolsDir, extensionDir };
}

// Every file under the workspace, by path, as bytes.
function snapshot(dir) {
  const files = {};
  const walk = (folder) => {
    for (const name of readdirSync(folder)) {
      const file = path.join(folder, name);
      if (statSync(file).isDirectory()) walk(file);
      else files[path.relative(dir, file)] = readFileSync(file, "utf8");
    }
  };
  walk(dir);
  return files;
}

const downloads = (texts) => async (url) => {
  const list = LISTS.find((candidate) => candidate.url === url);
  assert.ok(list, `unexpected download ${url}`);
  const text = texts[list.id];
  if (text instanceof Error) throw text;
  return text;
};

const refresh = (space, texts) => refreshLists({ ...space, fetchText: downloads(texts), minBytes: 0 });

// --- The checks -----------------------------------------------------------

test("the bundled lists pass the checks they'd be downloaded under", () => {
  for (const list of LISTS) {
    assert.doesNotThrow(() => checkList(readFileSync(path.join(ROOT, "tools/filter-lists/sources", list.source), "utf8"), list));
  }
});

test("a download that isn't the list it claims to be is refused", () => {
  const html = `<!doctype html><title>Not found</title>${" ".repeat(200_000)}`;
  assert.throws(() => checkList(html, EASYLIST), /doesn't start with "\[Adblock Plus"/);
  assert.throws(() => checkList(easylist("202610200000"), EASYLIST), /plausible size/);
  assert.throws(() => checkList(undefined, EASYLIST, { minBytes: 0 }), /isn't text/);
  assert.throws(() => checkList(easyprivacy("202610200000"), EASYLIST, { minBytes: 0 }), /title isn't "EasyList"/);
  assert.throws(() => checkList(easylist("2026"), EASYLIST, { minBytes: 0 }), /Version/);
  assert.throws(() => checkList("[Adblock Plus 2.0]\n! Title: EasyList\n", EASYLIST, { minBytes: 0 }), /Version/);
  assert.doesNotThrow(() => checkList(easylist("202610200000"), EASYLIST, { minBytes: 0 }));
});

test("only a newer version counts", () => {
  assert.equal(isNewerVersion("202610200000", "202610131011"), true);
  assert.equal(isNewerVersion("202610131011", "202610131011"), false);
  assert.equal(isNewerVersion("202610010000", "202610131011"), false);
  assert.equal(isNewerVersion("202610200000", null), true);
});

test("the licence notice's version table is updated, and a missing row is an error", () => {
  const updated = noticeWithVersions(NOTICE, { easylist: "202610200000", easyprivacy: "202610190000" });

  assert.match(updated, /\| `rules\/easylist\.json` \| EasyList, https:\/\/easylist\.to\/easylist\/easylist\.txt \| 202610200000 \|/);
  assert.match(updated, /\| `rules\/easyprivacy\.json` \| EasyPrivacy, https:\/\/easylist\.to\/easylist\/easyprivacy\.txt \| 202610190000 \|/);
  assert.equal(updated.replace(/\d{12}/g, "V"), NOTICE.replace(/\d{12}/g, "V"));
  assert.throws(() => noticeWithVersions(NOTICE.replace("`rules/easyprivacy.json`", "`rules/other.json`"), {}), /easyprivacy/);
});

// --- The refresh ----------------------------------------------------------

test("when nothing is newer, nothing is written", async () => {
  const space = workspace();
  const before = snapshot(space.dir);

  const result = await refresh(space, { easylist: easylist("202610130000"), easyprivacy: easyprivacy("202610120000") });

  assert.deepEqual(result.updated, []);
  assert.equal(result.after, null);
  assert.deepEqual(snapshot(space.dir), before);
  assert.match(describeRefresh(result), /EasyList: already current \(202610130000\)/);
  rmSync(space.dir, { recursive: true });
});

test("a newer list replaces its source, and every output and the notice follow", async () => {
  const space = workspace();
  const before = snapshot(space.dir);
  const newer = easylist("202610200500", "||fresh-ads.example^\n||fresh-pop.example^$popup\n");

  const result = await refresh(space, { easylist: newer, easyprivacy: easyprivacy("202610130000") });
  const after = snapshot(space.dir);

  assert.deepEqual(result.updated, ["easylist"]);
  assert.deepEqual(result.versions, {
    easylist: { from: "202610130000", to: "202610200500" },
    easyprivacy: { from: "202610130000", to: "202610130000" }
  });
  assert.equal(after["tools/sources/easylist.txt"], newer);
  assert.equal(after["tools/sources/easyprivacy.txt"], before["tools/sources/easyprivacy.txt"]);
  assert.ok(after["extension/blocking/rules/easylist.json"].includes("fresh-ads.example"));
  assert.ok(after["extension/blocking/popup-rules.json"].includes("fresh-pop.example"));
  assert.equal(JSON.parse(after["extension/blocking/conversion-report.json"]).lists.easylist.version, "202610200500");
  assert.ok(after["extension/blocking/LICENSE-filter-lists.md"].includes("easylist.txt | 202610200500 |"));
  assert.ok(after["extension/blocking/LICENSE-filter-lists.md"].includes("easyprivacy.txt | 202610130000 |"));

  const described = describeRefresh(result);
  assert.match(described, /EasyList: 202610130000 -> 202610200500\./);
  assert.match(described, /EasyPrivacy: unchanged \(202610130000\)\./);
  assert.match(described, /EasyList network lines converted: 1 -> 2/);
  assert.match(described, /EasyList pop-up lines converted: 1 -> 2/);
  rmSync(space.dir, { recursive: true });
});

test("if the conversion refuses a newer list, every file is put back", async () => {
  const space = workspace();
  const before = snapshot(space.dir);

  await assert.rejects(
    refresh(space, { easylist: easylist("202610200500", "||ads.example^$badfilter\n"), easyprivacy: easyprivacy("202610200500") }),
    /badfilter/
  );
  assert.deepEqual(snapshot(space.dir), before);
  rmSync(space.dir, { recursive: true });
});

test("a failed or refused download stops the refresh before anything is written", async () => {
  const space = workspace();
  const before = snapshot(space.dir);

  await assert.rejects(
    refresh(space, { easylist: easylist("202610200500"), easyprivacy: new Error("getaddrinfo ENOTFOUND easylist.to") }),
    /ENOTFOUND/
  );
  await assert.rejects(
    refresh(space, { easylist: easylist("202610200500"), easyprivacy: "<!doctype html><p>Captive portal</p>" }),
    /Adblock Plus/
  );
  assert.deepEqual(snapshot(space.dir), before);
  rmSync(space.dir, { recursive: true });
});

test("each list is downloaded from the address decision 0005 used", () => {
  assert.deepEqual(
    LISTS.map(({ id, url }) => [id, url]),
    [
      ["easylist", "https://easylist.to/easylist/easylist.txt"],
      ["easyprivacy", "https://easylist.to/easylist/easyprivacy.txt"]
    ]
  );
});
