// Sends a scan request through the extension's message-passing path:
//   popup -> service worker -> content script -> (response) -> popup
// The content script does not perform real scanning yet as of this commit
// (Phase 4 continues below) -- this only proves the round trip works.
// See CLAUDE.md: the popup presents; it does not scan, score, or detect.

const scanButton = document.getElementById("scan-button");
const status = document.getElementById("status");

scanButton.addEventListener("click", async () => {
  status.textContent = "Sending scan request...";

  try {
    const response = await chrome.runtime.sendMessage({
      type: "scan-page"
    });

    status.textContent = response?.message ?? "No response from page.";
  } catch (error) {
    console.error("Failed to send scan request:", error);
    status.textContent = "Unable to request a scan.";
  }
});
