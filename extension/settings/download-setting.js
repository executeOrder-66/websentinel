// The settings page's download checks switch (decision 0012 §4). Turning
// it on asks the browser for the optional "downloads" permission, inside
// the click, as chrome.permissions requires; the browser shows its own
// prompt. Turning it off gives the permission back, and the worker clears
// what it kept (downloads/download-watch.js, on permissions.onRemoved).
//
// On the settings page rather than in the popup: a permission prompt takes
// focus, and a popup closes when it loses focus.

const PERMISSIONS = { permissions: ["downloads"] };

export const DOWNLOAD_SETTING_TEXT = Object.freeze({
  on: "On. WebSentinel checks each download when it finishes.",
  off: "Off.",
  turnOn: "Turn on download checks",
  turnOff: "Turn off download checks",
  declined: "Off. The browser didn't grant the permission.",
  failed: "WebSentinel couldn't change this. Try again."
});

const state = document.getElementById("downloads-state");
const toggle = document.getElementById("downloads-toggle");
let enabled = false;

function show(on, text) {
  enabled = on;
  state.textContent = text ?? (on ? DOWNLOAD_SETTING_TEXT.on : DOWNLOAD_SETTING_TEXT.off);
  toggle.textContent = on ? DOWNLOAD_SETTING_TEXT.turnOff : DOWNLOAD_SETTING_TEXT.turnOn;
  toggle.hidden = false;
}

async function refresh(text) {
  show((await chrome.permissions.contains(PERMISSIONS)) === true, text);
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
    state.textContent = DOWNLOAD_SETTING_TEXT.failed;
  }
});

// Another settings tab, or chrome://extensions, can change it too.
chrome.permissions.onAdded?.addListener(() => refresh());
chrome.permissions.onRemoved?.addListener(() => refresh());

export const downloadSettingShown = refresh().catch(() => {
  state.textContent = DOWNLOAD_SETTING_TEXT.failed;
});
