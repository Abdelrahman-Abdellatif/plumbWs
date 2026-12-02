/**
 * PlumbWS MCP server.
 *
 * Lets Claude (Claude Code, Claude Desktop) and any other MCP client work with your
 * PlumbWS workspace: read and write notes, draw diagrams from code, make flashcards
 * and quiz you, plan with boards and courses. Everything stays on your computer:
 * the server only reads and writes your PlumbWS data folder.
 *
 * Run:  node mcp/dist/plumbws-mcp.mjs          (stdio)
 * Env:  PLUMBWS_DIR=/path/to/folder            (optional, default: the folder the app uses)
 */
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { renderDiagram, SYNTAX_HELP, EXAMPLES } from "../../src/dsl/index";
import { docToMarkdown, docToText } from "../../src/lib/markdown";
import { markdownToDoc, DIAGRAM_TYPES, type DiagramType } from "./mdToDoc";
import {
  contentOf,
  dataDir,
  findBoard,
  findCourse,
  findFile,
  findFolder,
  findProject,
  folderPath,
  load,
  mutate,
  uid,
  type Workspace,
} from "./store";

const VERSION = "0.3.0";
const DAY = 86_400_000;

/* ---------------- helpers ---------------- */

type Content = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string };
const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });
const fail = (e: unknown) => ({ content: [{ type: "text" as const, text: "Error: " + ((e as any)?.message ?? String(e)) }], isError: true });
/** Wraps a handler so thrown errors come back as readable tool errors. */
const safe =
  <A>(fn: (a: A) => Promise<any> | any) =>
  async (a: A) => {
    try {
      return await fn(a);
    } catch (e) {
      return fail(e);
    }
  };

const date = (t?: number) => (t ? new Date(t).toISOString().slice(0, 16).replace("T", " ") : "—");
const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

function convert(ws: Workspace, md: string) {
  return markdownToDoc(md, {
    newId: uid,
    resolveLink: (title) => ws.files.find((f) => !f.archived && norm(f.title ?? "") === norm(title))?.id ?? null,
  });
}

function where(ws: Workspace, f: any) {
  if (f.projectId) {
    const p = ws.projects.find((x) => x.id === f.projectId);
    return `project "${p?.title ?? "?"}"`;
  }
  const fp = folderPath(ws, f.folderId);
  return fp ? `folder "${fp}"` : "no folder";
}

function fileLine(ws: Workspace, f: any) {
  return `- ${f.title || "Untitled"}  (id: ${f.id}, ${where(ws, f)}, updated ${date(f.updatedAt)}${f.favorite ? ", ★" : ""}${f.archived ? ", in trash" : ""})`;
}

/** Same rule as the app: any line "question :: answer" in a document is a flashcard. */
function extractCards(doc: any): { front: string; back: string }[] {
  const out: { front: string; back: string }[] = [];
  const textOf = (n: any): string =>
    n.type === "text" ? n.text ?? "" : n.type === "hardBreak" ? "\n" : n.type === "wikilink" ? n.attrs?.title ?? "" : (n.content ?? []).map(textOf).join("");
  const walk = (n: any) => {
    if (["paragraph", "heading"].includes(n.type)) {
      for (const line of textOf(n).split("\n")) {
        const i = line.indexOf("::");
        if (i > 0) {
          const front = line.slice(0, i).trim();
          const back = line.slice(i + 2).trim();
          if (front && back) out.push({ front, back });
        }
      }
      return;
    }
    (n.content ?? []).forEach(walk);
  };
  if (doc) walk(doc);
  return out;
}

const newCard = (fileId: string, front: string, back: string, source: "doc" | "manual") => ({
  id: uid(),
  fileId,
  front,
  back,
  source,
  key: norm(front),
  createdAt: Date.now(),
  due: Date.now(),
  interval: 0,
  ease: 2.5,
  reps: 0,
  lapses: 0,
});

/** Adds/updates the deck of a file from its document (the app does the same when you edit). */
function syncCards(ws: Workspace, fileId: string, doc: any) {
  const existing = new Map(ws.cards.filter((c) => c.fileId === fileId && c.source === "doc").map((c) => [c.key, c]));
  let added = 0;
  for (const f of extractCards(doc)) {
    const c = existing.get(norm(f.front));
    if (c) {
      if (c.back !== f.back) Object.assign(c, { back: f.back, front: f.front, lastReview: c.lastReview ?? c.createdAt });
    } else {
      ws.cards.push(newCard(fileId, f.front, f.back, "doc"));
      existing.set(norm(f.front), ws.cards[ws.cards.length - 1]);
      added++;
    }
  }
  return added;
}

