// Refreshes the bundled filter lists (decision 0005 §6, amended
// 2026-10-20). The maintainer runs it on their own machine; the extension
// never fetches anything, so hard boundary #2 is unchanged. Run from the
// repository root:
//
//   node tools/filter-lists/refresh.js
//
// For each list in convert.js's LISTS it:
//   1. downloads the list from its `url`;
//   2. checks it is that list: the "[Adblock Plus" first line, its
//      "! Title:", a "! Version:" and a plausible size. A downloaded file is
//      untrusted data, and is only ever read as text;
//   3. keeps it only if its version is newer than the bundled one.
// If any list is newer, it writes the new sources, converts everything with
// convertAll(), updates the licence notice's version table, and prints what
// changed. If a download, a check or the conversion fails (convert.js stops
// on $badfilter, or when the rules would go over Chrome's guaranteed
// budget), the previous sources, outputs and notice are all put back.
//
// It doesn't run the tests or commit. Afterwards: run the tests (a fixture
// whose rule the lists dropped fails there), smoke-test in Brave, and
// commit the sources and outputs together.

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LISTS, listVersion, convertAll } from "./convert.js";

// A list smaller than this is an error page or a cut-off download: the
// bundled ones are about 1.5 and 2.1 MB. Larger than the maximum is not a
// filter list either.
export const MIN_LIST_BYTES = 100_000;
export const MAX_LIST_BYTES = 20_000_000;
const DOWNLOAD_TIMEOUT_MS = 60_000;

const NOTICE_FILE = path.join("blocking", "LICENSE-filter-lists.md");

// Throws, with the reason, unless `text` looks like `list`.
export function checkList(text, list, { minBytes = MIN_LIST_BYTES } = {}) {
  if (typeof text !== "string") {
    throw new Error(`${list.title}: the download isn't text`);
  }
  const bytes = Buffer.byteLength(text, "utf8");
  if (bytes < minBytes || bytes > MAX_LIST_BYTES) {
    throw new Error(`${list.title}: ${bytes} bytes isn't a plausible size for the list`);
  }
  if (!text.startsWith("[Adblock Plus")) {
    throw new Error(`${list.title}: the download doesn't start with "[Adblock Plus"`);
  }
  if (!new RegExp(`^! Title: ${list.title}\\r?$`, "m").test(text)) {
    throw new Error(`${list.title}: the download's title isn't "${list.title}"`);
  }
  if (!/^\d{12}$/.test(listVersion(text) ?? "")) {
    throw new Error(`${list.title}: the download has no "! Version:" of 12 digits`);
  }
}

// Versions are yyyymmddhhmm, so they compare as numbers.
export function isNewerVersion(candidate, current) {
  return current === null || Number(candidate) > Number(current);
}

// The notice's table row for each list carries its version as the last
// cell. Throws if a list has no row.
export function noticeWithVersions(notice, versions) {
  let text = notice;
  for (const list of LISTS) {
    const row = new RegExp(`^(\\| \`rules/${list.id}\\.json\` \\|[^\\n]*\\| )(\\d{12})( \\|)$`, "m");
    if (!row.test(text)) {
      throw new Error(`The licence notice has no version row for ${list.id}`);
    }
    text = text.replace(row, `$1${versions[list.id]}$3`);
  }
  return text;
}

async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS), redirect: "follow" });
  if (!response.ok) {
    throw new Error(`${url} answered ${response.status}`);
  }
  return response.text();
}

