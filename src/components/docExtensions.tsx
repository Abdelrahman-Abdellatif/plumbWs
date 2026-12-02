import { Extension, Node, mergeAttributes, type Editor, type Range } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import Suggestion, { type SuggestionOptions } from "@tiptap/suggestion";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { buildTree, type PageNode } from "../pages/Projects";
import { Code2, Map as MapIcon, Pencil, Trash2 } from "lucide-react";
import { renderDiagram } from "../dsl";
import { db } from "../lib/db";
import { useLive } from "../lib/live";
import { go } from "../lib/router";
import { useFileCtx } from "./FileContext";

/* ------------------------------------------------------------------ */
/* Popup store shared by slash + wikilink suggestions                  */
/* ------------------------------------------------------------------ */

export interface SuggestItem {
  title: string;
  hint?: string;
  icon?: ReactNode;
  run: (editor: Editor, range: Range) => void;
}

interface PopupState {
  open: boolean;
  items: SuggestItem[];
  sel: number;
  rect: DOMRect | null;
  run?: (item: SuggestItem) => void;
}

let popup: PopupState = { open: false, items: [], sel: 0, rect: null };
const subs = new Set<() => void>();
const setPopup = (p: Partial<PopupState>) => {
  popup = { ...popup, ...p };
  subs.forEach((s) => s());
};
export const usePopup = () =>
  useSyncExternalStore(
    (cb) => (subs.add(cb), () => void subs.delete(cb)),
    () => popup
  );
export const popupSelect = (i: number) => setPopup({ sel: i });

function popupRender(): ReturnType<NonNullable<SuggestionOptions<SuggestItem>["render"]>> {
  return {
    onStart: (props) => {
      setPopup({ open: true, items: props.items, sel: 0, rect: props.clientRect?.() ?? null, run: (it) => props.command(it) });
    },
    onUpdate: (props) => {
      setPopup({ items: props.items, sel: 0, rect: props.clientRect?.() ?? null, run: (it) => props.command(it) });
    },
    onKeyDown: ({ event }) => {
      if (!popup.open) return false;
      if (event.key === "ArrowDown") {
        setPopup({ sel: Math.min(popup.sel + 1, popup.items.length - 1) });
        return true;
      }
      if (event.key === "ArrowUp") {
        setPopup({ sel: Math.max(popup.sel - 1, 0) });
        return true;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        const it = popup.items[popup.sel];
        if (it && popup.run) {
          popup.run(it);
          return true;
        }
        return false;
      }
      if (event.key === "Escape") {
        setPopup({ open: false });
        return true;
      }
      return false;
    },
    onExit: () => setPopup({ open: false, items: [] }),
  };
}

/* ------------------------------------------------------------------ */
/* Highlights "question :: answer" lines as flashcards                  */
/* ------------------------------------------------------------------ */

export const FlashcardHighlight = Extension.create({
  name: "flashcardHighlight",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("flashcardHighlight"),
        props: {
          decorations(state) {
            const decos: Decoration[] = [];
            state.doc.descendants((node, pos) => {
              if (node.type.name === "paragraph") {
                const t = node.textContent;
                const i = t.indexOf("::");
                if (i > 0 && t.slice(i + 2).trim()) decos.push(Decoration.node(pos, pos + node.nodeSize, { class: "fc-line" }));
                return false;
              }
              return true;
            });
            return DecorationSet.create(state.doc, decos);
          },
        },
      }),
    ];
  },
});

/* ------------------------------------------------------------------ */
/* Slash commands                                                       */
/* ------------------------------------------------------------------ */

export function SlashCommand(getItems: (q: string) => SuggestItem[]) {
  return Extension.create({
    name: "slashCommand",
    addProseMirrorPlugins() {
      return [
        Suggestion<SuggestItem>({
          editor: this.editor,
          pluginKey: new PluginKey("slash"),
          char: "/",
          allowSpaces: false,
          startOfLine: false,
          allow: ({ state, range }) => {
            const $from = state.doc.resolve(range.from);
            return $from.parent.type.name !== "codeBlock";
          },
          items: ({ query }) => getItems(query),
          command: ({ editor, range, props }) => props.run(editor, range),
          render: popupRender,
        }),
      ];
    },
  });
}

/* ------------------------------------------------------------------ */
/* Wikilinks: [[ file ]]                                               */
/* ------------------------------------------------------------------ */

function WikiView({ node }: NodeViewProps) {
  const id = node.attrs.fileId as string;
  const meta = useLive<any>(() => db.files.get(id).then((m) => m ?? null), [id], "loading");
  const missing = meta === null || (meta && meta !== "loading" && meta.archived);
  const title = meta && meta !== "loading" ? meta.title : node.attrs.title;
  return (
    <NodeViewWrapper
      as="span"
      className={`wikilink ${missing ? "missing" : ""}`}
      onClick={() => !missing && go("/file/" + id)}
      title={missing ? "This file was deleted or archived" : "Open file"}
    >
      {title}
    </NodeViewWrapper>
  );
}

export function WikiLink(getItems: (q: string) => Promise<SuggestItem[]> | SuggestItem[]) {
  return Node.create({
    name: "wikilink",
    group: "inline",
    inline: true,
    atom: true,
    selectable: true,
    addAttributes() {
      return { fileId: { default: null }, title: { default: "" } };
    },
    parseHTML() {
      return [{ tag: "span[data-wikilink]" }];
    },
    renderHTML({ HTMLAttributes, node }) {
      return ["span", mergeAttributes(HTMLAttributes, { "data-wikilink": "", class: "wikilink" }), node.attrs.title];
    },
    renderText({ node }) {
      return `[[${node.attrs.title}]]`;
    },
    addNodeView() {
      return ReactNodeViewRenderer(WikiView, { as: "span" });
    },
    addProseMirrorPlugins() {
      return [
        Suggestion<SuggestItem>({
          editor: this.editor,
          pluginKey: new PluginKey("wikilink"),
          char: "[[",
          allowSpaces: true,
          items: ({ query }) => getItems(query),
          command: ({ editor, range, props }) => props.run(editor, range),
          render: popupRender,
        }),
      ];
    },
  });
}

