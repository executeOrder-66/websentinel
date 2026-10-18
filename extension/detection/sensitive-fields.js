// Which sensitive fields a form declares, as the words a reason uses. Shared
// by unencrypted-form-rule.js and sensitive-form-other-host-rule.js, so both
// name the same fields the same way.
//
// The three kinds are the ones Lesson 10.11.3 §5 ("Creating Form Findings")
// lets trigger a finding: a password field, a payment-card field, and a
// one-time-code field. Email, username and phone fields don't: "an email
// field is as true of a newsletter box as of a sign-in form". The scanner
// records each as a boolean (scanner/form-scanner.js).
//
// "Declares", never "collects" or "contains": the lesson's §5 wording rule.
// The markup shows what a field says it is for, not what anyone types.

const SENSITIVE_FIELDS = [
  ["hasPasswordField", "a field marked for a password"],
  ["hasPaymentCardField", "a field marked for a card number"],
  ["hasOneTimeCodeField", "a field marked for a one-time code"]
];

// "a password field", "a password field and a payment-card field",
// "a password field, a payment-card field and a one-time-code field",
// or null when the form declares none of them.
export function describeSensitiveFields(form) {
  const phrases = SENSITIVE_FIELDS.filter(([flag]) => form?.[flag] === true).map(([, phrase]) => phrase);

  if (phrases.length === 0) {
    return null;
  }

  return phrases.length === 1 ? phrases[0] : `${phrases.slice(0, -1).join(", ")} and ${phrases.at(-1)}`;
}
