// Converts the pinned filter lists in sources/ into the static
// declarativeNetRequest rulesets the extension ships (decision 0005).
//
//   node tools/filter-lists/convert.js
//
// Writes extension/blocking/rules/<id>.json for each list, the ids of each
// ruleset's allow (exception) rules in extension/blocking/allow-rules.json
// (Phase 12's summary counts only blocks), the element-hiding files in
// extension/blocking/hiding/ (decision 0006), and
// extension/blocking/conversion-report.json. Run by hand after replacing a
// source list; commit the sources, the rulesets and the report together.
// The extension loads the output as plain files: there is no build step
// at load time, only generated data.
//
// It converts only what Chrome's rule format expresses exactly, and skips
// and counts the rest, by reason. A rule that blocks more than the list
// meant is how pages break, so nothing is approximated. What converts
// (Chrome's declarativeNetRequest reference, read 2026-10-13):
//
//   - The pattern is used as urlFilter as it stands: both syntaxes have
//     "||" (domain anchor), "|" (start or end), "^" (separator) and "*",
//     and both are case-insensitive by default ("Default is false").
//   - ||domain^ with nothing else in the pattern is grouped with other
//     domains under one rule's requestDomains: "Sub-domains of the listed
//     domains are also matched", as with ||.
//   - $third-party and $~third-party become domainType thirdParty and
//     firstParty.
//   - Resource-type options become resourceTypes, or excludedResourceTypes
//     when every type is negated. With neither, both formats match every
//     type but the page itself ("all resource types except main_frame").
//   - $domain=a|~b becomes initiatorDomains [a] and
//     excludedInitiatorDomains [b].
//   - $match-case becomes isUrlFilterCaseSensitive.
//   - @@ (an exception) becomes an allow rule. At the same priority Chrome
//     orders "allow or allowAllRequests > block", as exceptions beat
//     blocks in the lists.
//
// Skipped, with the reason recorded: element-hiding rules (decision 0005
// §6), regular expressions (the lists use JavaScript's dialect and Chrome
// uses RE2; no validator here can tell which ones Chrome accepts), and any
// option outside the set above, among them $popup, $document, $csp,
// $redirect, $rewrite, $important and $generichide. A $badfilter line
// stops the conversion: it cancels another rule, and skipping it would
// block what the list meant to unblock.
//
// $popup rules (decision 0009) can't be network rules: Chrome has no
// pop-up resource type. They go to blocking/popup-rules.json, in the same
// condition shapes, for the service worker's own matcher
// (extension/blocking/popup-rules.js), which closes a page-opened tab whose
// address they name.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { domainToASCII } from "node:url";
import { fileURLToPath } from "node:url";

// `url` is where tools/filter-lists/refresh.js downloads each list from,
// the addresses decision 0005 used.
export const LISTS = [
  { id: "easylist", source: "easylist.txt", title: "EasyList", covers: "ads", url: "https://easylist.to/easylist/easylist.txt" },
  {
    id: "easyprivacy",
    source: "easyprivacy.txt",
    title: "EasyPrivacy",
    covers: "trackers",
    url: "https://easylist.to/easylist/easyprivacy.txt"
  }
];

// How many domains one grouped rule holds. Chrome's reference says "each
// rule must be less than 2KB once compiled" and sets no limit on
// requestDomains; whether the first applies to these rules is measured in
// Brave (decision 0005 §5).
export const DOMAINS_PER_RULE = 1000;

// Chrome guarantees this many static rules across enabled rulesets.
export const STATIC_RULE_BUDGET = 30000;

const RESOURCE_TYPES = {
  script: "script",
  image: "image",
  stylesheet: "stylesheet",
  object: "object",
  xmlhttprequest: "xmlhttprequest",
  subdocument: "sub_frame",
  ping: "ping",
  media: "media",
  font: "font",
  websocket: "websocket",
  other: "other"
};