/* ------------------------------------------------------------------ */
/* Embedded diagram (diagram-as-code figure inside the document)       */
/* ------------------------------------------------------------------ */

function DiagramView({ node, deleteNode, selected }: NodeViewProps) {
  const ctx = useFileCtx();
  const d = ctx.diagrams.find((x) => x.id === node.attrs.id);
  const r = d ? renderDiagram(d.type, d.code, ctx.dark) : null;
  return (
    <NodeViewWrapper className={`dia-embed ${selected ? "ProseMirror-selectednode" : ""}`} data-drag-handle contentEditable={false}>
      <div className="dia-name">{d ? d.name : "Missing diagram"}</div>
      <div className="dia-bar">
        {d && (
          <>
            <button className="btn" onClick={() => ctx.openDiagram(d.id)} title="Edit diagram code">
              <Pencil size={13} /> Edit
            </button>
            <button className="btn icon" onClick={() => ctx.showOnCanvas(d.id)} title="Show on canvas">
              <MapIcon size={14} />
            </button>
          </>
        )}
        <button className="btn icon" onClick={deleteNode} title="Remove from document">
          <Trash2 size={14} />
        </button>
      </div>
      {r?.error ? (
        <div className="faint" style={{ padding: 20, textAlign: "center" }}>
          <Code2 size={16} /> Diagram has an error: {r.error.message}
        </div>
      ) : r ? (
        <div className="dia-svg" onDoubleClick={() => d && ctx.openDiagram(d.id)} dangerouslySetInnerHTML={{ __html: r.svg }} />
      ) : (
        <div className="faint" style={{ padding: 20, textAlign: "center" }}>
          This diagram was deleted.
        </div>
      )}
    </NodeViewWrapper>
  );
}

export const DiagramEmbed = Node.create({
  name: "diagramEmbed",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return { id: { default: null } };
  },
  parseHTML() {
    return [{ tag: "div[data-diagram-embed]", getAttrs: (el) => ({ id: (el as HTMLElement).getAttribute("data-id") }) }];
  },
  renderHTML({ node }) {
    return ["div", { "data-diagram-embed": "", "data-id": node.attrs.id }];
  },
  addNodeView() {
    return ReactNodeViewRenderer(DiagramView);
  },
});

/* ------------------------------------------------------------------ */
/* Table of contents: project pages (if the file is in a project) or   */
/* this document's headings                                            */
/* ------------------------------------------------------------------ */

function TocView({ editor, deleteNode, selected }: NodeViewProps) {
  const ctx = useFileCtx();
  const files = useLive(() => db.files.toArray(), [], [] as any[]);
  const [, force] = useState(0);
  useEffect(() => {
    const on = () => force((x) => x + 1);
    editor.on("update", on);
    return () => void editor.off("update", on);
  }, [editor]);

  let body: ReactNode;
  if (ctx.projectId) {
    const tree = buildTree(files, ctx.projectId);
    const list = (nodes: PageNode[], prefix: string): ReactNode => (
      <ol className="toc-list">
        {nodes.map((n, i) => (
          <li key={n.file.id}>
            <a className={n.file.id === ctx.fileId ? "toc-current" : ""} onClick={() => go("/file/" + n.file.id)}>
              <span className="toc-num">{prefix}{i + 1}.</span> {n.file.title || "Untitled"}
            </a>
            {n.children.length > 0 && list(n.children, `${prefix}${i + 1}.`)}
          </li>
        ))}
      </ol>
    );
    body = tree.length ? list(tree, "") : <div className="faint">No pages in this project yet.</div>;
  } else {
    const heads: { level: number; text: string; pos: number }[] = [];
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "heading" && node.textContent.trim()) heads.push({ level: node.attrs.level, text: node.textContent, pos });
      return node.type.name !== "heading";
    });
    body = heads.length ? (
      <div className="toc-list">
        {heads.map((h, i) => (
          <div key={i} style={{ paddingLeft: (h.level - 1) * 16 }}>
            <a
              onClick={() => {
                editor.commands.setTextSelection(h.pos + 1);
                const el = editor.view.domAtPos(h.pos + 1).node as HTMLElement;
                (el.nodeType === 1 ? el : el.parentElement)?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            >
              {h.text}
            </a>
          </div>
        ))}
      </div>
    ) : (
      <div className="faint">Add headings to this document and they appear here.</div>
    );
  }
  return (
    <NodeViewWrapper className={`toc-block ${selected ? "ProseMirror-selectednode" : ""}`} contentEditable={false}>
      <div className="row">
        <b>{ctx.projectId ? "Table of contents" : "Contents"}</b>
        <span className="spacer" />
        <button className="btn ghost icon" title="Remove" onClick={deleteNode}>
          <Trash2 size={14} />
        </button>
      </div>
      {body}
    </NodeViewWrapper>
  );
}

export const TocBlock = Node.create({
  name: "tocBlock",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  parseHTML() {
    return [{ tag: "div[data-toc]" }];
  },
  renderHTML() {
    return ["div", { "data-toc": "" }];
  },
  addNodeView() {
    return ReactNodeViewRenderer(TocView);
  },
});