/** SM-2 scheduling, identical to the app's Study page. */
function schedule(c: any, g: "again" | "hard" | "good" | "easy", now = Date.now()) {
  let { interval, ease, reps, lapses } = c;
  if (g === "again") return { reps: 0, interval: 0, lapses: lapses + 1, ease: Math.max(1.3, ease - 0.2), due: now + 60_000, lastReview: now };
  const q = g === "hard" ? 3 : g === "good" ? 4 : 5;
  reps += 1;
  if (reps === 1) interval = g === "easy" ? 3 : 1;
  else if (reps === 2) interval = g === "hard" ? 3 : g === "good" ? 6 : 8;
  else interval = Math.round(interval * ease * (g === "hard" ? 0.8 : g === "easy" ? 1.3 : 1));
  interval = Math.max(1, interval);
  ease = Math.max(1.3, ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  return { reps, interval, ease, due: now + interval * DAY, lastReview: now };
}

function touch(ws: Workspace, f: any, doc?: any) {
  f.updatedAt = Date.now();
  if (doc) f.excerpt = docToText(doc).slice(0, 600);
}

function nextOrder(ws: Workspace, projectId: string, parentPageId: string | null) {
  const sibs = ws.files.filter((f) => f.projectId === projectId && (f.parentPageId ?? null) === parentPageId && !f.archived);
  return sibs.reduce((m, f) => Math.max(m, (f.order ?? 0) + 1), 0);
}

let resvg: any = undefined;
async function svgToPng(svg: string, width: number): Promise<string | null> {
  if (resvg === undefined) {
    try {
      resvg = (await import("@resvg/resvg-js")).Resvg;
    } catch {
      resvg = null;
    }
  }
  if (!resvg) return null;
  const png = new resvg(svg, { fitTo: { mode: "width", value: Math.min(1600, Math.max(400, Math.round(width * 1.5))) }, font: { loadSystemFonts: true } })
    .render()
    .asPng();
  return Buffer.from(png).toString("base64");
}

function docMarkdown(ws: Workspace, f: any) {
  const c = ws.contents.find((x) => x.id === f.id);
  const body = c ? docToMarkdown(c.doc, c.diagrams ?? []) : "";
  // diagrams that live in the file but are not embedded in the text
  const embedded = new Set<string>();
  const walk = (n: any) => (n.type === "diagramEmbed" && embedded.add(n.attrs?.id), (n.content ?? []).forEach(walk));
  if (c?.doc) walk(c.doc);
  const loose = (c?.diagrams ?? []).filter((d: any) => !embedded.has(d.id));
  const extra = loose.length
    ? "\n\n## Diagrams (not placed in the text)\n\n" + loose.map((d: any) => `**${d.name}** (id: ${d.id})\n\n\`\`\`plumb-${d.type}\n${d.code.trim()}\n\`\`\``).join("\n\n")
    : "";
  const canvasCount = (c?.canvas?.elements ?? []).filter((e: any) => !e.isDeleted).length;
  return { body: body + extra, canvasCount, diagrams: c?.diagrams ?? [] };
}

/* ---------------- server ---------------- */

const server = new McpServer(
  { name: "plumbws", title: "PlumbWS", version: VERSION },
  {
    instructions: `PlumbWS is the user's free, offline workspace for notes, diagrams, planning and studying.
Documents are Markdown here. Special syntax:
- \`\`\`plumb-flowchart / plumb-architecture / plumb-sequence / plumb-erd / plumb-bpmn code blocks become live diagrams (call diagram_syntax first, check with render_diagram).
- A line "question :: answer" becomes a flashcard for spaced repetition.
- [[Page title]] links to another document. A line [toc] inserts a table of contents.
Projects hold a tree of pages (sub-pages via parent_page). Boards are Kanban/timeline task lists. Courses are ordered lessons.
Find things with search or list_documents before creating duplicates. Prefer append mode when adding to existing notes.
The PlumbWS app picks up changes within a few seconds.`,
  }
);

/* ---------- overview ---------- */

server.registerTool(
  "workspace_overview",
  {
    title: "Workspace overview",
    description: "Start here. Shows where the PlumbWS data folder is, and lists folders, projects, boards, courses, recent documents and how many flashcards are due.",
    inputSchema: {},
    annotations: { readOnlyHint: true },
  },
  safe(() => {
    const ws = load();
    const live = ws.files.filter((f) => !f.archived);
    const now = Date.now();
    const recent = [...live].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)).slice(0, 10);
    const due = ws.cards.filter((c) => c.due <= now && live.some((f) => f.id === c.fileId)).length;
    const lines = [
      `PlumbWS data folder: ${dataDir()}`,
      `Last saved: ${date(ws.savedAt)} by ${ws.device === "mcp-server" ? "this MCP server" : "the PlumbWS app"}`,
      `${live.length} documents (${ws.files.length - live.length} in trash), ${ws.cards.length} flashcards (${due} due now)`,
      "",
      `Folders: ${ws.folders.map((f) => folderPath(ws, f.id)).sort().join(", ") || "none"}`,
      `Projects: ${ws.projects.map((p) => `"${p.title}" (${live.filter((f) => f.projectId === p.id).length} pages, id ${p.id})`).join(", ") || "none"}`,
      `Boards: ${ws.boards.map((b) => `"${b.title}" (${b.tasks.length} tasks, id ${b.id})`).join(", ") || "none"}`,
      `Courses: ${ws.courses.map((c) => `"${c.title}" (${c.lessons.filter((l: any) => l.done).length}/${c.lessons.length} done, id ${c.id})`).join(", ") || "none"}`,
      "",
      "Recently edited:",
      ...recent.map((f) => fileLine(ws, f)),
    ];
    return text(lines.join("\n"));
  })
);

/* ---------- documents ---------- */

server.registerTool(
  "list_documents",
  {
    title: "List documents",
    description: "Lists documents, newest first. Filter by folder path, project, favorites or trash.",
    inputSchema: {
      folder: z.string().optional().describe('Folder name or path like "School/Physics"'),
      project: z.string().optional().describe("Project title or id"),
      favorites_only: z.boolean().optional(),
      trash: z.boolean().optional().describe("true = list only documents in the trash"),
      limit: z.number().int().min(1).max(500).optional().describe("Default 50"),
    },
    annotations: { readOnlyHint: true },
  },
  safe(({ folder, project, favorites_only, trash, limit }) => {
    const ws = load();
    let list = ws.files.filter((f) => !!f.archived === !!trash);
    if (folder) {
      const fo = findFolder(ws, folder, false);
      const ids = new Set([fo.id]);
      let grew = true;
      while (grew) {
        grew = false;
        for (const x of ws.folders) if (x.parentId && ids.has(x.parentId) && !ids.has(x.id)) (ids.add(x.id), (grew = true));
      }
      list = list.filter((f) => ids.has(f.folderId));
    }
    if (project) {
      const p = findProject(ws, project);
      list = list.filter((f) => f.projectId === p.id);
    }
    if (favorites_only) list = list.filter((f) => f.favorite);
    list.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
    const n = limit ?? 50;
    return text(list.length ? `${list.length} document(s):\n` + list.slice(0, n).map((f) => fileLine(ws, f)).join("\n") + (list.length > n ? `\n…and ${list.length - n} more` : "") : "No documents found.");
  })
);

