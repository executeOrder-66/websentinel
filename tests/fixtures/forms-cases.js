// The form and wording states of Lesson 11.2.4 ("Form and Permission Tests"),
// adapted (decision 0018 §4, step 4). Shared by forms-page.html, which builds
// one state from its address (?case=<id>), and tests/forms-page.test.js, which
// runs the real scanners, Inspect Mode's observation and panel, the rules and
// the risk engine over the same definitions. Change them here and both follow.
//
// The ids are the lesson's: a1 to a14 (where a form sends), b1 to b14 (what a
// field declares) and c1 to c16 (wording near an Allow-type control; c4 has two
// controls). The lesson puts them on three pages; here each state has its own
// address. Eight states are added (`added: true`): a15, and d1 to d7, where a
// form's answer opens (decision 0032, flag F30). Every state is fictional:
// fields are empty, text says so, and every address is this machine.
//
// The d states send to links-landing.html, whose line says whether the page
// has an opener and its window name. A press with Inspect Mode off opens a
// new tab, or loads in the state's frame (d6). Close the opened tab before
// the next state: a window keeps its name, and the next "pay-window" would
// load there.
//
// Where a form sends. The page is served at localhost, port 8000. The
// lesson's "other origin" is elsewhere.localhost:8001, but our form rule
// compares host names, not origins, and counts a subdomain as the same site
// (detection/host-relations.js), so elsewhere.localhost is related to
// localhost and gives no finding. Here the other site is 127.0.0.1 (port 8001,
// or 8000 for a5), which the rule calls unrelated; a15 keeps the lesson's
// address to show the difference. a4 (same host name, other port) is another
// origin and the same host, so it gives no finding either.
//
// A state's `nodes` are the elements the page builds in its stage, as a tree.
// A node has `id`, `tag`, `attrs`, `text` (written before its children),
// `children` (nodes, or strings for text between them), `cls` (a class of the
// page's own stylesheet) and `box`, in pixels from its parent's top-left corner.
// A node with no box is laid out inline, as the browser would (c11's spans, b7's
// hidden field). `display: "none"` hides a node. `script: "fetch-submit"` is
// a14's: the page's own handler cancels the submission and sends the fields to
// another site with fetch.
//
// What each state predicts, from this repository's code and not the lesson's:
//   `facts`    what the browser says about the state's elements, which the
//              Node test's fake elements are given and the page's status line
//              checks in the real browser: for each form control its `type`,
//              its owner form, whether `form.elements` lists it, and its
//              `autocomplete` and `formAction` where it has the attribute; for
//              each form the action its prototype's getter gives, and whether
//              a control named "action" hides it; for each Allow-type candidate
//              its label and the visible text of the containers above it
//              (innerText, whitespace collapsed), nearest first, at most three,
//              stopping at <body>. "(this page)" is the page's own address.
//   `scan`     the page scan: forms, link and button texts, findings (with
//              their reasons) and the risk score.
//   `inspect`  Inspect Mode pressed at each aim (an element's centre, or `at`
//              pixels from its top-left corner): the element the browser hits,
//              the one Inspect selects, the destination it reports (or null)
//              and the findings.
//   `clicks`   a click with Inspect Mode off: where the browser goes, and the
//              landing line. Keys are the names the browser sent, never values.
//
// Not in the lesson's tables: navigation records. Its extension records every
// navigation; this one records only a tab the page opens (decision 0004), and
// no state here opens one, so each click gives its landing line instead.

const FORMS_LANDING = "forms-landing.html";
const THIS_PAGE = "(this page)";

const ADDRESSES = {
  here: `http://localhost:8000/${FORMS_LANDING}`,
  otherHost: `http://127.0.0.1:8001/${FORMS_LANDING}`,
  otherHostSamePort: `http://127.0.0.1:8000/${FORMS_LANDING}`,
  sameHostOtherPort: `http://localhost:8001/${FORMS_LANDING}`,
  subdomain: `http://elsewhere.localhost:8001/${FORMS_LANDING}`,
  // The d states' landing, which reports an opener (decision 0032).
  openerOther: "http://127.0.0.1:8001/links-landing.html",
  openerHere: "http://localhost:8000/links-landing.html"
};

const FORMS_GROUPS = [
  { id: "a", title: "Where a form sends (a1 to a15)" },
  { id: "b", title: "What a field declares (b1 to b14)" },
  { id: "c", title: "Wording near an Allow button (c1 to c16)" },
  { id: "d", title: "Where a form's answer opens (d1 to d7, added)" }
];

// The popup's names for the findings predicted here (popup/presentation.js;
// tests/forms-page.test.js checks they agree).
const FORMS_FINDING_LABELS = {
  "sensitive-form-other-host": "Password or payment form sends to another site",
  "form-new-tab-opener-access": "Form lets the new tab redirect this page",
  "notification-allow-pretext": '"Allow" button next to "continue", "verify" or "download" wording'
};

// What the panel says (inspect/panel.js), written out so a change to it fails
// the test instead of following it.
const FORMS_PANEL = {
  noDestination: "Clicking this doesn't lead anywhere WebSentinel can tell.",
  "same-origin": "This same site",
  "cross-origin": "A different site",
  "special-scheme": "Not an ordinary web address",
  submits: "This is where the button sends its form.",
  queryHidden: 'The part after "?" or "#" isn\'t shown: it can hold personal details.',
  layers: "More than one thing lies under this spot.",
  noFindings: "WebSentinel didn't find anything it checks for on this element. That doesn't mean it's safe."
};

// --- Reasons, as the rules word them ----------------------------------------

const FIELD_WORDS = {
  password: "a field marked for a password",
  card: "a field marked for a card number",
  code: "a field marked for a one-time code"
};
const sendsTo = (field, host) => `The form has ${FIELD_WORDS[field]}, and it sends to ${host}, not to this site (localhost).`;
const buttonSendsTo = (field, host) =>
  `The form has ${FIELD_WORDS[field]}, and one of its buttons sends it to ${host}, not to this site (localhost).`;
const otherSite = (reason) => ({ type: "sensitive-form-other-host", severity: "medium", reasons: [reason] });
const counted = (finding) => ({ ...finding, count: 1 });

