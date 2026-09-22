// Page-facing coordinator: receives scan requests relayed by the service
// worker, delegates the actual page inspection to scanner.js, and returns
// the resulting observations. This file coordinates messaging; it does not
// contain scanning logic itself -- see CLAUDE.md's scanner/detection
// separation and Lesson 10.3.1's "the scanner observes, it does not decide."

import { scanPage } from "../scanner/scanner.js";

console.log("WebSentinel content script loaded.");

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== "string") {
    return;
  }

  if (message.type === "scan-page") {
    const observations = scanPage();

    sendResponse({
      type: "scan-response",
      observations
    });
  }
});
