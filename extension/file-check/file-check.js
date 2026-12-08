// The file check page (decision 0047 §4): the person chooses a file, or drops
// one on the page, and WebSentinel says what it found, on this computer.
// This file presents. It reads no bytes itself: file-reader.js observes and
// detection/file-findings.js runs the rules, as modules this page loads.
// Nothing is sent or kept; the file stays in this page's memory until
// another is chosen or the page closes (decision 0047 §4.7).
//
// Uses presentation.js's describeFindingType(), describeFindingContext(),
// createSeverityBadge(), showReason(), showElementText(), REASON_CODES_NOTE
// and ELEMENT_CODES_NOTE, loaded before it as a classic script. Every text
// goes in with textContent.

import { readFileObservation, FILE_CHECK_LIMITS } from "./file-reader.js";
import { collectFileFindings } from "../detection/file-findings.js";
import { fileKind } from "../detection/file-kinds.js";
import { categoryOf, extensionsOf } from "../detection/file-types.js";

const MB = 1024 * 1024;

export const FILE_CHECK_TEXT = Object.freeze({
  reading: "Reading the file…",
  checked: "Checked",
  oneAtATime: "Drop one file at a time.",
  unreadable: "WebSentinel couldn't read this file. It may have been moved or deleted since you chose it.",
  unnamed: "This file",
  unrecognised: "WebSentinel doesn't recognise how it starts.",
  archiveUnreadable: "WebSentinel couldn't read this archive's list of files.",
  namesHidden: "WebSentinel can't list its files: their names are hidden.",
  archiveRead: "WebSentinel read the archive's list of files. It didn't unpack any of them.",
  innerArchives: "WebSentinel doesn't open an archive inside an archive.",
  macrosUnread: "WebSentinel couldn't read this Office file's list of contents, so it didn't check it for macros.",
  empty: "WebSentinel found nothing to report about this file. That doesn't mean it's safe.",
  fingerprintExplanation:
    "This is the file's fingerprint (SHA-256). To see whether anyone has reported this exact file, copy it, open VirusTotal and paste it into its search. That sends VirusTotal the fingerprint, not the file. If it has no report, think before uploading a private file: VirusTotal may share what's uploaded with its paying customers.",
  fingerprintTooLarge: `This file is over ${FILE_CHECK_LIMITS.fingerprintBytes / MB} MB, so WebSentinel didn't work out its fingerprint.`,
  fingerprintUnreadable: "WebSentinel couldn't read the whole file to work out its fingerprint.",
  copied: "Copied",
  copyFailed: "Couldn't copy"
});

const byId = (id) => document.getElementById(id);
const dropZone = byId("drop-zone");
const chooseButton = byId("choose-button");
const fileInput = byId("file-input");
const status = byId("status");

