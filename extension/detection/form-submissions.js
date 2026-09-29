// Every place a form observation says it can be submitted to: the form's own
// action, plus each submit control that overrides the action or method
// (form-scanner.js's `submitters`). Shared by the two form rules so they
// agree on what "where this form goes" means.
//
// The form's own action stays in the list even when every visible button
// overrides it. Pressing Enter in a field, or a script calling
// form.submit(), can still use it, so dropping it would hide a real
// destination.
//
// Submissions whose method is "dialog" are removed: MDN says a dialog
// submission "does not transmit the form data at all". That is decided per
// submission, not per form, because a button's formmethod can turn a
// dialog form into one that posts, and the reverse.

export function formSubmissions(form) {
  const own = {
    action: form.action,
    method: form.method,
    destination: form.destination,
    viaSubmitButton: false
  };

  const overrides = (form.submitters ?? []).map((submitter) => ({
    ...submitter,
    viaSubmitButton: true
  }));

  return [own, ...overrides].filter((submission) => submission.method !== "dialog");
}
