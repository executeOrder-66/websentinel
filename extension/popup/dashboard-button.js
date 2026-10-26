// The popup's "Open dashboard" button (decision 0013 §5). It opens the
// dashboard in a tab, or brings the open one forward, and says so in a
// fixed sentence if it couldn't.

import { openDashboard } from "../dashboard/open-dashboard.js";

const button = document.getElementById("dashboard-button");
const note = document.getElementById("dashboard-note");

button.addEventListener("click", async () => {
  try {
    await openDashboard();
  } catch {
    note.textContent = "The dashboard couldn't be opened.";
    note.hidden = false;
  }
});
