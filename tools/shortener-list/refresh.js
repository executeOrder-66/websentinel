// Refreshes the bundled list of link-shortening services (decision 0038).
// The maintainer runs it on their own machine; the extension never fetches
// anything, so hard boundary #2 is unchanged. Run from the repository root:
//
//   node tools/shortener-list/refresh.js
//
// It downloads the list from convert.js's SOURCE_URL and checks it: its
// first line is the list's own header, every other line is a comment or a
// plain domain, and it holds a plausible number of them. A downloaded file is
// untrusted data, and is only ever read as text. The list has no version
// line, so a download is new when its SHA-256 differs from the bundled
// source's. Then it writes the source, converts it, and puts the date and
// the SHA-256 in the licence notice's table. If the check or the conversion
// fails, the previous source, module and notice are put back.
//
// It doesn't run the tests or commit. Afterwards: run the tests, smoke-test
// in Brave, and commit the source, the module and the notice together.

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SOURCE_URL, SOURCE_FILE, OUTPUT_FILE, parseShortenerList, sha256, convertShortenerList } from "./convert.js";

export const LIST_HEADER = "# URL shortener domains collection";
// The list held 1,454 domains on 2026-11-27. Fewer than this is a cut-off
// download or another file; more than the maximum isn't this list.
export const MIN_HOSTS = 500;
export const MAX_HOSTS = 100_000;
const DOWNLOAD_TIMEOUT_MS = 60_000;

const NOTICE_FILE = path.join("detection", "LICENSE-shortener-hosts.md");

// Throws, with the reason, unless `text` looks like the list.
export function checkShortenerList(text, { minHosts = MIN_HOSTS } = {}) {
  if (typeof text !== "string" || !text.startsWith(LIST_HEADER)) {
    throw new Error(`The download doesn't start with "${LIST_HEADER}"`);
  }
  const hosts = parseShortenerList(text);
  if (hosts.length < minHosts || hosts.length > MAX_HOSTS) {
    throw new Error(`${hosts.length} domains isn't a plausible size for the list`);
  }
  return hosts;
}

// The notice's row for the module ends in "downloaded <date>, SHA-256
// <64 hex digits>". Throws if there's no such row.
export function noticeWithVersion(notice, { date, sha256: digest }) {
  const row = /^(\| `detection\/shortener-hosts\.js` \|[^\n]*\| )downloaded \d{4}-\d{2}-\d{2}, SHA-256 [0-9a-f]{64}( \|)$/m;
  if (!row.test(notice)) {
    throw new Error("The licence notice has no version row for detection/shortener-hosts.js");
  }
  return notice.replace(row, `$1downloaded ${date}, SHA-256 ${digest}$2`);
}

async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS), redirect: "follow" });
  if (!response.ok) {
    throw new Error(`${url} answered ${response.status}`);
  }
  return response.text();
}

// Returns { updated, from, to, before, after }: the two SHA-256 digests and
// the number of domains before and after.
export async function refreshShortenerList({ toolsDir, extensionDir, fetchText = download, today = new Date(), minHosts = MIN_HOSTS }) {
  const sourcePath = path.join(toolsDir, SOURCE_FILE);
  const modulePath = path.join(extensionDir, OUTPUT_FILE);
  const noticePath = path.join(extensionDir, NOTICE_FILE);
  const previous = { source: readFileSync(sourcePath, "utf8"), module: readFileSync(modulePath, "utf8"), notice: readFileSync(noticePath, "utf8") };
  const before = parseShortenerList(previous.source).length;

  const text = await fetchText(SOURCE_URL);
  const hosts = checkShortenerList(text, { minHosts });
  const from = sha256(previous.source);
  const to = sha256(text);
  if (from === to) {
    return { updated: false, from, to, before, after: before };
  }

  try {
    writeFileSync(sourcePath, text);
    convertShortenerList({ toolsDir, extensionDir });
    writeFileSync(noticePath, noticeWithVersion(previous.notice, { date: today.toISOString().slice(0, 10), sha256: to }));
    return { updated: true, from, to, before, after: hosts.length };
  } catch (error) {
    writeFileSync(sourcePath, previous.source);
    writeFileSync(modulePath, previous.module);
    writeFileSync(noticePath, previous.notice);
    throw error;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const toolsDir = path.dirname(fileURLToPath(import.meta.url));
  try {
    const result = await refreshShortenerList({ toolsDir, extensionDir: path.resolve(toolsDir, "../../extension") });
    console.log(
      result.updated
        ? `The list changed: ${result.before} -> ${result.after} domains (SHA-256 ${result.from.slice(0, 16)} -> ${result.to.slice(0, 16)}). Next: run node --test "tests/**/*.test.js", smoke-test in Brave, and commit the source, the module and the notice together.`
        : `The list is already current: ${result.before} domains (SHA-256 ${result.from.slice(0, 16)}).`
    );
  } catch (error) {
    console.error(`Refresh stopped, and the bundled list is as it was: ${error.message}`);
    process.exitCode = 1;
  }
}
