// Coordinates page scanning. Per Lesson 10.3.1: the scanner observes, it
// does not decide -- no field here is a verdict (no "suspicious", no
// "malicious", no risk score). scanPage() is the single entry point
// content.js calls; individual observation categories (links, buttons,
// forms) live in their own modules and get merged here as they're added.

// Depends on link-scanner.js, button-scanner.js, form-scanner.js, and
// iframe-scanner.js, loaded earlier by manifest.json's content_scripts "js"
// array. Classic script, not an ES module -- see link-scanner.js.

// `page` identifies which page was scanned, so the popup can show it. Host
// and protocol only -- deliberately not the full URL, whose path and query
// string can carry session tokens and other secrets (CLAUDE.md hard
// boundary #1). Read here in the content script because the service worker
// would need the "tabs" permission to see the tab's URL, and minimum
// permissions is hard boundary #3. `location` rather than
// document.baseURI: a <base> element changes how links resolve, not which
// page this is.
function scanPage() {
  const elements = document.querySelectorAll("*");

  return {
    page: {
      host: location.host,
      protocol: location.protocol
    },
    elementCount: elements.length,
    links: scanLinks(),
    buttons: scanButtons(),
    forms: scanForms(),
    iframes: scanIframes()
  };
}
