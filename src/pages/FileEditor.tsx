import { MOD } from "../lib/util";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { exportToBlob, getSceneVersion } from "@excalidraw/excalidraw";
import type { Editor } from "@tiptap/react";
import {
  ArrowLeft,
  Code2,
  Download,
  FileText,
  Columns2,
  PenTool,
  Moon,
  Sun,
  Star,
  Shapes,
  Plus,
  ChevronDown,
  BookOpen,
  StickyNote,
  Grid3x3,
  Sparkles,
  Presentation,
  History,
  MoreHorizontal,
  PanelLeft,
  Omega,
  Copy,
  Trash2,
} from "lucide-react";

/** Turns AI text into document blocks: "- " lines become bullet lists. */
function textToNodes(text: string) {
  const nodes: any[] = [];
  let list: any[] | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trimEnd();
    const m = line.match(/^\s*[-*•]\s+(.*)$/);
    if (m) {
      if (!list) nodes.push({ type: "bulletList", content: (list = []) });
      list.push({ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: m[1] }] }] });
      continue;
    }
    list = null;
    if (line.trim()) nodes.push({ type: "paragraph", content: [{ type: "text", text: line.trim() }] });
  }
  return nodes;
}
import { openGuide } from "../lib/guide";
import { db, uid, duplicateFile, deleteFileForever, type Diagram, type DiagramType, type FileContent, type FileMeta, type Layout } from "../lib/db";
import { EXAMPLES, DIAGRAM_TYPES } from "../dsl";
import { go } from "../lib/router";
import { useTheme } from "../lib/theme";
import { docToText } from "../lib/markdown";
import { syncCardsFromDoc } from "../lib/study";
import { focusDiagram, placeDiagram, pruneFiles, removeDiagramFromCanvas, syncDiagram, diagramElements } from "../lib/canvasDiagrams";
import { CanvasPane } from "../components/CanvasPane";
import { CanvasSmartBar, addStickyNote } from "../components/CanvasSmartBar";
import { FocusTimerButton } from "../components/FocusTimer";
import { LessonBar } from "./Courses";
import { ProjectPagesPanel } from "./Projects";
import { SymbolsPanel } from "../components/SymbolsPanel";
import { useLive } from "../lib/live";
import { HistoryDialog } from "../components/HistoryDialog";
import { AIDialog } from "../components/AIDialog";
import { Presenter, canvasSlides, docSlides, type Slide } from "../components/Presenter";
import { autoSnapshot } from "../lib/versions";
import { DocEditor } from "../components/DocEditor";
import { DiagramPanel, DiagramTypePicker } from "../components/DiagramPanel";
import { ExportDialog } from "../components/ExportDialog";
import { FileCtx, type FileCtxValue } from "../components/FileContext";
import { Modal, confirm, toast, useMenu } from "../components/ui";

export default function FileEditor({ id }: { id: string }) {
  const [meta, setMeta] = useState<FileMeta | null>(null);
  const [content, setContent] = useState<FileContent | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    Promise.all([db.files.get(id), db.contents.get(id)]).then(([m, c]) => {
      if (!m || !c) return setMissing(true);
      setMeta(m);
      setContent(c);
    });
  }, [id]);

  if (missing)
    return (
      <div className="empty">
        <h2>File not found</h2>
        <button className="btn" onClick={() => go("/")}>
          Back to dashboard
        </button>
      </div>
    );
  if (!meta || !content) return <div className="empty">Loading…</div>;
  return <EditorInner meta={meta} content={content} />;
}

