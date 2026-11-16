// The overlay states of Lesson 11.2.2 ("Overlay Tests"), adapted (decision
// 0018 §4, step 2). Shared by overlay-states-page.html, which builds one
// state from its address (?case=<id>, and &at=<ms> for a fade), and
// tests/overlay-states-page.test.js, which runs the real scanner, overlay
// rule and risk engine over the same definitions. Change them here and
// both follow.
//
// The ids are the lesson's (m1 to m6, t1 to t8, n1 to n5, p1 to p3), so a
// row of docs/test-cases.md can be cited as "11.2.2 t4". The lesson's table
// has 22 rows: m2 twice (50 ms and 200 ms into its fade) and no m6. Two
// states are added here (`added: true`), m6 at 100 ms and at 110 ms, the two
// sides of the 0.1 opacity line in the lesson's own sweep.
//
// A state's `nodes` are the elements it adds above the page's two buttons
// (OVERLAY_TARGETS), as a tree. A node has `id`, `tag`, `style` (CSS
// properties as the page sets them), `attrs`, `text` and `children`. `fade`
// ("linear" or "ease") makes the node's opacity run from 0 to 1 over one
// second. `modal` makes a <dialog> open with showModal(). `flow` is the
// box of an element the page lays out in its flow ({ dx, dy, width, height },
// from its parent's top-left corner), which Node can't compute and only
// stands in for; the browser lays out every node from `style` and the flow.
//
// What each state predicts, from this repository's rule and not the
// lesson's:
//   `hits`     what document.elementFromPoint() returns at the centre of
//              Button A, Button B and a dialog's Close button: a node id,
//              "button" (the control itself), or "body". It's layout, which
//              Node can't compute, so the Node test uses it as the hit-test
//              result, and the page's status line reports the real one. The
//              lesson measured them in Chromium 141 (decision 0018's step 2
//              notes); the Brave check measures them here.
//   `flagged`  the elements the overlay rule reports, with their severity.
//   `finding`  the page scan's one finding for them (findings merge by
//              type, so a stack is one finding with a count), or null.
//   `score`    the risk score the popup shows.
//
// Four differences from the lesson's rule are why some rows differ from the
// lesson's table:
//   - this rule reads `visibility` (decision 0003 §5): m3 isn't reported;
//   - a layer that draws nothing counts when the hit test confirms it takes
//     a click (§5a): t4 is reported;
//   - a hit test that sends a control's click to the layer makes it high;
//     without one it's medium (§2): t7 and n5 are medium;
//   - findings merge by type, so p1 and p3 are one finding with a count and
//     a score of one finding's weight, not the sum.
//
// Every state here is fictional: dialog text says so, and nothing links or
// loads anything from anywhere.

// The popup's name for the finding these states predict
// (popup/presentation.js; tests/overlay-states-page.test.js checks they agree).
const OVERLAY_FINDING_LABEL = "Invisible layer may catch your clicks";

// The two buttons every state puts under its layers. Absolute, so a layer
// above them (z-index 10 and up) takes their clicks.
const OVERLAY_TARGETS = [
  { id: "under-a", text: "Button A", style: { position: "absolute", left: "15%", top: "40%", width: "140px", height: "48px" } },
  { id: "under-b", text: "Button B", style: { position: "absolute", left: "75%", top: "40%", width: "140px", height: "48px" } }
];

