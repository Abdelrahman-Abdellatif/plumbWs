import { MOD } from "../lib/util";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import { TaskList } from "@tiptap/extension-task-list";
import { TaskItem } from "@tiptap/extension-task-item";
import { Table } from "@tiptap/extension-table";
import { TableRow } from "@tiptap/extension-table-row";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import { common, createLowlight } from "lowlight";
import { useEffect, useMemo, useReducer, useRef } from "react";
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Code,
  List,
  ListOrdered,
  ListChecks,
  Quote,
  SquareCode,
  Table as TableIcon,
  Minus,
  Link as LinkIcon,
  Undo2,
  Redo2,
  Heading1,
  Heading2,
  Heading3,
  Type,
  Workflow,
  Network,
  ArrowRightLeft,
  Database,
  Rows3,
  FileText,
  Plus,
  Shapes,
  Layers,
  Sparkles,
  ListTree,
} from "lucide-react";
import { createFile, db, type DiagramType } from "../lib/db";
import { TocBlock, DiagramEmbed, FlashcardHighlight, SlashCommand, WikiLink, popupSelect, usePopup, type SuggestItem } from "./docExtensions";
import { useFileCtx } from "./FileContext";
import { prompt } from "./ui";
import { go } from "../lib/router";
import { createPortal } from "react-dom";

const lowlight = createLowlight(common);

const DIAGRAM_ITEMS: { type: DiagramType; title: string; icon: any }[] = [
  { type: "flowchart", title: "Flow chart", icon: Workflow },
  { type: "architecture", title: "Architecture diagram", icon: Network },
  { type: "sequence", title: "Sequence diagram", icon: ArrowRightLeft },
  { type: "erd", title: "ERD (database)", icon: Database },
  { type: "bpmn", title: "BPMN swimlanes", icon: Rows3 },
];

