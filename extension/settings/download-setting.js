// The settings page's download checks switch (decision 0012 §4). Turning
// it on asks the browser for the optional "downloads" permission, inside
// the click, as chrome.permissions requires. The browser shows its own
// prompt the first time, and again after a refusal, but not after a turn
// off: permissions.remove() keeps the grant, so the next request is granted
// without a prompt (Chromium's permissions_api.cc, decision 0050 §2.2). The
// page's sentence says the browser "may ask". Turning it off gives the
// permission back, and the worker clears what it kept
// (downloads/download-watch.js, on permissions.onRemoved).
//
// On the settings page rather than in the popup: a permission prompt takes
// focus, and a popup closes when it loses focus.

const PERMISSIONS = { permissions: ["downloads"] };

// The state is a word, "On" or "Off", with no period, as the dashboard's
// "Download checks" row has it; what more there is to say goes in the note
// under the button (decision 0042 §2a).
export const DOWNLOAD_SETTING_TEXT = Object.freeze({
  on: "On",
  off: "Off",
  onNote: "WebSentinel checks each download when it finishes.",
  turnOn: "Turn on download checks",
  turnOff: "Turn off download checks",
  declined: "The browser didn't grant the permission.",
  failed: "WebSentinel couldn't change this. Try again."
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
  show((await chrome.permissions.contains(PERMISSIONS)) === true, noteText);
}

toggle.addEventListener("click", async () => {
  try {
    if (enabled) {
      await chrome.permissions.remove(PERMISSIONS);
      await refresh();
    } else {
      const granted = await chrome.permissions.request(PERMISSIONS);
      await refresh(granted ? undefined : DOWNLOAD_SETTING_TEXT.declined);
    }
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