// "512 bytes", "1.5 MB", "12 MB".
export function describeSize(bytes) {
  if (!Number.isSafeInteger(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} ${bytes === 1 ? "byte" : "bytes"}`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[unit]}`;
}

function countOf(n, singular, plural) {
  return `${n.toLocaleString("en-US")} ${n === 1 ? singular : plural}`;
}

// "1 shortcut", "3 programs or installers, 2 scripts and 4 others".
function joinCounts(parts) {
  return parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

const ARCHIVE_COUNT_WORDS = [
  ["program", "program or installer", "programs or installers"],
  ["script", "script", "scripts"],
  ["shortcut", "shortcut", "shortcuts"],
  ["disk-image", "disk image", "disk images"],
  ["archive", "archive", "archives"]
];

// The archive's facts, as sentences: how many files and folders, how many of
// each kind its names say, and what wasn't read. Not findings (decision 0047
// §4.4, §6c A).
// The line naming a package read from the archive's list or its stored
// type (decision 0048 §3.2, §3.4), or null.
export function describePackage(packageKind) {
  if (packageKind === "java-archive") {
    return "It's a ZIP archive holding a Java manifest (META-INF/MANIFEST.MF), as a Java app (JAR) does.";
  }
  if (packageKind === "android-app") {
    return "It's a ZIP archive holding AndroidManifest.xml and classes.dex, as an Android app (APK) does.";
  }
  const kind = fileKind(packageKind);
  return kind ? `It's a ZIP archive laid out as ${kind.words}.` : null;
}

export function describeArchive(archive) {
  if (!archive.readable) return [FILE_CHECK_TEXT.archiveUnreadable];
  if (archive.namesHidden) return [FILE_CHECK_TEXT.namesHidden];

  const files = archive.entries.filter((entry) => !entry.folder);
  const folders = archive.entries.length - files.length;
  const packageLine = describePackage(archive.package);
  // Decision 0049 §3.1: where an archive found after other data starts.
  const hiddenLine =
    archive.hiddenAfter > 0
      ? `It holds a ZIP archive after its first ${countOf(archive.hiddenAfter, "byte", "bytes")}.`
      : null;
  const lines = [
    ...(hiddenLine ? [hiddenLine] : []),
    ...(packageLine ? [packageLine] : []),
    files.length === 0 && folders === 0
      ? "It holds no files."
      : `It holds ${countOf(files.length, "file", "files")}${folders > 0 ? ` and ${countOf(folders, "folder", "folders")}` : ""}.`
  ];

  const counts = new Map();
  for (const entry of files) {
    const name = entry.name.slice(Math.max(entry.name.lastIndexOf("/"), entry.name.lastIndexOf("\\")) + 1);
    const category = categoryOf(extensionsOf(name).at(-1) ?? "");
    counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  const named = ARCHIVE_COUNT_WORDS.filter(([category]) => counts.has(category));
  if (named.length > 0) {
    const others = files.length - named.reduce((sum, [category]) => sum + counts.get(category), 0);
    const parts = named.map(([category, singular, plural]) => countOf(counts.get(category), singular, plural));
    if (others > 0) parts.push(countOf(others, "other", "others"));
    lines.push(`Among them: ${joinCounts(parts)}.`);
  }
  if (counts.has("archive")) lines.push(FILE_CHECK_TEXT.innerArchives);
  if (archive.entriesNotRead > 0) {
    lines.push(
      `WebSentinel read the first ${countOf(archive.entries.length, "file", "files")} in its list. ${archive.entriesNotRead.toLocaleString("en-US")} more weren't read.`
    );
  }
  if (archive.officePackage && archive.officePackage.macroProject === null) lines.push(FILE_CHECK_TEXT.macrosUnread);
  return lines;
}

function paragraph(text, className) {
  const element = document.createElement("p");
  element.textContent = text;
  if (className) element.className = className;
  return element;
}

// One finding: its badge, name, context line and reasons, as the popup's
// Downloads section shows one. Returns whether a reason needed codes.
function findingItem(finding) {
  const item = document.createElement("li");
  const name = document.createElement("strong");
  name.textContent = describeFindingType(finding.type);
  const reasons = document.createElement("ul");
  let coded = false;
  for (const reason of finding.reasons) {
    const shown = showReason(reason);
    const line = document.createElement("li");
    line.textContent = shown.text;
    reasons.append(line);
    coded ||= shown.coded;
  }
  item.append(createSeverityBadge(finding.severity), " ", name, paragraph(describeFindingContext(finding.type) ?? "", "note"), reasons);
  return { item, coded };
}

function showFingerprint(fingerprint) {
  const value = byId("fingerprint-value");
  const actions = byId("fingerprint-actions");
  const explanation = byId("fingerprint-explanation");
  byId("copy-status").textContent = "";
  if (typeof fingerprint?.sha256 === "string") {
    value.textContent = fingerprint.sha256;
    value.className = "fingerprint-value";
    actions.hidden = false;
    explanation.textContent = FILE_CHECK_TEXT.fingerprintExplanation;
    explanation.hidden = false;
  } else {
    value.textContent = fingerprint?.skipped === "too-large" ? FILE_CHECK_TEXT.fingerprintTooLarge : FILE_CHECK_TEXT.fingerprintUnreadable;
    value.className = "";
    actions.hidden = true;
    explanation.hidden = true;
  }
  byId("fingerprint").hidden = false;
}

// Draws one observation and its findings.
export function showResult(observation, findings) {
  const heading = byId("result-heading");
  const nameNote = byId("result-name-note");
  const shownName = showElementText(observation.name);
  heading.textContent = shownName.text || FILE_CHECK_TEXT.unnamed;
  nameNote.textContent = shownName.coded ? ELEMENT_CODES_NOTE : "";
  nameNote.hidden = !shownName.coded;
  byId("result-size").textContent = `Size: ${describeSize(observation.size)}`;

  const kind = fileKind(observation.kind);
  byId("result-kind").textContent = kind ? `It ${kind.end ? "ends" : "starts"} the way ${kind.words} does.` : FILE_CHECK_TEXT.unrecognised;

  const archive = byId("result-archive");
  archive.replaceChildren();
  if (observation.archive) {
    archive.append(...describeArchive(observation.archive).map((line) => paragraph(line)));
    if (observation.archive.readable && !observation.archive.namesHidden) archive.append(paragraph(FILE_CHECK_TEXT.archiveRead, "note"));
  }

  const list = byId("result-findings");
  list.replaceChildren();
  let coded = false;
  for (const finding of findings) {
    const shown = findingItem(finding);
    list.append(shown.item);
    coded ||= shown.coded;
  }
  list.hidden = findings.length === 0;
  const empty = byId("result-empty");
  empty.textContent = findings.length === 0 ? FILE_CHECK_TEXT.empty : "";
  empty.hidden = findings.length > 0;
  const codesNote = byId("result-codes-note");
  codesNote.textContent = coded ? REASON_CODES_NOTE : "";
  codesNote.hidden = !coded;

  byId("result").hidden = false;
  showFingerprint(observation.fingerprint);
}

function hideResult() {
  byId("result").hidden = true;
  byId("fingerprint").hidden = true;
}

// A newer file wins: a check that finishes after another was started is
// dropped.
let latest = 0;

export async function checkFile(file) {
  const run = (latest += 1);
  hideResult();
  status.textContent = FILE_CHECK_TEXT.reading;
  const observation = await readFileObservation(file);
  if (run !== latest) return null;
  if (!observation.readable) {
    status.textContent = FILE_CHECK_TEXT.unreadable;
    return observation;
  }
  const findings = collectFileFindings(observation);
  showResult(observation, findings);
  status.textContent = FILE_CHECK_TEXT.checked;
  return { observation, findings };
}

chooseButton.addEventListener("click", () => fileInput.click());

fileInput.addEventListener("change", () => {
  const [file] = fileInput.files ?? [];
  // Cleared, so choosing the same file again checks it again.
  fileInput.value = "";
  if (file) return checkFile(file);
  return null;
});

// MDN, "File drag and drop": "the element must also cancel the dragover
// event" for drop to fire, and a drop the page doesn't cancel opens the
// file in the tab. The whole page takes the drop.
function carriesFiles(event) {
  return [...(event.dataTransfer?.types ?? [])].includes("Files");
}

window.addEventListener("dragover", (event) => {
  if (!carriesFiles(event)) return;
  event.preventDefault();
  dropZone.dataset.dragging = "true";
});

window.addEventListener("dragleave", (event) => {
  if (event.relatedTarget == null) delete dropZone.dataset.dragging;
});

window.addEventListener("drop", (event) => {
  delete dropZone.dataset.dragging;
  if (!carriesFiles(event)) return null;
  event.preventDefault();
  const files = [...(event.dataTransfer?.files ?? [])];
  if (files.length !== 1) {
    status.textContent = FILE_CHECK_TEXT.oneAtATime;
    return null;
  }
  return checkFile(files[0]);
});

// The Copy button: the fingerprint to the clipboard, as the dashboard's
// reports copy (decision 0014), with no permission.
byId("copy-button").addEventListener("click", async () => {
  const copyStatus = byId("copy-status");
  try {
    await navigator.clipboard.writeText(byId("fingerprint-value").textContent);
    copyStatus.textContent = FILE_CHECK_TEXT.copied;
  } catch {
    copyStatus.textContent = FILE_CHECK_TEXT.copyFailed;
  }
});
