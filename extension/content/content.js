// Page-facing coordinator: receives scan requests relayed by the service
// worker and responds. Real scanning is wired in next (still this phase,
// next commit) via scanner.js -- this stub only proves the message path
// works end to end before scanning logic is layered on top of it.

console.log("WebSentinel content script loaded.");

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== "string") {
    return;
  }

  if (message.type === "scan-page") {
    console.log("Content script received scan request.");

    sendResponse({
      type: "scan-response",
      message: "Content script received scan request."
    });
  }
});
