// Coordinates page scanning. Per Lesson 10.3.1: the scanner observes, it
// does not decide -- no field here is a verdict (no "suspicious", no
// "malicious", no risk score). scanPage() is the single entry point
// content.js calls; individual observation categories (links, buttons,
// forms) live in their own modules and get merged here as they're added.

// Depends on link-scanner.js, button-scanner.js, form-scanner.js,
// iframe-scanner.js and overlay-scanner.js, loaded earlier by
// manifest.json's content_scripts "js" array, and on new-tab-observer.js
// and notification-request-observer.js, which the document_start entry
// loads into the same isolated world.
// Classic script, not an ES module -- see link-scanner.js.

// `page` identifies which page was scanned, so the popup can show it. Host
// and protocol only -- deliberately not the full URL, whose path and query
// string can carry session tokens and other secrets (CLAUDE.md hard
// boundary #1). Read here in the content script because the service worker
// would need the "tabs" permission to see the tab's URL, and minimum
// permissions is hard boundary #3. `location` rather than
// document.baseURI: a <base> element changes how links resolve, not which
// page this is.
// WebSentinel's own on-page UI, Inspect Mode's highlights and panel, is left
// out: it isn't the page (Lesson 10.9.3 §3; scanner/extension-ui.js).
function scanPage() {
  const elements = queryDocument("*").filter((element) => !isExtensionElement(element));
  const { overlays, hitTests, controlsCovering } = scanOverlays(elements);

  return {
    page: {
      host: location.host,
      protocol: location.protocol
    },
    // The viewport's size, for the overlay rule's coverage ratio (Lesson
    // 10.6.1 §4). innerWidth/innerHeight, as Lesson 10.6.3 §4 uses.
    viewport: {
      width: window.innerWidth,
      height: window.innerHeight
    },
    elementCount: elements.length,
    links: scanLinks(),
    buttons: scanButtons(),
    forms: scanForms(),
    // Each frame with its box, styles and the controls the hit tests above
    // send to it (decision 0037).
    iframes: scanIframes(controlsCovering),
    overlays,
    hitTests,
    // Tabs opened from this page since it loaded, each with the last press
    // before it (decision 0004).
    newTabs: newTabsOpenedFromThisPage(),
    // The page's calls that can bring up the notification prompt, each
    // with the last press before it, and the site's notification
    // permission (decision 0011 §3, §5).
    notificationRequests: notificationRequestsOnThisPage(),
    notificationPermission: notificationPermissionHere()
  };
}