// fetchText(url) -> the list's text. Returns { updated: [list ids],
// versions: { id: { from, to } }, before, after } where before and after
// are conversion reports (after is null when nothing was newer).
export async function refreshLists({ toolsDir, extensionDir, fetchText = download, minBytes = MIN_LIST_BYTES }) {
  const sourcePath = (list) => path.join(toolsDir, "sources", list.source);
  const noticePath = path.join(extensionDir, NOTICE_FILE);
  const reportPath = path.join(extensionDir, "blocking", "conversion-report.json");

  const previous = Object.fromEntries(LISTS.map((list) => [list.id, readFileSync(sourcePath(list), "utf8")]));
  const previousNotice = readFileSync(noticePath, "utf8");
  const before = JSON.parse(readFileSync(reportPath, "utf8"));

  // Every download is checked before anything is written.
  const downloaded = {};
  for (const list of LISTS) {
    const text = await fetchText(list.url);
    checkList(text, list, { minBytes });
    downloaded[list.id] = text;
  }

  const versions = {};
  const updated = [];
  for (const list of LISTS) {
    const from = listVersion(previous[list.id]);
    const to = listVersion(downloaded[list.id]);
    if (isNewerVersion(to, from)) {
      updated.push(list.id);
      versions[list.id] = { from, to };
    } else {
      versions[list.id] = { from, to: from };
    }
  }

  if (updated.length === 0) {
    return { updated, versions, before, after: null };
  }

  const restore = () => {
    for (const list of LISTS) writeFileSync(sourcePath(list), previous[list.id]);
    convertAll({ toolsDir, extensionDir });
    writeFileSync(noticePath, previousNotice);
  };

  try {
    for (const id of updated) {
      writeFileSync(sourcePath(LISTS.find((list) => list.id === id)), downloaded[id]);
    }
    const after = convertAll({ toolsDir, extensionDir });
    writeFileSync(
      noticePath,
      noticeWithVersions(previousNotice, Object.fromEntries(LISTS.map((list) => [list.id, versions[list.id].to])))
    );
    return { updated, versions, before, after };
  } catch (error) {
    try {
      restore();
    } catch (restoreError) {
      const failed = new Error(
        `${error.message}. Putting the previous files back also failed (${restoreError.message}): restore tools/filter-lists/sources and extension/blocking with git`
      );
      failed.restoreFailed = true;
      throw failed;
    }
    throw error;
  }
}

// What changed, for the maintainer: versions, then each count that moved.
export function describeRefresh({ updated, versions, before, after }) {
  if (updated.length === 0) {
    return LISTS.map((list) => `${list.title}: already current (${versions[list.id].from}).`).join("\n");
  }

  const lines = LISTS.map((list) => {
    const { from, to } = versions[list.id];
    return from === to ? `${list.title}: unchanged (${from}).` : `${list.title}: ${from} -> ${to}.`;
  });
  const counts = [
    ["Network rules", (r) => r.totalRules],
    ...LISTS.map((list) => [`${list.title} network lines converted`, (r) => r.lists[list.id].converted]),
    ...LISTS.map((list) => [`${list.title} pop-up lines converted`, (r) => r.popup?.[list.id]?.converted ?? 0]),
    ["Generic hiding selectors", (r) => r.hiding.genericIndexed + r.hiding.genericUnindexed],
    ["Sites with their own hiding rules", (r) => r.hiding.sites]
  ];
  for (const [label, read] of counts) {
    const was = read(before);
    const now = read(after);
    lines.push(`${label}: ${was === now ? `${now} (unchanged)` : `${was} -> ${now}`}`);
  }
  lines.push(`Network rules within Chrome's guaranteed ${after.budget}: ${after.totalRules <= after.budget ? "yes" : "NO"}.`);
  lines.push('Next: run node --test "tests/**/*.test.js", smoke-test in Brave, and commit the sources and outputs together.');
  return lines.join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const toolsDir = path.dirname(fileURLToPath(import.meta.url));
  try {
    const result = await refreshLists({ toolsDir, extensionDir: path.resolve(toolsDir, "../../extension") });
    console.log(describeRefresh(result));
  } catch (error) {
    console.error(
      error.restoreFailed
        ? `Refresh stopped: ${error.message}`
        : `Refresh stopped, and the bundled lists and outputs are as they were: ${error.message}`
    );
    process.exitCode = 1;
  }
}
