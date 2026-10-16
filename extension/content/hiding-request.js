// Asks the service worker to insert this site's element-hiding rules
// (decision 0006). Sent once, at document_start, from the top frame. The
// message carries nothing: the worker takes the site from the sender's
// origin, which the browser fills in. The generic rules need no message;
// they are registered stylesheets.
//
// Classic script, in manifest.json's document_start entry.

try {
  chrome.runtime.sendMessage({ type: "hiding-request" }).catch(() => {});
} catch (error) {
  // The extension was reloaded; this page's content script has no extension behind it.
}