export function DocEditor(props: { initial: any; onChange: (json: any, text: string) => void; onReady: (e: Editor) => void }) {
  const ctx = useFileCtx();
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const [, force] = useReducer((x) => x + 1, 0);

  const slashItems = (q: string): SuggestItem[] => {
    const I = (C: any) => <C size={15} />;
    const items: SuggestItem[] = [
      { title: "Text", icon: I(Type), run: (e, r) => e.chain().focus().deleteRange(r).setParagraph().run() },
      { title: "Heading 1", hint: "#", icon: I(Heading1), run: (e, r) => e.chain().focus().deleteRange(r).setHeading({ level: 1 }).run() },
      { title: "Heading 2", hint: "##", icon: I(Heading2), run: (e, r) => e.chain().focus().deleteRange(r).setHeading({ level: 2 }).run() },
      { title: "Heading 3", hint: "###", icon: I(Heading3), run: (e, r) => e.chain().focus().deleteRange(r).setHeading({ level: 3 }).run() },
      { title: "Bullet list", hint: "-", icon: I(List), run: (e, r) => e.chain().focus().deleteRange(r).toggleBulletList().run() },
      { title: "Numbered list", hint: "1.", icon: I(ListOrdered), run: (e, r) => e.chain().focus().deleteRange(r).toggleOrderedList().run() },
      { title: "To-do list", hint: "[]", icon: I(ListChecks), run: (e, r) => e.chain().focus().deleteRange(r).toggleTaskList().run() },
      { title: "Quote", hint: ">", icon: I(Quote), run: (e, r) => e.chain().focus().deleteRange(r).toggleBlockquote().run() },
      { title: "Code block", hint: "```", icon: I(SquareCode), run: (e, r) => e.chain().focus().deleteRange(r).toggleCodeBlock().run() },
      { title: "Table", icon: I(TableIcon), run: (e, r) => e.chain().focus().deleteRange(r).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
      { title: "Divider", hint: "---", icon: I(Minus), run: (e, r) => e.chain().focus().deleteRange(r).setHorizontalRule().run() },
      { title: "Table of contents", hint: "toc", icon: I(ListTree), run: (e, r) => e.chain().focus().deleteRange(r).insertContent({ type: "tocBlock" }).run() },
      { title: "Link to file", hint: "[[", icon: I(FileText), run: (e, r) => e.chain().focus().deleteRange(r).insertContent("[[").run() },
      {
        title: "AI helper",
        hint: "ai",
        icon: I(Sparkles),
        run: (e, r) => {
          e.chain().focus().deleteRange(r).run();
          window.dispatchEvent(new Event("plumb:ai"));
        },
      },
      {
        title: "Flashcard",
        hint: "Q :: A",
        icon: I(Layers),
        run: (e, r) => {
          e.chain().focus().deleteRange(r).insertContent("Question :: Answer").run();
          const to = e.state.selection.from;
          e.commands.setTextSelection({ from: to - "Question :: Answer".length, to: to - " :: Answer".length });
        },
      },
      ...DIAGRAM_ITEMS.map((d) => ({
        title: d.title,
        hint: "diagram",
        icon: I(d.icon),
        run: (e: Editor, r: any) => {
          e.chain().focus().deleteRange(r).run();
          ctxRef.current.createDiagram(d.type, "doc");
        },
      })),
      ...ctxRef.current.diagrams.map((d) => ({
        title: "Embed: " + d.name,
        hint: "existing",
        icon: I(Shapes),
        run: (e: Editor, r: any) => e.chain().focus().deleteRange(r).insertContent({ type: "diagramEmbed", attrs: { id: d.id } }).run(),
      })),
    ];
    const s = q.toLowerCase();
    return items.filter((i) => i.title.toLowerCase().includes(s) || (i.hint ?? "").toLowerCase() === s).slice(0, 20);
  };

  const wikiItems = async (q: string): Promise<SuggestItem[]> => {
    const s = q.toLowerCase().trim();
    const files = (await db.files.toArray())
      .filter((f) => !f.archived && f.id !== ctxRef.current.fileId && f.title.toLowerCase().includes(s))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 8);
    const items: SuggestItem[] = files.map((f) => ({
      title: f.title || "Untitled",
      icon: <FileText size={15} />,
      run: (e, r) => e.chain().focus().deleteRange(r).insertContent([{ type: "wikilink", attrs: { fileId: f.id, title: f.title } }, { type: "text", text: " " }]).run(),
    }));
    if (s)
      items.push({
        title: `Create “${q.trim()}”`,
        icon: <Plus size={15} />,
        run: async (e, r) => {
          const id = await createFile({ title: q.trim() });
          e.chain().focus().deleteRange(r).insertContent([{ type: "wikilink", attrs: { fileId: id, title: q.trim() } }, { type: "text", text: " " }]).run();
        },
      });
    return items;
  };

  const extensions = useMemo(
    () => [
      StarterKit.configure({ codeBlock: false, link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener", target: "_blank" } } }),
      CodeBlockLowlight.configure({ lowlight }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({
        placeholder: ({ node }) => (node.type.name === "heading" ? "Heading" : "Type '/' for commands, '[[' to link a file, 'question :: answer' for a flashcard…"),
      }),
      DiagramEmbed,
      TocBlock,
      FlashcardHighlight,
      SlashCommand(slashItems),
      WikiLink(wikiItems),
    ],
    []
  );

  const editor = useEditor({
    extensions,
    content: props.initial,
    onUpdate: ({ editor }) => props.onChange(editor.getJSON(), editor.getText()),
    onSelectionUpdate: () => force(),
    onTransaction: () => force(),
    editorProps: {
      handleClick: (_view, _pos, event) => {
        const a = (event.target as HTMLElement).closest("a");
        if (a && (event.ctrlKey || event.metaKey)) {
          window.open(a.href, "_blank");
          return true;
        }
        return false;
      },
    },
  });

  useEffect(() => {
    if (editor) props.onReady(editor);
  }, [editor]);

  if (!editor) return null;

  const B = (p: { on?: boolean; title: string; icon: any; run: () => void }) => (
    <button className={`btn ghost icon ${p.on ? "active" : ""}`} title={p.title} onMouseDown={(e) => e.preventDefault()} onClick={p.run}>
      <p.icon size={15} />
    </button>
  );
  const c = () => editor.chain().focus();
  const blockType = editor.isActive("heading", { level: 1 })
    ? "h1"
    : editor.isActive("heading", { level: 2 })
    ? "h2"
    : editor.isActive("heading", { level: 3 })
    ? "h3"
    : "p";

  return (
    <>
      <div className="doc-toolbar">
        <B title={`Undo (${MOD}+Z)`} icon={Undo2} run={() => c().undo().run()} />
        <B title={`Redo (${MOD}+Shift+Z)`} icon={Redo2} run={() => c().redo().run()} />
        <span className="sep" />
        <select
          value={blockType}
          onChange={(e) => {
            const v = e.target.value;
            if (v === "p") c().setParagraph().run();
            else c().setHeading({ level: Number(v[1]) as 1 | 2 | 3 }).run();
          }}
        >
          <option value="p">Text</option>
          <option value="h1">Heading 1</option>
          <option value="h2">Heading 2</option>
          <option value="h3">Heading 3</option>
        </select>
        <span className="sep" />
        <B title={`Bold (${MOD}+B)`} icon={Bold} on={editor.isActive("bold")} run={() => c().toggleBold().run()} />
        <B title={`Italic (${MOD}+I)`} icon={Italic} on={editor.isActive("italic")} run={() => c().toggleItalic().run()} />
        <B title={`Underline (${MOD}+U)`} icon={Underline} on={editor.isActive("underline")} run={() => c().toggleUnderline().run()} />
        <B title="Strikethrough" icon={Strikethrough} on={editor.isActive("strike")} run={() => c().toggleStrike().run()} />
        <B title="Inline code" icon={Code} on={editor.isActive("code")} run={() => c().toggleCode().run()} />
        <B
          title="Link"
          icon={LinkIcon}
          on={editor.isActive("link")}
          run={async () => {
            const prev = editor.getAttributes("link").href ?? "";
            const url = await prompt("Link URL", prev, { placeholder: "https://…" });
            if (url === null) return;
            if (!url) c().unsetLink().run();
            else c().extendMarkRange("link").setLink({ href: url }).run();
          }}
        />
        <span className="sep" />
        <B title="Bullet list" icon={List} on={editor.isActive("bulletList")} run={() => c().toggleBulletList().run()} />
        <B title="Numbered list" icon={ListOrdered} on={editor.isActive("orderedList")} run={() => c().toggleOrderedList().run()} />
        <B title="To-do list" icon={ListChecks} on={editor.isActive("taskList")} run={() => c().toggleTaskList().run()} />
        <B title="Quote" icon={Quote} on={editor.isActive("blockquote")} run={() => c().toggleBlockquote().run()} />
        <B title="Code block" icon={SquareCode} on={editor.isActive("codeBlock")} run={() => c().toggleCodeBlock().run()} />
        <B title="Table" icon={TableIcon} run={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} />
        <B title="Divider" icon={Minus} run={() => c().setHorizontalRule().run()} />
        <span className="sep" />
        <button className="btn ghost" onMouseDown={(e) => e.preventDefault()} onClick={() => ctx.askNewDiagram("doc")} title="Insert a diagram written as code">
          <Shapes size={15} /> Diagram
        </button>
        {editor.isActive("table") && (
          <>
            <span className="sep" />
            <button className="btn ghost" onClick={() => c().addRowAfter().run()}>+ Row</button>
            <button className="btn ghost" onClick={() => c().addColumnAfter().run()}>+ Col</button>
            <button className="btn ghost" onClick={() => c().deleteRow().run()}>− Row</button>
            <button className="btn ghost" onClick={() => c().deleteColumn().run()}>− Col</button>
            <button className="btn ghost danger" onClick={() => c().deleteTable().run()}>Delete table</button>
          </>
        )}
      </div>
      <div className="doc-wrap">
        <EditorContent editor={editor} />
      </div>
      <SuggestPopup />
    </>
  );
}

function SuggestPopup() {
  const p = usePopup();
  if (!p.open || !p.rect || !p.items.length) return null;
  const top = Math.min(p.rect.bottom + 6, window.innerHeight - 330);
  return createPortal(
    <div className="menu slash" style={{ left: p.rect.left, top }} onMouseDown={(e) => e.preventDefault()}>
      {p.items.map((it, i) => (
        <button key={i} className={`menu-item ${i === p.sel ? "sel" : ""}`} onMouseEnter={() => popupSelect(i)} onClick={() => p.run?.(it)}>
          {it.icon}
          {it.title}
          {it.hint && <small>{it.hint}</small>}
        </button>
      ))}
    </div>,
    document.body
  );
}

void go;
