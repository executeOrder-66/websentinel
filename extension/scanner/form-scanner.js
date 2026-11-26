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
// same-origin, so the password-form rule (now sensitive-form-other-host)
// never fired.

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
// field, on either of the two bases Lesson 10.11.2 §5 ("The Five
// Categories") accepts:
//
//   - its `type` is "password" -- the browser's own normalised value, so
//     attribute casing doesn't matter;
//   - its `autocomplete` declares "current-password" or "new-password".
//     This is the field a "show password" toggle has switched to
//     type="text". Read through the `autocomplete` property, which the
//     browser lowercases and normalises (10.11.2 §2).
//
// Neither reads the control's `value`. docs/models.md names exactly this as
// the allowed shape: a finding may say the form declares a password field,
// never what is in it. Hidden and button-like inputs are skipped, as in
// the lesson's analyzeFieldSignals(): nothing is typed into them. Names,
// ids, labels and placeholders are not evidence (10.11.2 §2), so a text
// field merely *named* "password" doesn't count. The form's `elements`
// collection is used rather than a descendant query because it also
// includes controls associated from outside the form via their form="..."
// attribute.
const NON_ENTRY_INPUT_TYPES = new Set(["hidden", "button", "submit", "reset", "image"]);

const AUTOFILL_MODIFIER_TOKENS = new Set([
  "shipping", "billing", "home", "work", "mobile", "fax", "pager", "webauthn"
]);

// The field name in an autocomplete value, once an optional "section-*"
// token and the modifier tokens are removed; null unless exactly one token
// is left. Lesson 10.11.2 §4's getAutofillFieldName().
function autofillFieldName(autocomplete) {
  if (typeof autocomplete !== "string") {
    return null;
  }

  const remaining = autocomplete
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token !== "" && !token.startsWith("section-") && !AUTOFILL_MODIFIER_TOKENS.has(token));

  return remaining.length === 1 ? remaining[0] : null;
}

// The field name a control's autocomplete declares, or null for hidden and
// button-like inputs, which nothing is typed into.
function declaredFieldName(control) {
  return NON_ENTRY_INPUT_TYPES.has(control.type) ? null : autofillFieldName(control.autocomplete);
}

function isPasswordField(control) {
  if (control.type === "password") {
    return true;
  }

  const fieldName = declaredFieldName(control);

  return fieldName === "current-password" || fieldName === "new-password";
}

// `hasPaymentCardField` and `hasOneTimeCodeField` (added 2026-10-09) follow
// Lesson 10.11.2 §5 the same way. A payment-card field declares any
// autocomplete name starting "cc-" (cc-number, cc-exp, cc-csc, cc-name and
// the rest). A one-time-code field declares "one-time-code". Both are
// declarations only: there is no input type for either, and Section 7 of
// that lesson measured why field shape (inputmode, maxlength, pattern) can't
// tell a code from a postal code. Selects and textareas count, so
// <select autocomplete="cc-exp-month"> does.
function isPaymentCardField(control) {
  return declaredFieldName(control)?.startsWith("cc-") === true;
}

function isOneTimeCodeField(control) {
  return declaredFieldName(control) === "one-time-code";
}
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

// Every distinct override is recorded; the list is not capped. Lesson
// 10.11.3 §2 caps its own list, but there the signals are counted over all
// buttons before the examples are cut. Here the form rules read this list
// itself, so a cap would hide destinations from them. Tried 2026-10-09: with
// five buttons to the page's own subdomain listed first, a password form's
// real button to http://collector.example was dropped and the form produced
// no finding at all. The scanner can't pick which entries are safe to drop,
// because "related host" is decided later, in detection/. Links aren't
// capped either; see docs/phases.md.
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

    const url = toUrl(overridesAction ? control.formAction : formAction, documentBaseURI());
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

