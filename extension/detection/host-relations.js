// Shared host comparisons for detection rules that ask "is this the same
// place?" -- text-destination-mismatch-rule.js and
// sensitive-form-other-host-rule.js. Kept in one module so the two rules
// can't drift into different answers to the same question.
//
// Deliberately NOT a registrable-domain (eTLD+1) comparison.
// scanner/destination-classifier.js explains why the project doesn't
// invent a concept the browser's own origin model doesn't provide; doing it
// properly needs the public suffix list, which the project doesn't carry.

// "www.example.com" and "example.com" are the same destination for a
// reader's purposes. Lowercased, with one leading "www." removed.
export function normalizeHost(hostname) {
  const lower = (hostname ?? "").toLowerCase();

  return lower.startsWith("www.") ? lower.slice(4) : lower;
}

// True when the (normalised) hosts are equal, or one is a subdomain of the
// other at a label boundary -- "mail.google.com" and "google.com".
//
// The label boundary is what makes this safe without a public suffix list:
// "paypal.com.evil.example" ends with ".evil.example", not ".paypal.com",
// so the classic lookalike construction is NOT treated as related.
//
// What it cannot do: tell a legitimate subdomain from an attacker-controlled
// one on a host that hands out arbitrary subdomains. Nor does it treat two
// sibling subdomains ("shop.example.com", "login.example.com") as related.
// Both limits come from not having the public suffix list.
export function hostsAreRelated(a, b) {
  const first = normalizeHost(a);
  const second = normalizeHost(b);

  if (!first || !second) {
    return false;
  }

  return first === second || first.endsWith(`.${second}`) || second.endsWith(`.${first}`);
}
