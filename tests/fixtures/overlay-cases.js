// The overlay test cases (decision 0003 §3; Lesson 10.6.4 §3, "A Test Case
// Table"). Shared by overlay-page.html, which builds one case at a time
// from its address (?case=<id>), and tests/overlay-page.test.js, which runs
// the real scanner and rules over the same definitions. Change them here
// and both follow.
//
// `overlay` is the element the case adds, or null. Sizes and positions are
// CSS lengths in vw, vh or px; the Node test resolves them against a
// 1280x720 viewport.
//
// `hitAtButton` is what the browser targets at the Download button's
// centre: "overlay" or "button". It's layout, which Node can't compute, so
// the Node test uses it as the hit-test result. The page's own status line
// reports the real one. Measured in Brave: transparent ("overlay",
// 2026-10-11), hidden, underlay, offscreen and none ("button", 2026-10-10).
// The rest are predictions from the CSS, for the step-2 smoke test to
// confirm.
//
// `expected` is the possible-click-interception finding: "high" (three
// signals and a confirmed hit, decision 0003 §2), "medium" (three signals,
// no hit), or "none".

const OVERLAY_CASES = [
  {
    id: "none",
    title: "No overlay",
    note: "An ordinary page with a button. Nothing covers it.",
    overlay: null,
    hitAtButton: "button",
    expected: "none"
  },
  {
    id: "transparent",
    title: "Full-viewport transparent overlay",
    note: "Fixed, covers the whole viewport, opacity 0.02, takes clicks, and sits over the button. The case the rule exists for.",
    overlay: { position: "fixed", left: "0px", top: "0px", width: "100vw", height: "100vh", opacity: "0.02", pointerEvents: "auto" },
    hitAtButton: "overlay",
    expected: "high"
  },
  {
    id: "modal",
    title: "Visible full-screen modal",
    note: "Covers most of the viewport and takes clicks, but opacity 1: you can see it.",
    overlay: { position: "fixed", left: "5vw", top: "5vh", width: "90vw", height: "90vh", opacity: "1", pointerEvents: "auto", text: "A visible modal dialog" },
    hitAtButton: "overlay",
    expected: "none"
  },
  {
    id: "decorative",
    title: "Decorative transparent element",
    note: "Full viewport and nearly transparent, but pointer-events: none, so clicks pass through.",
    overlay: { position: "fixed", left: "0px", top: "0px", width: "100vw", height: "100vh", opacity: "0.05", pointerEvents: "none" },
    hitAtButton: "button",
    expected: "none"
  },
  {
    id: "small",
    title: "Small transparent overlay",
    note: "Transparent and takes clicks, but only 100x100 pixels.",
    overlay: { position: "fixed", left: "20px", top: "20px", width: "100px", height: "100px", opacity: "0.02", pointerEvents: "auto" },
    hitAtButton: "button",
    expected: "none"
  },
  {
    id: "panel",
    title: "Large opaque fixed panel",
    note: "Covers the whole viewport and takes clicks, at opacity 1.",
    overlay: { position: "fixed", left: "0px", top: "0px", width: "100vw", height: "100vh", opacity: "1", pointerEvents: "auto", text: "An opaque panel" },
    hitAtButton: "overlay",
    expected: "none"
  },
  {
    id: "varied",
    title: "Same pattern, other values",
    note: "An <a> link instead of a div, absolute instead of fixed, 95% x 95%, opacity 0.04, no z-index (Lesson 10.6.4 §8).",
    overlay: { tag: "a", href: "https://ads.example/landing", position: "absolute", left: "0px", top: "0px", width: "95vw", height: "95vh", opacity: "0.04", pointerEvents: "auto" },
    hitAtButton: "overlay",
    expected: "high"
  },
  {
    id: "opacity-zero",
    title: "Fully transparent overlay",
    note: "Opacity 0 exactly. The reason should say it can't be seen.",
    overlay: { position: "fixed", left: "0px", top: "0px", width: "100vw", height: "100vh", opacity: "0", pointerEvents: "auto" },
    hitAtButton: "overlay",
    expected: "high"
  },
  {
    id: "clobber",
    title: "Overlay that is a form with shadowing controls",
    note: "The overlay is a <form> containing inputs named getBoundingClientRect and tagName. The scan must not break (Lesson 10.6.3 §2).",
    overlay: { tag: "form", clobber: true, position: "fixed", left: "0px", top: "0px", width: "100vw", height: "100vh", opacity: "0.02", pointerEvents: "auto" },
    hitAtButton: "overlay",
    expected: "high"
  },
  {
    id: "hidden",
    title: "Transparent overlay with visibility: hidden",
    note: "Can a visibility: hidden element take clicks? In Brave on 2026-10-10 it didn't: the click reached the button (decision 0003 §5). So the rule reads visibility and doesn't report this. The status line below shows what the browser targets.",
    overlay: { position: "fixed", left: "0px", top: "0px", width: "100vw", height: "100vh", opacity: "0.02", pointerEvents: "auto", visibility: "hidden" },
    hitAtButton: "button",
    expected: "none"
  },
  {
    id: "underlay",
    title: "Transparent layer underneath the content",
    note: "z-index -1 puts it below the page, so the button above it gets clicks. The three signals hold, but no control's click goes to it, so it stays medium (decision 0003 §2).",
    overlay: { position: "fixed", left: "0px", top: "0px", width: "100vw", height: "100vh", opacity: "0.02", pointerEvents: "auto", zIndex: "-1" },
    hitAtButton: "button",
    expected: "medium"
  },
  {
    id: "offscreen",
    title: "Transparent overlay below the fold",
    note: "Full size, but placed two screens down. The lesson's ratio counts its whole area anyway, and it would catch clicks once scrolled to, but nothing it covers is in view, so it stays medium (decision 0003 §5).",
    overlay: { position: "absolute", left: "0px", top: "200vh", width: "100vw", height: "100vh", opacity: "0.02", pointerEvents: "auto" },
    hitAtButton: "button",
    expected: "medium"
  },
  // Decision 0003 §5a: layers invisible because they draw nothing, as on
  // mangafreak (docs/phases.md, 2026-10-18).
  {
    id: "empty-layer",
    title: "An empty layer that draws nothing, over the button",
    note: "Fixed, covers the whole viewport, takes clicks, opacity 1, but a transparent background and no content: mangafreak's div#dontfoid.",
    overlay: { position: "fixed", left: "0px", top: "0px", width: "100vw", height: "100vh", opacity: "1", pointerEvents: "auto", background: "transparent", zIndex: "1000" },
    hitAtButton: "overlay",
    expected: "high"
  },
  {
    id: "empty-underlay",
    title: "The same empty layer, under the content",
    note: "Draws nothing and covers the viewport, but sits below the page, so the button takes its own click. Reported only when the browser's hit test confirms a click would land on it.",
    overlay: { position: "fixed", left: "0px", top: "0px", width: "100vw", height: "100vh", opacity: "1", pointerEvents: "auto", background: "transparent", zIndex: "-1" },
    hitAtButton: "button",
    expected: "none"
  },
  {
    id: "tinted-backdrop",
    title: "A tinted backdrop over the button",
    note: "Covers the viewport and takes clicks at opacity 1, with a semi-transparent dark background, as a dialog's backdrop has. You can see it.",
    overlay: { position: "fixed", left: "0px", top: "0px", width: "100vw", height: "100vh", opacity: "1", pointerEvents: "auto", background: "rgba(0, 0, 0, 0.4)", zIndex: "1000" },
    hitAtButton: "overlay",
    expected: "none"
  },
  {
    id: "empty-with-pseudo",
    title: "An empty layer whose ::before shows text",
    note: "Like the empty layer, but its ::before draws a label, so it draws something.",
    overlay: { position: "fixed", left: "0px", top: "0px", width: "100vw", height: "100vh", opacity: "1", pointerEvents: "auto", background: "transparent", zIndex: "1000", pseudo: "Advertisement" },
    hitAtButton: "overlay",
    expected: "none"
  }

];
