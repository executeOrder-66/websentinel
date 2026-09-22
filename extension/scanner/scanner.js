// Coordinates page scanning. Per Lesson 10.3.1: the scanner observes, it
// does not decide -- no field here is a verdict (no "suspicious", no
// "malicious", no risk score). scanPage() is the single entry point
// content.js calls; individual observation categories (links, buttons,
// forms) live in their own modules and get merged here as they're added.

import { scanLinks } from "./link-scanner.js";
import { scanButtons } from "./button-scanner.js";
import { scanForms } from "./form-scanner.js";
import { scanIframes } from "./iframe-scanner.js";

export function scanPage() {
  const elements = document.querySelectorAll("*");

  return {
    elementCount: elements.length,
    links: scanLinks(),
    buttons: scanButtons(),
    forms: scanForms(),
    iframes: scanIframes()
  };
}
