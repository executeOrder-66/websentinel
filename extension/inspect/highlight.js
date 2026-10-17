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
// - It follows its element. A fixed box holds viewport coordinates, so
//   each box keeps its element and is redrawn from it after any scroll
//   (window capture listeners see a scroll anywhere in the page, inner
//   scroll areas included, since scroll events don't bubble but are still
//   captured) and after a resize, once per frame. Found in Brave on
//   2026-10-18: without this the boxes stayed put while the page moved.
//   An element that has left the page takes its box with it.
//
// Classic script; uses scanner/extension-ui.js.

const inspectHighlights = (() => {
  const readRect = Element.prototype.getBoundingClientRect;
  const readRoot = Object.getOwnPropertyDescriptor(Document.prototype, "documentElement").get;
  const BASE_STYLE = {
    position: "fixed",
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
  const highlights = [];

  function highlight(border) {
    let box = null;
    let target = null;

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
      setStyle(box, {
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        border
      });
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
