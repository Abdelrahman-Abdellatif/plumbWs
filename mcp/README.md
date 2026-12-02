<div align="center">

<img src="../public/favicon.svg" width="72" alt="PlumbWS logo" />

# PlumbWS MCP server

**Let Claude (or any AI assistant that speaks MCP) work inside your PlumbWS workspace.**
Read and write notes · draw diagrams from code · make flashcards and quiz you · plan with boards and courses.
100% local: the server only reads and writes your PlumbWS folder on your own computer.

</div>

---

## 🤔 What is this?

[MCP (Model Context Protocol)](https://modelcontextprotocol.io) is an open standard that lets AI assistants use tools.
This server gives an assistant **23 tools** for PlumbWS, so you can say things like:

> 💬 *"Make me a project for learning embedded Linux: an overview page and one page per topic, each with a diagram and flashcards. Then make a 4-week board."*
>
> 💬 *"Read my 'Operating Systems' notes and add 10 flashcards about scheduling."*
>
> 💬 *"Quiz me on my due flashcards."*
>
> 💬 *"Draw the architecture of my home server as a diagram in my 'Homelab' page."*
>
> 💬 *"Move 'Write report' to Done and add a task 'Prepare slides' due Friday."*

…and the result appears in the PlumbWS app a few seconds later. You get a toast saying *"Updated by your AI assistant"*.

## ⚡ Set it up (2 minutes)

Works on **Windows, macOS and Linux**. You need **[Node.js 20+](https://nodejs.org)** and the PlumbWS repository:

```bash
git clone https://github.com/Abdelrahman-Abdellatif/plumbWs.git
```

```bash
cd plumbWs/mcp && npm install --omit=dev
```

The server is already built (`mcp/dist/plumbws-mcp.mjs`). The `npm install` step is optional: it only adds diagram **PNG previews**, so the AI can *see* the diagrams it draws.

Check that it finds your folder:

```bash
node dist/plumbws-mcp.mjs --where
```

Now connect your assistant:

<details open>
<summary><b>Claude Code</b> (terminal)</summary>

```bash
claude mcp add plumbws --scope user -- node "$HOME/plumbWs/mcp/dist/plumbws-mcp.mjs"
```

(Change the path if you cloned somewhere else.) Then run `claude` and ask: *"What's in my PlumbWS workspace?"*
</details>

<details>
<summary><b>Claude Desktop</b></summary>

Open **Settings → Developer → Edit Config** and add the server. The file is at:
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`
- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Linux: `~/.config/Claude/claude_desktop_config.json`

```json
{
  "mcpServers": {
    "plumbws": {
      "command": "node",
      "args": ["/home/YOUR-USER/plumbWs/mcp/dist/plumbws-mcp.mjs"]
    }
  }
}
```

On Windows, write the path with double backslashes: `"C:\\Users\\YOU\\plumbWs\\mcp\\dist\\plumbws-mcp.mjs"`.
If Claude says it can't find `node`, put the full path to Node in `"command"`. Get it with `where node` (Windows) or `which node` (macOS/Linux).

Restart Claude Desktop. You'll see PlumbWS in the tools (🔨) menu.
</details>

<details>
<summary><b>Cursor, VS Code, Windsurf, Zed, LM Studio and other MCP clients</b></summary>

Every MCP client accepts the same thing: a **stdio** server started with

```
command: node
args:    /full/path/to/plumbWs/mcp/dist/plumbws-mcp.mjs
```

Add it in the client's MCP settings using its own format, for example `.cursor/mcp.json` or `.vscode/mcp.json`. Local models through an MCP-capable client work too, and then nothing leaves your computer at all.
</details>

<details>
<summary><b>Try it without an AI: the MCP Inspector</b></summary>

```bash
npx @modelcontextprotocol/inspector node mcp/dist/plumbws-mcp.mjs
```

This opens a web page where you can click every tool by hand.
</details>

### Which folder does it use?

The server uses the same folder as the app:

1. `PLUMBWS_DIR` if you set it (for example `"env": { "PLUMBWS_DIR": "/home/me/Drive/PlumbWS" }` in the config above).
2. Otherwise, the folder the desktop app uses, read from its settings. This works on Windows, macOS and Linux, including a folder you picked with sidebar → **Saved to folder → Change folder…**.
3. Otherwise, `Documents/PlumbWS` in your home folder.

**Browser version?** Pick a sync folder in the app (sidebar), then point `PLUMBWS_DIR` at that folder.

## 🧰 Tools

| Area | Tool | What it does |
|---|---|---|
| 🧭 Start | `workspace_overview` | Folder location, counts, folders, projects, boards, courses, recent documents, due cards |
| 📝 Documents | `list_documents` | List by folder, project, favorites or trash |
| | `search` | Full-text search in titles, text, diagram code and flashcards |
| | `read_document` | A document as Markdown, with its diagrams and sub-pages |
| | `create_document` | New document from Markdown, in a folder (created if missing) or a project page |
| | `update_document` | Append, prepend or replace text; rename; move; star |
| | `move_to_trash` | Trash or restore. Never deletes permanently |
| 📁 Projects | `list_projects` | Projects with their page trees |
| | `create_project` | A project with pages and sub-pages in one go |
| 🧩 Diagrams | `diagram_syntax` | The diagram language, with examples |
| | `render_diagram` | Checks code and returns a **PNG** preview (or the exact error line) |
| | `add_diagram` / `update_diagram` | Put a live, editable diagram in a document |
| 🎓 Study | `list_flashcards` | Due cards (or all cards) |
| | `add_flashcards` | Add `question :: answer` cards to a document |
| | `grade_flashcard` | Record again / hard / good / easy (same SM-2 schedule as the Study page) |
| | `list_courses` / `create_course` / `mark_lesson` | Courses of ordered lessons with progress |
| 📋 Planning | `list_boards` / `create_board` | Kanban boards (also shown as a timeline) |
| | `add_task` / `update_task` | Add, move between columns, change dates or priority, delete |

Also included:

- **Resources:** every document as `plumbws://document/{id}`, and the diagram guide `plumbws://guide/diagrams`.
- **Prompts:** `study-plan` turns any topic into a project, lessons, diagrams, flashcards and a dated board. `quiz-me` runs an interactive flashcard quiz.

## ✍️ The Markdown it understands

Documents go in and out as normal Markdown, plus a few PlumbWS extras:

````markdown
## Headings, **bold**, *italic*, ~~strike~~, `code`, [links](https://…)

- lists, 1. numbered lists, - [ ] task lists, > quotes, tables, --- rules, ```code```

What does TCP stand for? :: Transmission Control Protocol     ← becomes a flashcard
See [[Networking basics]]                                     ← link to another page
[toc]                                                         ← live table of contents

```plumb-flowchart                                            ← becomes a live diagram
Start [shape: oval] > Read notes > Quiz > Done
```
````

Diagram types: `plumb-flowchart`, `plumb-architecture`, `plumb-sequence`, `plumb-erd`, `plumb-bpmn`.

## 🔒 Safety and how sync works

- **Local only.** The server makes no network requests. It reads and writes `PlumbWS-workspace.json` in your folder, and that's all.
- **Nothing is permanently deleted.** "Delete" means the Trash, which you can restore in the app.
- **Undo for AI changes.** Before every change, the previous file is copied to `PlumbWS-daily-backups/before-last-mcp-change.json`, and the app also keeps 7 days of daily backups.
- **The app updates by itself.** The desktop app checks the folder every 3 seconds and merges changes, keeping the newer version of each item. It also re-checks right before saving, so it never overwrites the AI's work.
  - One rule of thumb: don't type in the *same* document at the exact moment the AI is editing it. If both happen in the same second, your typing wins.
- **Works when the app is closed too.** Changes are merged the next time you open PlumbWS.

> The live updates need PlumbWS **0.3.0 or newer** (Windows and macOS: **0.4.0 or newer**). Older versions pick up AI changes when the window gets focus.

## 🛠 Develop

```bash
cd mcp
npm install          # SDK, zod, esbuild (+ resvg for PNG previews)
npm run build        # bundles src/ (and the app's own diagram engine) into dist/plumbws-mcp.mjs
npm test             # starts the server and calls every tool against a temporary folder
```

The server reuses the app's real code: the diagram engine (`src/dsl`) and the Markdown export (`src/lib/markdown.ts`). So diagrams and Markdown look exactly like they do in the app.

| File | Role |
|---|---|
| `src/index.ts` | MCP tools, resources and prompts |
| `src/store.ts` | Finds the data folder; atomic, merge-friendly reads and writes |
| `src/mdToDoc.ts` | Markdown → PlumbWS document (the reverse of the app's Markdown export) |
| `test/smoke.mjs` | End-to-end test with a real MCP client |

MIT licensed, like the rest of PlumbWS.
