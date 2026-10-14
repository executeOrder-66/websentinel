// Converts the pinned filter lists in sources/ into the static
// declarativeNetRequest rulesets the extension ships (decision 0005).
//
//   node tools/filter-lists/convert.js
//
// Writes extension/blocking/rules/<id>.json for each list and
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

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { domainToASCII } from "node:url";
import { fileURLToPath } from "node:url";

export const LISTS = [
  { id: "easylist", source: "easylist.txt", title: "EasyList", covers: "ads" },
  { id: "easyprivacy", source: "easyprivacy.txt", title: "EasyPrivacy", covers: "trackers" }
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

  const isException = line.startsWith("@@");
  const body = isException ? line.slice(2) : line;

  if (body.startsWith("/") && /\/(\$[^/]*)?$/.test(body) && body.length > 1) {
    return { kind: "skipped", reason: "regular expression" };
  }

  const separator = body.lastIndexOf(OPTION_SEPARATOR);
  const pattern = separator === -1 ? body : body.slice(0, separator);
  const options = separator === -1 ? [] : body.slice(separator + 1).split(",");

  if (options.some((option) => option.trim() === "badfilter")) {
    throw new Error(`$badfilter is not supported: ${line}`);
  }

  const condition = {};
  const positiveTypes = [];
  const negativeTypes = [];

  for (const rawOption of options) {
    const option = rawOption.trim();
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
        return { kind: "skipped", reason: "$domain= entry that isn't a plain domain" };
      }
      if (domains.include.length > 0) condition.initiatorDomains = domains.include;
      if (domains.exclude.length > 0) condition.excludedInitiatorDomains = domains.exclude;
    } else {
      return { kind: "skipped", reason: `option $${name || "(empty)"}` };
    }
  }

  if (positiveTypes.length > 0) {
    const types = unique(positiveTypes.filter((type) => !negativeTypes.includes(type)));
    if (types.length === 0) {
      return { kind: "skipped", reason: "resource types cancel out" };
    }
    condition.resourceTypes = types;
  } else if (negativeTypes.length > 0) {
    condition.excludedResourceTypes = unique(negativeTypes);
  }

  const action = isException ? "allow" : "block";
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

// Converts every list and writes the rulesets and the report.
export function convertAll({ toolsDir, extensionDir }) {
  const report = { lists: {}, totalRules: 0, budget: STATIC_RULE_BUDGET, domainsPerRule: DOMAINS_PER_RULE };
  const rulesDir = path.join(extensionDir, "blocking", "rules");
  mkdirSync(rulesDir, { recursive: true });

  for (const list of LISTS) {
    const text = readFileSync(path.join(toolsDir, "sources", list.source), "utf8");
    const { rules, report: listReport } = convertList(text);

    writeFileSync(path.join(rulesDir, `${list.id}.json`), `${JSON.stringify(rules)}\n`);
    report.lists[list.id] = { title: list.title, covers: list.covers, source: list.source, ...listReport };
    report.totalRules += rules.length;
  }

  if (report.totalRules > STATIC_RULE_BUDGET) {
    throw new Error(`${report.totalRules} rules is over Chrome's guaranteed ${STATIC_RULE_BUDGET}`);
  }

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