const COSMETIC = /#@?#|#\?#|#@\?#|#\$#|#@\$#|#%#|#@%#|#\$\?#|#@\$\?#/;
const DOMAIN_ONLY = /^\|\|([a-z0-9.-]+)\^$/;
const OPTION_SEPARATOR = "$";

// One line of a list: { kind: "comment" | "cosmetic" | "skipped" | "rule" }.
// A "skipped" line has a reason; a "rule" line has an action, a condition,
// and, when it is ||domain^ alone, the domain to group.
export function parseLine(rawLine) {
  const line = rawLine.trim();

  if (line === "" || line.startsWith("!") || line.startsWith("[")) {
    return { kind: "comment" };
  }

  if (COSMETIC.test(line)) {
    return { kind: "cosmetic" };
  }

  const { isException, body, pattern, options } = splitLine(line);

  if (isRegularExpression(body)) {
    return { kind: "skipped", reason: "regular expression" };
  }

  const parsed = optionsCondition(options, line);
  if (parsed.skipped) {
    return { kind: "skipped", reason: parsed.skipped };
  }

  const { condition, positiveTypes, negativeTypes } = parsed;

  if (positiveTypes.length > 0) {
    const types = unique(positiveTypes.filter((type) => !negativeTypes.includes(type)));
    if (types.length === 0) {
      return { kind: "skipped", reason: "resource types cancel out" };
    }
    condition.resourceTypes = types;
  } else if (negativeTypes.length > 0) {
    condition.excludedResourceTypes = unique(negativeTypes);
  }

  return patternRule(isException ? "allow" : "block", pattern, condition);
}

function splitLine(line) {
  const isException = line.startsWith("@@");
  const body = isException ? line.slice(2) : line;
  const separator = body.lastIndexOf(OPTION_SEPARATOR);

  return {
    isException,
    body,
    pattern: separator === -1 ? body : body.slice(0, separator),
    options: separator === -1 ? [] : body.slice(separator + 1).split(",").map((option) => option.trim())
  };
}

// /…/ with nothing after the closing slash but options.
function isRegularExpression(body) {
  return body.startsWith("/") && /\/(\$[^/]*)?$/.test(body) && body.length > 1;
}

// The options' condition, with the resource types still to be combined:
// { condition, positiveTypes, negativeTypes }, or { skipped: reason }.
function optionsCondition(options, line) {
  if (options.includes("badfilter")) {
    throw new Error(`$badfilter is not supported: ${line}`);
  }

  const condition = {};
  const positiveTypes = [];
  const negativeTypes = [];

  for (const option of options) {
    const negated = option.startsWith("~");
    const name = (negated ? option.slice(1) : option).split("=")[0];

    if (Object.hasOwn(RESOURCE_TYPES, name) && !option.includes("=")) {
      (negated ? negativeTypes : positiveTypes).push(RESOURCE_TYPES[name]);
    } else if (name === "third-party" && !option.includes("=")) {
      condition.domainType = negated ? "firstParty" : "thirdParty";
    } else if (name === "match-case" && !negated && !option.includes("=")) {
      condition.isUrlFilterCaseSensitive = true;
    } else if (name === "domain" && !negated && option.includes("=")) {
      const domains = parseDomainOption(option.slice("domain=".length));

      if (!domains) {
        return { skipped: "$domain= entry that isn't a plain domain" };
      }
      if (domains.include.length > 0) condition.initiatorDomains = domains.include;
      if (domains.exclude.length > 0) condition.excludedInitiatorDomains = domains.exclude;
    } else {
      return { skipped: `option $${name || "(empty)"}` };
    }
  }

  return { condition, positiveTypes, negativeTypes };
}