server.registerTool(
  "search",
  {
    title: "Search notes",
    description: "Full-text search over all document titles, text, diagram code and flashcards. Returns matching documents with snippets.",
    inputSchema: {
      query: z.string().min(1),
      include_trash: z.boolean().optional(),
      limit: z.number().int().min(1).max(100).optional().describe("Default 20"),
    },
    annotations: { readOnlyHint: true },
  },
  safe(({ query, include_trash, limit }) => {
    const ws = load();
    const words = norm(query).split(" ").filter(Boolean);
    const hits: { f: any; score: number; snip: string }[] = [];
    for (const f of ws.files) {
      if (f.archived && !include_trash) continue;
      const c = ws.contents.find((x) => x.id === f.id);
      const body = (c ? docToText(c.doc) : f.excerpt ?? "") + "\n" + (c?.diagrams ?? []).map((d: any) => d.name + "\n" + d.code).join("\n");
      const hay = (f.title + "\n" + body).toLowerCase();
      if (!words.every((w) => hay.includes(w))) continue;
      const score = words.reduce((s, w) => s + (f.title.toLowerCase().includes(w) ? 10 : 0) + hay.split(w).length - 1, 0);
      const at = body.toLowerCase().indexOf(words[0]);
      const snip = at >= 0 ? body.slice(Math.max(0, at - 80), at + 160).replace(/\s+/g, " ").trim() : body.slice(0, 160).replace(/\s+/g, " ");
      hits.push({ f, score, snip });
    }
    hits.sort((a, b) => b.score - a.score);
    const n = limit ?? 20;
    if (!hits.length) return text(`Nothing matches "${query}".`);
    return text(hits.slice(0, n).map((h) => `${fileLine(ws, h.f)}\n    …${h.snip}…`).join("\n"));
  })
);

server.registerTool(
  "read_document",
  {
    title: "Read document",
    description: "Returns a document as Markdown (diagrams as ```plumb-<type> blocks, flashcards as 'q :: a' lines), with its id, place and dates.",
    inputSchema: { document: z.string().describe("Document id or title") },
    annotations: { readOnlyHint: true },
  },
  safe(({ document }) => {
    const ws = load();
    const f = findFile(ws, document);
    const { body, canvasCount } = docMarkdown(ws, f);
    const cards = ws.cards.filter((c) => c.fileId === f.id).length;
    const children = ws.files.filter((x) => x.parentPageId === f.id && !x.archived);
    const head = [
      `Title: ${f.title}`,
      `Id: ${f.id}`,
      `Place: ${where(ws, f)}${f.parentPageId ? `, sub-page of "${ws.files.find((x) => x.id === f.parentPageId)?.title ?? "?"}"` : ""}`,
      `Updated: ${date(f.updatedAt)}${f.archived ? " (in trash)" : ""}`,
      `Flashcards: ${cards}   Canvas drawings: ${canvasCount} element(s)`,
      children.length ? `Sub-pages: ${children.map((x) => `"${x.title}" (${x.id})`).join(", ")}` : "",
    ].filter(Boolean);
    return text(head.join("\n") + "\n\n---\n\n" + body);
  })
);

server.registerTool(
  "create_document",
  {
    title: "Create document",
    description:
      "Creates a new document from Markdown. Put it in a folder (created if missing) or in a project (optionally under a parent page). ```plumb-<type> blocks become diagrams and 'q :: a' lines become flashcards.",
    inputSchema: {
      title: z.string().min(1),
      markdown: z.string().describe("Body in Markdown. Do not repeat the title as a # heading."),
      folder: z.string().optional().describe('Folder path like "School/Physics" (created if missing)'),
      project: z.string().optional().describe("Project title or id to add this page to"),
      parent_page: z.string().optional().describe("Parent page (id or title) inside the project, for sub-pages"),
      layout: z.enum(["doc", "both", "canvas"]).optional().describe("doc = text only (default), both = text + canvas, canvas = drawing only"),
      favorite: z.boolean().optional(),
    },
  },
  safe(({ title, markdown, folder, project, parent_page, layout, favorite }) =>
    mutate((ws) => {
      const { doc, diagrams } = convert(ws, markdown);
      const id = uid();
      const now = Date.now();
      let projectId: string | null = null;
      let parentPageId: string | null = null;
      let folderId: string | null = null;
      if (project) {
        projectId = findProject(ws, project).id;
        if (parent_page) {
          const parent = findFile(ws, parent_page);
          if (parent.projectId !== projectId) throw new Error(`"${parent.title}" is not a page of that project`);
          parentPageId = parent.id;
        }
        const p = ws.projects.find((x) => x.id === projectId);
        p.updatedAt = now;
      } else if (folder) folderId = findFolder(ws, folder, true).id;
      ws.files.push({
        id,
        title,
        folderId,
        favorite: !!favorite,
        archived: false,
        createdAt: now,
        updatedAt: now,
        layout: layout ?? "doc",
        excerpt: docToText(doc).slice(0, 600),
        projectId,
        parentPageId,
        order: projectId ? nextOrder(ws, projectId, parentPageId) : 0,
      });
      ws.contents.push({ id, doc, canvas: { elements: [], files: {} }, diagrams });
      const cards = syncCards(ws, id, doc);
      return text(
        `Created "${title}" (id: ${id}) in ${projectId ? `project "${ws.projects.find((p) => p.id === projectId)?.title}"` : folderId ? `folder "${folderPath(ws, folderId)}"` : "your documents"}.` +
          (diagrams.length ? ` ${diagrams.length} diagram(s).` : "") +
          (cards ? ` ${cards} flashcard(s).` : "")
      );
    })
  )
);

