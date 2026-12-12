// The settings page's download checks switch (decision 0012 §4). The
// permission, the call and the words are shared with the popup's switch
// (downloads/download-switch.js, decision 0051 §3.2), which says when the
// browser shows its own prompt. The page's sentence says the browser "may
// ask" (decision 0050).

import { DOWNLOADS_PERMISSIONS, DOWNLOAD_SWITCH_TEXT, switchDownloadChecks } from "../downloads/download-switch.js";

// The state is a word, "On" or "Off", with no period, as the dashboard's
// "Download checks" row has it; what more there is to say goes in the note
// under the button (decision 0042 §2a).
export const DOWNLOAD_SETTING_TEXT = Object.freeze({
  on: "On",
  off: "Off",
  onNote: "WebSentinel checks each download when it finishes.",
  ...DOWNLOAD_SWITCH_TEXT
});

const state = document.getElementById("downloads-state");
const note = document.getElementById("downloads-note");
const toggle = document.getElementById("downloads-toggle");
let enabled = false;

function show(on, noteText) {
  enabled = on;
  state.textContent = on ? DOWNLOAD_SETTING_TEXT.on : DOWNLOAD_SETTING_TEXT.off;
  state.dataset.state = on ? "on" : "off";
  state.hidden = false;
  note.textContent = noteText ?? (on ? DOWNLOAD_SETTING_TEXT.onNote : "");
  toggle.textContent = on ? DOWNLOAD_SETTING_TEXT.turnOff : DOWNLOAD_SETTING_TEXT.turnOn;
  toggle.hidden = false;
}

async function refresh(noteText) {
  show((await chrome.permissions.contains(DOWNLOADS_PERMISSIONS)) === true, noteText);
}

toggle.addEventListener("click", async () => {
  try {
    const done = await switchDownloadChecks(!enabled);
    await refresh(done ? undefined : DOWNLOAD_SETTING_TEXT.declined);
  } catch {
    // The change didn't happen: the pill keeps the state it showed.
    note.textContent = DOWNLOAD_SETTING_TEXT.failed;
  }
});

// Another settings tab, or chrome://extensions, can change it too.
chrome.permissions.onAdded?.addListener(() => refresh());
chrome.permissions.onRemoved?.addListener(() => refresh());

// If the state can't be read at all, there's no state to show.
export const downloadSettingShown = refresh().catch(() => {
  state.hidden = true;
  note.textContent = DOWNLOAD_SETTING_TEXT.failed;
});