// A rule from a non-regex pattern and its condition.
function patternRule(action, pattern, condition) {
  const domainOnly = DOMAIN_ONLY.exec(pattern.toLowerCase());

  // Only a plain hostname is grouped. An IP address, or anything with an
  // empty or dashed-edge label, stays a urlFilter, which matches it
  // exactly as the list wrote it.
  if (domainOnly && !condition.isUrlFilterCaseSensitive && isPlainHostname(domainOnly[1])) {
    return { kind: "rule", action, condition, domain: domainOnly[1] };
  }

  if (pattern === "" || pattern === "*") {
    // Matches every address; only kept when an option narrows it.
    if (Object.keys(condition).length === 0) {
      return { kind: "skipped", reason: "matches every request" };
    }
    return { kind: "rule", action, condition };
  }

  if (!/^[\x21-\x7e]+$/.test(pattern)) {
    return { kind: "skipped", reason: "pattern that isn't printable ASCII" };
  }

  if (pattern.startsWith("||*")) {
    return { kind: "skipped", reason: "pattern starting ||*" };
  }

  return { kind: "rule", action, condition: { urlFilter: pattern, ...condition } };
}

// "a.com|~b.com" -> { include: ["a.com"], exclude: ["b.com"] }, or null if
// an entry isn't a plain domain (a wildcard entity such as "google.*", say).
function parseDomainOption(value) {
  const include = [];
  const exclude = [];

  for (const entry of value.split("|")) {
    const negated = entry.startsWith("~");
    const name = (negated ? entry.slice(1) : entry).toLowerCase();
    const ascii = domainToASCII(name);

    if (!ascii || !/^[a-z0-9.-]+$/.test(ascii) || ascii.includes("..")) {
      return null;
    }
    (negated ? exclude : include).push(ascii);
  }

  return { include: unique(include), exclude: unique(exclude) };
}

function isPlainHostname(name) {
  return (
    /[a-z]/.test(name) &&
    name.split(".").every((label) => label !== "" && !label.startsWith("-") && !label.endsWith("-"))
  );
}

function unique(values) {
  return [...new Set(values)];
}

// The version a list declares in its "! Version:" header, or null.
export function listVersion(text) {
  return /^! Version: *(\S+)/m.exec(text)?.[1] ?? null;
}

// One list's text -> { rules, report }. Rules are in a fixed order (grouped
// domain rules first, in order of first appearance, then the rest in list
// order), numbered from 1, so the same input always gives the same output.
export function convertList(text, { domainsPerRule = DOMAINS_PER_RULE } = {}) {
  const report = {
    version: listVersion(text),
    lines: 0,
    comments: 0,
    elementHiding: 0,
    networkRules: 0,
    converted: 0,
    groupedDomains: 0,
    duplicates: 0,
    skipped: {}
  };
  const groups = new Map();
  const others = [];
  const seen = new Set();

  for (const line of text.split(/\r?\n/)) {
    report.lines += 1;
    const parsed = parseLine(line);

    if (parsed.kind === "comment") {
      report.comments += 1;
      continue;
    }
    if (parsed.kind === "cosmetic") {
      report.elementHiding += 1;
      continue;
    }

    report.networkRules += 1;

    if (parsed.kind === "skipped") {
      report.skipped[parsed.reason] = (report.skipped[parsed.reason] ?? 0) + 1;
      continue;
    }

    const key = JSON.stringify([parsed.action, parsed.condition, parsed.domain ?? null]);
    if (seen.has(key)) {
      report.duplicates += 1;
      continue;
    }
    seen.add(key);
    report.converted += 1;

    if (parsed.domain) {
      const groupKey = JSON.stringify([parsed.action, parsed.condition]);
      if (!groups.has(groupKey)) {
        groups.set(groupKey, { action: parsed.action, condition: parsed.condition, domains: [] });
      }
      groups.get(groupKey).domains.push(parsed.domain);
      report.groupedDomains += 1;
    } else {
      others.push(parsed);
    }
  }

  const rules = [];
  const addRule = (action, condition) =>
    rules.push({ id: rules.length + 1, priority: 1, action: { type: action }, condition });

  for (const { action, condition, domains } of groups.values()) {
    for (let start = 0; start < domains.length; start += domainsPerRule) {
      addRule(action, { requestDomains: domains.slice(start, start + domainsPerRule), ...condition });
    }
  }
  for (const { action, condition } of others) {
    addRule(action, condition);
  }

  report.rules = rules.length;
  report.skipped = Object.fromEntries(Object.entries(report.skipped).sort(([a], [b]) => a.localeCompare(b)));

  return { rules, report };
}

