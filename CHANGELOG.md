# Changelog

All notable changes to PlumbWS. Versions follow [Semantic Versioning](https://semver.org).

## [0.4.0] — 2026-12-02

### Added
- **Windows 10 / 11** installer (`PlumbWS-Setup-x64.exe`) and **macOS 12+** app for Apple Silicon and Intel (`PlumbWS-mac-universal.dmg`).
- GitHub Actions workflow that builds Windows, macOS and Linux on every version tag, tests the MCP server on all three, and publishes the release.

### Changed
- macOS: proper app menu (⌘C / ⌘V / ⌘Z work); the app stays in the Dock when its window is closed. Shortcut hints show ⌘ on a Mac.
- Windows: saving retries when antivirus or OneDrive briefly locks a file. File names are valid on every system.
- The MCP server finds the app's folder on Windows and macOS too (the app now records the folder it uses).
- Installer: older installs' `~/Applications/PlumbWS.AppImage` launcher keeps working after upgrading.

## [0.3.0] — 2026-12-02

### Added
- **MCP server** (`mcp/`): Claude and other AI assistants can use PlumbWS through 23 tools.
  - Read, search, create and edit documents (Markdown in and out); projects with page trees.
  - Diagrams from code with PNG previews; flashcards with SM-2 grading; boards; courses.
  - Two prompts: `study-plan` and `quiz-me`.
  - Local only. It never deletes permanently, and it backs up the folder before every change.

### Changed
- The desktop app notices changes in its folder within ~3 seconds (from the MCP server or another computer).
  - It merges them before every save, so outside changes are never overwritten.
  - The open document only reloads when it actually changed.

## [0.2.0] — 2026-12-02

### Added
- **Projects**: spaces with unlimited pages and sub-pages, a page list beside every page, and a live `/toc` table of contents.
- **Symbols library** for the canvas (270+): math, Greek, units, formulas, electronics, logic gates, boards & hardware, Linux & embedded, icons.
- **Trash**: *Move to trash* and *Delete forever* in every file menu and inside the editor; *Empty trash*.
- Projects appear as hubs in the knowledge graph.
- Safety screen with *Reload* instead of a blank page if something crashes.
- Installer: works without `libfuse2` (Ubuntu 22.04) and sets up the sandbox on Ubuntu 23.10+; downloads the latest release automatically.

### Changed
- "Archive" is now called **Trash**.
- Files created from templates show a text preview on the dashboard right away.

## [0.1.0] — 2026-12-02

### Added
- Dashboard with folders, favorites, recent, templates, search, light/dark/auto themes and a plum identity.
- Document editor (Tiptap) with slash commands, `[[` file links, tables, code blocks, diagram embeds.
- Infinite canvas (Excalidraw) with a smart bar: fonts, sizes, *Connect* shapes, add connected shapes, sticky notes.
- Diagram as code: flow chart, architecture, sequence, ERD, BPMN — with live preview and an in-app guide.
- Study: flashcards from `question :: answer`, spaced repetition, quizzes, focus timer, courses with progress.
- Planning: Kanban boards with a timeline, knowledge graph, version history, presentation mode.
- Optional AI (Ollama offline, or Claude with your own key).
- Export: PNG/SVG/PDF/Markdown/HTML/JSON — all free.
- Desktop app (Electron AppImage) saving to `~/Documents/PlumbWS`, with Markdown copies and daily backups; folder sync across computers.
