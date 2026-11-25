// Inspect Mode's controller (decision 0007; Lesson 10.7.1 §3). It moves an
// inspection through its states and answers none of the stages' questions
// itself (Lesson 10.7.1 §2):
//
//   off        -> the page behaves as if WebSentinel weren't there
//   selecting  -> hover draws the dashed highlight; a press selects
//   selected   -> the solid highlight marks the selection; a press selects
//                 another element
//
// It's started and stopped from the popup (content/content.js), and
// stopped by Esc. While it's on, inspect/press-guard.js keeps every press
// from reaching the page.
//
// Hover only previews; nothing is read about an element until it's selected
// (Lesson 10.7.2 §9). onSelected and onStopped let the later stages (the
// analysis and the panel) attach without the controller knowing them.
//
// While it's on, inspect/frame-shields.js lays a clear layer over each frame,
// so a press there reaches the press guard too (decision 0025). A press or
// hover on a layer is about what the page has at that point: the browser's
// hit test, leaving out WebSentinel's own elements (pageElementAt()).
//
// Classic script; uses inspect/press-guard.js, inspect/highlight.js,
// inspect/selection.js, inspect/frame-shields.js, scanner/extension-ui.js
// and scanner/overlay-scanner.js's pageElementAt().

const inspectController = (() => {
  let active = false;
  let hoverTarget = null;
  let selection = null;
  const hooks = { onStarted: [], onSelected: [], onStopped: [], onOwnUiClick: [] };

  function run(list, ...args) {
    for (const hook of list) {
      hook(...args);
    }
  }

  // The page's element a press or hover on `element` is about: the hit
  // test's answer when it's one of the layers over frames, else itself.
  function pageTargetOf(element, point) {
    return inspectFrameShields.isLayer(element) ? pageElementAt(point.x, point.y) : element;
  }

  function onHover(element, point) {
    const target = pageTargetOf(element, point);
    if (target === null || target === hoverTarget) {
      return;
    }
    hoverTarget = target;
    inspectHighlights.hover.show(target);
  }

  // A press selects what it landed on, and records the layers under that
  // spot, so the panel can offer what's underneath a covering layer.
  function onSelect(element, point) {
    const next = selectForInspection(pageTargetOf(element, point));
    if (next === null) {
      return;
    }
    show({ ...next, layers: layersAt(point), layerIndex: 0 });
  }

  function show(next) {
    selection = next;
    inspectHighlights.hover.hide();
    hoverTarget = null;
    inspectHighlights.selected.show(next.selectedTarget);
    run(hooks.onSelected, next);
  }

  function start() {
    if (active) {
      return;
    }

    active = true;
    inspectFrameShields.start();
    inspectPressGuard.enable({
      // The layers over frames are WebSentinel's, but a press on one is a
      // press on the page.
      isOwnUi: (element) => isExtensionElement(element) && !inspectFrameShields.isLayer(element),
      onSelect,
      onHover,
      onOwnUiClick: (event) => run(hooks.onOwnUiClick, event),
      onEscape: stop
    });
    run(hooks.onStarted);
  }

  function stop() {
    if (!active) {
      return;
    }

    active = false;
    inspectPressGuard.disable();
    inspectFrameShields.stop();
    hoverTarget = null;
    selection = null;
    inspectHighlights.hover.hide();
    inspectHighlights.selected.hide();
    run(hooks.onStopped);
  }

  // Inspect the layer at `index` in the current selection's list, keeping
  // the list, so the person can move between layers.
  function selectLayer(index) {
    const layer = selection?.layers?.[index];
    if (!active || !layer) {
      return;
    }
    const next = selectForInspection(layer.element);
    if (next !== null) {
      show({ ...next, layers: selection.layers, layerIndex: index });
    }
  }

  return {
    start,
    stop,
    selectLayer,
    toggle() {
      if (active) {
        stop();
      } else {
        start();
      }
      return active;
    },
    get active() {
      return active;
    },
    get selection() {
      return selection;
    },
    // Later stages register here: onStarted(), onSelected(selection),
    // onStopped(), onOwnUiClick(event).
    on(name, hook) {
      hooks[name].push(hook);
    }
  };
})();
