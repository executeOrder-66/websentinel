// The Inspect Mode highlights (decision 0007; Lesson 10.7.2): two
// extension-owned boxes, a dashed one over the hovered element and a solid
// one over the selected element, so moving the pointer to choose another
// element doesn't lose sight of the one the panel describes. The page's
// own elements are never restyled.
//
// - pointer-events: none keeps it out of the browser's hit test, so the
//   pointer still resolves to the page element beneath (Lesson 10.7.2 §4).
// - Styles are inline and !important. An inline !important declaration
//   outranks the page's own !important rules, so a page stylesheet such as
//   `div { display: none !important }` can't hide it.
// - Geometry is read with Element.prototype.getBoundingClientRect, since the
//   target may be a form whose controls replace that method (Lesson 10.7.2
//   §7).
// - It's appended to the document element, read through Document.prototype;
//   document's own members can be shadowed by named elements
//   (scanner/document-reads.js).
// - It's registered with markExtensionElement(), so scans and selection
//   leave it out.
// - It follows its element. Two Brave findings on 2026-10-18:
//   - A fixed box holds viewport coordinates, so it stayed put while the
//     page scrolled.
//   - Redrawing it after each scroll event left it a frame behind, a
//     couple of pixels of jitter: the browser scrolls the page before the
//     event reaches script.
//   So a box is positioned on the page (position: absolute, in document
//   coordinates), where the browser scrolls it together with the content
//   and no script runs at all. An element inside a fixed-position
//   ancestor, which stays put while the page scrolls, gets a fixed box
//   instead. Each box is still redrawn after any captured scroll (inner
//   scroll areas, which move the element but not the page) and after a
//   resize, once per frame; only those cases can still lag a frame. After
//   placing a box its own rect is measured and the difference corrected,
//   so a positioned or transformed <html> doesn't shift it. An element
//   that has left the page takes its box with it.
//
// Classic script; uses scanner/extension-ui.js.

const inspectHighlights = (() => {
  const readRect = Element.prototype.getBoundingClientRect;
  const readRoot = Object.getOwnPropertyDescriptor(Document.prototype, "documentElement").get;
  const BASE_STYLE = {
    "pointer-events": "none",
    "z-index": "2147483647",
    "box-sizing": "border-box",
    margin: "0",
    padding: "0",
    background: "rgba(47, 111, 235, 0.08)",
    display: "block"
  };

  function setStyle(element, styles) {
    for (const [property, value] of Object.entries(styles)) {
      element.style.setProperty(property, value, "important");
    }
  }

  function create() {
    const element = markExtensionElement(Document.prototype.createElement.call(document, "div"));
    element.className = "websentinel-inspect-highlight";
    setStyle(element, BASE_STYLE);
    readRoot.call(document).appendChild(element);
    return element;
  }

  const readConnected = Object.getOwnPropertyDescriptor(Node.prototype, "isConnected").get;
  const readParent = Object.getOwnPropertyDescriptor(Node.prototype, "parentElement").get;
  const highlights = [];

  // Whether the element or an ancestor is position: fixed, so it stays put
  // while the page scrolls. Read once per show, not per scroll.
  function inFixedContext(element) {
    for (let node = element; node !== null; node = readParent.call(node)) {
      if (getComputedStyle(node).position === "fixed") {
        return true;
      }
    }
    return false;
  }

  function highlight(border) {
    let box = null;
    let target = null;
    let fixed = false;

    function draw() {
      if (target === null) {
        return;
      }
      if (!readConnected.call(target)) {
        hide();
        return;
      }
      if (box === null || !box.isConnected) {
        box = create();
      }

      const rect = readRect.call(target);
      const offsetX = fixed ? 0 : window.scrollX;
      const offsetY = fixed ? 0 : window.scrollY;
      let left = rect.left + offsetX;
      let top = rect.top + offsetY;
      const place = () =>
        setStyle(box, {
          position: fixed ? "fixed" : "absolute",
          left: `${left}px`,
          top: `${top}px`,
          width: `${rect.width}px`,
          height: `${rect.height}px`,
          border
        });

      place();
      const placed = readRect.call(box);
      if (placed.left !== rect.left || placed.top !== rect.top) {
        left += rect.left - placed.left;
        top += rect.top - placed.top;
        place();
      }
    }

    function hide() {
      target = null;
      if (box !== null) {
        box.remove();
        box = null;
      }
    }

    const handle = {
      show(element) {
        target = element;
        fixed = inFixedContext(element);
        draw();
      },
      hide,
      redraw: draw
    };
    highlights.push(handle);
    return handle;
  }

  // At most one redraw per frame, however many scroll events arrive.
  let redrawPending = false;
  const nextFrame = typeof requestAnimationFrame === "function" ? requestAnimationFrame : (callback) => callback();

  function scheduleRedraw() {
    if (redrawPending) {
      return;
    }
    redrawPending = true;
    nextFrame(() => {
      redrawPending = false;
      for (const handle of highlights) {
        handle.redraw();
      }
    });
  }

  window.addEventListener("scroll", scheduleRedraw, { capture: true, passive: true });
  window.addEventListener("resize", scheduleRedraw, { passive: true });

  return {
    hover: highlight("2px dashed #2f6feb"),
    selected: highlight("3px solid #2f6feb")
  };
})();
