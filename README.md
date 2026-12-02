<div align="center">

<img src="public/favicon.svg" width="96" alt="PlumbWS logo — a plum" />

# PlumbWS

**A free, open-source, offline workspace for notes, diagrams, planning and studying.**
Documents · infinite canvas · diagrams written as code · flashcards · projects · boards — all on your own computer.

[![License: MIT](https://img.shields.io/badge/license-MIT-8b3fd9.svg)](LICENSE)
[![Version](https://img.shields.io/badge/version-0.4.0-ec4899.svg)](CHANGELOG.md)
[![Windows](https://img.shields.io/badge/Windows-10%20·%2011-0078D4?logo=windows&logoColor=white)](#-windows-10--11)
[![macOS](https://img.shields.io/badge/macOS-12+-000000?logo=apple&logoColor=white)](#-macos)
[![Linux](https://img.shields.io/badge/Ubuntu-24.04%20tested-E95420?logo=ubuntu&logoColor=white)](#-linux-ubuntu)
[![Offline](https://img.shields.io/badge/works-100%25%20offline-10b981.svg)](#-where-is-my-data)
[![MCP](https://img.shields.io/badge/MCP-server%20included-8b3fd9.svg)](mcp/README.md)
[![Built with](https://img.shields.io/badge/built%20with-React%20·%20Electron%20·%20Excalidraw-3b82f6.svg)](#-how-it-is-built)

[**Install**](#-install) · [**Features**](#-features) · [**AI / MCP**](#-use-it-with-claude-and-other-ai-assistants-mcp) · [**Diagram language**](#-the-diagram-language) · [**Your data**](#-where-is-my-data) · [**FAQ**](#-faq--troubleshooting) · [**Contribute**](CONTRIBUTING.md)

<img src="docs/screenshots/editor.png" alt="PlumbWS: a document and an infinite canvas side by side, with a diagram written as code" width="100%" />

</div>

---

## 💜 Why PlumbWS?

Tools for technical design and note-taking — whiteboards, "diagram as code", AI diagrams, design docs — are wonderful.
But most of them live in the cloud and are **paid or limited**: a capped number of files on the free plan, exports
(PDF, high-resolution images) locked behind a subscription, AI credits that run out, and your notes stored on someone
else's server.

Students, makers and engineers shouldn't have to pay a monthly fee to **think on paper**.

**PlumbWS** brings that experience home:

- 🆓 **Free forever, open source (MIT).** No accounts, no subscriptions, no "upgrade to export".
- 🔌 **Local-first.** Everything runs on your machine and works with no internet. Your work is saved as real files in a folder you choose.
- 🧠 **Made for learning and big projects.** Flashcards with spaced repetition, quizzes, courses, project spaces with nested pages, Kanban boards and timelines.
- 🎨 **Colorful and creative.** Hand-drawn canvas, 270+ symbols (math, electronics, boards, Linux), live diagrams, light & dark themes.

It was inspired by tools like Eraser.io and built as an open alternative, so everyone can create freely — and improve it together.

---

## 📸 Tour

| | |
|:--:|:--:|
| <img src="docs/screenshots/dashboard.png" alt="Dashboard" /> **Dashboard** — files, folders, projects, colorful cards | <img src="docs/screenshots/diagram-code.png" alt="Diagram as code" /> **Diagram as code** — type text, see the diagram live |
| <img src="docs/screenshots/symbols.png" alt="Symbols" /> **Symbols** — math, electronics, boards, Linux | <img src="docs/screenshots/project-page.png" alt="Project pages" /> **Projects** — nested pages + table of contents |
| <img src="docs/screenshots/review.png" alt="Flashcards" /> **Flashcards** — spaced repetition from your notes | <img src="docs/screenshots/timeline.png" alt="Timeline" /> **Boards** — Kanban and timeline |
| <img src="docs/screenshots/graph.png" alt="Knowledge graph" /> **Knowledge graph** — how your notes connect | <img src="docs/screenshots/dark.png" alt="Dark mode" /> **Dark mode** — and light, and auto |

---

## ⚡ Install

PlumbWS runs on **Windows 10 / 11**, **macOS 12+** (Apple Silicon and Intel) and **Linux**.
Download the installer for your system from the **[latest release](https://github.com/Abdelrahman-Abdellatif/plumbWs/releases/latest)**:

| System | Download | |
|---|---|---|
| 🪟 Windows 10 / 11 (64-bit) | `PlumbWS-Setup-x64.exe` | [steps ↓](#-windows-10--11) |
| 🍎 macOS 12 Monterey or newer | `PlumbWS-mac-universal.dmg` | [steps ↓](#-macos) |
| 🐧 Ubuntu / Linux (x86_64) | `PlumbWS-x86_64.AppImage` or the installer script | [steps ↓](#-linux-ubuntu) |

### 🪟 Windows 10 / 11

1. Download **`PlumbWS-Setup-x64.exe`** from the [latest release](https://github.com/Abdelrahman-Abdellatif/plumbWs/releases/latest) and run it.
2. If Windows shows *"Windows protected your PC"*, click **More info → Run anyway**.
   This appears because PlumbWS is free and isn't signed with a paid certificate.
3. Choose where to install it (no administrator rights needed) and finish. PlumbWS appears in the **Start menu** and on your **desktop**.

Your work is saved in **Documents\PlumbWS**. To uninstall: **Settings → Apps → PlumbWS → Uninstall**. Your notes are kept.

### 🍎 macOS

1. Download **`PlumbWS-mac-universal.dmg`** from the [latest release](https://github.com/Abdelrahman-Abdellatif/plumbWs/releases/latest). One file works on Apple Silicon (M1–M4) and Intel Macs.
2. Open it and drag **PlumbWS** into **Applications**.
3. The first time you open it, macOS says it can't verify the developer, because PlumbWS isn't notarized by Apple (that needs a paid developer account). Click **Done**, then go to
   **System Settings → Privacy & Security**, scroll down and click **Open Anyway** next to PlumbWS. You only need to do this once.
   On macOS 12–14 you can instead right-click the app → **Open** → **Open**.

<details>
<summary><b>macOS says the app "is damaged and can't be opened"?</b></summary>

That's the same quarantine check with a scarier message. Run this once in Terminal, then open the app normally:

```bash
xattr -dr com.apple.quarantine /Applications/PlumbWS.app
```
</details>

Your work is saved in **~/Documents/PlumbWS**. To uninstall: drag PlumbWS from Applications to the Trash. Your notes are kept.

### 🐧 Linux (Ubuntu)

> Tested on **Ubuntu 24.04.5 LTS (x86_64)**. See [Ubuntu versions](#-ubuntu-versions) for 22.04 / 26.04.

#### Option A — install the app (recommended, no programming tools needed)

```bash
sudo apt install -y git curl          # if you don't have them yet
git clone https://github.com/Abdelrahman-Abdellatif/plumbWs.git
cd plumbWs
./install-desktop.sh
```

That's it. The installer downloads the latest release, installs it for your user (no `sudo` needed),
and adds **PlumbWS with the plum icon** to your app menu. Press the <kbd>Super</kbd> (Windows) key and type **PlumbWS**.

<details>
<summary><b>What exactly does the installer do?</b></summary>

1. Downloads `PlumbWS-x86_64.AppImage` from the [latest GitHub release](https://github.com/Abdelrahman-Abdellatif/plumbWs/releases/latest)
   (or uses one you built yourself in `release/`).
2. Unpacks it into `~/.local/share/plumbws/app` — so it works even without `libfuse2`.
3. On Ubuntu 23.10 and newer, offers to add a tiny AppArmor rule so the app's security sandbox can run
   (this is the only step that asks for your password; you can say no — see [FAQ](#-faq--troubleshooting)).
4. Adds the icon and an app-menu entry in `~/.local/share/applications/plumbws.desktop`.

To update later: `git pull && ./install-desktop.sh`. To remove: `./install-desktop.sh --uninstall` (your notes are kept).
</details>

<details>
<summary><b>Prefer to just run the AppImage?</b></summary>

Download `PlumbWS-x86_64.AppImage` from the [Releases page](https://github.com/Abdelrahman-Abdellatif/plumbWs/releases), then:

```bash
chmod +x PlumbWS-x86_64.AppImage
./PlumbWS-x86_64.AppImage
```

On Ubuntu 22.04 you may need `sudo apt install libfuse2` first. On 23.10+ add `--no-sandbox` if it refuses to start.
</details>

### 🛠 Build it yourself from source (any system)

You need **Node.js 20 or newer** ([nodejs.org](https://nodejs.org) or `nvm`).

```bash
git clone https://github.com/Abdelrahman-Abdellatif/plumbWs.git
cd plumbWs
npm install
npm run dist            # builds the installer for the system you're on, into release/
```

On Linux, `./install-desktop.sh` then installs the AppImage you just built, with its menu icon.
Windows → `release/PlumbWS-Setup-x64.exe`, macOS → `release/PlumbWS-mac-universal.dmg`, Linux → `release/PlumbWS-x86_64.AppImage`.

<details>
<summary><b>Other useful commands</b></summary>

| Command | What it does |
|---|---|
| `npm run dev` | Development mode with hot reload at http://127.0.0.1:5173 |
| `npm run desktop` | Build and open the desktop app without installing |
| `npm run typecheck` | TypeScript checks |
| `./start.sh` | Run the **browser version** at http://127.0.0.1:4173 |
</details>

### 🌐 Browser version (any system)

`./start.sh` (needs Node.js) serves PlumbWS locally; open http://127.0.0.1:4173 in Chrome, Edge or Brave.
Your work then lives in the browser's storage — use **Backup & import** or a [sync folder](#-where-is-my-data).

---

## ✨ Features

<details open>
<summary><b>📝 Documents + 🎨 infinite canvas, side by side</b></summary>

- Rich editor: headings, lists, to-do lists, tables, quotes, code blocks with syntax colors, links.
- <kbd>/</kbd> opens the command menu; <kbd>[[</kbd> links another file (or creates it on the spot).
- Hand-drawn **Excalidraw** canvas: shapes, arrows, text, freehand, images, frames, shape library.
- **Smart canvas bar**: 8 font styles, any font size, **Connect** selected shapes with glued arrows
  (elbow / curved / straight — they re-route when you move things), **+→ / +↓** adds a connected shape,
  sticky notes, grid, snapping.
- Layouts: *Document*, *Both* (draggable divider) or *Canvas*.
</details>

<details>
<summary><b>🧩 Diagrams written as code (5 types)</b></summary>

Flow charts, cloud/system architecture, sequence diagrams, ERDs (database tables) and BPMN swimlanes.
Type a few lines, the diagram updates **live** on the canvas and inside the document. Errors point to the line.
~1,500 icons (and names like `aws-s3`, `gcp-…`, `azure-…`), automatic colors, styles, legends.
A built-in **Diagram guide** teaches the language with editable live examples. → [Quick reference](#-the-diagram-language)

<img src="docs/screenshots/guide.png" alt="Diagram guide" width="80%" />
</details>

<details>
<summary><b>Ω Symbols for the canvas (270+)</b></summary>

| Category | Examples |
|---|---|
| Math & Greek | π √ ∑ ∫ ∂ ∇ ∞ ≈ ≤ ± ∈ ∀ ℝ · α β γ θ λ μ σ ω Δ Σ Ω |
| Units & formulas | Ω kΩ µF mA kHz °C · `V = I · R`, `E = mc²`, quadratic formula … |
| Electronics | resistor, capacitor, inductor, diode, LED, Zener, NPN/PNP, MOSFET, ground, VCC, battery, sources, switch, op-amp, crystal, transformer, relay |
| Logic gates | AND, OR, NOT, NAND, NOR, XOR, buffer, D flip-flop |
| Boards & hardware | Raspberry Pi, Arduino Uno, ESP32, AI dev kit, MCU, DIP IC, CPU, GPU card, RAM, SD, breadboard, sensors, displays, camera, servo, stepper, USB, RJ45, Li-ion cell |
| Linux & embedded | penguin, terminal, embedded Linux stack, boot sequence, I²C / SPI / UART / CAN buses, GPIO |
| Icons | ~60 tech & study icons |

All drawings are original, generic illustrations (no company logos).
</details>

<details>
<summary><b>📁 Projects — one space, many pages</b></summary>

Create a project (a course, a thesis, a product…) and add **as many pages as you like**, with **sub-pages**
(1, 2, 2.1, 2.2 …). A page list sits beside every page, and <kbd>/toc</kbd> inserts a live **table of contents**.

<img src="docs/screenshots/project.png" alt="Project page" width="80%" />
</details>

<details>
<summary><b>🎓 Study tools — flashcards, quizzes, courses, focus timer</b></summary>

- Write `question :: answer` on any line → it becomes a **flashcard** (each file is a deck).
- **Spaced repetition** reviews (Again / Hard / Good / Easy, keys <kbd>1</kbd>–<kbd>4</kbd>).
- **Quiz mode** with multiple choice; **Study page** with due cards, reviews, focus minutes and a day streak.
- **Courses**: lessons in order, progress bar, *Up next*, and *Previous / Mark done / Next* inside lessons.
- **Focus timer** (Pomodoro) with breaks and sounds; keeps running while you work.

<img src="docs/screenshots/course.png" alt="Course" width="80%" />
</details>

<details>
<summary><b>📋 Planning — boards, timeline, graph, history, slides</b></summary>

- **Boards**: Kanban columns with drag & drop, priorities, start/due dates, linked files; **Timeline** (Gantt) view.
- **Knowledge graph** of files, links, courses and projects.
- **Version history**: automatic snapshots every 10 minutes + named versions; restore safely.
- **Present**: the document as slides (one per heading) or the canvas (one slide per frame).

<img src="docs/screenshots/kanban.png" alt="Kanban board" width="80%" />
</details>

<details>
<summary><b>🤖 Optional AI — offline with Ollama, or Claude with your own key</b></summary>

AI is **off by default**. In **AI settings** choose:

- **Ollama** — free and fully offline. Install from [ollama.com](https://ollama.com), then `ollama pull llama3.2`.
- **Claude** — uses your own Anthropic API key (online, pay-per-use). The key stays on your computer.

Then: describe a diagram in words, summarize notes, generate flashcards, explain a topic, make a study plan.
</details>

<details>
<summary><b>📤 Export everything — for free</b></summary>

Canvas → PNG (1×/2×/3×) or SVG, transparent or dark, selection only, copy as image ·
Document → Markdown, HTML, PDF · Diagrams → SVG, PNG, code · Whole file → `.plumb.json` · Whole workspace → backup.
</details>

---

## 🤖 Use it with Claude and other AI assistants (MCP)

PlumbWS comes with an **[MCP server](mcp/README.md)**. Claude (Claude Code, Claude Desktop) or any other MCP-capable assistant can then work inside your workspace: read and write notes, draw diagrams from code, make flashcards and quiz you, and plan with boards and courses. The app picks up the changes a few seconds later.

```bash
cd plumbWs/mcp && npm install --omit=dev
```

```bash
claude mcp add plumbws --scope user -- node "$HOME/plumbWs/mcp/dist/plumbws-mcp.mjs"
```

(On Windows, use the full path, for example `node C:\Users\you\plumbWs\mcp\dist\plumbws-mcp.mjs`.)

Then just ask:

> 💬 *"Make me a project for learning embedded Linux, with a page per topic, a diagram and flashcards on each, and a 4-week board."*
> 💬 *"Quiz me on my due flashcards."*

<details>
<summary><b>What can it do?</b> (23 tools, 2 prompts)</summary>

| Area | Tools |
|---|---|
| Documents | `workspace_overview`, `list_documents`, `search`, `read_document`, `create_document`, `update_document`, `move_to_trash` |
| Projects | `list_projects`, `create_project` (pages + sub-pages in one go) |
| Diagrams | `diagram_syntax`, `render_diagram` (returns a PNG preview the AI can see), `add_diagram`, `update_diagram` |
| Study | `list_flashcards`, `add_flashcards`, `grade_flashcard`, `list_courses`, `create_course`, `mark_lesson` |
| Planning | `list_boards`, `create_board`, `add_task`, `update_task` |
| Prompts | `study-plan` (topic → full study project) · `quiz-me` (interactive flashcard quiz) |

Everything stays local. Nothing is permanently deleted, and the previous state is backed up before every AI change.
Setup for Claude Desktop, Cursor, VS Code and others is in **[mcp/README.md](mcp/README.md)**.
</details>

---

## 💾 Where is my data?

| | Desktop app | Browser version |
|---|---|---|
| Saved to | **`Documents/PlumbWS`** in your home folder (you can change it) | the browser's local storage |
| Format | `PlumbWS-workspace.json` + a **Markdown copy of every document** + 7 daily backups | same, if you pick a sync folder |
| Internet needed | never (except optional Claude AI) | never |

### Choose or change your folder

In the sidebar click **Saved to folder → Change folder…** and pick any folder.
If a PlumbWS workspace is already there, it is **merged** in.

### Use your work on several computers (Google Drive, Dropbox, OneDrive…)

1. Choose a folder that is synced by your cloud app (for example inside your Google Drive folder).
2. On the other computer, install PlumbWS and choose **the same folder**.
3. Each computer picks up the other's changes when you switch back to the PlumbWS window.
   If the same file was edited on both, the most recent edit wins. Deleting a file doesn't delete it on the other computer.

> Ubuntu has no official Google Drive app — use a free sync tool such as [rclone](https://rclone.org) or [Insync](https://www.insynchq.com), or the GNOME *Online Accounts* Google Drive integration.

---

## 🧩 The diagram language

One statement per line. `//` starts a comment. Options go in `[ ]`. Open the **Diagram guide** in the app for live examples.

<details open>
<summary><b>Flow chart</b></summary>

```text
direction down
Start [shape: oval, icon: flag, color: green]
Study the chapter [icon: book-open]
Understood? [shape: diamond]
Done [shape: oval, icon: check]

Start > Study the chapter > Understood?
Understood? > Done: yes
Understood? > Study the chapter: no
```

Shapes: `rectangle oval circle diamond cylinder document ellipse hexagon parallelogram star trapezoid triangle`
Arrows: `>` `<` `<>` `-` (line) `--` (dashed) `-->` (dashed arrow) · `A > B, C` branches · `A > B: label [color: red]`
</details>

<details>
<summary><b>Architecture</b></summary>

```text
direction right
Users [icon: users]
Cloud [icon: cloud, color: blue] {
  API [icon: server]
  DB [icon: database]
}
Users > API: HTTPS
API > DB
```
</details>

<details>
<summary><b>Sequence</b></summary>

```text
autoNumber on
Student [icon: user] > App [icon: monitor]: Open course
App > Server: GET /lessons
activate Server
alt [label: cached] {
  Server --> App: Cached lessons
} else [label: fresh] {
  Server --> App: Lessons
}
deactivate Server
```
Blocks: `opt`, `loop`, `alt … else`, `par … and`, `break`.
</details>

<details>
<summary><b>ERD (database)</b></summary>

```text
notation crows-foot
users [icon: user] {
  id int pk
  teamId int fk
}
teams { id int pk }
users.teamId > teams.id
```
Relations: `>` many-to-one · `<` one-to-many · `-` one-to-one · `<>` many-to-many.
</details>

<details>
<summary><b>BPMN swimlanes</b></summary>

```text
Shop [color: blue] {
  Customer { Start [type: event], Place order }
  Store { Ship order, End [type: event] }
}
Start > Place order > Ship order > End
```
</details>

<details>
<summary><b>Settings for any diagram</b></summary>

```text
title My diagram
direction right            // down | up | left | right
colorMode pastel           // pastel | bold | outline
styleMode shadow           // plain | shadow | watercolor
typeface clean             // clean | rough | mono
connectorStyle elbow       // elbow | straight | arc
colors auto                // auto (colorful) | plain
legend [position: bottom] { [color: red, label: Error] }
```
</details>

---

## ⌨️ Shortcuts

| Keys | Action |
|---|---|
| <kbd>Ctrl</kbd> + <kbd>K</kbd> | Quick open / commands |
| <kbd>Ctrl</kbd> + <kbd>J</kbd> | New diagram as code |
| <kbd>Ctrl</kbd> + <kbd>E</kbd> | Export |
| <kbd>Ctrl</kbd> + <kbd>S</kbd> | Save now (saving is automatic) |
| <kbd>/</kbd> | Command menu in a document (`/toc`, `/flashcard`, `/ai`, `/table` …) |
| <kbd>[[</kbd> | Link to another file |
| <kbd>Space</kbd>, <kbd>1</kbd>–<kbd>4</kbd> | Show answer / grade a flashcard |
| <kbd>←</kbd> <kbd>→</kbd>, <kbd>Esc</kbd> | Move through slides / exit |

---

## 🐧 Ubuntu versions

| Ubuntu | Status | Notes |
|---|---|---|
| **24.04 LTS** | ✅ **Tested** (24.04.5) | Works out of the box with `./install-desktop.sh` |
| 26.04 LTS / 25.x / 24.10 | 👍 Expected to work | Same setup as 24.04: the installer offers the AppArmor sandbox rule |
| 22.04 LTS | 👍 Expected to work | The installer unpacks the AppImage, so `libfuse2` isn't required |
| 20.04 and older | ⚠️ Not supported | Use the browser version |
| Other Linux (Debian, Mint, Fedora…) | 👍 Likely | Any x86_64 distro with a desktop should work |

Your notes are plain files, so they move with you across versions — just keep `~/Documents/PlumbWS` (or your chosen folder).

---

## ❓ FAQ & troubleshooting

<details>
<summary><b>The app doesn't start on Ubuntu 23.10+ ("SUID sandbox helper" / "namespace" error)</b></summary>

Newer Ubuntu restricts the sandbox that Chromium-based apps use. Re-run `./install-desktop.sh` and answer **Y**
to add the AppArmor rule for PlumbWS only, or answer **n** to start it with `--no-sandbox`.
</details>

<details>
<summary><b>I can't find the icon in the app menu</b></summary>

Log out and back in once, or run `update-desktop-database ~/.local/share/applications`.
</details>

<details>
<summary><b>How do I move my work from the browser version to the app?</b></summary>

In the browser: **Backup & import → Back up everything**. In the app's welcome window: **Import backup file**.
(Or point both at the same sync folder.)
</details>

<details>
<summary><b>How do I delete a file?</b></summary>

Use the file's **⋯** menu → **Move to trash** or **Delete forever**. The **Trash** in the sidebar lets you restore or empty it.
</details>

<details>
<summary><b>Is my data sent anywhere?</b></summary>

No. PlumbWS never uploads anything. The only exception is if **you** turn on Claude AI — then the text you send to the AI goes to Anthropic.
</details>

---

## 🏗 How it is built

```mermaid
flowchart LR
  UI["React UI<br/>(dashboard, editor, study, boards)"] --> DOC["Tiptap<br/>documents"]
  UI --> CANVAS["Excalidraw<br/>canvas"]
  UI --> DSL["Diagram engine<br/>(parser + dagre layout → SVG)"]
  UI --> DB[("IndexedDB<br/>via Dexie")]
  DB --> SYNC["Folder sync<br/>JSON + Markdown + backups"]
  SYNC --> DISK[("~/Documents/PlumbWS")]
  ELECTRON["Electron shell<br/>(app:// + safe file bridge)"] -.hosts.-> UI
  ELECTRON --> DISK
  AI["Claude / any MCP client"] --> MCP["PlumbWS MCP server<br/>(mcp/)"]
  MCP --> DISK
```

```
src/
  dsl/          diagram-as-code language: parser, layout, renderers (flowchart, architecture, ERD, sequence, BPMN)
  components/   editor parts: document, canvas, smart bar, symbols, export, AI, history, presenter…
  pages/        dashboard, file editor, study, courses, projects, boards, graph
  lib/          database, sync, spaced repetition, templates, symbols, markdown export, AI
electron/       desktop app (main process + preload bridge)
scripts/        icon generation
mcp/          MCP server so AI assistants can use PlumbWS (bundled in mcp/dist)
install-desktop.sh   Ubuntu installer
```

**Tech:** React 18 · TypeScript · Vite · Electron · Excalidraw · Tiptap · Dexie · dagre · Lucide icons.

---

## 🗺 Roadmap

- [x] Windows and macOS builds
- [ ] Signed Windows installer and notarized macOS app
- [ ] Real-time sync between devices without a cloud folder
- [ ] More diagram types (mind maps, Gantt as code, class diagrams)
- [ ] PDF import and annotation
- [ ] Plugin system for custom symbol packs

Ideas and pull requests are very welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).

---

## 🙏 Credits

PlumbWS stands on great open-source work:
[Excalidraw](https://github.com/excalidraw/excalidraw) (MIT) ·
[Tiptap](https://github.com/ueberdosis/tiptap) (MIT) ·
[Lucide](https://github.com/lucide-icons/lucide) (ISC) ·
[dagre](https://github.com/dagrejs/dagre) (MIT) ·
[Dexie.js](https://github.com/dexie/Dexie.js) (Apache-2.0) ·
[Electron](https://github.com/electron/electron) (MIT) ·
[React](https://github.com/facebook/react) (MIT).
Product names mentioned (Raspberry Pi, Arduino, ESP32, Jetson, Eraser…) belong to their owners and are used only to describe compatibility or inspiration.

## 📄 License

[MIT](LICENSE) © 2026 Abdelrahman Abdellatif — free to use, share and improve.

<div align="center">

**If PlumbWS helps you, give it a ⭐ and share it!**

</div>
