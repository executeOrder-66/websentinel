// Extension-level coordination point: relays the popup's scan request to
// the content script in the active tab. Does not scan, detect, or score --
// see CLAUDE.md's scanner/detection separation rule. No "tabs" permission
// needed here: only tab.id is read, and id is available from tabs.query()
// without host access (url/title would require it -- we don't use them).

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== "string") {
    return;
  }

  if (message.type !== "scan-page") {
    return;
  }

  (async () => {
    try {
      const [tab] = await chrome.tabs.query({
        active: true,
        lastFocusedWindow: true
      });

      if (!tab?.id) {
        throw new Error("No active tab found.");
      }

      const response = await chrome.tabs.sendMessage(tab.id, {
        type: "scan-page"
      });

      sendResponse(response);
    } catch (error) {
      console.error("Failed to contact content script:", error);

      sendResponse({
        type: "scan-error",
        message: "Unable to contact the page."
      });
    }
  })();

  return true; // keep the message channel open for the async response above
});
