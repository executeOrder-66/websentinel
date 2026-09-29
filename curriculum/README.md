# Curriculum (local only)

Copies of the WebSentinel Course Curriculum lesson docs go here, so Claude Code
sessions can read the lesson a task or code comment cites. Before this folder
existed, the lessons lived only in the claude.ai Project's knowledge base.

**Nothing in this folder except this README is committed.** `.gitignore`
excludes everything else here. The repo may be published as a portfolio
project, and the lessons may not be ours to publish. Don't force-add lesson
files with `git add -f`.

## Adding lessons

- **Format:** Markdown or plain text works best. PDF is fine. Word files work
  but are slower to read.
- **Filenames start with the lesson number,** for example
  `10.4.3-url-heuristics.md` or `9.3.1-popup-foundations.pdf`. Code comments
  cite lessons as "Lesson 10.4.3 Sec. 19", and a matching filename prefix makes
  the lesson findable from the citation.
- **Subfolders are fine** (one per module, say). They're ignored too.

## How lessons are used

See "Working style" in `CLAUDE.md`. In short:

- Lessons are authoritative for course content.
- They're read as a task needs them, not reconstructed from memory.
- The hard boundaries in `CLAUDE.md` always win over a lesson.
- If a lesson disagrees with current official browser docs (MDN,
  developer.chrome.com), which can happen when browser behavior changed
  after the lesson was written, the disagreement is flagged to the user
  instead of either source being followed silently.