// --- Pop-up rules (decision 0009) ----------------------------------------
//
// A $popup line names the address a page-opened tab goes to. Only its
// pop-up part is kept: $document and resource types on the same line
// ($document,popup, $popup,subdocument) are about requests, which the
// network rules handle or skip. Regular expressions are kept as
// regexFilter, unlike for network rules: the lists write JavaScript's
// dialect, and the worker's matcher is JavaScript (decision 0009 §4).

const DOCUMENT_OPTIONS = new Set(["document", "doc"]);

// null for a line that isn't a $popup rule; otherwise like parseLine().
export function parsePopupLine(rawLine) {
  const line = rawLine.trim();

  if (line === "" || line.startsWith("!") || line.startsWith("[") || COSMETIC.test(line)) {
    return null;
  }

  const { isException, body, pattern, options } = splitLine(line);
  if (!options.includes("popup")) {
    return null;
  }

  const rest = options.filter(
    (option) => option !== "popup" && !DOCUMENT_OPTIONS.has(option) && !Object.hasOwn(RESOURCE_TYPES, option)
  );
  const parsed = optionsCondition(rest, line);
  if (parsed.skipped) {
    return { kind: "skipped", reason: parsed.skipped };
  }

  const action = isException ? "allow" : "block";

  if (isRegularExpression(body)) {
    const source = pattern.slice(1, -1);
    try {
      new RegExp(source);
    } catch {
      return { kind: "skipped", reason: "regular expression JavaScript rejects" };
    }
    return { kind: "rule", action, condition: { regexFilter: source, ...parsed.condition } };
  }

  return patternRule(action, pattern, parsed.condition);
}

// One list's text -> { block, allow, report }. Each is a list of
// conditions; plain domains with the same options are grouped into one
// requestDomains condition, with no size limit, since these aren't
// Chrome rules.
export function convertPopupList(text) {
  const report = { lines: 0, converted: 0, groupedDomains: 0, duplicates: 0, skipped: {} };
  const out = { block: { groups: new Map(), others: [] }, allow: { groups: new Map(), others: [] } };
  const seen = new Set();

  for (const line of text.split(/\r?\n/)) {
    const parsed = parsePopupLine(line);
    if (parsed === null) {
      continue;
    }
    report.lines += 1;

    if (parsed.kind === "skipped") {
      report.skipped[parsed.reason] = (report.skipped[parsed.reason] ?? 0) + 1;
      continue;
    }

    const key = JSON.stringify([parsed.action, parsed.condition, parsed.domain ?? null]);
    if (seen.has(key)) {
      report.duplicates += 1;
      continue;
    }
    seen.add(key);
    report.converted += 1;

    const target = out[parsed.action];
    if (parsed.domain) {
      const groupKey = JSON.stringify(parsed.condition);
      if (!target.groups.has(groupKey)) {
        target.groups.set(groupKey, { condition: parsed.condition, domains: [] });
      }
      target.groups.get(groupKey).domains.push(parsed.domain);
      report.groupedDomains += 1;
    } else {
      target.others.push(parsed.condition);
    }
  }

  const conditions = ({ groups, others }) => [
    ...[...groups.values()].map(({ condition, domains }) => ({ requestDomains: domains, ...condition })),
    ...others
  ];
  const block = conditions(out.block);
  const allow = conditions(out.allow);

  report.blockConditions = block.length;
  report.allowConditions = allow.length;
  report.skipped = Object.fromEntries(Object.entries(report.skipped).sort(([a], [b]) => a.localeCompare(b)));

  return { block, allow, report };
}