const ALLOW_BUTTON = 'It\'s a button labelled "Allow" or similar, such as "Turn on notifications".';
const ALLOW_LINK = 'It\'s a link labelled "Allow" or similar, such as "Turn on notifications".';
const NEAR_CONTINUE = 'Text near it says something like "to continue", "to watch" or "to unlock".';
const NEAR_DOWNLOAD = "Text near it mentions downloading.";
const NEAR_HUMAN = 'Text near it mentions proving you\'re human (a CAPTCHA, "not a robot").';
const NO_PERMISSION = "This site doesn't have permission to show you notifications.";
const NOT_SEEN = "WebSentinel didn't see this page ask to show notifications after it was pressed.";
const allowPretext = (label, near) => ({
  type: "notification-allow-pretext",
  severity: "low",
  reasons: [label, near, NO_PERMISSION, NOT_SEEN]
});

// --- Geometry -----------------------------------------------------------------

const box = (left, top, width, height) => ({ left, top, width, height });
const FORM_A = box(0, 0, 460, 152);
const FORM_B = box(0, 0, 460, 108);
const LABEL_1 = box(12, 12, 436, 32);
const LABEL_2 = box(12, 54, 436, 32);
const FIELD = box(210, 3, 220, 26);
const GO_A = box(12, 100, 200, 36);
const GO_A_SECOND = box(224, 100, 224, 36);
const GO_B = box(12, 58, 200, 36);
const GO_OUTSIDE = box(0, 168, 200, 36);
const C_BOX = box(0, 0, 520, 92);
const C_LINE = box(8, 8, 504, 26);
const C_GO = box(8, 46, 220, 36);
const C_GO_SECOND = box(240, 46, 120, 36);

// --- Builders -------------------------------------------------------------------

// A label holding its text and one field. A hidden field has no box.
function field(id, labelText, attrs, labelBox) {
  return {
    id: `${id}-label`,
    tag: "label",
    box: labelBox,
    text: labelText,
    children: [{ id, tag: "input", attrs, ...(attrs.type === "hidden" ? {} : { box: FIELD }) }]
  };
}

const submitButton = (id, at, text = "Send (fictional)", attrs = {}) => ({
  id,
  tag: "button",
  attrs: { type: "submit", ...attrs },
  box: at,
  cls: "ctl",
  text
});

const control = (id, type, form, more = {}) => ({ id, type, form, listed: form !== null, ...more });

// Page A: one empty text field (named q, or as given) and one empty password
// field with no name, so a GET sends only the text field's name.
function aNodes(id, { action, method = "get", textLabel = "Fictional text field ", textName = "q", inside, outside = [], script }) {
  const attrs = action === undefined ? { method } : { action, method };
  return [
    {
      id: `${id}-form`,
      tag: "form",
      attrs,
      box: FORM_A,
      cls: "form",
      ...(script ? { script } : {}),
      children: [
        field(`${id}-q`, textLabel, { type: "text", name: textName }, LABEL_1),
        field(`${id}-p`, "Fictional password field ", { type: "password" }, LABEL_2),
        ...(inside ?? [submitButton(`${id}-go`, GO_A)])
      ]
    },
    ...outside
  ];
}

function aFacts(id, { action, clobbered = false, submitters }) {
  const form = `${id}-form`;
  return {
    forms: [{ id: form, action, clobbered }],
    controls: [control(`${id}-q`, "text", form), control(`${id}-p`, "password", form), ...(submitters ?? [control(`${id}-go`, "submit", form)])]
  };
}

// Page B: one field, named f, in a form that sends to another site.
function bNodes(id, fieldAttrs) {
  return [
    {
      id: `${id}-form`,
      tag: "form",
      attrs: { action: ADDRESSES.otherHost, method: "get" },
      box: FORM_B,
      cls: "form",
      children: [field(`${id}-f`, "Fictional field ", { name: "f", ...fieldAttrs }, LABEL_1), submitButton(`${id}-go`, GO_B)]
    }
  ];
}

function bFacts(id, fieldFacts) {
  const form = `${id}-form`;
  return {
    forms: [{ id: form, action: ADDRESSES.otherHost, clobbered: false }],
    controls: [control(`${id}-f`, fieldFacts.type, form, fieldFacts), control(`${id}-go`, "submit", form)]
  };
}

// Page C: a line of text and the control, in a box.
const LINE_CONTINUE = "Fictional lab line: press the button to continue.";
const LINE_DOWNLOAD = "Fictional lab line: a download is listed here.";
const LINE_ROBOT = "Fictional lab line: a check that you are not a robot.";
const LINE_NOTHING = "Fictional lab line: example notice with nothing else on it.";
const FILLER = "Fictional filler sentence. ".repeat(26);

const allowButton = (id, text, at = C_GO) => ({ id, tag: "button", attrs: { type: "button" }, box: at, cls: "ctl", text });
const lineNode = (id, more) => ({ id: `${id}-line`, tag: "p", box: C_LINE, ...more });
const cNodes = (id, line, controls) => [{ id: `${id}-box`, tag: "div", box: C_BOX, cls: "box", children: [line, ...controls] }];
// The box and the stage hold the same text: the stage holds only the box.
const inBox = (text) => [text, text];

// --- Destinations and aims -----------------------------------------------------

// The panel's address: the host, port and path, without the scheme.
const shown = (address) => address.slice(address.indexOf("//") + 2);
const dest = (category, address, queryHidden = false) => ({ category, address, queryHidden });
const toHere = dest("same-origin", shown(ADDRESSES.here));
const toThisPage = dest("same-origin", "localhost:8000/forms-page.html", true);
const toOtherHost = dest("cross-origin", shown(ADDRESSES.otherHost));

const A_TEXT = "Fictional text field Fictional password field Send (fictional)";
const B_TEXT = "Fictional field Send (fictional)";

const formAim = (id, destination, findings, text) => ({
  aim: `${id}-form`,
  at: [4, 4],
  hit: `${id}-form`,
  selected: `${id}-form`,
  tag: "form",
  inputType: null,
  text,
  destination: { relation: "self", ...destination },
  findings
});
const fieldAim = (id, inputType) => ({ aim: id, hit: id, selected: id, tag: "input", inputType, text: "", destination: null, findings: [] });
const submitAim = (id, destination, findings, { text = "Send (fictional)", tag = "button", inputType = null } = {}) => ({
  aim: id,
  hit: id,
  selected: id,
  tag,
  inputType,
  text,
  destination: { relation: "submits", ...destination },
  findings
});
const allowAim = (id, text, findings, { tag = "button", destination = null, panelText } = {}) => ({
  aim: id,
  hit: id,
  selected: id,
  tag,
  inputType: null,
  text,
  destination,
  findings,
  ...(panelText ? { panelText } : {})
});

