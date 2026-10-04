// Form observation. Per docs/models.md's Observation contract and CLAUDE.md's
// scanner/detection separation rule: this collects structural facts about
// <form> elements and does not judge them. A cross-origin action or a large
// control count is not automatically suspicious -- that interpretation
// belongs to detection/ (Phase 6).
//
// Privacy (Lesson 10.3.4 §4, "Privacy: Structure, Not Secrets", and
// CLAUDE.md hard boundary #1): this
// scanner NEVER reads form control values (no input.value, anywhere, for
// any field -- not just password). It reports structure only: where the
// form submits, how, and how many controls it has.
//
// Per Lesson 10.4.1 §7 ("Wiring `urlUtils.js` Into the Scanners"), `action`
// comes from the action property, not getAttribute() + a manual base. It is
// stored through sanitizedHref() (url-utils.js), so credentials, query
// string and fragment aren't kept -- the same lesson section warns that a
// form's action "is a common home for tokens (`/submit?csrf=…`)". The same
// applies to each submitter's action below. Unlike a link's href, a form with NO
// action attribute is well-defined as submitting to the current page, and
// the action property already resolves that -- the lesson notes it
// "returns the current page's own URL" -- whereas treating a missing
// attribute as "no destination" the way link-scanner does would misreport a
// normal default as absent. `destination` classifies that resolved action the same way link
// destinations are classified, via destination-classifier.js -- against
// location.href, not document.baseURI, for the reason given in
// link-scanner.js. For a password form it matters most: with
// <base href="https://collector.example/"> and action="steal", the form
// posts to collector.example, and comparing against the base called that
// same-origin, so password-form-other-host never fired.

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
// `submitters` lists the form's submit controls that override where or how
// it submits. MDN (<button>, checked 2026-09-29): `formaction` "Overrides
// the action attribute of the button's form owner", and `formmethod`
// overrides its method -- "dialog" meaning it "does not transmit the form
// data at all". A form with a harmless action and a submit button whose
// formaction points elsewhere is an easy way around any rule that only
// reads the form's own action, so each overriding submitter is recorded
// with its effective destination and method.
//
// Submit controls are found across the whole document and matched to this
// form through their `form` owner, rather than taken from the form's
// `elements`. Two reasons, both from MDN: `elements` omits
// <input type="image"> "for historical reasons", though it submits like a
// button; and a button outside the <form> can still belong to it through
// its form="..." attribute, which `.form` resolves. A <button> counts as a
// submit button unless its type is "reset" or "button" -- MDN: submit "is
// the default ... if the attribute is an empty or invalid value", which the
// browser's normalised `type` already reflects.
const SUBMIT_CONTROL_SELECTOR = 'button, input[type="submit" i], input[type="image" i]';

function describeOverridingSubmitters(form, formAction, formMethod, submitControls, currentUrl) {
  const seen = new Set();
  const submitters = [];

  for (const control of submitControls) {
    if (control.form !== form) {
      continue;
    }

    const overridesAction = control.hasAttribute("formaction");
    const overridesMethod = control.hasAttribute("formmethod");

    if (!overridesAction && !overridesMethod) {
      continue;
    }

    const url = toUrl(overridesAction ? control.formAction : formAction, document.baseURI);
    const method = overridesMethod ? control.formMethod : formMethod;
    const key = `${method} ${url ? url.href : ""}`;

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    submitters.push({
      action: url ? sanitizedHref(url) : null,
      method,
      destination: classifyDestination(currentUrl, url)
    });
  }

  return submitters;
}

// Depends on url-utils.js (toUrl) and destination-classifier.js
// (classifyDestination), loaded earlier by manifest.json's content_scripts
// "js" array. Classic script, not an ES module -- see link-scanner.js.

function scanForms() {
  const forms = Array.from(document.querySelectorAll("form"));
  const currentUrl = toUrl(location.href);
  const submitControls = Array.from(document.querySelectorAll(SUBMIT_CONTROL_SELECTOR)).filter(
    (control) => control.type === "submit" || control.type === "image"
  );

  return forms.map((form) => {
    const formAction = readFormProperty(form, "action");
    const formMethod = readFormProperty(form, "method");
    const destinationUrl = toUrl(formAction, document.baseURI);
    const controls = Array.from(readFormProperty(form, "elements"));

    return {
      action: destinationUrl ? sanitizedHref(destinationUrl) : null,
      method: formMethod,
      target: readFormProperty(form, "target"),
      controlCount: controls.length,
      hasPasswordField: controls.some((control) => control.type === "password"),
      destination: classifyDestination(currentUrl, destinationUrl),
      submitters: describeOverridingSubmitters(form, formAction, formMethod, submitControls, currentUrl)
    };
  });
}