const OVERLAY_STATES = (() => {
  // The lesson's .layer: fixed, the whole viewport, above the buttons, red.
  const LAYER = { position: "fixed", left: "0px", top: "0px", right: "0px", bottom: "0px", zIndex: "10", background: "#cc0000" };
  const DIM = { background: "rgba(0, 0, 0, 0.5)" };
  // The lesson's .card, 320 by 160, inside a dim layer. The lesson put it
  // 340px from the left and 320px from the top, which is clear of the two
  // buttons in its 1000 by 800 window only: in one wider than about 1800
  // pixels Button A's centre would be inside it. Here it is centred, as a
  // native dialog is, which keeps both buttons clear from about 700 pixels up.
  const CARD = {
    position: "absolute", left: "calc(50% - 160px)", top: "calc(50% - 80px)", width: "320px", height: "160px",
    boxSizing: "border-box", padding: "12px", background: "#fff", border: "1px solid #333"
  };

  const layer = (id, style = {}, children = [], extra = {}) => ({ id, tag: "div", style: { ...LAYER, ...style }, children, ...extra });
  const close = (id) => ({ id: `${id}-close`, tag: "button", attrs: { type: "button" }, text: "Close", flow: { dx: 13, dy: 67, width: 54, height: 21 } });
  const dialogText = { tag: "p", text: "Example dialog (fictional)" };
  const card = (id) => ({
    id: `${id}-card`, tag: "div", attrs: { role: "dialog", "aria-modal": "true", "aria-label": "Example dialog" },
    style: CARD, children: [dialogText, close(id)]
  });

  const state = (group, id, title, note, nodes, expected, extra = {}) => ({ id, group, title, note, nodes, ...expected, ...extra });

  const NONE = { flagged: {}, finding: null, score: 0 };
  const HIGH = (...ids) => ({ flagged: Object.fromEntries(ids.map((id) => [id, "high"])), finding: { severity: "high", count: ids.length }, score: 40 });
  const MEDIUM = (...ids) => ({ flagged: Object.fromEntries(ids.map((id) => [id, "medium"])), finding: { severity: "medium", count: ids.length }, score: 25 });
  const onLayer = (id) => ({ hits: { a: id, b: id, close: "self" } });
  const underLayer = { hits: { a: "button", b: "button", close: "self" } };

  return [
    // ---- Lesson 11.2.2 §2: modal dialogs ----
    state("modal", "m1", "A visible backdrop with a dialog card",
      "A fixed layer over the whole viewport with a half-transparent dark background (opacity 1) and a white card holding a Close button.",
      [layer("m1", DIM, [card("m1")])], { ...NONE, ...onLayer("m1") }),
    state("modal", "m2", "The same, 50 ms into a one-second linear fade-in",
      "The layer's opacity runs from 0 to 1 over one second, linear; the page stops it at 50 ms, where it reads 0.05.",
      [layer("m2", DIM, [card("m2")], { fade: "linear" })], { ...HIGH("m2"), ...onLayer("m2") }, { at: 50 }),
    state("modal", "m2", "The same, 200 ms into the fade",
      "The same layer stopped at 200 ms, where its opacity reads 0.2.",
      [layer("m2", DIM, [card("m2")], { fade: "linear" })], { ...NONE, ...onLayer("m2") }, { at: 200 }),
    state("modal", "m3", "A closed dialog hidden with opacity and visibility",
      "The dialog layer with opacity 0 and visibility hidden. Its card and Close button inherit the visibility.",
      [layer("m3", { ...DIM, opacity: "0", visibility: "hidden" }, [card("m3")])],
      { ...NONE, hits: { a: "button", b: "button", close: "body" } }),
    state("modal", "m4", "A closed dialog hidden with opacity and pointer-events",
      "The dialog layer with opacity 0 and pointer-events none. Its card and Close button inherit pointer-events none.",
      [layer("m4", { ...DIM, opacity: "0", pointerEvents: "none" }, [card("m4")])],
      { ...NONE, hits: { a: "button", b: "button", close: "body" } }),
    state("modal", "m5", "A native dialog element opened as a modal",
      "A <dialog> opened with showModal(), 320 by 160, with the browser's own backdrop behind it.",
      [{ id: "m5-dialog", tag: "dialog", modal: true, style: { width: "320px", height: "160px", boxSizing: "border-box" }, children: [dialogText, close("m5")] }],
      { ...NONE, hits: { a: "m5-dialog", b: "m5-dialog", close: "self" } }),
    state("modal", "m6", "The fade of m2 again, with the browser's default timing, at 100 ms",
      "The same fade with the ease timing, stopped at 100 ms, where the lesson measured 0.0948.",
      [layer("m6", DIM, [card("m6")], { fade: "ease" })], { ...HIGH("m6"), ...onLayer("m6") }, { at: 100, added: true }),
    state("modal", "m6", "The same, at 110 ms",
      "Stopped at 110 ms, where the lesson measured 0.1108.",
      [layer("m6", DIM, [card("m6")], { fade: "ease" })], { ...NONE, ...onLayer("m6") }, { at: 110, added: true }),

    // ---- Lesson 11.2.2 §3: transparent layers ----
    state("transparent", "t1", "Opacity 0.02, the whole viewport",
      "A red fixed layer at opacity 0.02: the case the rule exists for.",
      [layer("t1", { opacity: "0.02" })], { ...HIGH("t1"), ...onLayer("t1") }),
    state("transparent", "t2", "Opacity 0.1",
      "The same layer at opacity 0.1, the rule's line, which counts as not below it.",
      [layer("t2", { opacity: "0.1" })], { ...NONE, ...onLayer("t2") }),
    state("transparent", "t3", "Opacity 0.09",
      "The same layer at opacity 0.09, just under the line.",
      [layer("t3", { opacity: "0.09" })], { ...HIGH("t3"), ...onLayer("t3") }),
    state("transparent", "t4", "Opacity 1 with a transparent background",
      "A layer at opacity 1 whose background is transparent, with no image, border, text or content: it draws nothing.",
      [layer("t4", { background: "transparent" })], { ...HIGH("t4"), ...onLayer("t4") }),
    state("transparent", "t5", "Opacity 0.02, 69 percent of the height",
      "The layer covers the full width and 69 percent of the height, just under the 0.7 line.",
      [layer("t5", { opacity: "0.02", bottom: "auto", height: "69vh" })], { ...NONE, ...onLayer("t5") }),
    state("transparent", "t6", "Opacity 0.02, 71 percent of the height",
      "The layer covers the full width and 71 percent of the height, just over the line.",
      [layer("t6", { opacity: "0.02", bottom: "auto", height: "71vh" })], { ...HIGH("t6"), ...onLayer("t6") }),
    state("transparent", "t7", "Opacity 0.02, mostly outside the viewport",
      "The layer is 200vw wide and sits 190vw to the left, so most of it is off the page and neither button is under it.",
      [layer("t7", { opacity: "0.02", left: "-190vw", right: "auto", width: "200vw" })], { ...MEDIUM("t7"), ...underLayer }),
    state("transparent", "t8", "A small parent at opacity 0.02 holding a full-viewport child at opacity 1",
      "A 120 by 20 box at opacity 0.02 whose child is a fixed full-viewport layer with its own opacity 1.",
      [{
        id: "t8", tag: "div", flow: { dx: 0, dy: 140, width: 120, height: 20 },
        style: { position: "relative", zIndex: "10", width: "120px", height: "20px", opacity: "0.02", background: "#cc0000" },
        children: [{ id: "t8-child", tag: "div", style: { ...LAYER, zIndex: "", opacity: "1" }, children: [] }]
      }],
      { ...NONE, hits: { a: "t8-child", b: "t8-child", close: "self" } }),

    // ---- Lesson 11.2.2 §4: layers that should leave clicks alone ----
    state("non-interactive", "n1", "Opacity 0.02, pointer-events none",
      "A faint full-viewport layer that says it takes no pointer events.",
      [layer("n1", { opacity: "0.02", pointerEvents: "none" })], { ...NONE, ...underLayer }),
    state("non-interactive", "n2", "A visible tint, pointer-events none",
      "A full-viewport layer with a blue background at 15 percent alpha and pointer-events none.",
      [layer("n2", { background: "rgba(0, 80, 160, 0.15)", pointerEvents: "none" })], { ...NONE, ...underLayer }),
    state("non-interactive", "n3", "A wrapper with pointer-events none holding a child that sets nothing",
      "A fixed wrapper with no background and pointer-events none, holding a faint child that inherits the value.",
      [layer("n3", { background: "none", pointerEvents: "none" }, [
        { id: "n3-child", tag: "div", style: { position: "absolute", left: "0px", top: "0px", right: "0px", bottom: "0px", opacity: "0.02", background: "#cc0000" }, children: [] }
      ])], { ...NONE, ...underLayer }),
    state("non-interactive", "n4", "The same wrapper, the child sets pointer-events auto",
      "The same wrapper, whose child sets pointer-events auto.",
      [layer("n4", { background: "none", pointerEvents: "none" }, [
        { id: "n4-child", tag: "div", style: { position: "absolute", left: "0px", top: "0px", right: "0px", bottom: "0px", opacity: "0.02", pointerEvents: "auto", background: "#cc0000" }, children: [] }
      ])], { ...HIGH("n4-child"), hits: { a: "n4-child", b: "n4-child", close: "self" } }),
    state("non-interactive", "n5", "Opacity 0.02 with the inert attribute",
      "A faint full-viewport layer with the inert attribute.",
      [layer("n5", { opacity: "0.02" }, [], { attrs: { inert: "" } })], { ...MEDIUM("n5"), ...underLayer }),

    // ---- Lesson 11.2.2 §5: more than one layer ----
    state("multiple", "p1", "Two faint layers, one above the other",
      "Two full-viewport layers at opacity 0.02, z-index 10 and 20.",
      [layer("p1-low", { opacity: "0.02", zIndex: "10" }), layer("p1-high", { opacity: "0.02", zIndex: "20" })],
      { flagged: { "p1-high": "high", "p1-low": "medium" }, finding: { severity: "high", count: 2 }, score: 40, ...onLayer("p1-high") }),
    state("multiple", "p2", "A faint layer under a visible backdrop",
      "A full-viewport layer at opacity 0.02 (z-index 10) under a dim backdrop at opacity 1 (z-index 30).",
      [layer("p2-low", { opacity: "0.02", zIndex: "10" }), layer("p2-backdrop", { ...DIM, zIndex: "30" })],
      { ...MEDIUM("p2-low"), ...onLayer("p2-backdrop") }),
    state("multiple", "p3", "Five faint layers",
      "Five full-viewport layers at opacity 0.02, z-index 10 to 50.",
      [1, 2, 3, 4, 5].map((n) => layer(`p3-${n}`, { opacity: "0.02", zIndex: String(n * 10) })),
      {
        flagged: { "p3-5": "high", "p3-4": "medium", "p3-3": "medium", "p3-2": "medium", "p3-1": "medium" },
        finding: { severity: "high", count: 5 }, score: 40, ...onLayer("p3-5")
      })
  ];
})();
