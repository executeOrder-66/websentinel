// Inspect Mode's layers over frames (decision 0025, flag F28). A press over a
// frame is the frame's own document's event, so the press guard, which runs
// in the top document only (no all_frames), never sees it, and the frame's
// page gets it: on bbc.com an Inspect press activated an advertisement. So
// while Inspect Mode is on, each <iframe>, <frame>, <object> and <embed> in
// the top document gets a clear element of WebSentinel's own over its box,
// which takes the press. The press guard cancels it like every press, and
// the controller selects what the browser's hit test finds there, leaving
// out WebSentinel's own elements (pageElementAt(), decision 0020): usually
// the frame element itself.
//
// - Registered with markExtensionElement(), so scans, hover, "Under this
//   spot" and the hit tests leave the layers out, as they leave out the
//   panel.
// - pointer-events: auto, so the browser's hit test finds a layer, and a
//   z-index one below the highlights and the panel, which stay on top.
//   Styles are inline and !important, as the highlights' are.
// - Redrawn every animation frame while Inspect Mode is on. Measured in
//   headless Brave (decision 0025 §2): redrawn only on hover, scroll and
//   resize, a frame added or moved after Inspect Mode started got the press,
//   since the top document saw no hover when the pointer went straight onto
//   the frame. Each frame the frame elements are read from live lists, each
//   one's box is read, and a layer is written only when its frame's box has
//   changed. A frame that has left the page takes its layer with it.
// - A layer is placed as the highlights are (inspect/highlight.js): on the
//   page, in document coordinates, so a page scroll moves it with its frame,
//   or fixed when the frame is in a fixed-position ancestor, decided when
//   the layer is made. Its own box is measured after placing and the
//   difference corrected.
// - What's read: the frame elements' boxes and their ancestors' position,
//   in the top document only. Nothing inside a frame, nothing kept or sent.
//
// Known gaps (decision 0025 §5): a frame inside a shadow root isn't in the
// lists; a frame in the browser's top layer is drawn above every layer; a
// frame that moves is uncovered until the next animation frame.
//
// Classic script; uses scanner/extension-ui.js. Started and stopped by
// inspect/inspect-controller.js, which loads after it.

const inspectFrameShields = (() => {
  const FRAME_TAGS = ["iframe", "frame", "object", "embed"];
  const readRect = Element.prototype.getBoundingClientRect;
  const readRoot = Object.getOwnPropertyDescriptor(Document.prototype, "documentElement").get;
  const readConnected = Object.getOwnPropertyDescriptor(Node.prototype, "isConnected").get;
  const readParent = Object.getOwnPropertyDescriptor(Node.prototype, "parentElement").get;
  const byTag = Document.prototype.getElementsByTagName;
  const createElement = Document.prototype.createElement;
  const BASE_STYLE = {
    "pointer-events": "auto",
    "z-index": "2147483646",
    "box-sizing": "border-box",
    margin: "0",
    padding: "0",
    border: "0",
    background: "transparent",
    display: "block"
  };

  // frame element -> { layer, fixed, drawn }
  const covered = new Map();
  const layers = new WeakSet();
  let on = false;
  let lists = [];

  function setStyle(element, styles) {
    for (const [property, value] of Object.entries(styles)) {
      element.style.setProperty(property, value, "important");
    }
  }

  function inFixedContext(element) {
    for (let node = element; node !== null; node = readParent.call(node)) {
      if (getComputedStyle(node).position === "fixed") {
        return true;
      }
    }
    return false;
  }

  function create() {
    const layer = markExtensionElement(createElement.call(document, "div"));
    layer.className = "websentinel-frame-shield";
    setStyle(layer, BASE_STYLE);
    layers.add(layer);
    readRoot.call(document).appendChild(layer);
    return layer;
  }

  function draw(frame) {
    let entry = covered.get(frame);
    if (entry === undefined) {
      entry = { layer: create(), fixed: inFixedContext(frame), drawn: null };
      covered.set(frame, entry);
    }

    const rect = readRect.call(frame);
    let left = rect.left + (entry.fixed ? 0 : window.scrollX);
    let top = rect.top + (entry.fixed ? 0 : window.scrollY);
    const key = `${left},${top},${rect.width},${rect.height}`;
    if (key === entry.drawn) {
      return;
    }

    const place = () =>
      setStyle(entry.layer, {
        position: entry.fixed ? "fixed" : "absolute",
        left: `${left}px`,
        top: `${top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`
      });
    place();
    const placed = readRect.call(entry.layer);
    if (placed.left !== rect.left || placed.top !== rect.top) {
      left += rect.left - placed.left;
      top += rect.top - placed.top;
      place();
    }
    entry.drawn = key;
  }

  function redraw() {
    if (!on) {
      return;
    }
    for (const list of lists) {
      for (const frame of Array.from(list)) {
        draw(frame);
      }
    }
    for (const [frame, entry] of covered) {
      if (!readConnected.call(frame)) {
        entry.layer.remove();
        covered.delete(frame);
      }
    }
  }

  const nextFrame = typeof requestAnimationFrame === "function" ? requestAnimationFrame : null;

  function loop() {
    if (!on) {
      return;
    }
    redraw();
    nextFrame(loop);
  }

  return {
    start() {
      if (on) {
        return;
      }
      on = true;
      lists = FRAME_TAGS.map((tag) => byTag.call(document, tag));
      redraw();
      if (nextFrame !== null) {
        nextFrame(loop);
      }
    },
    stop() {
      on = false;
      lists = [];
      for (const { layer } of covered.values()) {
        layer.remove();
      }
      covered.clear();
    },
    // Whether an element is one of these layers.
    isLayer(element) {
      return layers.has(element);
    }
  };
})();
