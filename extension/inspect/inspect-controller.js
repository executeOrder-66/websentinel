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
// Classic script; uses inspect/press-guard.js, inspect/highlight.js,
// inspect/selection.js and scanner/extension-ui.js.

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

  function onHover(element) {
    if (element === hoverTarget) {
      return;
    }
    hoverTarget = element;
    inspectHighlights.hover.show(element);
  }

  function onSelect(element) {
    const next = selectForInspection(element);
    if (next === null) {
      return;
    }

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
    inspectPressGuard.enable({
      isOwnUi: isExtensionElement,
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
    hoverTarget = null;
    selection = null;
    inspectHighlights.hover.hide();
    inspectHighlights.selected.hide();
    run(hooks.onStopped);
  }

  return {
    start,
    stop,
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