server.registerTool(
  "update_document",
  {
    title: "Update document",
    description:
      "Changes a document: replace its whole text, append or prepend Markdown, rename it, move it, or set favorite. Replacing keeps canvas drawings. Read the document first when replacing.",
    inputSchema: {
      document: z.string().describe("Document id or title"),
      markdown: z.string().optional(),
      mode: z.enum(["append", "prepend", "replace"]).optional().describe("How to use markdown. Default: append"),
      title: z.string().optional().describe("New title"),
      folder: z.string().optional().describe('Move into this folder path ("" = no folder). Takes it out of its project.'),
      favorite: z.boolean().optional(),
    },
  },
  safe(({ document, markdown, mode, title, folder, favorite }) =>
    mutate((ws) => {
      const f = findFile(ws, document);
      const c = contentOf(ws, f.id);
      const did: string[] = [];
      if (markdown !== undefined) {
        const { doc, diagrams } = convert(ws, markdown);
        const m = mode ?? "append";
        if (m === "replace") {
          // keep diagrams that the new text still embeds by id; drop the rest of the old text
          c.doc = doc;
          c.diagrams = [...(c.diagrams ?? []).filter((d: any) => JSON.stringify(doc).includes(`"id":"${d.id}"`)), ...diagrams];
        } else {
          const old = (c.doc?.content ?? []).filter((n: any) => !(n.type === "paragraph" && !n.content?.length));
          c.doc = { type: "doc", content: m === "append" ? [...old, ...(doc.content ?? [])] : [...(doc.content ?? []), ...old] };
          c.diagrams = [...(c.diagrams ?? []), ...diagrams];
        }
        did.push(`${m}ed text`);
        const added = syncCards(ws, f.id, c.doc);
        if (added) did.push(`${added} new flashcard(s)`);
        if (diagrams.length) did.push(`${diagrams.length} diagram(s)`);
      }
      if (title) (f.title = title), did.push("renamed");
      if (favorite !== undefined) (f.favorite = favorite), did.push(favorite ? "starred" : "unstarred");
      if (folder !== undefined) {
        f.folderId = folder.trim() ? findFolder(ws, folder, true).id : null;
        f.projectId = null;
        f.parentPageId = null;
        did.push(`moved to ${folder.trim() ? `"${folderPath(ws, f.folderId)}"` : "no folder"}`);
      }
      if (!did.length) throw new Error("Nothing to change: pass markdown, title, folder or favorite.");
      touch(ws, f, c.doc);
      return text(`Updated "${f.title}" (${f.id}): ${did.join(", ")}.`);
    })
  )
);

server.registerTool(
  "move_to_trash",
  {
    title: "Move to trash / restore",
    description: "Moves a document to the PlumbWS trash (it can be restored), or restores it with restore=true. Nothing is permanently deleted.",
    inputSchema: { document: z.string(), restore: z.boolean().optional() },
    annotations: { destructiveHint: false, idempotentHint: true },
  },
  safe(({ document, restore }) =>
    mutate((ws) => {
      const f = findFile(ws, document);
      f.archived = !restore;
      touch(ws, f);
      return text(restore ? `Restored "${f.title}".` : `Moved "${f.title}" to the trash. Restore it any time from Trash in the app.`);
    })
  )
);

/* ---------- projects ---------- */

server.registerTool(
  "list_projects",
  {
    title: "List projects",
    description: "Lists projects with their page trees (pages and sub-pages in order).",
    inputSchema: { project: z.string().optional().describe("Only this project (title or id)") },
    annotations: { readOnlyHint: true },
  },
  safe(({ project }) => {
    const ws = load();
    const list = project ? [findProject(ws, project)] : ws.projects;
    if (!list.length) return text("No projects yet. Use create_project.");
    const out: string[] = [];
    for (const p of list) {
      out.push(`# ${p.title}  (id: ${p.id})${p.description ? `\n${p.description}` : ""}`);
      const pages = ws.files.filter((f) => f.projectId === p.id && !f.archived);
      const tree = (parent: string | null, depth: number) => {
        for (const f of pages.filter((x) => (x.parentPageId ?? null) === parent).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))) {
          out.push(`${"  ".repeat(depth)}- ${f.title}  (id: ${f.id})`);
          tree(f.id, depth + 1);
        }
      };
      tree(null, 0);
      if (!pages.length) out.push("(no pages yet)");
      out.push("");
    }
    return text(out.join("\n"));
  })
);

server.registerTool(
  "create_project",
  {
    title: "Create project",
    description:
      "Creates a project (a space with a tree of pages). Optionally creates its pages at once: each page has a title, Markdown and optional children (sub-pages). A [toc] line in a page shows a table of contents.",
    inputSchema: {
      title: z.string().min(1),
      description: z.string().optional(),
      pages: z
        .array(
          z.object({
            title: z.string(),
            markdown: z.string().optional(),
            children: z.array(z.object({ title: z.string(), markdown: z.string().optional() })).optional(),
          })
        )
        .optional(),
    },
  },
  safe(({ title, description, pages }) =>
    mutate((ws) => {
      if (ws.projects.some((p) => norm(p.title) === norm(title))) throw new Error(`A project called "${title}" already exists.`);
      const now = Date.now();
      const p = { id: uid(), title, description: description ?? "", createdAt: now, updatedAt: now };
      ws.projects.push(p);
      let count = 0;
      const add = (pg: { title: string; markdown?: string }, parent: string | null, order: number) => {
        const { doc, diagrams } = convert(ws, pg.markdown ?? "");
        const id = uid();
        ws.files.push({
          id,
          title: pg.title,
          folderId: null,
          favorite: false,
          archived: false,
          createdAt: now,
          updatedAt: now,
          layout: "doc",
          excerpt: docToText(doc).slice(0, 600),
          projectId: p.id,
          parentPageId: parent,
          order,
        });
        ws.contents.push({ id, doc, canvas: { elements: [], files: {} }, diagrams });
        syncCards(ws, id, doc);
        count++;
        return id;
      };
      (pages ?? []).forEach((pg, i) => {
        const id = add(pg, null, i);
        (pg.children ?? []).forEach((ch, j) => add(ch, id, j));
      });
      return text(`Created project "${title}" (id: ${p.id})${count ? ` with ${count} page(s)` : ""}.`);
    })
  )
);

