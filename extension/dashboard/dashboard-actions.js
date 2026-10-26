// The only dashboard file that calls an extension API other than storage
// (decision 0013 §5). It sends two requests, and listens for none: an
// extension page hears content scripts' messages, so a listener here would
// answer them (Lesson 10.16.1 §2).
//
//   - download-checks: this session's download checks, which the worker
//     answers as it does the popup's (the rule runs in the worker,
//     decision 0012);
//   - clear-activity: the worker clears the activity record inside its
//     store's queue, and only for this page's top frame. The page can't
//     clear it itself: a remove here can land between the worker's read
//     and write of a list, and the list comes back (Lesson 10.16.2 §8).
//
// It also opens the settings page, and shows a download in its folder.
// Every function resolves, and never rejects.

export async function requestDownloadChecks() {
  try {
    const reply = await chrome.runtime.sendMessage({ type: "download-checks" });
    return reply?.type === "download-checks" ? reply : null;
  } catch {
    return null;
  }
}

// { ok, cleared }: how many tabs' lists were removed, or ok false.
export async function requestClearActivity() {
  try {
    const reply = await chrome.runtime.sendMessage({ type: "clear-activity" });
    if (reply?.type === "activity-cleared" && Number.isSafeInteger(reply.cleared) && reply.cleared >= 0) {
      return { ok: true, cleared: reply.cleared };
    }
  } catch {
    // The worker didn't answer.
  }
  return { ok: false, cleared: 0 };
}

export async function openSettingsPage() {
  try {
    await chrome.runtime.openOptionsPage();
    return true;
  } catch {
    return false;
  }
}

export function showDownload(id) {
  try {
    chrome.downloads?.show(id);
  } catch {
    // The permission was given back since the page drew.
  }
}
