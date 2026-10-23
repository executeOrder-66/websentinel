// New-tab observation (decision 0004). Remembers the last trusted press on
// this page and, when the service worker says a tab was just opened from
// this tab, logs that press's facts with its age. scanPage() reads the log.
// It decides nothing: whether a logged tab is worth a finding is
// detection/new-tab-after-press-rule.js's job, including the time window.
//
// From Lesson 10.14.2 §3 ("Recording Interaction"): listen for pointerdown,
// click and keydown, because a page can act on pointerdown before any click
// exists; in the capture phase on window, registered at document_start
// before any page script can add its own listeners or stop propagation; and
// count only events with isTrusted, since a page can dispatch any event it
// likes. Ages come from performance.now(), the monotonic clock (Lesson
// 10.14.2 §4, "Recording Timestamps"). Trusted isn't the same as a person:
// automation tools produce trusted events too.
//
// What a press is reduced to, and nothing more (decision 0004 §2): the kind
// of press, the mouse button, whether a modifier key was held, the pressed
// element's tag, and the link, form control and submission target on its
// path. Never the key: for keydown only the modifier flags are read, never
// `key` or `code`, so nothing typed into a field (a password included) is
// ever seen (CLAUDE.md hard boundary #1). No text, no address, no value.
//
// The log lives in this document's memory only. It starts empty with every
// new document and is gone when the page is left, so a scan only ever sees
// tabs opened from the page being scanned. Every message is logged, however
// many: a page can't open tabs without a user gesture (MDN, Window.open():
// "a separate user gesture event is required for each Window.open() call"),
// and a cap ahead of detection lets a page hide the entry that matters
// (decision 0003 §5).
//
// Its own manifest entry, at document_start, top frame only. The scanner
// files run later in the same isolated world and call
// newTabsOpenedFromThisPage(). The notification request observer calls
// lastPressOnThisPage(), so the page's presses are recorded once (decision
// 0011 §3). Those are the two names this file defines: everything else is
// inside the function below, because every content script shares that
// world's global scope, and a second top-level readTagName (the overlay
// scanner has one) is a SyntaxError that stops the later file loading.
// Classic script, not an ES module -- see link-scanner.js.
//
// Reads go through prototypes, as the form and overlay scanners do: a
// pressed element inside a <form> puts the form on the event's path, and a
// form's named controls replace its members (Lesson 10.11.1 §6, "Form
// Properties Can Be Clobbered", lists tagName, getAttribute, matches and
// target among them). <base> and the document are read the same way, since
// a named <img> or <form> can replace members of document too. They are
// looked up when a press happens, not when this file loads, so the file
// can load before any DOM exists.

