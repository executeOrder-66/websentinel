// Loaded by the pop-up fixture's landing pages (popup-landing.html and
// AdServer/landing.html). Tells popup-page.html when this page loaded and
// when it went, so the page can show how soon a tab was closed. Through
// window.opener when there is one; otherwise through localStorage, which
// reaches the fixture page only from the same origin.
(() => {
  const params = new URLSearchParams(location.search);
  const caseId = params.get("case") ?? "unknown";
  const report = (event) => {
    const message = { fixture: "popup", case: caseId, event, at: Date.now() };
    try {
      window.opener?.postMessage(message, "*");
    } catch {}
    try {
      localStorage.setItem("popup-fixture-event", JSON.stringify({ ...message, nonce: Math.random() }));
    } catch {}
  };

  report("loaded");
  addEventListener("pagehide", () => report("left"));
  document.getElementById("case").textContent = caseId;

  // A case that moves on after loading (popup-cases.js `later`).
  const spec = typeof POPUP_CASES === "undefined" ? null : POPUP_CASES.find((c) => c.id === caseId);
  if (spec?.later) {
    addEventListener("load", () => setTimeout(() => location.assign(spec.later), 500));
  }
})();
