// The popup's Inspect Mode button (decision 0007). It asks the service
// worker to switch Inspect Mode on or off in the active tab. When it's on,
// it opens the tab's inspection panel in the browser's side panel (decision
// 0026) and closes the popup, so the next press lands on the page. It
// decides nothing about the page.
//
// The panel is opened here, in the person's press: the browser refuses
// sidePanel.open() without one, and in Brave the popup kept its press
// through the wait for the worker, where the worker's own waits lost it
// (measured, decision 0026 §2). If the panel can't open, Inspect Mode is
// switched off again: with no panel there's nowhere to show a result.
//
// Classic script, loaded after popup.js and ask-worker.js by popup.html.

const inspectButton = document.getElementById("inspect-button");
const inspectStatus = document.getElementById("inspect-status");

const INSPECT_TEXT = {
  stopped: "Inspect mode is off.",
  unavailable: "This page can't be inspected. The browser's own pages can't be changed.",
  noPanel: "WebSentinel couldn't open its inspection panel, so Inspect mode is off."
};

function showInspectStatus(text) {
  inspectStatus.textContent = text;
  inspectStatus.hidden = false;
}

inspectButton.addEventListener("click", async () => {
  // ask-worker.js (decision 0035): no answer in time is said as such.
  const result = await requestFromWorker({ type: "inspect-toggle" });
  const reply = result.answered ? result.reply : null;

  if (reply?.type === "inspect-state" && reply.active) {
    try {
      await chrome.sidePanel.open({ tabId: reply.tabId });
      window.close();
      return;
    } catch (error) {
      console.error("Inspection panel failed to open:", error);
      await requestFromWorker({ type: "inspect-toggle" });
      showInspectStatus(INSPECT_TEXT.noPanel);
      return;
    }
  }

  // The "browser's own pages" sentence only when the worker said so.
  showInspectStatus(
    reply?.type === "inspect-state"
      ? INSPECT_TEXT.stopped
      : reply?.type === "inspect-panel-failed"
        ? INSPECT_TEXT.noPanel
        : reply?.type === "inspect-unavailable"
          ? INSPECT_TEXT.unavailable
          : WORKER_NO_ANSWER_TEXT
  );
});
