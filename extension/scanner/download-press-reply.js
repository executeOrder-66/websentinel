// Answers the service worker's question when a download starts: did this
// page have a click or key press in the last 5 seconds? (decision 0012
// §4a; Lesson 10.13.2 §3). The answer comes from the press the new-tab
// observer already records (lastPressOnThisPage(), decision 0004): trusted
// presses only, never a key or any text.
//
// A page answers with a press only when it had one in the window:
//   { type: "download-press", press: null }
//   { type: "download-press", press: { ageMs, kind, tagName, startedAt } }
// tagName is what was pressed: the link or form control on the press's
// path if there was one, else the pressed element. startedAt is when this
// page started (performance.timeOrigin), so the worker can tell this page
// from one that later replaces it in the same tab.
//
// Only this extension can ask. Its own manifest entry, at document_start,
// after new-tab-observer.js. No name is left in the shared scope.
// Classic script, not an ES module -- see link-scanner.js.

(() => {
  const QUERY = "download-press-query";
  // detection/download-type-mismatch-rule.js's DOWNLOAD_PRESS_WINDOW_MS;
  // tests/download-watch.test.js checks the two agree.
  const WINDOW_MS = 5000;

  function recentPress() {
    const press = lastPressOnThisPage();
    if (!press) return null;

    const ageMs = Math.round(performance.now() - press.at);
    if (ageMs < 0 || ageMs > WINDOW_MS) return null;

    const { kind, tagName, link, control } = press.facts;
    return { ageMs, kind, tagName: link ? "a" : control ?? tagName, startedAt: performance.timeOrigin };
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (sender?.id !== chrome.runtime.id || message?.type !== QUERY) {
      return;
    }

    let press = null;
    try {
      press = recentPress();
    } catch {
      // No answer is better than a wrong one.
    }
    sendResponse({ type: "download-press", press });
  });
})();
