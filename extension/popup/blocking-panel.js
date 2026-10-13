// The popup's ad and tracker blocking panel (decision 0005 §2): whether the
// filter lists are blocking on this site, and a button to switch them off
// or back on here. It asks the service worker, which owns the rules, and
// shows the answer. It decides nothing itself. Phase 11 adds what was
// blocked.
//
// Wording: the lists, not WebSentinel, decide what counts as an ad or a
// tracker, so the panel names them and claims nothing about the page
// (CLAUDE.md hard boundary #4).
//
// Classic script, loaded after presentation.js by popup.html.

const blockingStatus = document.getElementById("blocking-status");
const blockingButton = document.getElementById("blocking-button");
const blockingNote = document.getElementById("blocking-note");

const BLOCKING_UNAVAILABLE_TEXT = {
  "private-window": "Blocking can't be switched off for a site in a private window.",
  "blocking-error": "WebSentinel couldn't read its blocking settings. That's a bug in WebSentinel.",
  default: "Blocking can't be switched for this page. The browser's own pages can't be changed."
};

// Chrome applies the switch when a page loads (blocking/site-switch.js).
const RELOAD_NOTE = "Reload the page for this to take effect.";

let shownState = null;

function renderBlocking(response, { changed = false } = {}) {
  if (response?.type !== "blocking-state") {
    shownState = null;
    blockingStatus.textContent =
      response?.type === "blocking-error"
        ? BLOCKING_UNAVAILABLE_TEXT["blocking-error"]
        : BLOCKING_UNAVAILABLE_TEXT[response?.reason] ?? BLOCKING_UNAVAILABLE_TEXT.default;
    blockingButton.hidden = true;
    blockingNote.hidden = true;
    return;
  }

  shownState = { host: response.host, blocking: response.blocking };
  blockingStatus.textContent = `${response.blocking ? "On" : "Off"} for ${response.host}.`;
  blockingButton.textContent = response.blocking ? "Turn off for this site" : "Turn on for this site";
  blockingButton.hidden = false;
  blockingNote.textContent = changed ? RELOAD_NOTE : "";
  blockingNote.hidden = !changed;
}

async function askWorker(message, options) {
  try {
    renderBlocking(await chrome.runtime.sendMessage(message), options);
  } catch (error) {
    console.error("Blocking request failed:", error);
    renderBlocking(null);
  }
}

blockingButton.addEventListener("click", () => {
  if (shownState) {
    return askWorker({ type: "set-blocking", blocking: !shownState.blocking }, { changed: true });
  }
});

// The panel's state when the popup opens.
const blockingPanelShown = askWorker({ type: "blocking-state" });
