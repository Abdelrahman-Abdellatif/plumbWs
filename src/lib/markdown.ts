// Converts Tiptap JSON into Markdown.
import type { Diagram } from "./db";

type N = { type: string; attrs?: any; content?: N[]; text?: string; marks?: { type: string; attrs?: any }[] };

export function docToMarkdown(doc: N, diagrams: Diagram[] = []): string {
  return blocks(doc.content ?? [], "", diagrams).replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

function blocks(nodes: N[], indent: string, diagrams: Diagram[]): string {
  return nodes.map((n) => block(n, indent, diagrams)).join("");
}

function block(n: N, indent: string, diagrams: Diagram[]): string {
  switch (n.type) {
    case "paragraph":
      return indent + inline(n.content) + "\n\n";
    case "heading":
      return "#".repeat(n.attrs?.level ?? 1) + " " + inline(n.content) + "\n\n";
    case "blockquote":
      return blocks(n.content ?? [], "", diagrams)
        .trim()
        .split("\n")
        .map((l) => "> " + l)
        .join("\n") + "\n\n";
    case "codeBlock":
      return "```" + (n.attrs?.language ?? "") + "\n" + (n.content?.map((c) => c.text).join("") ?? "") + "\n```\n\n";
    case "horizontalRule":
      return "---\n\n";
    case "bulletList":
      return list(n, indent, () => "- ", diagrams) + (indent ? "" : "\n");
    case "orderedList":
      return list(n, indent, (i) => `${(n.attrs?.start ?? 1) + i}. `, diagrams) + (indent ? "" : "\n");
    case "taskList":
      return (
        (n.content ?? [])
          .map((li) => {
            const box = li.attrs?.checked ? "- [x] " : "- [ ] ";
            return listItem(li, indent, box, diagrams);
          })
          .join("") + (indent ? "" : "\n")
      );
    case "table": {
      const rows = (n.content ?? []).map((r) => (r.content ?? []).map((c) => inlineBlocks(c.content ?? []).replace(/\|/g, "\\|")));
      if (!rows.length) return "";
      const cols = Math.max(...rows.map((r) => r.length));
      const line = (r: string[]) => "| " + Array.from({ length: cols }, (_, i) => r[i] ?? "").join(" | ") + " |";
      return [line(rows[0]), "| " + Array(cols).fill("---").join(" | ") + " |", ...rows.slice(1).map(line)].join("\n") + "\n\n";
    }
    case "tocBlock":
      return "";
    case "diagramEmbed": {
      const d = diagrams.find((x) => x.id === n.attrs?.id);
      if (!d) return "";
      return "```" + "plumb-" + d.type + "\n" + d.code.trim() + "\n```\n\n";
    }
    default:
      return n.content ? blocks(n.content, indent, diagrams) : "";
  }
}

function list(n: N, indent: string, bullet: (i: number) => string, diagrams: Diagram[]) {
  return (n.content ?? []).map((li, i) => listItem(li, indent, bullet(i), diagrams)).join("");
}

function listItem(li: N, indent: string, bullet: string, diagrams: Diagram[]) {
  const [first, ...rest] = li.content ?? [];
  let s = indent + bullet + (first ? inline(first.content) : "") + "\n";
  for (const r of rest) s += block(r, indent + "  ", diagrams).replace(/\n\n$/, "\n");
  return s;
}

function inlineBlocks(nodes: N[]) {
  return nodes.map((n) => inline(n.content)).join(" ");
}

function inline(nodes?: N[]): string {
  if (!nodes) return "";
  return nodes
    .map((n) => {
      if (n.type === "hardBreak") return "  \n";
      if (n.type === "wikilink") return `[[${n.attrs?.title ?? ""}]]`;
      if (n.type !== "text") return "";
      let t = n.text ?? "";
      for (const m of n.marks ?? []) {
        if (m.type === "bold") t = `**${t}**`;
        else if (m.type === "italic") t = `*${t}*`;
        else if (m.type === "strike") t = `~~${t}~~`;
        else if (m.type === "code") t = "`" + t + "`";
        else if (m.type === "link") t = `[${t}](${m.attrs?.href ?? ""})`;
      }
      return t;
    })
    .join("");
}

export function docToText(doc: N): string {
  const out: string[] = [];
  const walk = (n: N) => {
    if (n.text) out.push(n.text);
    if (n.type === "wikilink") out.push(n.attrs?.title ?? "");
    n.content?.forEach(walk);
    if (["paragraph", "heading", "listItem", "taskItem"].includes(n.type)) out.push("\n");
  };
  walk(doc);
  return out.join("").replace(/\n{2,}/g, "\n").trim();
}