const [newTabsOpenedFromThisPage, lastPressOnThisPage] = (() => {
  const TAB_OPENED_MESSAGE = "tab-opened-from-here";
  const TAB_CLOSED_MESSAGE = "opened-tab-closed";

  // The nearest of each on the press's path decides what was pressed.
  const LINK_SELECTOR = "a[href], area[href]";
  const CONTROL_SELECTOR = "button, input, select, textarea, label, summary, option";

  const newTabLog = [];
  // { id, at, facts, element }. The id is the press's: the click that ends
  // a pointer press keeps it. The element, the innermost on the press's
  // path, is held only until the next press.
  let lastPress = null;
  let pressCount = 0;
  // True from a pointerdown until the click that ends it, or until any
  // other press.
  let pointerPressOpen = false;

  function readTagName(element) {
    return Object.getOwnPropertyDescriptor(Element.prototype, "tagName").get.call(element).toLowerCase();
  }

  function readAttribute(element, name) {
    return Element.prototype.getAttribute.call(element, name);
  }

  function elementMatches(element, selector) {
    return Element.prototype.matches.call(element, selector);
  }

  // HTML's "get an element's target", for an <a>, <area> or <form>: a
  // target already given (a submitter's formtarget), else the element's own
  // target attribute if it has one -- even an empty one -- else the first
  // <base> with a target attribute, else "" (the spec's null; both mean
  // this tab). Attributes, not the reflected properties, because the
  // properties return "" for both an absent and an empty attribute.
  function targetOf(element, given = null) {
    if (given !== null) {
      return given;
    }

    const own = readAttribute(element, "target");

    if (own !== null) {
      return own;
    }

    const base = Document.prototype.querySelector.call(document, "base[target]");
    return base ? readAttribute(base, "target") : "";
  }

  // For a submit button or a submit/image input in a form: the target its
  // submission uses. HTML's form submission algorithm: "If the submitter
  // element is a submit button and it has a formtarget attribute, then set
  // formTarget to the formtarget attribute value", then "get an element's
  // target given submitter's form owner and formTarget". null for any other
  // control. A button or input has no named children, so its type and form
  // can be read directly; the form's attributes go through the prototype.
  function submitTargetOf(control) {
    const tag = readTagName(control);
    const isSubmit =
      (tag === "button" && control.type === "submit") ||
      (tag === "input" && (control.type === "submit" || control.type === "image"));

    if (!isSubmit || !control.form) {
      return null;
    }

    return targetOf(control.form, readAttribute(control, "formtarget"));
  }

  function pressFacts(event) {
    // composedPath() rather than target, so a press inside an open shadow
    // root is described by what was pressed, not by the shadow host.
    const path = Event.prototype.composedPath.call(event).filter((node) => node instanceof Element);
    const link = path.find((element) => elementMatches(element, LINK_SELECTOR)) ?? null;
    const control = path.find((element) => elementMatches(element, CONTROL_SELECTOR)) ?? null;
    const isPointer = event.type !== "keydown";

    return {
      kind: isPointer ? "pointer" : "key",
      button: isPointer ? event.button : null,
      modifiers: Boolean(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey),
      tagName: path.length > 0 ? readTagName(path[0]) : null,
      link: link ? { target: targetOf(link) } : null,
      control: control ? readTagName(control) : null,
      submitTarget: control ? submitTargetOf(control) : null
    };
  }

  // A pointer press is described by its pointerdown. The click that ends it
  // is the same press, so it refreshes the time and keeps what pointerdown
  // saw: the click can land elsewhere. The browser sends it to the nearest
  // element the press and the release share, and when a page opens a tab
  // on mousedown, the release isn't on what was pressed. In Brave
  // (2026-10-12, new-tab fixture, case page-wide), a press on a same-tab
  // link was logged as a press on "html", and so reported as medium, until
  // this. A click with no pointerdown before it (from assistive technology,
  // say) is a press of its own.
  function rememberPress(event) {
    if (!event.isTrusted) {
      return;
    }

    try {
      const at = performance.now();

      if (event.type === "click" && pointerPressOpen && lastPress) {
        lastPress = { ...lastPress, at };
        pointerPressOpen = false;
        return;
      }

      const first = Event.prototype.composedPath.call(event).find((node) => node instanceof Element) ?? null;
      lastPress = { id: ++pressCount, at, facts: pressFacts(event), element: first };
      pointerPressOpen = event.type === "pointerdown";
    } catch (error) {
      // Never let the observer break the page's own handling of the press.
      // The press is forgotten rather than half-recorded.
      lastPress = null;
      pointerPressOpen = false;
    }
  }

  for (const type of ["pointerdown", "click", "keydown"]) {
    window.addEventListener(type, rememberPress, { capture: true });
  }

  // The worker sends the first when a tab is created with this tab as its
  // opener, and the second if it then closed that tab as a pop-up
  // (background/service-worker.js, decision 0009 §5). Only this extension
  // can send them. The new tab's id pairs the two and is never reported;
  // neither message carries an address.
  chrome.runtime.onMessage.addListener((message, sender) => {
    if (sender?.id !== chrome.runtime.id) {
      return;
    }

    if (message?.type === TAB_OPENED_MESSAGE) {
      newTabLog.push({
        ...(lastPress
          ? { press: lastPress.facts, ageMs: Math.round(performance.now() - lastPress.at) }
          : { press: null, ageMs: null }),
        tab: Number.isInteger(message.tab) ? message.tab : null,
        closed: null
      });
    } else if (message?.type === TAB_CLOSED_MESSAGE && Number.isInteger(message.tab) && typeof message.list === "string") {
      const entry = newTabLog.find((logged) => logged.tab === message.tab);
      if (entry) {
        entry.closed = { list: message.list };
      }
    }
  });

  // A copy, so a scan can't change the log.
  function newTabsOpenedFromThisPage() {
    return newTabLog.map((entry) => ({
      press: entry.press && { ...entry.press, link: entry.press.link && { ...entry.press.link } },
      ageMs: entry.ageMs,
      closed: entry.closed && { ...entry.closed }
    }));
  }

  // The last trusted press, or null: { id, at, facts, element }. A copy, so
  // a caller can't change the record.
  function lastPressOnThisPage() {
    return lastPress && { ...lastPress, facts: { ...lastPress.facts, link: lastPress.facts.link && { ...lastPress.facts.link } } };
  }

  return [newTabsOpenedFromThisPage, lastPressOnThisPage];
})();
