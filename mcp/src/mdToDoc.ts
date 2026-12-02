/**
 * Markdown -> PlumbWS document (Tiptap JSON). The reverse of src/lib/markdown.ts.
 *
 * Supports: headings, paragraphs, **bold**, *italic*, ~~strike~~, `code`, [links](url),
 * [[wiki links]], bullet / numbered / task lists (nested), > quotes, --- rules, tables,
 * ``` code blocks, and ```plumb-<type> blocks which become live diagrams.
 *
 * Lines inside a paragraph are kept as line breaks (not joined), so flashcard lines
 * like "question :: answer" written one after another stay separate cards.
 */
type N = { type: string; attrs?: any; content?: N[]; text?: string; marks?: { type: string; attrs?: any }[] };

export const DIAGRAM_TYPES = ["flowchart", "architecture", "erd", "sequence", "bpmn"] as const;
export type DiagramType = (typeof DIAGRAM_TYPES)[number];
export interface Diagram {
  id: string;
  name: string;
  type: DiagramType;
  code: string;
}

export interface ConvertOptions {
  /** Returns the id of a document with this title, if one exists (for [[wiki links]]). */
  resolveLink?: (title: string) => string | null;
  newId: () => string;
}

export function markdownToDoc(md: string, opts: ConvertOptions): { doc: N; diagrams: Diagram[] } {
  const diagrams: Diagram[] = [];
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  const content = parseBlocks(lines, opts, diagrams);
  return { doc: { type: "doc", content: content.length ? content : [{ type: "paragraph" }] }, diagrams };
}

const LIST_RE = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const TASK_RE = /^\[( |x|X)\]\s+(.*)$/;
const isRule = (l: string) => /^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(l);
const isTableSep = (l: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);

function parseBlocks(lines: string[], opts: ConvertOptions, diagrams: Diagram[]): N[] {
  const out: N[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    // fenced code / diagram
    const fence = line.match(/^\s*(`{3,}|~{3,})\s*([\w+-]*)\s*$/);
    if (fence) {
      const close = fence[1];
      const lang = fence[2] || "";
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(close)) body.push(lines[i++]);
      i++;
      const dType = lang.toLowerCase().replace(/^plumb-/, "");
      if (lang.toLowerCase().startsWith("plumb-") && (DIAGRAM_TYPES as readonly string[]).includes(dType)) {
        const id = opts.newId();
        const code = body.join("\n");
        const title = code.match(/^\s*title\s+(.+)$/m)?.[1]?.trim();
        diagrams.push({ id, name: title || `Diagram ${diagrams.length + 1}`, type: dType as DiagramType, code });
        out.push({ type: "diagramEmbed", attrs: { id } });
      } else {
        out.push({ type: "codeBlock", attrs: { language: lang || null }, content: body.length ? [{ type: "text", text: body.join("\n") }] : undefined });
      }
      continue;
    }
    // heading
    const h = line.match(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (h) {
      out.push({ type: "heading", attrs: { level: h[1].length }, content: inline(h[2], opts) });
      i++;
      continue;
    }
    if (/^\s*\[toc\]\s*$/i.test(line)) {
      out.push({ type: "tocBlock" });
      i++;
      continue;
    }
    if (isRule(line)) {
      out.push({ type: "horizontalRule" });
      i++;
      continue;
    }
    // quote
    if (/^\s{0,3}>/.test(line)) {
      const body: string[] = [];
      while (i < lines.length && /^\s{0,3}>/.test(lines[i])) body.push(lines[i++].replace(/^\s{0,3}>\s?/, ""));
      out.push({ type: "blockquote", content: parseBlocks(body, opts, diagrams) });
      continue;
    }
    // table
    if (line.includes("|") && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const rows: string[][] = [splitRow(line)];
      i += 2;
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) rows.push(splitRow(lines[i++]));
      const cols = Math.max(...rows.map((r) => r.length));
      out.push({
        type: "table",
        content: rows.map((r, ri) => ({
          type: "tableRow",
          content: Array.from({ length: cols }, (_, ci) => ({
            type: ri === 0 ? "tableHeader" : "tableCell",
            attrs: { colspan: 1, rowspan: 1, colwidth: null },
            content: [para(r[ci] ?? "", opts)],
          })),
        })),
      });
      continue;
    }
    // list
    if (LIST_RE.test(line)) {
      const [node, next] = parseList(lines, i, opts, diagrams);
      out.push(node);
      i = next;
      continue;
    }
    // paragraph: until blank line or another block starts
    const body: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !(body.length && (/^\s{0,3}(#{1,6}\s|>|`{3}|~{3})/.test(lines[i]) || LIST_RE.test(lines[i]) || isRule(lines[i])))
    )
      body.push(lines[i++]);
    out.push(paraLines(body, opts));
  }
  return out;
}

function splitRow(l: string): string[] {
  let s = l.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  return s.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
}

const indentOf = (l: string) => l.match(/^\s*/)![0].replace(/\t/g, "    ").length;