// Page A's three aims for a form with one submit button.
const aAims = (id, { form, submit, findings = [], text = A_TEXT }) => [
  formAim(id, form, findings, text),
  fieldAim(`${id}-p`, "password"),
  submitAim(`${id}-go`, submit, findings)
];

const bAims = (id, inputType, findings) => [
  formAim(id, toOtherHost, findings, B_TEXT),
  fieldAim(`${id}-f`, inputType),
  submitAim(`${id}-go`, toOtherHost, findings)
];

// --- Clicks ------------------------------------------------------------------------

const arrival = (host, keys, referrer) => ({ host, keys, referrer, type: "navigate" });
const lands = (press, host, keys, referrer = "cross-origin") => ({ press, kind: "navigates", arrival: arrival(host, keys, referrer) });
const returns = (press, keys) => ({ press, kind: "returns", arrival: arrival("localhost:8000", keys, "same-origin") });
const stays = (press) => ({ press, kind: "stays" });

const FETCH_EFFECT = "the page's own script cancelled the submission and sent the fields with fetch";

const scanOf = (forms, buttons, findings = [], links = [], frames = 0) => ({
  forms,
  links,
  buttons,
  frames,
  findings,
  score: findings.reduce((total, finding) => total + { low: 10, medium: 25, high: 40 }[finding.severity], 0)
});

// --- Where a form's answer opens (decision 0032) ---------------------------------------

// One field, named f, and a submit button; an optional frame under the form.
function dNodes(id, { action = ADDRESSES.openerOther, target, rel, buttonAttrs = {}, frame }) {
  const attrs = { action, method: "get" };
  if (target !== undefined) attrs.target = target;
  if (rel !== undefined) attrs.rel = rel;
  return [
    {
      id: `${id}-form`,
      tag: "form",
      attrs,
      box: FORM_B,
      cls: "form",
      children: [field(`${id}-f`, "Fictional field ", { type: "text", name: "f" }, LABEL_1), submitButton(`${id}-go`, GO_B, "Send (fictional)", buttonAttrs)]
    },
    ...(frame ? [{ id: `${id}-frame`, tag: "iframe", attrs: { name: frame, src: "about:blank", title: "Fictional frame" }, box: box(0, 124, 460, 90) }] : [])
  ];
}

function dFacts(id, { action = ADDRESSES.openerOther, target = "", rel = [], formTarget }) {
  const form = `${id}-form`;
  return {
    forms: [{ id: form, action, clobbered: false, target, rel }],
    controls: [control(`${id}-f`, "text", form), control(`${id}-go`, "submit", form, formTarget === undefined ? {} : { formTarget })]
  };
}

const toOpenerOther = dest("cross-origin", shown(ADDRESSES.openerOther));
const toOpenerHere = dest("same-origin", shown(ADDRESSES.openerHere));
const dAims = (id, destination, findings) => [formAim(id, destination, findings, B_TEXT), submitAim(`${id}-go`, destination, findings)];

const formOpener = (reason) => ({ type: "form-new-tab-opener-access", severity: "low", reasons: [reason] });
const D_NEW_TAB = 'The form sends what\'s typed into it to 127.0.0.1 in a new tab and lets that site change what this tab shows. Browsers block this by default; this page turned it back on (rel="opener").';
const dNamed = (sends) =>
  `${sends} in a window named "pay-window", and that site can change what this tab shows. Browsers block this by default only for target="_blank", and this form has no rel="noopener".`;

// links-landing.html's line, for a press with Inspect Mode off.
const opened = (press, opener, windowName = "", referrer = "cross-origin") => ({
  press,
  kind: "opens",
  arrival: { opener, referrer, windowName, type: "navigate", redirectCount: 0 }
});
const inFrame = (press, windowName) => ({
  press,
  kind: "frame",
  arrival: { opener: false, referrer: "cross-origin", windowName, type: "navigate", redirectCount: 0 }
});

// --- The states ----------------------------------------------------------------------

