// Opens the file check in a new tab (decision 0047 §4.1), from the popup's
// and the dashboard's Downloads sections. tabs.create needs no permission
// from an extension page (dashboard/open-dashboard.js). A second press opens
// a second tab, which is harmless: each page checks its own file.

export const FILE_CHECK_PAGE = "file-check/file-check.html";

// True when the tab was opened.
export async function openFileCheck() {
  try {
    await chrome.tabs.create({ url: chrome.runtime.getURL(FILE_CHECK_PAGE) });
    return true;
  } catch {
    return false;
  }
}