// Where each submission opens (decision 0032, flag F30): the form's own, and
// each of its submit controls that sets formaction, formmethod or
// formtarget, each with its effective action, method, destination and
// target, and whether that target names a frame on this page. HTML's form
// submission: "If the submitter element is a submit button and it has a
// formtarget attribute, then set formTarget to the formtarget attribute
// value", then "get an element's target given submitter's form owner and
// formTarget", the form's own target else the page's <base target>
// (link-scanner.js's effectiveTargetFrom()). The form's rel applies to every
// one. Kept apart from `submitters`, which the two form rules read, so a
// button that sets only a target adds no destination to them. A control's
// target duplicating the form's own submission is left out. Attributes are
// read through the prototype, past any control named "target" or "rel".
function describeSubmissionTargets(form, formAction, formMethod, submitControls, currentUrl, baseTarget, frameNames) {
  const formTarget = effectiveTargetFrom(Element.prototype.getAttribute.call(form, "target"), baseTarget);
  const own = submissionTarget(formAction, formMethod, formTarget, false, currentUrl, frameNames);
  const seen = new Set([own.key]);
  const targets = [own.entry];

  for (const control of submitControls) {
    if (control.form !== form) {
      continue;
    }
    const setsAction = control.hasAttribute("formaction");
    const setsMethod = control.hasAttribute("formmethod");
    const setsTarget = control.hasAttribute("formtarget");
    if (!setsAction && !setsMethod && !setsTarget) {
      continue;
    }
    const target = setsTarget ? effectiveTargetFrom(control.getAttribute("formtarget"), baseTarget) : formTarget;
    const next = submissionTarget(
      setsAction ? control.formAction : formAction,
      setsMethod ? control.formMethod : formMethod,
      target,
      true,
      currentUrl,
      frameNames
    );
    if (!seen.has(next.key)) {
      seen.add(next.key);
      targets.push(next.entry);
    }
  }
  return targets;
}

function submissionTarget(action, method, effectiveTarget, viaSubmitButton, currentUrl, frameNames) {
  const url = toUrl(action, documentBaseURI());
  return {
    key: JSON.stringify([method, url ? url.href : "", effectiveTarget]),
    entry: {
      action: url ? sanitizedHref(url) : null,
      method,
      destination: classifyDestination(currentUrl, url),
      effectiveTarget,
      targetsFrame: namesFrame(effectiveTarget, frameNames),
      viaSubmitButton
    }
  };
}

// Depends on url-utils.js (toUrl), destination-classifier.js
// (classifyDestination) and link-scanner.js (effectiveTargetFrom,
// pageBaseTarget, pageFrameNames, namesFrame), loaded earlier by
// manifest.json's content_scripts "js" array. Classic script, not an ES
// module -- see link-scanner.js.

// The page's submit controls. A submitter can sit outside its form and
// name it with form="...", so they're gathered page-wide.
function submitControlsOnPage() {
  return queryDocument(SUBMIT_CONTROL_SELECTOR).filter(
    (control) => control.type === "submit" || control.type === "image"
  );
}

// One form's observation. scanForms() runs it on every form, and Inspect
// Mode on a selected one (decision 0007 §4), so the two can't disagree.
function observeForm(form, currentUrl, submitControls, baseTarget = pageBaseTarget(), frameNames = pageFrameNames()) {
  const formAction = readFormProperty(form, "action");
  const formMethod = readFormProperty(form, "method");
  const destinationUrl = toUrl(formAction, documentBaseURI());
  const controls = Array.from(readFormProperty(form, "elements"));
  return {
    action: destinationUrl ? sanitizedHref(destinationUrl) : null,
    method: formMethod,
    target: readFormProperty(form, "target"),
    // The form's rel, as lowercase tokens, as links have (decision 0032).
    rel: (Element.prototype.getAttribute.call(form, "rel") ?? "").toLowerCase().split(/\s+/).filter(Boolean),
    controlCount: controls.length,
    hasPasswordField: controls.some(isPasswordField),
    hasPaymentCardField: controls.some(isPaymentCardField),
    hasOneTimeCodeField: controls.some(isOneTimeCodeField),
    destination: classifyDestination(currentUrl, destinationUrl),
    submitters: describeOverridingSubmitters(form, formAction, formMethod, submitControls, currentUrl),
    submissionTargets: describeSubmissionTargets(form, formAction, formMethod, submitControls, currentUrl, baseTarget, frameNames)
  };
}

function scanForms() {
  const currentUrl = toUrl(location.href);
  const submitControls = submitControlsOnPage();
  const baseTarget = pageBaseTarget();
  const frameNames = pageFrameNames();
  return queryDocument("form").map((form) => observeForm(form, currentUrl, submitControls, baseTarget, frameNames));
}
