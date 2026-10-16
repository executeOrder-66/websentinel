// Tests for extension/blocking/summary.js: counting what the lists blocked
// on a page (Phase 12).
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeMatches, SUMMARY_LISTS } from "../extension/blocking/summary.js";
import { LISTS } from "../tools/filter-lists/convert.js";

const match = (rulesetId, ruleId) => ({ rule: { rulesetId, ruleId }, tabId: 7, timeStamp: 1 });

test("matches are counted per list, one per match", () => {
  assert.deepEqual(summarizeMatches([match("easylist", 5), match("easylist", 5), match("easyprivacy", 9)], {}), {
    total: 3,
    byList: { easylist: 2, easyprivacy: 1 }
  });
});

test("allow rules, the switch's dynamic rules, other rulesets and malformed matches aren't counted", () => {
  const matches = [
    match("easylist", 4),
    match("easyprivacy", 8),
    match("_dynamic", 1),
    match("_session", 2),
    match("other", 3),
    match("easylist", "4"),
    { rule: null },
    null,
    match("easylist", 6)
  ];

  assert.deepEqual(summarizeMatches(matches, { easylist: [4], easyprivacy: [8] }), {
    total: 1,
    byList: { easylist: 1, easyprivacy: 0 }
  });
});

test("nothing to count is zero, not an error", () => {
  assert.deepEqual(summarizeMatches([], {}), { total: 0, byList: { easylist: 0, easyprivacy: 0 } });
  assert.deepEqual(summarizeMatches(undefined, undefined), { total: 0, byList: { easylist: 0, easyprivacy: 0 } });
});

test("the summary names the same lists the converter makes", () => {
  assert.deepEqual(
    SUMMARY_LISTS.map(({ id, title, covers }) => ({ id, title, covers })),
    LISTS.map(({ id, title, covers }) => ({ id, title, covers }))
  );
});