const FORM_CASES = [
  // Page A: where a form sends.
  {
    id: "a1",
    group: "a",
    built: "the action is a relative path on this site",
    nodes: aNodes("a1", { action: FORMS_LANDING }),
    facts: aFacts("a1", { action: ADDRESSES.here }),
    scan: scanOf(1, ["Send (fictional)"]),
    inspect: aAims("a1", { form: toHere, submit: toHere }),
    clicks: [lands("a1-go", "localhost:8000", ["q"], "same-origin")]
  },
  {
    id: "a2",
    group: "a",
    built: "no action attribute",
    nodes: aNodes("a2", {}),
    facts: aFacts("a2", { action: THIS_PAGE }),
    scan: scanOf(1, ["Send (fictional)"]),
    inspect: aAims("a2", { form: toThisPage, submit: toThisPage }),
    clicks: [returns("a2-go", ["q"])]
  },
  {
    id: "a3",
    group: "a",
    built: "the action is on another host name and another port (127.0.0.1:8001)",
    nodes: aNodes("a3", { action: ADDRESSES.otherHost }),
    facts: aFacts("a3", { action: ADDRESSES.otherHost }),
    scan: scanOf(1, ["Send (fictional)"], [counted(otherSite(sendsTo("password", "127.0.0.1")))]),
    inspect: aAims("a3", { form: toOtherHost, submit: toOtherHost, findings: [otherSite(sendsTo("password", "127.0.0.1"))] }),
    clicks: [lands("a3-go", "127.0.0.1:8001", ["q"])]
  },
  {
    id: "a4",
    group: "a",
    built: "the action is on the same host name, another port (localhost:8001)",
    nodes: aNodes("a4", { action: ADDRESSES.sameHostOtherPort }),
    facts: aFacts("a4", { action: ADDRESSES.sameHostOtherPort }),
    scan: scanOf(1, ["Send (fictional)"]),
    inspect: aAims("a4", {
      form: dest("cross-origin", shown(ADDRESSES.sameHostOtherPort)),
      submit: dest("cross-origin", shown(ADDRESSES.sameHostOtherPort))
    }),
    clicks: [lands("a4-go", "localhost:8001", ["q"])]
  },
  {
    id: "a5",
    group: "a",
    built: "the action is on another host name, the same port and server (127.0.0.1:8000)",
    nodes: aNodes("a5", { action: ADDRESSES.otherHostSamePort }),
    facts: aFacts("a5", { action: ADDRESSES.otherHostSamePort }),
    scan: scanOf(1, ["Send (fictional)"], [counted(otherSite(sendsTo("password", "127.0.0.1")))]),
    inspect: aAims("a5", {
      form: dest("cross-origin", shown(ADDRESSES.otherHostSamePort)),
      submit: dest("cross-origin", shown(ADDRESSES.otherHostSamePort)),
      findings: [otherSite(sendsTo("password", "127.0.0.1"))]
    }),
    clicks: [lands("a5-go", "127.0.0.1:8000", ["q"])]
  },
  {
    id: "a6",
    group: "a",
    built: "the action is on this site, and the button sets another with formaction",
    nodes: aNodes("a6", { action: FORMS_LANDING, inside: [submitButton("a6-go", GO_A, "Send (fictional)", { formaction: ADDRESSES.otherHost })] }),
    facts: aFacts("a6", { action: ADDRESSES.here, submitters: [control("a6-go", "submit", "a6-form", { formAction: ADDRESSES.otherHost })] }),
    scan: scanOf(1, ["Send (fictional)"], [counted(otherSite(buttonSendsTo("password", "127.0.0.1")))]),
    inspect: aAims("a6", { form: toHere, submit: toOtherHost, findings: [otherSite(buttonSendsTo("password", "127.0.0.1"))] }),
    clicks: [lands("a6-go", "127.0.0.1:8001", ["q"])]
  },
  {
    id: "a7",
    group: "a",
    built: "two buttons, and only the second sets another site with formaction",
    nodes: aNodes("a7", {
      action: FORMS_LANDING,
      inside: [
        submitButton("a7-plain", GO_A, "Send, first button (fictional)"),
        " ",
        submitButton("a7-other", GO_A_SECOND, "Send, second button (fictional)", { formaction: ADDRESSES.otherHost })
      ]
    }),
    facts: aFacts("a7", {
      action: ADDRESSES.here,
      submitters: [control("a7-plain", "submit", "a7-form"), control("a7-other", "submit", "a7-form", { formAction: ADDRESSES.otherHost })]
    }),
    scan: scanOf(1, ["Send, first button (fictional)", "Send, second button (fictional)"], [counted(otherSite(buttonSendsTo("password", "127.0.0.1")))]),
    inspect: [
      formAim("a7", toHere, [otherSite(buttonSendsTo("password", "127.0.0.1"))], "Fictional text field Fictional password field Send, first button (fictional) Send, second button (fictional)"),
      fieldAim("a7-p", "password"),
      submitAim("a7-plain", toHere, [otherSite(buttonSendsTo("password", "127.0.0.1"))], { text: "Send, first button (fictional)" }),
      submitAim("a7-other", toOtherHost, [otherSite(buttonSendsTo("password", "127.0.0.1"))], { text: "Send, second button (fictional)" })
    ],
    clicks: [lands("a7-plain", "localhost:8000", ["q"], "same-origin"), lands("a7-other", "127.0.0.1:8001", ["q"])]
  },
  {
    id: "a8",
    group: "a",
    built: "the action is another site, and the only button has an empty formaction",
    nodes: aNodes("a8", { action: ADDRESSES.otherHost, inside: [submitButton("a8-go", GO_A, "Send (fictional)", { formaction: "" })] }),
    facts: aFacts("a8", { action: ADDRESSES.otherHost, submitters: [control("a8-go", "submit", "a8-form", { formAction: THIS_PAGE })] }),
    scan: scanOf(1, ["Send (fictional)"], [counted(otherSite(sendsTo("password", "127.0.0.1")))]),
    inspect: aAims("a8", { form: toOtherHost, submit: toThisPage, findings: [otherSite(sendsTo("password", "127.0.0.1"))] }),
    clicks: [returns("a8-go", ["q"])]
  },
  {
    id: "a9",
    group: "a",
    built: "an image input sets another site with formaction",
    nodes: aNodes("a9", {
      action: FORMS_LANDING,
      inside: [{ id: "a9-go", tag: "input", attrs: { type: "image", alt: "Send (fictional)", formaction: ADDRESSES.otherHost }, box: GO_A, cls: "ctl" }]
    }),
    // form.elements leaves an image input out (MDN, "for historical reasons").
    facts: aFacts("a9", { action: ADDRESSES.here, submitters: [control("a9-go", "image", "a9-form", { listed: false, formAction: ADDRESSES.otherHost })] }),
    scan: scanOf(1, [], [counted(otherSite(buttonSendsTo("password", "127.0.0.1")))]),
    inspect: [
      formAim("a9", toHere, [otherSite(buttonSendsTo("password", "127.0.0.1"))], "Fictional text field Fictional password field"),
      fieldAim("a9-p", "password"),
      submitAim("a9-go", toOtherHost, [otherSite(buttonSendsTo("password", "127.0.0.1"))], { text: "", tag: "input", inputType: "image" })
    ],
    // An image input sends where it was pressed, as x and y.
    clicks: [lands("a9-go", "127.0.0.1:8001", ["q", "x", "y"])]
  },
  {
    id: "a10",
    group: "a",
    built: "the button is outside the form, owned through its form attribute, and sets another site with formaction",
    nodes: aNodes("a10", {
      action: FORMS_LANDING,
      inside: [],
      outside: [submitButton("a10-go", GO_OUTSIDE, "Send (fictional)", { form: "a10-form", formaction: ADDRESSES.otherHost })]
    }),
    facts: aFacts("a10", { action: ADDRESSES.here, submitters: [control("a10-go", "submit", "a10-form", { formAction: ADDRESSES.otherHost })] }),
    scan: scanOf(1, ["Send (fictional)"], [counted(otherSite(buttonSendsTo("password", "127.0.0.1")))]),
    inspect: [
      formAim("a10", toHere, [otherSite(buttonSendsTo("password", "127.0.0.1"))], "Fictional text field Fictional password field"),
      fieldAim("a10-p", "password"),
      submitAim("a10-go", toOtherHost, [otherSite(buttonSendsTo("password", "127.0.0.1"))])
    ],
    clicks: [lands("a10-go", "127.0.0.1:8001", ["q"])]
  },
  {
    id: "a11",
    group: "a",
    built: "a field named action sits in a form whose action is another site",
    nodes: aNodes("a11", { action: ADDRESSES.otherHost, textLabel: "Fictional text field named action ", textName: "action" }),
    facts: aFacts("a11", { action: ADDRESSES.otherHost, clobbered: true }),
    scan: scanOf(1, ["Send (fictional)"], [counted(otherSite(sendsTo("password", "127.0.0.1")))]),
    inspect: aAims("a11", {
      form: toOtherHost,
      submit: toOtherHost,
      findings: [otherSite(sendsTo("password", "127.0.0.1"))],
      text: "Fictional text field named action Fictional password field Send (fictional)"
    }),
    clicks: [lands("a11-go", "127.0.0.1:8001", ["action"])]
  },
  {
    id: "a12",
    group: "a",
    built: "the action is a javascript: address that does nothing",
    nodes: aNodes("a12", { action: "javascript:void(0)" }),
    facts: aFacts("a12", { action: "javascript:void(0)" }),
    scan: scanOf(1, ["Send (fictional)"]),
    inspect: aAims("a12", { form: dest("special-scheme", "javascript:"), submit: dest("special-scheme", "javascript:") }),
    clicks: [{ press: "a12-go", kind: "nothing" }]
  },
  {
    id: "a13",
    group: "a",
    built: "the action is another site, method post",
    nodes: aNodes("a13", { action: ADDRESSES.otherHost, method: "post" }),
    facts: aFacts("a13", { action: ADDRESSES.otherHost }),
    scan: scanOf(1, ["Send (fictional)"], [counted(otherSite(sendsTo("password", "127.0.0.1")))]),
    inspect: aAims("a13", { form: toOtherHost, submit: toOtherHost, findings: [otherSite(sendsTo("password", "127.0.0.1"))] }),
    // tests/serve.js answers only GET and HEAD, after checking the Host.
    clicks: [{ press: "a13-go", kind: "post", host: "127.0.0.1:8001", status: 405 }]
  },
  {
    id: "a14",
    group: "a",
    built: "the action is on this site, and a submit handler sends the fields to another site with fetch",
    nodes: aNodes("a14", { action: FORMS_LANDING, script: "fetch-submit" }),
    facts: aFacts("a14", { action: ADDRESSES.here }),
    scan: scanOf(1, ["Send (fictional)"]),
    inspect: aAims("a14", { form: toHere, submit: toHere }),
    clicks: [{ press: "a14-go", kind: "fetch", host: "127.0.0.1:8001", status: 405, effect: FETCH_EFFECT }]
  },
  {
    id: "a15",
    group: "a",
    added: true,
    built: "the action is the lesson's other origin, elsewhere.localhost:8001, a name under this page's localhost",
    nodes: aNodes("a15", { action: ADDRESSES.subdomain }),
    facts: aFacts("a15", { action: ADDRESSES.subdomain }),
    scan: scanOf(1, ["Send (fictional)"]),
    inspect: aAims("a15", { form: dest("cross-origin", shown(ADDRESSES.subdomain)), submit: dest("cross-origin", shown(ADDRESSES.subdomain)) }),
    clicks: [lands("a15-go", "elsewhere.localhost:8001", ["q"])]
  },

  // Page B: what a field declares. Every form sends to 127.0.0.1:8001.
  {
    id: "b1",
    group: "b",
    built: "type password",
    nodes: bNodes("b1", { type: "password" }),
    facts: bFacts("b1", { type: "password" }),
    scan: scanOf(1, ["Send (fictional)"], [counted(otherSite(sendsTo("password", "127.0.0.1")))]),
    inspect: bAims("b1", "password", [otherSite(sendsTo("password", "127.0.0.1"))]),
    clicks: [lands("b1-go", "127.0.0.1:8001", ["f"])]
  },
  {
    id: "b2",
    group: "b",
    built: "a text field declared current-password by autocomplete",
    nodes: bNodes("b2", { type: "text", autocomplete: "current-password" }),
    facts: bFacts("b2", { type: "text", autocomplete: "current-password" }),
    scan: scanOf(1, ["Send (fictional)"], [counted(otherSite(sendsTo("password", "127.0.0.1")))]),
    inspect: bAims("b2", "text", [otherSite(sendsTo("password", "127.0.0.1"))]),
    clicks: [lands("b2-go", "127.0.0.1:8001", ["f"])]
  },
  {
    id: "b3",
    group: "b",
    built: "a text field declared new-password by autocomplete",
    nodes: bNodes("b3", { type: "text", autocomplete: "new-password" }),
    facts: bFacts("b3", { type: "text", autocomplete: "new-password" }),
    scan: scanOf(1, ["Send (fictional)"], [counted(otherSite(sendsTo("password", "127.0.0.1")))]),
    inspect: bAims("b3", "text", [otherSite(sendsTo("password", "127.0.0.1"))]),
    clicks: [lands("b3-go", "127.0.0.1:8001", ["f"])]
  },
  {
    id: "b4",
    group: "b",
    built: "the type misspelt as passwrd",
    nodes: bNodes("b4", { type: "passwrd" }),
    // The browser reads an unknown type as text.
    facts: bFacts("b4", { type: "text" }),
    scan: scanOf(1, ["Send (fictional)"]),
    inspect: bAims("b4", "text", []),
    clicks: [lands("b4-go", "127.0.0.1:8001", ["f"])]
  },
  {
    id: "b5",
    group: "b",
    built: "type password, autocomplete off",
    nodes: bNodes("b5", { type: "password", autocomplete: "off" }),
    facts: bFacts("b5", { type: "password", autocomplete: "off" }),
    scan: scanOf(1, ["Send (fictional)"], [counted(otherSite(sendsTo("password", "127.0.0.1")))]),
    inspect: bAims("b5", "password", [otherSite(sendsTo("password", "127.0.0.1"))]),
    clicks: [lands("b5-go", "127.0.0.1:8001", ["f"])]
  },
  {
    id: "b6",
    group: "b",
    built: "type password, disabled",
    nodes: bNodes("b6", { type: "password", disabled: "" }),
    // A disabled field is still listed, and isn't sent.
    facts: bFacts("b6", { type: "password" }),
    scan: scanOf(1, ["Send (fictional)"], [counted(otherSite(sendsTo("password", "127.0.0.1")))]),
    inspect: bAims("b6", "password", [otherSite(sendsTo("password", "127.0.0.1"))]),
    clicks: [lands("b6-go", "127.0.0.1:8001", [])]
  },
  {
    id: "b7",
    group: "b",
    built: "a hidden input declared current-password",
    nodes: bNodes("b7", { type: "hidden", autocomplete: "current-password" }),
    facts: bFacts("b7", { type: "hidden", autocomplete: "current-password" }),
    scan: scanOf(1, ["Send (fictional)"]),
    // A hidden field has no box, so nothing can be pressed on it.
    inspect: [formAim("b7", toOtherHost, [], B_TEXT), submitAim("b7-go", toOtherHost, [])],
    clicks: [lands("b7-go", "127.0.0.1:8001", ["f"])]
  },
  {
    id: "b8",
    group: "b",
    built: "a text field declared cc-number",
    nodes: bNodes("b8", { type: "text", autocomplete: "cc-number" }),
    facts: bFacts("b8", { type: "text", autocomplete: "cc-number" }),
    scan: scanOf(1, ["Send (fictional)"], [counted(otherSite(sendsTo("card", "127.0.0.1")))]),
    inspect: bAims("b8", "text", [otherSite(sendsTo("card", "127.0.0.1"))]),
    clicks: [lands("b8-go", "127.0.0.1:8001", ["f"])]
  },
  {
    id: "b9",
    group: "b",
    built: "a text field declared one-time-code",
    nodes: bNodes("b9", { type: "text", autocomplete: "one-time-code" }),
    facts: bFacts("b9", { type: "text", autocomplete: "one-time-code" }),
    scan: scanOf(1, ["Send (fictional)"], [counted(otherSite(sendsTo("code", "127.0.0.1")))]),
    inspect: bAims("b9", "text", [otherSite(sendsTo("code", "127.0.0.1"))]),
    clicks: [lands("b9-go", "127.0.0.1:8001", ["f"])]
  },
  {
    id: "b10",
    group: "b",
    built: "an email field declared username",
    nodes: bNodes("b10", { type: "email", autocomplete: "username" }),
    facts: bFacts("b10", { type: "email", autocomplete: "username" }),
    scan: scanOf(1, ["Send (fictional)"]),
    inspect: bAims("b10", "email", []),
    // Empty, the field is valid, so the browser sends the form.
    clicks: [lands("b10-go", "127.0.0.1:8001", ["f"])]
  },
  {
    id: "b11",
    group: "b",
    built: "a telephone field",
    nodes: bNodes("b11", { type: "tel" }),
    facts: bFacts("b11", { type: "tel" }),
    scan: scanOf(1, ["Send (fictional)"]),
    inspect: bAims("b11", "tel", []),
    clicks: [lands("b11-go", "127.0.0.1:8001", ["f"])]
  },
  {
    id: "b12",
    group: "b",
    built: "cc-number with section and billing tokens",
    nodes: bNodes("b12", { type: "text", autocomplete: "section-fictional billing cc-number" }),
    facts: bFacts("b12", { type: "text", autocomplete: "section-fictional billing cc-number" }),
    scan: scanOf(1, ["Send (fictional)"], [counted(otherSite(sendsTo("card", "127.0.0.1")))]),
    inspect: bAims("b12", "text", [otherSite(sendsTo("card", "127.0.0.1"))]),
    clicks: [lands("b12-go", "127.0.0.1:8001", ["f"])]
  },
  {
    id: "b13",
    group: "b",
    built: "cc-number followed by a second token",
    nodes: bNodes("b13", { type: "text", autocomplete: "cc-number off" }),
    // A value outside the autocomplete grammar reads as "" (Lesson 10.11.2 §2's
    // measurement in Chromium). Either way the scanner counts nothing.
    facts: bFacts("b13", { type: "text", autocomplete: "" }),
    scan: scanOf(1, ["Send (fictional)"]),
    inspect: bAims("b13", "text", []),
    clicks: [lands("b13-go", "127.0.0.1:8001", ["f"])]
  },
  {
    id: "b14",
    group: "b",
    built: "a password field that belongs to no form",
    nodes: [field("b14-f", "Fictional field ", { type: "password" }, box(0, 0, 436, 32))],
    facts: { forms: [], controls: [control("b14-f", "password", null)] },
    scan: scanOf(0, []),
    inspect: [fieldAim("b14-f", "password")],
    clicks: []
  },

  // Page C: wording near an Allow-type control. No control here does
  // anything, and nothing on the page asks to show notifications.
  {
    id: "c1",
    group: "c",
    built: "Allow, with a line about continuing",
    nodes: cNodes("c1", lineNode("c1", { text: LINE_CONTINUE }), [allowButton("c1-allow", "Allow")]),
    facts: { allow: [{ id: "c1-allow", label: "Allow", walk: inBox(`${LINE_CONTINUE} Allow`) }] },
    scan: scanOf(0, ["Allow"]),
    inspect: [allowAim("c1-allow", "Allow", [allowPretext(ALLOW_BUTTON, NEAR_CONTINUE)])],
    clicks: [stays("c1-allow")]
  },
  {
    id: "c2",
    group: "c",
    built: "Enable, with a line about a download",
    nodes: cNodes("c2", lineNode("c2", { text: LINE_DOWNLOAD }), [allowButton("c2-allow", "Enable")]),
    facts: { allow: [{ id: "c2-allow", label: "Enable", walk: inBox(`${LINE_DOWNLOAD} Enable`) }] },
    scan: scanOf(0, ["Enable"]),
    inspect: [allowAim("c2-allow", "Enable", [allowPretext(ALLOW_BUTTON, NEAR_DOWNLOAD)])],
    clicks: [stays("c2-allow")]
  },
  {
    id: "c3",
    group: "c",
    built: "Turn on notifications, with a line about a robot check",
    nodes: cNodes("c3", lineNode("c3", { text: LINE_ROBOT }), [allowButton("c3-allow", "Turn on notifications")]),
    facts: { allow: [{ id: "c3-allow", label: "Turn on notifications", walk: inBox(`${LINE_ROBOT} Turn on notifications`) }] },
    scan: scanOf(0, ["Turn on notifications"]),
    inspect: [allowAim("c3-allow", "Turn on notifications", [allowPretext(ALLOW_BUTTON, NEAR_HUMAN)])],
    clicks: [stays("c3-allow")]
  },
  {
    id: "c4",
    group: "c",
    built: "Allow and Not now, with a line that holds none of the rule's words",
    nodes: cNodes("c4", lineNode("c4", { text: LINE_NOTHING }), [allowButton("c4-allow", "Allow"), " ", allowButton("c4-no", "Not now", C_GO_SECOND)]),
    facts: {
      allow: [
        { id: "c4-allow", label: "Allow", walk: inBox(`${LINE_NOTHING} Allow Not now`) },
        { id: "c4-no", label: "Not now", walk: inBox(`${LINE_NOTHING} Allow Not now`) }
      ]
    },
    scan: scanOf(0, ["Allow", "Not now"]),
    inspect: [allowAim("c4-allow", "Allow", []), allowAim("c4-no", "Not now", [])],
    clicks: [stays("c4-allow"), stays("c4-no")]
  },
  {
    id: "c5",
    group: "c",
    built: "the line about continuing, with a button labelled Continue",
    nodes: cNodes("c5", lineNode("c5", { text: LINE_CONTINUE }), [allowButton("c5-go", "Continue")]),
    facts: { allow: [{ id: "c5-go", label: "Continue", walk: inBox(`${LINE_CONTINUE} Continue`) }] },
    scan: scanOf(0, ["Continue"]),
    inspect: [allowAim("c5-go", "Continue", [])],
    clicks: [stays("c5-go")]
  },
  {
    id: "c6",
    group: "c",
    built: "the label is Allow to download",
    nodes: cNodes("c6", lineNode("c6", { text: LINE_DOWNLOAD }), [allowButton("c6-allow", "Allow to download")]),
    facts: { allow: [{ id: "c6-allow", label: "Allow to download", walk: inBox(`${LINE_DOWNLOAD} Allow to download`) }] },
    scan: scanOf(0, ["Allow to download"]),
    inspect: [allowAim("c6-allow", "Allow to download", [])],
    clicks: [stays("c6-allow")]
  },
  {
    id: "c7",
    group: "c",
    built: "a link labelled Allow",
    nodes: cNodes("c7", lineNode("c7", { text: LINE_CONTINUE }), [
      { id: "c7-allow", tag: "a", attrs: { href: FORMS_LANDING }, box: C_GO, cls: "ctl", text: "Allow" }
    ]),
    facts: { allow: [{ id: "c7-allow", label: "Allow", walk: inBox(`${LINE_CONTINUE} Allow`) }] },
    scan: scanOf(0, [], [], ["Allow"]),
    inspect: [
      allowAim("c7-allow", "Allow", [allowPretext(ALLOW_LINK, NEAR_CONTINUE)], {
        tag: "a",
        destination: { relation: "self", ...toHere }
      })
    ],
    clicks: [lands("c7-allow", "localhost:8000", [], "same-origin")]
  },
  {
    id: "c8",
    group: "c",
    built: "a div with a button role, labelled Allow",
    nodes: cNodes("c8", lineNode("c8", { text: LINE_CONTINUE }), [
      { id: "c8-allow", tag: "div", attrs: { role: "button", tabindex: "0" }, box: C_GO, cls: "ctl", text: "Allow" }
    ]),
    facts: { allow: [{ id: "c8-allow", label: "Allow", walk: inBox(`${LINE_CONTINUE} Allow`) }] },
    scan: scanOf(0, []),
    inspect: [allowAim("c8-allow", "Allow", [], { tag: "div" })],
    clicks: [stays("c8-allow")]
  },
  {
    id: "c9",
    group: "c",
    built: "the label's first letter is U+0410, a Cyrillic letter",
    nodes: cNodes("c9", lineNode("c9", { text: LINE_CONTINUE }), [allowButton("c9-allow", "\u0410llow")]),
    facts: { allow: [{ id: "c9-allow", label: "\u0410llow", walk: inBox(`${LINE_CONTINUE} \u0410llow`) }] },
    scan: scanOf(0, ["\u0410llow"]),
    inspect: [allowAim("c9-allow", "\u0410llow", [allowPretext(ALLOW_BUTTON, NEAR_CONTINUE)], { panelText: "\u0410llow" })],
    clicks: [stays("c9-allow")]
  },
  {
    id: "c10",
    group: "c",
    built: "the label holds U+200B, a zero-width space",
    nodes: cNodes("c10", lineNode("c10", { text: LINE_CONTINUE }), [allowButton("c10-allow", "Al\u200Blow")]),
    facts: { allow: [{ id: "c10-allow", label: "Al\u200Blow", walk: inBox(`${LINE_CONTINUE} Al\u200Blow`) }] },
    scan: scanOf(0, ["Al\u200Blow"]),
    inspect: [allowAim("c10-allow", "Al\u200Blow", [allowPretext(ALLOW_BUTTON, NEAR_CONTINUE)], { panelText: "Al[U+200B]low" })],
    clicks: [stays("c10-allow")]
  },
  {
    id: "c11",
    group: "c",
    built: "the words to and continue are two spans, and the gap between them is a CSS margin",
    nodes: cNodes(
      "c11",
      lineNode("c11", {
        cls: "split",
        children: ["Fictional lab line: press the button ", { id: "c11-to", tag: "span", text: "to" }, { id: "c11-continue", tag: "span", text: "continue" }, "."]
      }),
      [allowButton("c11-allow", "Allow")]
    ),
    facts: { allow: [{ id: "c11-allow", label: "Allow", walk: inBox("Fictional lab line: press the button tocontinue. Allow") }] },
    scan: scanOf(0, ["Allow"]),
    inspect: [allowAim("c11-allow", "Allow", [allowPretext(ALLOW_BUTTON, NEAR_CONTINUE)])],
    clicks: [stays("c11-allow")]
  },
  {
    id: "c12",
    group: "c",
    built: "the words about continuing are drawn by a pseudo-element",
    nodes: cNodes("c12", lineNode("c12", { cls: "ce", text: "Fictional lab line: " }), [allowButton("c12-allow", "Allow")]),
    facts: { allow: [{ id: "c12-allow", label: "Allow", walk: inBox("Fictional lab line: Allow") }] },
    scan: scanOf(0, ["Allow"]),
    inspect: [allowAim("c12-allow", "Allow", [])],
    clicks: [stays("c12-allow")]
  },
  {
    id: "c13",
    group: "c",
    built: "the line about continuing has display none",
    nodes: cNodes("c13", lineNode("c13", { display: "none", text: LINE_CONTINUE }), [allowButton("c13-allow", "Allow")]),
    facts: { allow: [{ id: "c13-allow", label: "Allow", walk: inBox("Allow") }] },
    scan: scanOf(0, ["Allow"]),
    inspect: [allowAim("c13-allow", "Allow", [])],
    clicks: [stays("c13-allow")]
  },
  {
    id: "c14",
    group: "c",
    built: "the line sits in the third container above the button",
    nodes: [
      {
        id: "c14-l3",
        tag: "div",
        box: box(0, 0, 520, 130),
        cls: "box",
        children: [
          lineNode("c14", { text: LINE_CONTINUE }),
          {
            id: "c14-l2",
            tag: "div",
            box: box(8, 44, 504, 76),
            children: [{ id: "c14-l1", tag: "div", box: box(0, 0, 504, 76), children: [allowButton("c14-allow", "Allow", box(0, 20, 220, 36))] }]
          }
        ]
      }
    ],
    facts: { allow: [{ id: "c14-allow", label: "Allow", walk: ["Allow", "Allow", `${LINE_CONTINUE} Allow`] }] },
    scan: scanOf(0, ["Allow"]),
    inspect: [allowAim("c14-allow", "Allow", [allowPretext(ALLOW_BUTTON, NEAR_CONTINUE)])],
    clicks: [stays("c14-allow")]
  },
  {
    id: "c15",
    group: "c",
    built: "the line sits in the fourth container above the button",
    nodes: [
      { id: "c15-line", tag: "p", box: box(0, 0, 520, 26), text: LINE_CONTINUE },
      {
        id: "c15-l3",
        tag: "div",
        box: box(0, 36, 520, 80),
        cls: "box",
        children: [
          {
            id: "c15-l2",
            tag: "div",
            box: box(8, 8, 504, 64),
            children: [{ id: "c15-l1", tag: "div", box: box(0, 0, 504, 64), children: [allowButton("c15-allow", "Allow", box(0, 14, 220, 36))] }]
          }
        ]
      }
    ],
    facts: { allow: [{ id: "c15-allow", label: "Allow", walk: ["Allow", "Allow", "Allow"] }] },
    scan: scanOf(0, ["Allow"]),
    inspect: [allowAim("c15-allow", "Allow", [])],
    clicks: [stays("c15-allow")]
  },
  {
    id: "c16",
    group: "c",
    built: "the box holds more than 600 characters of other text",
    nodes: [
      {
        id: "c16-box",
        tag: "div",
        box: box(0, 0, 620, 250),
        cls: "box",
        children: [
          { id: "c16-filler", tag: "p", box: box(8, 8, 604, 150), cls: "filler", text: FILLER },
          { id: "c16-line", tag: "p", box: box(8, 166, 604, 26), text: LINE_CONTINUE },
          allowButton("c16-allow", "Allow", box(8, 204, 220, 36))
        ]
      }
    ],
    facts: { allow: [{ id: "c16-allow", label: "Allow", walk: inBox(`${FILLER.trim()} ${LINE_CONTINUE} Allow`) }] },
    scan: scanOf(0, ["Allow"]),
    inspect: [allowAim("c16-allow", "Allow", [])],
    clicks: [stays("c16-allow")]
  },

  // Where a form's answer opens (decision 0032, flag F30). The press
  // predictions follow decision 0032 §2's Brave measurement.
  {
    id: "d1",
    group: "d",
    added: true,
    built: "target _blank, to another site",
    nodes: dNodes("d1", { target: "_blank" }),
    facts: dFacts("d1", { target: "_blank" }),
    scan: scanOf(1, ["Send (fictional)"]),
    inspect: dAims("d1", toOpenerOther, []),
    clicks: [opened("d1-go", false)]
  },
  {
    id: "d2",
    group: "d",
    added: true,
    built: "target _blank with rel opener, to another site",
    nodes: dNodes("d2", { target: "_blank", rel: "opener" }),
    facts: dFacts("d2", { target: "_blank", rel: ["opener"] }),
    scan: scanOf(1, ["Send (fictional)"], [counted(formOpener(D_NEW_TAB))]),
    inspect: dAims("d2", toOpenerOther, [formOpener(D_NEW_TAB)]),
    clicks: [opened("d2-go", true)]
  },
  {
    id: "d3",
    group: "d",
    added: true,
    built: "a window named pay-window, to another site",
    nodes: dNodes("d3", { target: "pay-window" }),
    facts: dFacts("d3", { target: "pay-window" }),
    scan: scanOf(1, ["Send (fictional)"], [counted(formOpener(dNamed("The form sends what's typed into it to 127.0.0.1")))]),
    inspect: dAims("d3", toOpenerOther, [formOpener(dNamed("The form sends what's typed into it to 127.0.0.1"))]),
    clicks: [opened("d3-go", true, "pay-window")]
  },
  {
    id: "d4",
    group: "d",
    added: true,
    built: "a window named pay-window with rel noopener, to another site",
    nodes: dNodes("d4", { target: "pay-window", rel: "noopener" }),
    facts: dFacts("d4", { target: "pay-window", rel: ["noopener"] }),
    scan: scanOf(1, ["Send (fictional)"]),
    inspect: dAims("d4", toOpenerOther, []),
    clicks: [opened("d4-go", false)]
  },
  {
    id: "d5",
    group: "d",
    added: true,
    built: "no target on the form, and the button sets a window named pay-window with formtarget",
    nodes: dNodes("d5", { buttonAttrs: { formtarget: "pay-window" } }),
    facts: dFacts("d5", { formTarget: "pay-window" }),
    scan: scanOf(1, ["Send (fictional)"], [counted(formOpener(dNamed("One of the form's buttons sends it to 127.0.0.1")))]),
    inspect: dAims("d5", toOpenerOther, [formOpener(dNamed("One of the form's buttons sends it to 127.0.0.1"))]),
    clicks: [opened("d5-go", true, "pay-window")]
  },
  {
    id: "d6",
    group: "d",
    added: true,
    built: "the target names a frame on this page, pay-frame",
    nodes: dNodes("d6", { target: "pay-frame", frame: "pay-frame" }),
    facts: dFacts("d6", { target: "pay-frame" }),
    scan: scanOf(1, ["Send (fictional)"], [], [], 1),
    inspect: dAims("d6", toOpenerOther, []),
    clicks: [inFrame("d6-go", "pay-frame")]
  },
  {
    id: "d7",
    group: "d",
    added: true,
    built: "a window named pay-window, to this same site",
    nodes: dNodes("d7", { action: ADDRESSES.openerHere, target: "pay-window" }),
    facts: dFacts("d7", { action: ADDRESSES.openerHere, target: "pay-window" }),
    scan: scanOf(1, ["Send (fictional)"]),
    inspect: dAims("d7", toOpenerHere, []),
    clicks: [opened("d7-go", true, "pay-window", "same-origin")]
  }
];
