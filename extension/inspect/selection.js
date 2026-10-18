// Which element a press inspects (decision 0007; Lesson 10.7.3 §4). The
// raw target is what the press landed on; the selected target is its
// nearest interactive ancestor, or the raw target when there's none. Both
// are kept, so normalising doesn't lose what was actually under the
// pointer.
//
// "Interactive" is the overlay scanner's INTERACTIVE_SELECTOR, reused so
// selection and the hit tests agree on what a control is (Lesson 10.8.2 §3
// reuses selection's constant the same way). closest() is called through
// Element.prototype: a <form> can replace its own closest() with a control
// of that name (Lesson 10.7.3 §6).
//
// Selection decides nothing about the element, and never activates it:
// the press that chose it has already been cancelled (inspect/press-guard.js).
//
// Classic script; uses scanner/overlay-scanner.js's INTERACTIVE_SELECTOR.

function selectForInspection(rawTarget) {
  if (!(rawTarget instanceof Element)) {
    return null;
  }

  const interactive = Element.prototype.closest.call(rawTarget, INTERACTIVE_SELECTOR);
  return { rawTarget, selectedTarget: interactive ?? rawTarget };
}
