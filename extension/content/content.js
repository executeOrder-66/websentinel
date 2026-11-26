// Page-facing coordinator: receives scan requests relayed by the service
// worker, delegates the actual page inspection to scanner.js, and returns
// the resulting observations. This file coordinates messaging; it does not
// contain scanning logic itself -- see CLAUDE.md's scanner/detection
// separation and Lesson 10.3.1's "the scanner observes, it does not decide."

// Depends on scanner/scanner.js (scanPage) and inspect/inspect-controller.js
// (inspectController), loaded earlier by
// manifest.json's content_scripts "js" array -- content.js must stay last
// in that array. Classic script, not an ES module: Chrome's content_scripts
// manifest key has no module option, so an `import` here fails with
// "Cannot use import statement outside a module" and the listener below
// never registers.

// No "loaded" line in the page's console, which Lesson 9.3.2 §3 adds as a
// first check: it told anyone with the page's developer tools open that
// WebSentinel is installed (decision 0027, F8). A scan answering shows it
// loaded.

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== "string") {
    return;
  }

  if (message.type === "scan-page") {
    const observations = scanPage();

    // When this page started, so the worker adds only the downloads placed
    // on this page, not on one it replaced (decision 0012 §4a).
    sendResponse({
      type: "scan-response",
      observations,
      startedAt: performance.timeOrigin
    });
  }

  // Inspect Mode on or off, from the popup through the service worker
  // (decision 0007). The reply says which it is now.
  if (message.type === "inspect-toggle") {
    sendResponse({ type: "inspect-state", active: inspectController.toggle() });
  }

  // Inspect Mode off, from the worker when the person closed its side panel
  // (decision 0026 §4b). Already off is answered the same.
  if (message.type === "inspect-stop") {
    inspectController.stop();
    sendResponse({ type: "inspect-state", active: false });
  }

  // The site the per-site blocking switch acts on (decision 0005): the
  // hostname only, no port or path. And when this page started, so the
  // popup's summary counts only this page's blocked requests (Phase 12).
  if (message.type === "page-host") {
    sendResponse({ type: "page-host", host: location.hostname, startedAt: performance.timeOrigin });
  }
});
