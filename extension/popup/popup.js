// Phase 2 skeleton: verifies popup HTML/CSS/JS are wired together correctly.
// This does NOT perform a real scan. Real scanning is wired in Phase 7, once
// the scanner (Phase 4), URL analysis (Phase 5), and detection/risk engine
// (Phase 6) exist to actually produce something worth displaying.

const scanButton = document.getElementById("scan-button");
const status = document.getElementById("status");

scanButton.addEventListener("click", () => {
  status.textContent = "Scan requested.";
});
