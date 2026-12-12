// The download checks' switch, shared by the settings page (decision 0012
// §4) and, since decision 0051 §3.2, the popup's Downloads section: the
// permission it asks for, the call, and the words both show.
//
// Turning it on asks the browser for the optional "downloads" permission,
// inside the press, as chrome.permissions requires: the request is made
// before anything is awaited. The browser shows its own prompt the first
// time, and again after a refusal, but not after a turn-off:
// permissions.remove() keeps the grant, so the next request is granted
// without a prompt (Chromium's permissions_api.cc, decision 0050 §2.2).
// Turning it off gives the permission back, and the worker clears what it
// kept (downloads/download-watch.js, on permissions.onRemoved).
//
// From the popup, a prompt takes focus and the popup closes, so the answer
// never reaches it. Pressing Allow still grants the permission, and the
// popup shows "On" when it's opened again (measured in headed Brave,
// decision 0051 §2.1).

export const DOWNLOADS_PERMISSIONS = { permissions: ["downloads"] };

export const DOWNLOAD_SWITCH_TEXT = Object.freeze({
  turnOn: "Turn on download checks",
  turnOff: "Turn off download checks",
  declined: "The browser didn't grant the permission.",
  failed: "WebSentinel couldn't change this. Try again."
});

// Turns the checks on or off. Resolves true when it's done, and false when
// the browser didn't grant the permission. Rejects when the call failed, in
// which case nothing changed.
export async function switchDownloadChecks(on) {
  if (on) {
    return (await chrome.permissions.request(DOWNLOADS_PERMISSIONS)) === true;
  }
  await chrome.permissions.remove(DOWNLOADS_PERMISSIONS);
  return true;
}
