// Sanity checks for extension/detection/top-level-domains.js, which is data
// generated from IANA's root zone list (see its header). These can't confirm
// the list is current -- that needs the network -- only that it was
// transcribed in the expected form.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { TLD_LIST_VERSION, TOP_LEVEL_DOMAINS } from "../extension/detection/top-level-domains.js";

test("the list records which IANA version it came from", () => {
  assert.match(TLD_LIST_VERSION, /^\d{10}$/);
});

test("entries are lowercase labels, with no duplicates lost to case", () => {
  assert.equal(TOP_LEVEL_DOMAINS.size, 1437);
  for (const tld of TOP_LEVEL_DOMAINS) {
    assert.match(tld, /^(?:[a-z]{2,}|xn--[a-z0-9-]+)$/, tld);
  }
});

test("it holds real TLDs and not reserved or made-up ones", () => {
  for (const tld of ["com", "org", "uk", "app", "web"]) {
    assert.ok(TOP_LEVEL_DOMAINS.has(tld), tld);
  }
  // .example and .localhost are reserved (RFC 2606), not delegated.
  for (const label of ["example", "localhost", "bluray"]) {
    assert.equal(TOP_LEVEL_DOMAINS.has(label), false, label);
  }
});
