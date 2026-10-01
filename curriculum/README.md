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
- **Filenames:** files come from the claude.ai Project export, named
  `WebSentinel_Lesson_<number>_<Title>.md`, or with a `claude_` prefix for
  files that lived in the Project's `claude/` folder. Find a lesson by number
  with a glob such as `*Lesson_10.4.3_*`. Keep the export's names when
  replacing files with newer versions, so existing references still resolve.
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