// --- Element hiding (decision 0006) ---------------------------------------
//
// Only "##" (hide) and "#@#" (exception) rules with plain CSS selectors are
// used. Extended syntax (#?#, #$#, #%# and the rest) and procedural
// pseudo-classes need code in the page, which decision 0006 §9 leaves out,
// so they're skipped and counted. A selector that could break out of its
// CSS rule ("{", "}", a comment) is skipped too: every selector becomes
// its own rule, so an invalid one costs only itself, but these would cost
// the rules after them.

const HIDING_LINE = /^([^#]*)(##|#@#|#\?#|#@\?#|#\$#|#@\$#|#%#|#@%#|#\$\?#|#@\$\?#)(.+)$/;
const PROCEDURAL = /:-abp-|:has-text\(|:upward\(|:xpath\(|:matches-css|:min-text-length\(|:remove\(|:style\(|:watch-attr\(|:others\(|:matches-path\(|:matches-attr\(|:matches-prop\(|:contains\(/;

// Splits a selector list at its top-level commas, so each selector stands
// alone and an invalid one can't take the others with it.
export function splitSelectorList(selectorList) {
  const selectors = [];
  let depth = 0;
  let quote = null;
  let start = 0;

  for (let i = 0; i < selectorList.length; i += 1) {
    const char = selectorList[i];
    if (char === "\\") {
      i += 1;
    } else if (quote) {
      if (char === quote) quote = null;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === "[" || char === "(") {
      depth += 1;
    } else if ((char === "]" || char === ")") && depth > 0) {
      depth -= 1;
    } else if (char === "," && depth === 0) {
      selectors.push(selectorList.slice(start, i).trim());
      start = i + 1;
    }
  }
  selectors.push(selectorList.slice(start).trim());
  return selectors.filter((selector) => selector !== "");
}

// Whether a selector's last compound part names a class or an id, which is
// how a style engine can index it (decision 0006 §1). Approximate: it only
// decides which of the two generic files a selector goes in.
export function isIndexedSelector(selector) {
  const walk = (text, onTopLevelChar) => {
    let depth = 0;
    let quote = null;
    for (let i = 0; i < text.length; i += 1) {
      const char = text[i];
      if (char === "\\") {
        i += 1;
      } else if (quote) {
        if (char === quote) quote = null;
      } else if (char === '"' || char === "'") {
        quote = char;
      } else if (char === "[" || char === "(") {
        depth += 1;
      } else if ((char === "]" || char === ")") && depth > 0) {
        depth -= 1;
      } else if (depth === 0 && onTopLevelChar(char, i) === true) {
        return true;
      }
    }
    return false;
  };

  let lastStart = 0;
  walk(selector, (char, i) => {
    if (/[\s>+~]/.test(char)) lastStart = i + 1;
  });
  const last = selector.slice(lastStart);
  return walk(last, (char, i) => (char === "." || char === "#") && i + 1 < last.length);
}

function isSafeSelector(selector) {
  return !/[{}]|\/\*|\*\/|[\x00-\x1f]/.test(selector) && !selector.startsWith("@") && !selector.endsWith("\\");
}

// "a.example,B.example,c.*" -> { sites: ["a.example", "b.example"],
// dropped: 1 }. An entry that isn't a plain hostname, such as the wildcard
// "tripadvisor.*" (any top-level domain), is dropped on its own; the rule
// still applies to its other sites. A "~" exclusion can't be dropped
// without hiding where the list says not to, so it ends the rule.
function parseHidingSites(field) {
  const sites = [];
  let dropped = 0;
  for (const entry of field.split(",")) {
    if (entry.startsWith("~")) {
      return { reason: "site exclusion (~)" };
    }
    const ascii = domainToASCII(entry.toLowerCase());
    if (!ascii || !/^[a-z0-9.-]+$/.test(ascii) || ascii.split(".").some((label) => label === "")) {
      dropped += 1;
    } else {
      sites.push(ascii);
    }
  }
  return sites.length > 0 ? { sites: unique(sites), dropped } : { reason: "no plain-hostname site" };
}

// One line -> { kind: "none" } for anything that isn't a hiding rule, or
// { kind: "skipped", reason }, { kind: "generic", selectors },
// { kind: "specific", sites, selectors }, { kind: "exception", sites, selectors }.
export function parseHidingLine(rawLine) {
  const line = rawLine.trim();
  if (line === "" || line.startsWith("!") || line.startsWith("[")) {
    return { kind: "none" };
  }

  const match = HIDING_LINE.exec(line);
  if (!match) {
    return { kind: "none" };
  }

  const [, siteField, separator, selectorList] = match;
  if (separator !== "##" && separator !== "#@#") {
    return { kind: "skipped", reason: "extended syntax" };
  }
  if (PROCEDURAL.test(selectorList)) {
    return { kind: "skipped", reason: "procedural pseudo-class" };
  }

  if (/\{[^}]*\}\s*$/.test(selectorList)) {
    return { kind: "skipped", reason: "style rule ({…}), not hiding" };
  }

  const selectors = splitSelectorList(selectorList);
  if (selectors.length === 0 || !selectors.every(isSafeSelector)) {
    return { kind: "skipped", reason: "selector that could break the stylesheet" };
  }

  if (siteField === "") {
    return separator === "##" ? { kind: "generic", selectors } : { kind: "skipped", reason: "exception with no site" };
  }

  const parsed = parseHidingSites(siteField);
  if (parsed.reason) {
    return { kind: "skipped", reason: parsed.reason };
  }
  return {
    kind: separator === "##" ? "specific" : "exception",
    sites: parsed.sites,
    droppedSites: parsed.dropped,
    selectors
  };
}

// Every list's hiding rules -> the generic selectors (split by indexing),
// each site's selectors, and the exception sites, plus a report per list.
// Sorted, so the same input always gives the same output.
export function convertHiding(texts) {
  const generic = new Set();
  const sites = new Map();
  const exceptionSites = new Set();
  const reports = {};

  for (const [id, text] of Object.entries(texts)) {
    const report = { generic: 0, specific: 0, exceptions: 0, droppedSiteEntries: 0, skipped: {} };

    for (const line of text.split(/\r?\n/)) {
      const parsed = parseHidingLine(line);
      if (parsed.kind === "none") continue;

      if (parsed.kind === "skipped") {
        report.skipped[parsed.reason] = (report.skipped[parsed.reason] ?? 0) + 1;
      } else if (parsed.kind === "generic") {
        report.generic += 1;
        parsed.selectors.forEach((selector) => generic.add(selector));
      } else if (parsed.kind === "specific") {
        report.specific += 1;
        report.droppedSiteEntries += parsed.droppedSites;
        for (const site of parsed.sites) {
          if (!sites.has(site)) sites.set(site, new Set());
          parsed.selectors.forEach((selector) => sites.get(site).add(selector));
        }
      } else {
        report.exceptions += 1;
        report.droppedSiteEntries += parsed.droppedSites;
        parsed.sites.forEach((site) => exceptionSites.add(site));
      }
    }

    report.skipped = Object.fromEntries(Object.entries(report.skipped).sort(([a], [b]) => a.localeCompare(b)));
    reports[id] = report;
  }

  const sortedGeneric = [...generic].sort();
  return {
    indexed: sortedGeneric.filter(isIndexedSelector),
    unindexed: sortedGeneric.filter((selector) => !isIndexedSelector(selector)),
    sites: Object.fromEntries([...sites.keys()].sort().map((site) => [site, [...sites.get(site)].sort()])),
    exceptionSites: [...exceptionSites].sort(),
    reports
  };
}

const CSS_HEADER =
  "/* Converted from the EasyList and EasyPrivacy element-hiding rules by\n" +
  "   tools/filter-lists/convert.js. CC BY-SA 3.0; see ../LICENSE-filter-lists.md. */\n";

export function hidingStylesheet(selectors) {
  return CSS_HEADER + selectors.map((selector) => `${selector} { display: none !important; }\n`).join("");
}

// The ids of a ruleset's allow rules, ascending. The popup's summary
// (Phase 12) counts a match only if its rule blocked something, and
// Chrome's reference doesn't say whether getMatchedRules() returns allow
// rules too.
export function allowRuleIds(rules) {
  return rules.filter((rule) => rule.action.type === "allow").map((rule) => rule.id);
}

// Converts every list and writes the rulesets and the report.
export function convertAll({ toolsDir, extensionDir }) {
  const report = { lists: {}, totalRules: 0, budget: STATIC_RULE_BUDGET, domainsPerRule: DOMAINS_PER_RULE };
  const rulesDir = path.join(extensionDir, "blocking", "rules");
  mkdirSync(rulesDir, { recursive: true });
  const allowRules = {};

  for (const list of LISTS) {
    const text = readFileSync(path.join(toolsDir, "sources", list.source), "utf8");
    const { rules, report: listReport } = convertList(text);

    writeFileSync(path.join(rulesDir, `${list.id}.json`), `${JSON.stringify(rules)}\n`);
    allowRules[list.id] = allowRuleIds(rules);
    report.lists[list.id] = { title: list.title, covers: list.covers, source: list.source, ...listReport };
    report.totalRules += rules.length;
  }

  if (report.totalRules > STATIC_RULE_BUDGET) {
    throw new Error(`${report.totalRules} rules is over Chrome's guaranteed ${STATIC_RULE_BUDGET}`);
  }

  writeFileSync(path.join(extensionDir, "blocking", "allow-rules.json"), `${JSON.stringify(allowRules)}\n`);

  const popupRules = {};
  report.popup = {};
  for (const list of LISTS) {
    const { block, allow, report: popupReport } = convertPopupList(
      readFileSync(path.join(toolsDir, "sources", list.source), "utf8")
    );
    popupRules[list.id] = { block, allow };
    report.popup[list.id] = popupReport;
  }
  writeFileSync(path.join(extensionDir, "blocking", "popup-rules.json"), `${JSON.stringify(popupRules)}\n`);

  const hiding = convertHiding(
    Object.fromEntries(LISTS.map((list) => [list.id, readFileSync(path.join(toolsDir, "sources", list.source), "utf8")]))
  );
  const hidingDir = path.join(extensionDir, "blocking", "hiding");
  mkdirSync(hidingDir, { recursive: true });
  writeFileSync(path.join(hidingDir, "generic-indexed.css"), hidingStylesheet(hiding.indexed));
  writeFileSync(path.join(hidingDir, "generic-unindexed.css"), hidingStylesheet(hiding.unindexed));
  writeFileSync(path.join(hidingDir, "sites.json"), `${JSON.stringify(hiding.sites)}\n`);
  writeFileSync(path.join(hidingDir, "exception-sites.json"), `${JSON.stringify(hiding.exceptionSites)}\n`);
  report.hiding = {
    lists: hiding.reports,
    genericIndexed: hiding.indexed.length,
    genericUnindexed: hiding.unindexed.length,
    sites: Object.keys(hiding.sites).length,
    siteSelectors: Object.values(hiding.sites).reduce((sum, selectors) => sum + selectors.length, 0),
    exceptionSites: hiding.exceptionSites.length
  };

  writeFileSync(
    path.join(extensionDir, "blocking", "conversion-report.json"),
    `${JSON.stringify(report, null, 2)}\n`
  );

  return report;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const toolsDir = path.dirname(fileURLToPath(import.meta.url));
  const report = convertAll({ toolsDir, extensionDir: path.resolve(toolsDir, "../../extension") });
  console.log(JSON.stringify(report, null, 2));
}
