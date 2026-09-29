// Form observation. Per docs/models.md's Observation contract and CLAUDE.md's
// scanner/detection separation rule: this collects structural facts about
// <form> elements and does not judge them. A cross-origin action or a large
// control count is not automatically suspicious -- that interpretation
// belongs to detection/ (Phase 6).
//
// Privacy (Lesson 10.3.4 Sec. 13, and CLAUDE.md hard boundary #1): this
// scanner NEVER reads form control values (no input.value, anywhere, for
// any field -- not just password). It reports structure only: where the
// form submits, how, and how many controls it has.
//
// Per Lesson 10.4.2 Sec. 27: `action` is resolved via toUrl() (the action
// property is read, not getAttribute() + a manual base -- unlike a link's
// href, a form with NO action attribute is well-defined by the HTML spec as
// submitting to the current page, so form.action already resolves that
// correctly; treating a missing attribute as "no destination" the way
// link-scanner does would misreport a normal, spec-defined default as
// absent). `destination` classifies that resolved action the same way link
// destinations are classified, via destination-classifier.js.

// Reading form properties safely. MDN (HTMLFormElement, checked
// 2026-09-29): "Named inputs are added to their owner form instance as
// properties, and can overwrite native properties if they share the same
// name (e.g., a form with an input named action will have its action
// property return that input instead of the form's action HTML
// attribute)." The same goes for method, target, and elements. WordPress
// forms routinely carry <input name="action">, so reading form.action
// directly would hand toUrl() an <input> element and record a nonsense
// destination -- this scanner did exactly that until the form-rules phase.
//
// Calling HTMLFormElement.prototype's own getters with the form as `this`
// skips the instance's shadowing named properties and returns what the
// browser itself uses. That keeps the spec-defined default the original
// comment above relies on (no action attribute => the current page) without
// re-implementing it here.
function readFormProperty(form, name) {
  return Object.getOwnPropertyDescriptor(HTMLFormElement.prototype, name).get.call(form);
}

// `hasPasswordField` is true when any of the form's controls is a password
// input. It reads each control's `type` -- the browser's own normalised
// value ("password"), so attribute casing doesn't matter -- and never its
// `value`. docs/models.md names exactly this as the allowed shape: a finding
// may say "Form contains a password field", never what is in it. The
// form's `elements` collection is used rather than a descendant query
// because it also includes controls associated from outside the form via
// their form="..." attribute.
//
// Not observed, recorded as a known gap: a submit button's `formaction`,
// which MDN notes overrides the form's own action for that submission.

// Depends on url-utils.js (toUrl) and destination-classifier.js
// (classifyDestination), loaded earlier by manifest.json's content_scripts
// "js" array. Classic script, not an ES module -- see link-scanner.js.

function scanForms() {
  const forms = Array.from(document.querySelectorAll("form"));
  const currentUrl = toUrl(document.baseURI);

  return forms.map((form) => {
    const destinationUrl = toUrl(readFormProperty(form, "action"), document.baseURI);
    const controls = Array.from(readFormProperty(form, "elements"));

    return {
      action: destinationUrl ? destinationUrl.href : null,
      method: readFormProperty(form, "method"),
      target: readFormProperty(form, "target"),
      controlCount: controls.length,
      hasPasswordField: controls.some((control) => control.type === "password"),
      destination: classifyDestination(currentUrl, destinationUrl)
    };
  });
}
