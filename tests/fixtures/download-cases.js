// The download-checks fixture's cases (decision 0012 §7). Shared by
// download-page.html, which makes a link for each, and
// tests/download-page.test.js, which runs each through the worker's
// reading of a download and the rule. Change them here and both follow.
//
// Every served file is a line of plain text in files/. The saved name comes
// from each link's download attribute, which the browser honours on a
// same-origin link, so the repository holds no file with a program's
// extension.
//
// `expect`: the reasons the finding has, in order ("address" for the
// address that promised another kind of file, "double" for a double
// extension), or [] for no finding.

const DOWNLOAD_CASES = [
  {
    id: "address",
    title: "A link to a video that saves a program",
    href: "files/sample.mp4",
    saveAs: "player.exe",
    expect: ["address"]
  },
  {
    id: "double",
    title: "A link with no extension that saves a double extension",
    href: "files/setup",
    saveAs: "report.pdf.exe",
    expect: ["double"]
  },
  {
    id: "no-promise",
    title: "A link with no extension that saves a program",
    href: "files/setup",
    saveAs: "setup.exe",
    expect: []
  },
  {
    id: "kept",
    title: "A link to an image that saves an image (control)",
    href: "files/sample.jpg",
    saveAs: "photo.jpg",
    expect: []
  }
];