/* ---------- diagrams ---------- */

const typeEnum = z.enum(DIAGRAM_TYPES as unknown as [DiagramType, ...DiagramType[]]);

server.registerTool(
  "diagram_syntax",
  {
    title: "Diagram language guide",
    description: "Explains the PlumbWS diagram-as-code language for one diagram type (or all), with a full example. Read this before writing diagram code.",
    inputSchema: { type: typeEnum.optional() },
    annotations: { readOnlyHint: true },
  },
  safe(({ type }) => {
    const types = type ? [type] : [...DIAGRAM_TYPES];
    return text(
      types.map((t) => `## ${t}\n\nSYNTAX\n${SYNTAX_HELP[t]}\n\nEXAMPLE\n\`\`\`plumb-${t}\n${EXAMPLES[t].trim()}\n\`\`\``).join("\n\n") +
        "\n\nComments start with //. Put diagrams in documents as ```plumb-<type> code blocks, or use add_diagram."
    );
  })
);

server.registerTool(
  "render_diagram",
  {
    title: "Render diagram",
    description: "Renders diagram code to check it and to see the result. Returns an image (PNG) plus any syntax error with its line number. Does not save anything.",
    inputSchema: {
      type: typeEnum,
      code: z.string(),
      dark: z.boolean().optional(),
      format: z.enum(["png", "svg"]).optional().describe("png (default) returns an image; svg returns the SVG markup"),
    },
    annotations: { readOnlyHint: true },
  },
  safe(async ({ type, code, dark, format }) => {
    const r = renderDiagram(type, code, !!dark);
    if (r.error) return { content: [{ type: "text", text: `Diagram error${r.error.line ? ` on line ${r.error.line}` : ""}: ${r.error.message}` }], isError: true };
    if (format === "svg") return text(r.svg);
    const png = await svgToPng(r.svg, r.width);
    const out: Content[] = [{ type: "text", text: `OK: ${type} diagram, ${Math.round(r.width)}×${Math.round(r.height)}.` }];
    if (png) out.push({ type: "image", data: png, mimeType: "image/png" });
    else out.push({ type: "text", text: "(PNG preview needs @resvg/resvg-js — run `npm install` in the mcp folder. SVG:)\n" + r.svg });
    return { content: out };
  })
);

server.registerTool(
  "add_diagram",
  {
    title: "Add diagram to document",
    description: "Checks diagram code and adds it to a document as a live diagram (editable in the app's code panel), placed at the end of the text.",
    inputSchema: {
      document: z.string().describe("Document id or title"),
      type: typeEnum,
      code: z.string(),
      name: z.string().optional(),
      heading: z.string().optional().describe("Optional heading to put above the diagram"),
    },
  },
  safe(({ document, type, code, name, heading }) => {
    const r = renderDiagram(type, code, false);
    if (r.error) throw new Error(`Diagram not added. ${r.error.line ? `Line ${r.error.line}: ` : ""}${r.error.message}`);
    return mutate((ws) => {
      const f = findFile(ws, document);
      const c = contentOf(ws, f.id);
      const id = uid();
      const dname = name || code.match(/^\s*title\s+(.+)$/m)?.[1]?.trim() || `Diagram ${(c.diagrams?.length ?? 0) + 1}`;
      c.diagrams.push({ id, name: dname, type, code });
      const content = (c.doc?.content ?? []).filter((n: any) => !(n.type === "paragraph" && !n.content?.length));
      if (heading) content.push({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: heading }] });
      content.push({ type: "diagramEmbed", attrs: { id } }, { type: "paragraph" });
      c.doc = { type: "doc", content };
      touch(ws, f, c.doc);
      return text(`Added ${type} diagram "${dname}" (id: ${id}) to "${f.title}".`);
    });
  })
);

server.registerTool(
  "update_diagram",
  {
    title: "Update diagram",
    description: "Replaces the code (and optionally the name) of an existing diagram in a document. read_document shows diagram ids.",
    inputSchema: { document: z.string(), diagram: z.string().describe("Diagram id or name"), code: z.string(), name: z.string().optional() },
  },
  safe(({ document, diagram, code, name }) =>
    mutate((ws) => {
      const f = findFile(ws, document);
      const c = contentOf(ws, f.id);
      const d = c.diagrams.find((x: any) => x.id === diagram) ?? c.diagrams.find((x: any) => norm(x.name) === norm(diagram));
      if (!d) throw new Error(`No diagram "${diagram}" in "${f.title}". Diagrams: ${c.diagrams.map((x: any) => `${x.name} (${x.id})`).join(", ") || "none"}`);
      const r = renderDiagram(d.type, code, false);
      if (r.error) throw new Error(`Not saved. ${r.error.line ? `Line ${r.error.line}: ` : ""}${r.error.message}`);
      d.code = code;
      if (name) d.name = name;
      touch(ws, f);
      return text(`Updated diagram "${d.name}" in "${f.title}".`);
    })
  )
);

/* ---------- flashcards ---------- */