function EditorInner(props: { meta: FileMeta; content: FileContent }) {
  const id = props.meta.id;
  const [theme, setTheme] = useTheme();
  const dark = theme === "dark";
  const [title, setTitle] = useState(props.meta.title);
  const liveMeta = useLive(() => db.files.get(id), [id], props.meta as FileMeta | undefined);
  const [showPages, setShowPages] = useState(() => localStorage.getItem("plumb-pages-panel") !== "0");
  const [favorite, setFavorite] = useState(props.meta.favorite);
  const [layout, setLayout] = useState<Layout>(props.meta.layout ?? "both");
  const [split, setSplit] = useState(() => Number(localStorage.getItem("chalk-split")) || 42);
  const [diagrams, setDiagrams] = useState<Diagram[]>(props.content.diagrams ?? []);
  const [editing, setEditing] = useState<string | null>(null);
  const [picker, setPicker] = useState<null | "doc" | "canvas">(null);
  const [showExport, setShowExport] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showSymbols, setShowSymbols] = useState(false);
  const [showAI, setShowAI] = useState(false);
  const [slides, setSlides] = useState<Slide[] | null>(null);
  const [selDiagram, setSelDiagram] = useState<string | null>(null);
  const [saved, setSaved] = useState(true);
  const [folderName, setFolderName] = useState<string | null>(null);
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const menu = useMenu();

  // ---------- persistence ----------
  const pending = useRef<{ doc?: any; text?: string; canvas?: any; diagrams?: Diagram[] }>({});
  const timer = useRef<any>(null);
  const thumbTimer = useRef<any>(null);
  const lastSceneVersion = useRef<number>(-1);
  const lastFileCount = useRef<number>(Object.keys(props.content.canvas.files ?? {}).length);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const p = pending.current;
    pending.current = {};
    if (!Object.keys(p).length) return;
    const contentUpd: Partial<FileContent> = {};
    if (p.doc) contentUpd.doc = p.doc;
    if (p.canvas) contentUpd.canvas = p.canvas;
    if (p.diagrams) contentUpd.diagrams = p.diagrams;
    const metaUpd: Partial<FileMeta> = { updatedAt: Date.now() };
    if (p.text !== undefined) metaUpd.excerpt = p.text.slice(0, 600);
    await db.transaction("rw", db.files, db.contents, async () => {
      await db.contents.update(id, contentUpd);
      await db.files.update(id, metaUpd);
    });
    if (p.doc) syncCardsFromDoc(id, p.doc).catch(console.error);
    if (p.doc || p.canvas || p.diagrams) autoSnapshot(id).catch(console.error);
    setSaved(true);
  }, [id]);

  const schedule = useCallback(
    (part: typeof pending.current) => {
      Object.assign(pending.current, part);
      setSaved(false);
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, 700);
    },
    [flush]
  );

  useEffect(() => {
    const before = () => void flush();
    window.addEventListener("beforeunload", before);
    return () => {
      window.removeEventListener("beforeunload", before);
      flush();
    };
  }, [flush]);

  useEffect(() => {
    if (props.meta.folderId) db.folders.get(props.meta.folderId).then((f) => setFolderName(f?.name ?? null));
  }, []);

  const updateMeta = (upd: Partial<FileMeta>) => db.files.update(id, upd);

  // ---------- canvas ----------
  const makeThumbnail = useCallback(
    (elements: readonly any[], files: any) => {
      clearTimeout(thumbTimer.current);
      thumbTimer.current = setTimeout(async () => {
        const live = elements.filter((e) => !e.isDeleted);
        if (!live.length) return updateMeta({ thumbnail: undefined });
        try {
          const blob = await exportToBlob({
            elements: live,
            files,
            mimeType: "image/png",
            maxWidthOrHeight: 420,
            appState: { exportBackground: false },
          } as any);
          const url = await new Promise<string>((r) => {
            const fr = new FileReader();
            fr.onload = () => r(fr.result as string);
            fr.readAsDataURL(blob);
          });
          updateMeta({ thumbnail: url });
        } catch {}
      }, 2500);
    },
    [id]
  );

  const onCanvasChange = useCallback(
    (elements: readonly any[], files: Record<string, any>, bg: string) => {
      const v = getSceneVersion(elements as any);
      const fc = Object.keys(files).length;
      if (v === lastSceneVersion.current && fc === lastFileCount.current) return;
      const first = lastSceneVersion.current === -1;
      lastSceneVersion.current = v;
      lastFileCount.current = fc;
      if (first) return; // initial load — nothing changed yet
      const live = elements.filter((e) => !e.isDeleted);
      schedule({ canvas: { elements: live, files: pruneFiles(live, files), viewBackgroundColor: bg } });
      makeThumbnail(elements, files);
    },
    [schedule, makeThumbnail]
  );

  // Place template diagrams onto an empty canvas the first time the file opens.
  useEffect(() => {
    if (!api) return;
    if (props.content.canvas.elements.length || !diagrams.length) return;
    let x = 0;
    const t = setTimeout(() => {
      if (api.getSceneElements().length) return; // already placed (e.g. effect ran twice)
      for (const d of diagrams) {
        if (diagramElements(api, d.id).length) continue;
        placeDiagram(api, d, { x, y: 0 });
        const el = diagramElements(api, d.id)[0];
        x += (el?.width ?? 400) + 80;
      }
      api.scrollToContent(undefined, { fitToViewport: true, viewportZoomFactor: 0.8 });
      api.updateScene({ appState: { selectedElementIds: {} } });
    }, 50);
    return () => clearTimeout(t);
  }, [api]);

  // expose the canvas API in development for testing
  useEffect(() => {
    if (import.meta.env.DEV) (window as any).__plumbApi = api;
  }, [api]);

  // ---------- diagrams ----------
  const diagramsRef = useRef(diagrams);
  diagramsRef.current = diagrams;

  const setDiagramList = (next: Diagram[]) => {
    setDiagrams(next);
    schedule({ diagrams: next });
  };

  const updateDiagram = (d: Diagram) => {
    const prev = diagramsRef.current.find((x) => x.id === d.id);
    const next = diagramsRef.current.map((x) => (x.id === d.id ? d : x));
    setDiagramList(next);
    if (api && prev && (prev.code !== d.code || prev.type !== d.type)) syncDiagram(api, d);
  };

  const insertEmbed = (diagramId: string) => {
    const ed = editorRef.current;
    if (!ed) return;
    if (layout === "canvas") setLayout("both");
    ed.chain().focus().insertContent({ type: "diagramEmbed", attrs: { id: diagramId } }).run();
  };

  const createDiagram = (type: DiagramType, target: "doc" | "canvas" | "none", code?: string) => {
    const label = DIAGRAM_TYPES.find((t) => t.type === type)?.label ?? "Diagram";
    const n = diagramsRef.current.filter((d) => d.type === type).length + 1;
    const d: Diagram = { id: uid(), type, name: `${label} ${n}`, code: code ?? EXAMPLES[type] };
    const next = [...diagramsRef.current, d];
    diagramsRef.current = next;
    setDiagramList(next);
    if (target === "canvas") {
      if (layout === "doc") setLayout("both");
      setTimeout(() => api && placeDiagram(api, d), 30);
    } else if (target === "doc") insertEmbed(d.id);
    setEditing(d.id);
    return d.id;
  };

  const deleteDiagram = async (did: string) => {
    if (!(await confirm("Delete diagram?", "It will be removed from the canvas and the document.", { ok: "Delete", danger: true }))) return;
    if (api) removeDiagramFromCanvas(api, did);
    const ed = editorRef.current;
    if (ed) {
      const tr = ed.state.tr;
      const ranges: [number, number][] = [];
      ed.state.doc.descendants((node, pos) => {
        if (node.type.name === "diagramEmbed" && node.attrs.id === did) ranges.push([pos, pos + node.nodeSize]);
      });
      ranges.reverse().forEach(([a, b]) => tr.delete(a, b));
      if (ranges.length) ed.view.dispatch(tr);
    }
    setDiagramList(diagramsRef.current.filter((d) => d.id !== did));
    setEditing(null);
  };

  const showOnCanvas = (did: string) => {
    if (layout === "doc") setLayout("both");
    setTimeout(() => {
      if (!api) return;
      if (!focusDiagram(api, did)) {
        const d = diagramsRef.current.find((x) => x.id === did);
        if (d) placeDiagram(api, d);
      }
    }, 60);
  };

  const ctx: FileCtxValue = {
    fileId: id,
    projectId: liveMeta?.projectId ?? null,
    diagrams,
    dark,
    openDiagram: setEditing,
    createDiagram,
    askNewDiagram: setPicker,
    showOnCanvas,
  };

  // ---------- keyboard ----------
  useEffect(() => {
    const openAI = () => setShowAI(true);
    window.addEventListener("plumb:ai", openAI);
    return () => window.removeEventListener("plumb:ai", openAI);
  }, []);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        flush();
        toast("Saved");
      } else if (mod && e.key.toLowerCase() === "e" && !e.shiftKey) {
        e.preventDefault();
        setShowExport(true);
      } else if (mod && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setPicker(layout === "doc" ? "doc" : "canvas");
      } else if (e.key === "Escape" && editing) setEditing(null);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [flush, layout, editing]);

  // ---------- split pane drag ----------
  const bodyRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const startDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    setDragging(true);
    const rect = bodyRef.current!.getBoundingClientRect();
    const move = (ev: MouseEvent) => {
      const pct = Math.min(80, Math.max(20, ((ev.clientX - rect.left) / rect.width) * 100));
      setSplit(pct);
    };
    const up = () => {
      setDragging(false);
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      setSplit((s) => (localStorage.setItem("chalk-split", String(Math.round(s))), s));
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  const changeLayout = (l: Layout) => {
    setLayout(l);
    updateMeta({ layout: l });
  };

  const editingDiagram = diagrams.find((d) => d.id === editing) ?? null;
  const apiRef = useRef<ExcalidrawImperativeAPI | null>(null);
  apiRef.current = api;
  const topRight = useCallback(
    () => (
      <div className="row" style={{ gap: 6 }}>
        <button className="btn icon" style={{ height: 36, width: 36 }} onClick={() => setShowSymbols((v) => !v)} title="Symbols: math, electronics, boards, Linux…">
          <Omega size={16} color="#ec4899" />
        </button>
        <button className="btn icon" style={{ height: 36, width: 36 }} onClick={() => apiRef.current && addStickyNote(apiRef.current)} title="Add a sticky note">
          <StickyNote size={16} color="#eab308" />
        </button>
        <button
          className="btn icon"
          style={{ height: 36, width: 36 }}
          title="Show / hide grid"
          onClick={() => {
            const a = apiRef.current;
            if (a) a.updateScene({ appState: { gridModeEnabled: !a.getAppState().gridModeEnabled } as any });
          }}
        >
          <Grid3x3 size={15} />
        </button>
        <button className="btn icon" style={{ height: 36, width: 36 }} onClick={() => setPicker("canvas")} title={`Add a diagram written as code (${MOD}+J)`}>
          <Code2 size={16} color="var(--accent)" />
        </button>
      </div>
    ),
    []
  );

  const moreMenu = () => [
    {
      label: "Duplicate file",
      icon: <Copy size={15} />,
      onClick: async () => {
        await flush();
        const nid = await duplicateFile(id);
        if (nid) go("/file/" + nid);
      },
    },
    { sep: true },
    {
      label: "Move to trash",
      icon: <Trash2 size={15} />,
      danger: true,
      onClick: async () => {
        await flush();
        await updateMeta({ archived: true, updatedAt: Date.now() });
        toast("Moved to trash");
        go("/");
      },
    },
    {
      label: "Delete forever",
      icon: <Trash2 size={15} />,
      danger: true,
      onClick: async () => {
        if (!(await confirm("Delete forever?", `"${title}" will be permanently deleted. This cannot be undone.`, { ok: "Delete forever", danger: true }))) return;
        pending.current = {};
        clearTimeout(timer.current);
        await deleteFileForever(id);
        go("/");
      },
    },
  ];

  const presentMenu = () => [
    {
      label: "Present document (a slide per heading)",
      icon: <FileText size={15} />,
      onClick: () => {
        const ed = editorRef.current;
        if (ed) setSlides(docSlides(ed.getHTML(), diagramsRef.current, title));
      },
    },
    {
      label: "Present canvas (a slide per frame)",
      icon: <PenTool size={15} />,
      onClick: async () => {
        if (!api) return;
        const s = await canvasSlides(api);
        if (!s.length) return toast("The canvas is empty");
        if (!api.getSceneElements().some((e) => e.type === "frame")) toast("Tip: draw frames (press F on the canvas) to make one slide per frame");
        setSlides(s);
      },
    },
  ];

  const diagramMenu = () => [
    { label: "New diagram on canvas", icon: <Plus size={15} />, onClick: () => setPicker("canvas") },
    { label: "New diagram in document", icon: <Plus size={15} />, onClick: () => setPicker("doc") },
    { label: "Diagram guide (how to write)", icon: <BookOpen size={15} />, onClick: () => openGuide() },
    ...(diagrams.length ? [{ heading: "Diagrams in this file" }] : []),
    ...diagrams.map((d) => ({ label: d.name, icon: <Shapes size={15} />, onClick: () => setEditing(d.id) })),
  ];

  const initialDoc = useMemo(() => props.content.doc, []);
  const initialCanvas = useMemo(() => props.content.canvas, []);

  return (
    <FileCtx.Provider value={ctx}>
      <div className="editor">
        <div className="ed-top">
          <button className="btn ghost icon" title="Back to files" onClick={() => (flush(), go(props.meta.folderId ? "/folder/" + props.meta.folderId : "/"))}>
            <ArrowLeft size={17} />
          </button>
          {liveMeta?.projectId && (
            <button
              className={`btn ghost icon ${showPages ? "active" : ""}`}
              title="Show / hide the project's pages"
              onClick={() => (setShowPages(!showPages), localStorage.setItem("plumb-pages-panel", showPages ? "0" : "1"))}
            >
              <PanelLeft size={16} />
            </button>
          )}
          {folderName && <span className="crumb">{folderName} /</span>}
          <input
            className="ed-title"
            value={title}
            size={Math.max(8, title.length + 1)}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => updateMeta({ title: title.trim() || "Untitled", updatedAt: Date.now() })}
            onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
          />
          <button
            className="btn ghost icon"
            title={favorite ? "Remove from favorites" : "Add to favorites"}
            onClick={() => {
              setFavorite(!favorite);
              updateMeta({ favorite: !favorite });
            }}
          >
            <Star size={16} className={favorite ? "star" : "faint"} fill={favorite ? "currentColor" : "none"} />
          </button>
          <span className="saved">{saved ? "Saved" : "Saving…"}</span>
          <span className="spacer" />
          <div className="seg">
            <button className={layout === "doc" ? "on" : ""} onClick={() => changeLayout("doc")} title="Document only">
              <FileText size={14} /> <span className="lbl">Document</span>
            </button>
            <button className={layout === "both" ? "on" : ""} onClick={() => changeLayout("both")} title="Document and canvas">
              <Columns2 size={14} /> <span className="lbl">Both</span>
            </button>
            <button className={layout === "canvas" ? "on" : ""} onClick={() => changeLayout("canvas")} title="Canvas only">
              <PenTool size={14} /> <span className="lbl">Canvas</span>
            </button>
          </div>
          <span className="spacer" />
          <button className="btn" onClick={(e) => menu.open(e, diagramMenu())}>
            <Shapes size={15} /> <span className="lbl">Diagrams</span> {diagrams.length ? `(${diagrams.length})` : ""} <ChevronDown size={14} />
          </button>
          <button className="btn" onClick={() => setShowAI(true)} title="AI helper: diagrams from text, summaries, flashcards">
            <Sparkles size={15} color="var(--accent)" /> <span className="lbl">AI</span>
          </button>
          <button className="btn" onClick={(e) => menu.open(e, presentMenu())} title="Present as slides">
            <Presentation size={15} /> <span className="lbl">Present</span>
          </button>
          <button className="btn ghost icon" onClick={() => (flush(), setShowHistory(true))} title="Version history">
            <History size={16} />
          </button>
          <FocusTimerButton />
          <button className="btn" onClick={() => setShowExport(true)} title={`Export (${MOD}+E)`}>
            <Download size={15} /> <span className="lbl">Export</span>
          </button>
          <button className="btn ghost icon" title="More" onClick={(e) => menu.open(e, moreMenu())}>
            <MoreHorizontal size={17} />
          </button>
          <button className="btn ghost icon" onClick={() => setTheme(dark ? "light" : "dark")} title="Toggle theme">
            {dark ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>

        <LessonBar fileId={id} />
        <div className="ed-body" ref={bodyRef} style={dragging ? { userSelect: "none" } : undefined}>
          {liveMeta?.projectId && showPages && <ProjectPagesPanel fileId={id} projectId={liveMeta.projectId} />}
          <div
            className="pane-doc"
            style={{
              width: layout === "both" ? `${split}%` : layout === "doc" ? "100%" : 0,
              display: layout === "canvas" ? "none" : undefined,
            }}
          >
            <DocEditor
              initial={initialDoc}
              onReady={(e) => (editorRef.current = e)}
              onChange={(json, text) => schedule({ doc: json, text: docToText(json) || text })}
            />
          </div>
          {layout === "both" && <div className={`divider ${dragging ? "drag" : ""}`} onMouseDown={startDrag} />}
          <div className="pane-canvas" style={{ display: layout === "doc" ? "none" : undefined }}>
            <CanvasPane
              initial={initialCanvas}
              theme={theme}
              onApi={setApi}
              onChange={onCanvasChange}
              onSelectDiagram={setSelDiagram}
              topRight={topRight}
            />
            {api && !editing && <CanvasSmartBar api={api} />}
            {api && showSymbols && <SymbolsPanel api={api} onClose={() => setShowSymbols(false)} />}
            {selDiagram && !editing && diagrams.some((d) => d.id === selDiagram) && (
              <button className="btn primary edit-diagram-btn" onClick={() => setEditing(selDiagram)}>
                <Code2 size={15} /> Edit diagram code
              </button>
            )}
          </div>
          {editingDiagram && (
            <DiagramPanel
              key={editingDiagram.id}
              diagram={editingDiagram}
              dark={dark}
              onChange={updateDiagram}
              onClose={() => setEditing(null)}
              onDelete={() => deleteDiagram(editingDiagram.id)}
              onInsertCanvas={() => showOnCanvas(editingDiagram.id)}
              onInsertDoc={() => insertEmbed(editingDiagram.id)}
              onCanvas={!!api && diagramElements(api, editingDiagram.id).length > 0}
            />
          )}
        </div>

        {picker && (
          <Modal title={picker === "doc" ? "Insert a diagram into the document" : "Add a diagram to the canvas"} onClose={() => setPicker(null)}>
            <div className="modal-body">
              <DiagramTypePicker
                onClose={() => setPicker(null)}
                onPick={(t) => {
                  const target = picker;
                  setPicker(null);
                  createDiagram(t, target);
                }}
              />
            </div>
          </Modal>
        )}
        {showHistory && (
          <HistoryDialog
            fileId={id}
            beforeChange={flush}
            onClose={() => setShowHistory(false)}
            onRestored={() => window.dispatchEvent(new Event("plumb:reload"))}
          />
        )}
        {showAI && (
          <AIDialog
            onClose={() => setShowAI(false)}
            getText={() => {
              const ed = editorRef.current;
              if (!ed) return { text: "", fromSelection: false };
              const { from, to } = ed.state.selection;
              const sel = from !== to ? ed.state.doc.textBetween(from, to, "\n") : "";
              return sel.trim() ? { text: sel, fromSelection: true } : { text: ed.getText({ blockSeparator: "\n" }), fromSelection: false };
            }}
            onInsertText={(text) => {
              const ed = editorRef.current;
              if (!ed) return;
              if (layout === "canvas") changeLayout("both");
              const pos = ed.state.selection.to;
              ed.chain().focus().insertContentAt(ed.state.selection.empty ? ed.state.doc.content.size : pos, textToNodes(text)).run();
            }}
            onCreateDiagram={(type, code) => createDiagram(type, "canvas", code)}
          />
        )}
        {slides && <Presenter slides={slides} onClose={() => setSlides(null)} />}
        {showExport && (
          <ExportDialog
            fileId={id}
            title={title}
            api={layout === "doc" ? api : api}
            editor={editorRef.current}
            diagrams={diagrams}
            onClose={() => setShowExport(false)}
          />
        )}
        {menu.node}
      </div>
    </FileCtx.Provider>
  );
}
