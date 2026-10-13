# Filter-list rules: sources and licence

The rulesets in `rules/` are converted from two filter lists, by
`tools/filter-lists/convert.js` (decision 0005):

| Ruleset | Converted from | Version |
| --- | --- | --- |
| `rules/easylist.json` | EasyList, https://easylist.to/easylist/easylist.txt | 202610131011 |
| `rules/easyprivacy.json` | EasyPrivacy, https://easylist.to/easylist/easyprivacy.txt | 202610131011 |

**Source:** The EasyList authors, https://easylist.to/

**Licence.** The EasyList lists are dual-licensed under the GNU General
Public License version 3 or any later version, and Creative Commons
Attribution-ShareAlike 3.0 Unported or any later version
(https://easylist.to/pages/licence.html). These converted rulesets are
distributed under **Creative Commons Attribution-ShareAlike 3.0 Unported**,
https://creativecommons.org/licenses/by-sa/3.0/.

**Changes made.** The lists were converted from filter-list syntax to
Chrome's `declarativeNetRequest` rule format. Element-hiding rules, regular
expressions, and rules with options the format can't express were left
out; `conversion-report.json` counts each by reason. Domain-only rules were
grouped, many to a rule.

This notice covers only the files in `rules/` and the report. It doesn't
license the rest of WebSentinel.