server.registerTool(
  "list_flashcards",
  {
    title: "List flashcards",
    description: "Lists flashcards, by default the ones due for review now (to quiz the user). Filter by document.",
    inputSchema: {
      document: z.string().optional().describe("Only this deck (document id or title)"),
      due_only: z.boolean().optional().describe("Default true"),
      limit: z.number().int().min(1).max(200).optional().describe("Default 20"),
    },
    annotations: { readOnlyHint: true },
  },
  safe(({ document, due_only, limit }) => {
    const ws = load();
    const live = new Map(ws.files.filter((f) => !f.archived).map((f) => [f.id, f]));
    let cards = ws.cards.filter((c) => live.has(c.fileId));
    if (document) {
      const f = findFile(ws, document);
      cards = cards.filter((c) => c.fileId === f.id);
    }
    const now = Date.now();
    const total = cards.length;
    if (due_only !== false) cards = cards.filter((c) => c.due <= now);
    cards.sort((a, b) => a.due - b.due);
    const n = limit ?? 20;
    if (!cards.length) return text(total ? `No cards due right now (${total} in total). Come back later!` : "No flashcards yet. Add lines like 'question :: answer' to a document, or use add_flashcards.");
    return text(
      `${cards.length} card(s)${due_only !== false ? " due" : ""}:\n` +
        cards
          .slice(0, n)
          .map((c) => `- [${c.id}] Q: ${c.front}\n    A: ${c.back}\n    deck: ${live.get(c.fileId)?.title}, ${c.reps ? `reviewed ${c.reps}×, every ${c.interval} day(s)` : "new"}`)
          .join("\n") +
        "\n\nTo quiz: ask the question, let the user answer, then call grade_flashcard."
    );
  })
);

server.registerTool(
  "add_flashcards",
  {
    title: "Add flashcards",
    description: "Adds flashcards to a document (as 'question :: answer' lines under a Flashcards heading), so they show up in the Study page with spaced repetition.",
    inputSchema: {
      document: z.string().describe("Document id or title (the deck)"),
      cards: z.array(z.object({ question: z.string().min(1), answer: z.string().min(1) })).min(1),
      heading: z.string().optional().describe('Default "Flashcards"'),
    },
  },
  safe(({ document, cards, heading }) =>
    mutate((ws) => {
      const f = findFile(ws, document);
      const c = contentOf(ws, f.id);
      const content = (c.doc?.content ?? []).filter((n: any) => !(n.type === "paragraph" && !n.content?.length));
      const clean = (s: string) => s.replace(/\s*\n\s*/g, " ").replace(/::/g, ":").trim();
      const have = new Set(extractCards(c.doc).map((x) => norm(x.front)));
      const fresh = cards.filter((card) => !have.has(norm(clean(card.question))) && have.add(norm(clean(card.question))));
      if (!fresh.length) return text(`All ${cards.length} card(s) already exist in "${f.title}".`);
      const h = heading ?? "Flashcards";
      if (!content.some((n: any) => n.type === "heading" && docToText(n) === h)) content.push({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: h }] });
      for (const card of fresh) content.push({ type: "paragraph", content: [{ type: "text", text: `${clean(card.question)} :: ${clean(card.answer)}` }] });
      c.doc = { type: "doc", content };
      const added = syncCards(ws, f.id, c.doc);
      touch(ws, f, c.doc);
      return text(`Added ${added} new flashcard(s) to "${f.title}"${cards.length - fresh.length ? ` (${cards.length - fresh.length} already existed)` : ""}.`);
    })
  )
);

server.registerTool(
  "grade_flashcard",
  {
    title: "Grade flashcard",
    description: "Records how well the user remembered a card (again / hard / good / easy) and schedules its next review (SM-2), like the Study page.",
    inputSchema: { card_id: z.string(), grade: z.enum(["again", "hard", "good", "easy"]) },
  },
  safe(({ card_id, grade }) =>
    mutate((ws) => {
      const c = ws.cards.find((x) => x.id === card_id);
      if (!c) throw new Error(`No flashcard with id ${card_id}`);
      Object.assign(c, schedule(c, grade));
      return text(`Graded "${c.front}" as ${grade}. Next review: ${grade === "again" ? "in 1 minute" : `in ${c.interval} day(s) (${date(c.due).slice(0, 10)})`}.`);
    })
  )
);

/* ---------- boards ---------- */

const DEFAULT_COLUMNS = [
  { id: "todo", name: "To do", color: "#3b82f6" },
  { id: "doing", name: "In progress", color: "#f59e0b" },
  { id: "done", name: "Done", color: "#10b981" },
];
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const colOf = (b: any, ref?: string) => {
  if (!ref) return b.columns[0]?.id;
  const c = b.columns.find((x: any) => x.id === ref || norm(x.name) === norm(ref));
  if (!c) throw new Error(`No column "${ref}" on "${b.title}". Columns: ${b.columns.map((x: any) => x.name).join(", ")}`);
  return c.id;
};

server.registerTool(
  "list_boards",
  {
    title: "List boards and tasks",
    description: "Shows Kanban boards with their columns and tasks (priority, dates, linked document).",
    inputSchema: { board: z.string().optional().describe("Only this board (title or id)") },
    annotations: { readOnlyHint: true },
  },
  safe(({ board }) => {
    const ws = load();
    const list = board ? [findBoard(ws, board)] : ws.boards;
    if (!list.length) return text("No boards yet. Use create_board.");
    return text(
      list
        .map(
          (b) =>
            `# ${b.title}  (id: ${b.id})\n` +
            b.columns
              .map(
                (col: any) =>
                  `## ${col.name}\n` +
                  (b.tasks
                    .filter((t: any) => t.column === col.id)
                    .map(
                      (t: any) =>
                        `- ${t.title}  [${t.priority}] (task id: ${t.id})${t.start || t.due ? ` ${t.start ?? "…"} → ${t.due ?? "…"}` : ""}${t.fileId ? ` doc: ${ws.files.find((f) => f.id === t.fileId)?.title ?? "?"}` : ""}${t.notes ? `\n    ${t.notes.replace(/\n/g, "\n    ")}` : ""}`
                    )
                    .join("\n") || "(empty)")
              )
              .join("\n")
        )
        .join("\n\n")
    );
  })
);

