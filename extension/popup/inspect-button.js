// The popup's Inspect Mode button (decision 0007). It asks the service
// worker to switch Inspect Mode on or off in the active tab, and closes the
// popup once it's on, so the next press lands on the page. It decides
// nothing about the page.
//
// Classic script, loaded after popup.js by popup.html.

const inspectButton = document.getElementById("inspect-button");
const inspectStatus = document.getElementById("inspect-status");

const INSPECT_TEXT = {
  stopped: "Inspect mode is off.",
  unavailable: "This page can't be inspected. The browser's own pages can't be changed."
};

inspectButton.addEventListener("click", async () => {
  let reply;
  try {
    reply = await chrome.runtime.sendMessage({ type: "inspect-toggle" });
  } catch (error) {
    console.error("Inspect request failed:", error);
  }

  if (reply?.type === "inspect-state" && reply.active) {
    window.close();
    return;
  }

  inspectStatus.textContent = reply?.type === "inspect-state" ? INSPECT_TEXT.stopped : INSPECT_TEXT.unavailable;
  inspectStatus.hidden = false;
});