function parseList(lines: string[], start: number, opts: ConvertOptions, diagrams: Diagram[]): [N, number] {
  const first = lines[start].match(LIST_RE)!;
  const baseIndent = indentOf(lines[start]);
  const ordered = /\d/.test(first[2]);
  const isTask = !ordered && TASK_RE.test(first[3]);
  const items: N[] = [];
  let i = start;
  while (i < lines.length) {
    const m = lines[i].match(LIST_RE);
    if (!m || indentOf(lines[i]) !== baseIndent || /\d/.test(m[2]) !== ordered) break;
    let text = m[3];
    const task = text.match(TASK_RE);
    if (isTask !== !!task) break;
    if (task) text = task[2];
    i++;
    // continuation lines and nested blocks (indented deeper)
    const sub: string[] = [];
    while (i < lines.length && (lines[i].trim() === "" ? i + 1 < lines.length && indentOf(lines[i + 1]) > baseIndent && lines[i + 1].trim() !== "" : indentOf(lines[i]) > baseIndent)) {
      sub.push(lines[i]);
      i++;
    }
    const strip = Math.min(...sub.filter((l) => l.trim()).map(indentOf), 99);
    const children = sub.length ? parseBlocks(sub.map((l) => l.slice(Math.min(strip, indentOf(l)))), opts, diagrams) : [];
    // a plain continuation line belongs to the item's own paragraph
    let own = para(text, opts);
    if (children[0]?.type === "paragraph" && !LIST_RE.test(sub.find((l) => l.trim()) ?? "")) {
      const cont = children.shift()!;
      own = { type: "paragraph", content: [...(own.content ?? []), { type: "hardBreak" }, ...(cont.content ?? [])] };
    }
    items.push(
      task
        ? { type: "taskItem", attrs: { checked: task[1].toLowerCase() === "x" }, content: [own, ...children] }
        : { type: "listItem", content: [own, ...children] }
    );
    // allow one blank line between items of the same list
    if (i < lines.length && !lines[i].trim() && i + 1 < lines.length) {
      const n = lines[i + 1].match(LIST_RE);
      if (n && indentOf(lines[i + 1]) === baseIndent) i++;
    }
  }
  const type = isTask ? "taskList" : ordered ? "orderedList" : "bulletList";
  const node: N = { type, content: items };
  if (ordered) node.attrs = { start: parseInt(first[2], 10) || 1 };
  return [node, i];
}

function para(text: string, opts: ConvertOptions): N {
  const content = inline(text, opts);
  return content.length ? { type: "paragraph", content } : { type: "paragraph" };
}

function paraLines(lines: string[], opts: ConvertOptions): N {
  const content: N[] = [];
  lines.forEach((l, idx) => {
    if (idx) content.push({ type: "hardBreak" });
    content.push(...inline(l.replace(/\s+$/, "").replace(/\\$/, "").trimStart(), opts));
  });
  return content.length ? { type: "paragraph", content } : { type: "paragraph" };
}

/* ---------------- inline ---------------- */

type Mark = { type: string; attrs?: any };

const INLINE_RE =
  /(`+)([\s\S]+?)\1|\[\[([^\]]+)\]\]|\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|\*\*([\s\S]+?)\*\*|__([\s\S]+?)__|~~([\s\S]+?)~~|\*([^*\s][\s\S]*?)\*|(?<![\w])_([^_\s][\s\S]*?)_(?![\w])/;

export function inline(text: string, opts: ConvertOptions, marks: Mark[] = []): N[] {
  const out: N[] = [];
  let rest = text;
  const pushText = (t: string) => {
    if (!t) return;
    const unesc = t.replace(/\\([\\`*_{}[\]()#+\-.!|~>])/g, "$1");
    out.push(marks.length ? { type: "text", text: unesc, marks: marks.map((m) => ({ ...m })) } : { type: "text", text: unesc });
  };
  while (rest) {
    const m = INLINE_RE.exec(rest);
    if (!m) {
      pushText(rest);
      break;
    }
    pushText(rest.slice(0, m.index));
    if (m[1]) {
      out.push({ type: "text", text: m[2].replace(/^ (.*) $/, "$1"), marks: [...marks, { type: "code" }] });
    } else if (m[3]) {
      const title = m[3].trim();
      out.push({ type: "wikilink", attrs: { fileId: opts.resolveLink?.(title) ?? null, title } });
    } else if (m[4]) {
      out.push(...inline(m[4], opts, [...marks, { type: "link", attrs: { href: m[5], target: "_blank", rel: "noopener noreferrer nofollow", class: null } }]));
    } else if (m[6] ?? m[7]) {
      out.push(...inline((m[6] ?? m[7])!, opts, [...marks, { type: "bold" }]));
    } else if (m[8]) {
      out.push(...inline(m[8], opts, [...marks, { type: "strike" }]));
    } else if (m[9] ?? m[10]) {
      out.push(...inline((m[9] ?? m[10])!, opts, [...marks, { type: "italic" }]));
    }
    rest = rest.slice(m.index + m[0].length);
  }
  return out;
}
