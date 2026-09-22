// Sends a scan request through the extension's message-passing path:
//   popup -> service worker -> content script -> scanner -> (response) -> popup
// Displays raw observation counts only -- no verdict, no risk score, no
// "safe"/"suspicious" language. Detection and risk scoring don't exist yet
// (Phases 5-6), so the popup must not imply they ran. See CLAUDE.md: the
// popup presents; it does not scan, score, or detect.

const scanButton = document.getElementById("scan-button");
const status = document.getElementById("status");

scanButton.addEventListener("click", async () => {
  status.textContent = "Sending scan request...";

  try {
    const response = await chrome.runtime.sendMessage({
      type: "scan-page"
    });

    if (response?.observations) {
      const { elementCount, links, buttons, forms, iframes } =
        response.observations;
      status.textContent =
        `Observed ${elementCount} elements, ${links.length} links, ` +
        `${buttons.length} buttons, ${forms.length} forms, ` +
        `${iframes.length} iframes. (No risk analysis yet.)`;
    } else {
      status.textContent = response?.message ?? "No response from page.";
    }
  } catch (error) {
    console.error("Failed to send scan request:", error);
    status.textContent = "Unable to request a scan.";
  }
});
