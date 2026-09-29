// Unit tests for extension/detection/host-relations.js, the host
// comparison shared by the text/destination mismatch and password-form rules.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeHost, hostsAreRelated } from "../extension/detection/host-relations.js";

test("normalizeHost lowercases and drops one leading www.", () => {
  assert.equal(normalizeHost("WWW.Example.COM"), "example.com");
  assert.equal(normalizeHost("www.www.example.com"), "www.example.com");
  assert.equal(normalizeHost(undefined), "");
});

test("equal hosts and subdomains at a label boundary are related", () => {
  assert.equal(hostsAreRelated("example.com", "www.example.com"), true);
  assert.equal(hostsAreRelated("mail.google.com", "google.com"), true);
  assert.equal(hostsAreRelated("google.com", "a.b.google.com"), true);
});

test("lookalikes and partial-label matches are not related", () => {
  assert.equal(hostsAreRelated("paypal.com", "paypal.com.evil.example"), false);
  assert.equal(hostsAreRelated("example.com", "notexample.com"), false);
  assert.equal(hostsAreRelated("shop.example.com", "login.example.com"), false);
});

test("an empty host is never related to anything", () => {
  assert.equal(hostsAreRelated("", "example.com"), false);
  assert.equal(hostsAreRelated("", ""), false);
});
