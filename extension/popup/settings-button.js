// The popup's Settings button (decision 0051 §3.1), beside "Open dashboard":
// the popup's one way to the settings page, where blocked sites and
// download checks are managed. It took the place of the Blocked sites
// section's "Manage" and the Downloads section's "Settings", which opened
// the same page.

document.getElementById("settings-button").addEventListener("click", () => chrome.runtime.openOptionsPage());