server.registerTool(
  "create_board",
  {
    title: "Create board",
    description: "Creates a Kanban board (shown as columns or a timeline). Default columns: To do, In progress, Done. Optionally adds tasks at once.",
    inputSchema: {
      title: z.string().min(1),
      columns: z.array(z.string()).optional().describe("Column names, in order"),
      tasks: z
        .array(z.object({ title: z.string(), column: z.string().optional(), priority: z.enum(["low", "medium", "high"]).optional(), start: dateStr.optional(), due: dateStr.optional(), notes: z.string().optional() }))
        .optional(),
    },
  },
  safe(({ title, columns, tasks }) =>
    mutate((ws) => {
      const palette = ["#3b82f6", "#f59e0b", "#10b981", "#8b5cf6", "#ef4444", "#14b8a6", "#ec4899"];
      const now = Date.now();
      const b: any = {
        id: uid(),
        title,
        columns: columns?.length ? columns.map((n, i) => ({ id: uid(), name: n, color: palette[i % palette.length] })) : DEFAULT_COLUMNS.map((c) => ({ ...c })),
        tasks: [],
        createdAt: now,
        updatedAt: now,
      };
      for (const t of tasks ?? []) b.tasks.push({ id: uid(), title: t.title, notes: t.notes ?? "", column: colOf(b, t.column), priority: t.priority ?? "medium", start: t.start, due: t.due, createdAt: now });
      ws.boards.push(b);
      return text(`Created board "${title}" (id: ${b.id}) with ${b.tasks.length} task(s).`);
    })
  )
);

server.registerTool(
  "add_task",
  {
    title: "Add task",
    description: "Adds a task to a board. Dates make it show on the timeline view.",
    inputSchema: {
      board: z.string().describe("Board title or id"),
      title: z.string().min(1),
      column: z.string().optional().describe("Column name; default: first column"),
      priority: z.enum(["low", "medium", "high"]).optional(),
      start: dateStr.optional(),
      due: dateStr.optional(),
      notes: z.string().optional(),
      document: z.string().optional().describe("Link a document (id or title)"),
    },
  },
  safe(({ board, title, column, priority, start, due, notes, document }) =>
    mutate((ws) => {
      const b = findBoard(ws, board);
      const t = { id: uid(), title, notes: notes ?? "", column: colOf(b, column), priority: priority ?? "medium", start, due, fileId: document ? findFile(ws, document).id : undefined, createdAt: Date.now() };
      b.tasks.push(t);
      b.updatedAt = Date.now();
      return text(`Added "${title}" to ${b.title} → ${b.columns.find((c: any) => c.id === t.column)?.name} (task id: ${t.id}).`);
    })
  )
);

server.registerTool(
  "update_task",
  {
    title: "Update / move task",
    description: "Changes a task: move it to another column (e.g. Done), rename it, change priority, dates or notes, or delete it.",
    inputSchema: {
      board: z.string(),
      task: z.string().describe("Task id or exact title"),
      column: z.string().optional(),
      title: z.string().optional(),
      priority: z.enum(["low", "medium", "high"]).optional(),
      start: dateStr.optional(),
      due: dateStr.optional(),
      notes: z.string().optional(),
      delete: z.boolean().optional(),
    },
  },
  safe(({ board, task, column, title, priority, start, due, notes, delete: del }) =>
    mutate((ws) => {
      const b = findBoard(ws, board);
      const t = b.tasks.find((x: any) => x.id === task) ?? b.tasks.find((x: any) => norm(x.title) === norm(task));
      if (!t) throw new Error(`No task "${task}" on "${b.title}".`);
      b.updatedAt = Date.now();
      if (del) {
        b.tasks = b.tasks.filter((x: any) => x !== t);
        return text(`Deleted task "${t.title}".`);
      }
      if (column) t.column = colOf(b, column);
      if (title) t.title = title;
      if (priority) t.priority = priority;
      if (start) t.start = start;
      if (due) t.due = due;
      if (notes !== undefined) t.notes = notes;
      return text(`Updated "${t.title}" (${b.columns.find((c: any) => c.id === t.column)?.name}).`);
    })
  )
);

/* ---------- courses ---------- */

server.registerTool(
  "list_courses",
  {
    title: "List courses",
    description: "Shows courses (ordered lessons, each a document) with progress.",
    inputSchema: {},
    annotations: { readOnlyHint: true },
  },
  safe(() => {
    const ws = load();
    if (!ws.courses.length) return text("No courses yet. Use create_course.");
    return text(
      ws.courses
        .map(
          (c) =>
            `# ${c.title}  (id: ${c.id}) — ${c.lessons.filter((l: any) => l.done).length}/${c.lessons.length} done\n${c.description ? c.description + "\n" : ""}` +
            c.lessons.map((l: any, i: number) => `${i + 1}. [${l.done ? "x" : " "}] ${ws.files.find((f) => f.id === l.fileId)?.title ?? "(missing)"}  (doc id: ${l.fileId})`).join("\n")
        )
        .join("\n\n")
    );
  })
);

