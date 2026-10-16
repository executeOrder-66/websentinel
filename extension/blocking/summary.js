// What the filter lists blocked on a page, for the popup's summary
// (decision 0005 §2, Phase 12). Pure helpers; background/service-worker.js
// gets the matches from chrome.declarativeNetRequest.getMatchedRules().
//
// A match carries a rule id, a ruleset id, a tab and a time, never the
// request's address, so the summary can only count, by list. Only matches
// of the bundled lists' block rules are counted:
//   - the per-site switch's allowAllRequests rules are in "_dynamic";
//   - the lists' exceptions are allow rules, listed by the converter in
//     blocking/allow-rules.json.
// Chrome's reference says getMatchedRules() "Returns all rules matched for
// the extension" and doesn't say whether allow rules are among them, so
// they're filtered out either way. Hidden page elements aren't counted:
// a stylesheet reports nothing back.

export const SUMMARY_LISTS = [
  { id: "easylist", title: "EasyList", covers: "ads" },
  { id: "easyprivacy", title: "EasyPrivacy", covers: "trackers" }
];

export const ALLOW_RULES_FILE = "blocking/allow-rules.json";

// matches: getMatchedRules()'s rulesMatchedInfo. allowRules: { rulesetId:
// [allow rule ids] }. Returns { total, byList: { easylist: n, easyprivacy: n } }.
export function summarizeMatches(matches, allowRules) {
  const allow = Object.fromEntries(SUMMARY_LISTS.map(({ id }) => [id, new Set(allowRules?.[id] ?? [])]));
  const byList = Object.fromEntries(SUMMARY_LISTS.map(({ id }) => [id, 0]));

  for (const match of Array.isArray(matches) ? matches : []) {
    const rulesetId = match?.rule?.rulesetId;
    const ruleId = match?.rule?.ruleId;

    if (Object.hasOwn(byList, rulesetId) && Number.isInteger(ruleId) && !allow[rulesetId].has(ruleId)) {
      byList[rulesetId] += 1;
    }
  }

  return { total: Object.values(byList).reduce((sum, count) => sum + count, 0), byList };
}
