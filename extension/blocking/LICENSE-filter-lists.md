# Filter-list rules: sources and licence

The rulesets in `rules/`, the element-hiding files in `hiding/` and the
pop-up rules in `popup-rules.json` are converted from two filter lists, by
`tools/filter-lists/convert.js` (decisions 0005, 0006 and 0009), from the
versions below. `tools/filter-lists/refresh.js` downloads newer versions
and updates this table.

| Ruleset | Converted from | Version |
| --- | --- | --- |
| `rules/easylist.json` | EasyList, https://easylist.to/easylist/easylist.txt | 202610201417 |
| `rules/easyprivacy.json` | EasyPrivacy, https://easylist.to/easylist/easyprivacy.txt | 202610201409 |

**Source:** The EasyList authors, https://easylist.to/

**Licence.** The EasyList lists are dual-licensed under the GNU General
Public License version 3 or any later version, and Creative Commons
Attribution-ShareAlike 3.0 Unported or any later version
(https://easylist.to/pages/licence.html). These converted rulesets are
distributed under **Creative Commons Attribution-ShareAlike 3.0 Unported**,
https://creativecommons.org/licenses/by-sa/3.0/.

**Changes made.** The network rules were converted from filter-list syntax
to Chrome's `declarativeNetRequest` rule format. Regular expressions and
rules with options the format can't express were left out, and domain-only
rules were grouped, many to a rule. The element-hiding rules with plain CSS
selectors were written as stylesheets (`hiding/generic-indexed.css`,
`hiding/generic-unindexed.css`) and per-site lists (`hiding/sites.json`,
`hiding/exception-sites.json`). Extended, procedural and style rules were
left out. The `$popup` rules were written in the same rule-condition
format to `popup-rules.json`, keeping only their pop-up part, with
domain-only rules grouped. `conversion-report.json` counts each by reason.

This notice covers only the files in `rules/` and `hiding/`,
`popup-rules.json` and the report.
It doesn't license the rest of WebSentinel.