server.registerTool(
  "create_course",
  {
    title: "Create course",
    description: "Creates a course from lessons. Each lesson is either an existing document (id or title) or a new one made from a title + Markdown.",
    inputSchema: {
      title: z.string().min(1),
      description: z.string().optional(),
      lessons: z
        .array(z.object({ document: z.string().optional().describe("Existing document id/title"), title: z.string().optional(), markdown: z.string().optional() }))
        .min(1),
      folder: z.string().optional().describe('Folder for new lesson documents (default "Courses/<title>")'),
    },
  },
  safe(({ title, description, lessons, folder }) =>
    mutate((ws) => {
      const now = Date.now();
      const course = { id: uid(), title, description: description ?? "", lessons: [] as any[], createdAt: now, updatedAt: now };
      let made = 0;
      for (const l of lessons) {
        if (l.document) {
          course.lessons.push({ fileId: findFile(ws, l.document).id, done: false });
          continue;
        }
        if (!l.title) throw new Error("Each lesson needs a document or a title");
        const fo = findFolder(ws, folder ?? `Courses/${title}`, true);
        const { doc, diagrams } = convert(ws, l.markdown ?? "");
        const id = uid();
        ws.files.push({ id, title: l.title, folderId: fo.id, favorite: false, archived: false, createdAt: now, updatedAt: now, layout: "doc", excerpt: docToText(doc).slice(0, 600), projectId: null, parentPageId: null, order: 0 });
        ws.contents.push({ id, doc, canvas: { elements: [], files: {} }, diagrams });
        syncCards(ws, id, doc);
        course.lessons.push({ fileId: id, done: false });
        made++;
      }
      ws.courses.push(course);
      return text(`Created course "${title}" (id: ${course.id}) with ${course.lessons.length} lesson(s)${made ? `, ${made} new document(s)` : ""}.`);
    })
  )
);

server.registerTool(
  "mark_lesson",
  {
    title: "Mark lesson done",
    description: "Marks a course lesson as done (or not done).",
    inputSchema: { course: z.string(), lesson: z.string().describe("Lesson number (1-based), document id or title"), done: z.boolean().optional().describe("Default true") },
  },
  safe(({ course, lesson, done }) =>
    mutate((ws) => {
      const c = findCourse(ws, course);
      const n = Number(lesson);
      const l = Number.isInteger(n) && n >= 1 && n <= c.lessons.length ? c.lessons[n - 1] : c.lessons.find((x: any) => x.fileId === findFile(ws, lesson).id);
      if (!l) throw new Error(`Lesson "${lesson}" is not in "${c.title}".`);
      l.done = done ?? true;
      l.doneAt = l.done ? Date.now() : undefined;
      c.updatedAt = Date.now();
      return text(`${c.title}: ${c.lessons.filter((x: any) => x.done).length}/${c.lessons.length} lessons done.`);
    })
  )
);

/* ---------- resources ---------- */

server.registerResource(
  "document",
  new ResourceTemplate("plumbws://document/{id}", {
    list: () => {
      const ws = load();
      return {
        resources: ws.files
          .filter((f) => !f.archived)
          .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
          .slice(0, 200)
          .map((f) => ({ uri: `plumbws://document/${f.id}`, name: f.title || "Untitled", mimeType: "text/markdown", description: (f.excerpt ?? "").slice(0, 120) })),
      };
    },
  }),
  { title: "PlumbWS document", description: "A PlumbWS document as Markdown", mimeType: "text/markdown" },
  (uri, { id }) => {
    const ws = load();
    const f = findFile(ws, String(id));
    return { contents: [{ uri: uri.href, mimeType: "text/markdown", text: `# ${f.title}\n\n` + docMarkdown(ws, f).body }] };
  }
);

server.registerResource(
  "diagram-guide",
  "plumbws://guide/diagrams",
  { title: "Diagram language guide", description: "How to write PlumbWS diagrams as code", mimeType: "text/markdown" },
  (uri) => ({
    contents: [
      {
        uri: uri.href,
        mimeType: "text/markdown",
        text: DIAGRAM_TYPES.map((t) => `## ${t}\n\n\`\`\`\n${SYNTAX_HELP[t]}\n\`\`\`\n\n\`\`\`plumb-${t}\n${EXAMPLES[t].trim()}\n\`\`\``).join("\n\n"),
      },
    ],
  })
);

/* ---------- prompts ---------- */

server.registerPrompt(
  "study-plan",
  {
    title: "Build a study plan",
    description: "Turns a topic into a PlumbWS project: lesson pages with explanations, diagrams and flashcards, plus a board with a schedule.",
    argsSchema: { topic: z.string(), weeks: z.string().optional() },
  },
  ({ topic, weeks }) => ({
    messages: [
      {
        role: "user",
        content: {
          type: "text",
          text: `Build me a study plan in PlumbWS for: ${topic}${weeks ? ` (over ${weeks} weeks)` : ""}.
1. Call workspace_overview and search to see what I already have on this.
2. Call diagram_syntax for the diagram types you will use.
3. create_project with an overview page (with a [toc] line) and one page per lesson. Each lesson page: a clear explanation, at least one diagram as a \`\`\`plumb-<type> block where it helps (check it with render_diagram first), and 4–8 "question :: answer" flashcard lines at the end.
4. create_board "${topic} plan" with one task per lesson, with start/due dates spread over the time I have.
5. Tell me what you made and how to start.`,
        },
      },
    ],
  })
);

server.registerPrompt(
  "quiz-me",
  {
    title: "Quiz me",
    description: "Quizzes you on your due flashcards one at a time and records your grades.",
    argsSchema: { deck: z.string().optional() },
  },
  ({ deck }) => ({
    messages: [
      {
        role: "user",
        content: {
          type: "text",
          text: `Quiz me on my due PlumbWS flashcards${deck ? ` from "${deck}"` : ""}. Use list_flashcards, then ask one question at a time and wait for my answer. Tell me if I was right, then call grade_flashcard (again / hard / good / easy based on how I did). At the end, summarise what I should review.`,
        },
      },
    ],
  })
);

/* ---------------- start ---------------- */

async function main() {
  if (process.argv.includes("--version")) return console.log(VERSION);
  if (process.argv.includes("--where")) return console.log(dataDir());
  await server.connect(new StdioServerTransport());
  console.error(`PlumbWS MCP server ${VERSION} ready — data folder: ${dataDir()}`);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
