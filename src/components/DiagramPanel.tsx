import { useEffect, useMemo, useRef, useState } from "react";
import { openGuide } from "../lib/guide";
import { BookOpen, CircleHelp, FileText, Map as MapIcon, MoreHorizontal, Trash2, X, RotateCcw, Copy, Download } from "lucide-react";
import { DIAGRAM_TYPES, EXAMPLES, SYNTAX_HELP, renderDiagram } from "../dsl";
import type { Diagram, DiagramType } from "../lib/db";
import { confirm, toast, useMenu } from "./ui";
import { download, safeName, svgToPngBlob } from "../lib/util";

export function DiagramPanel(props: {
  diagram: Diagram;
  dark: boolean;
  onChange: (d: Diagram) => void;
  onClose: () => void;
  onDelete: () => void;
  onInsertCanvas: () => void;
  onInsertDoc: () => void;
  onCanvas: boolean;
}) {
  const d = props.diagram;
  const [code, setCode] = useState(d.code);
  const [help, setHelp] = useState(false);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const gutRef = useRef<HTMLDivElement>(null);
  const menu = useMenu();

  // keep local state in sync when switching diagrams
  useEffect(() => setCode(d.code), [d.id]);

  // push changes up (debounced) so the canvas and document update live
  useEffect(() => {
    if (code === d.code) return;
    const t = setTimeout(() => props.onChange({ ...d, code }), 250);
    return () => clearTimeout(t);
  }, [code]);

  const r = useMemo(() => renderDiagram(d.type, code, props.dark), [d.type, code, props.dark]);
  const lines = code.split("\n").length;

  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const ta = e.currentTarget;
    if (e.key === "Tab") {
      e.preventDefault();
      const s = ta.selectionStart,
        en = ta.selectionEnd;
      const v = code.slice(0, s) + "  " + code.slice(en);
      setCode(v);
      requestAnimationFrame(() => ta.setSelectionRange(s + 2, s + 2));
    } else if (e.key === "Enter") {
      // keep indentation, and indent after "{"
      const s = ta.selectionStart;
      const lineStart = code.lastIndexOf("\n", s - 1) + 1;
      const indent = code.slice(lineStart).match(/^\s*/)![0];
      const extra = code.slice(0, s).trimEnd().endsWith("{") ? "  " : "";
      e.preventDefault();
      const ins = "\n" + indent + extra;
      setCode(code.slice(0, s) + ins + code.slice(ta.selectionEnd));
      requestAnimationFrame(() => ta.setSelectionRange(s + ins.length, s + ins.length));
    } else if (e.key === "}" ) {
      // outdent closing brace
      const s = ta.selectionStart;
      const lineStart = code.lastIndexOf("\n", s - 1) + 1;
      const before = code.slice(lineStart, s);
      if (/^\s+$/.test(before)) {
        e.preventDefault();
        const nb = before.slice(0, Math.max(0, before.length - 2));
        const v = code.slice(0, lineStart) + nb + "}" + code.slice(ta.selectionEnd);
        setCode(v);
        const pos = lineStart + nb.length + 1;
        requestAnimationFrame(() => ta.setSelectionRange(pos, pos));
      }
    }
  };

  const changeType = async (t: DiagramType) => {
    if (t === d.type) return;
    const isExample = Object.values(EXAMPLES).some((ex) => ex.trim() === code.trim()) || !code.trim();
    if (isExample || (await confirm("Change diagram type?", "Load the example code for this type? Your current code will be replaced.", { ok: "Load example" }))) {
      setCode(EXAMPLES[t]);
      props.onChange({ ...d, type: t, code: EXAMPLES[t] });
    } else props.onChange({ ...d, type: t, code });
  };

  const moreItems = [
    { label: "Copy code", icon: <Copy size={15} />, onClick: () => (navigator.clipboard.writeText(code), toast("Code copied")) },
    {
      label: "Download SVG",
      icon: <Download size={15} />,
      onClick: () => {
        const rr = renderDiagram(d.type, code, false);
        if (!rr.error) download(safeName(d.name) + ".svg", rr.svg, "image/svg+xml");
      },
    },
    {
      label: "Download PNG",
      icon: <Download size={15} />,
      onClick: async () => {
        const rr = renderDiagram(d.type, code, false);
        if (!rr.error) download(safeName(d.name) + ".png", await svgToPngBlob(rr.svg, rr.width, rr.height, 2, "#ffffff"));
      },
    },
    { label: "Reset to example", icon: <RotateCcw size={15} />, onClick: () => setCode(EXAMPLES[d.type]) },
    { sep: true },
    { label: "Delete diagram", icon: <Trash2 size={15} />, danger: true, onClick: props.onDelete },
  ];

  return (
    <div
      className="dpanel"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") props.onClose();
      }}
    >
      <div className="dpanel-head">
        <input className="input" style={{ flex: 1 }} value={d.name} onChange={(e) => props.onChange({ ...d, code, name: e.target.value })} />
        <select className="input" style={{ width: 150 }} value={d.type} onChange={(e) => changeType(e.target.value as DiagramType)}>
          {DIAGRAM_TYPES.map((t) => (
            <option key={t.type} value={t.type}>
              {t.label}
            </option>
          ))}
        </select>
        <button className={`btn icon ${help ? "active" : ""}`} title="Syntax help" onClick={() => setHelp(!help)}>
          <CircleHelp size={15} />
        </button>
        <button className="btn icon" title="More" onClick={(e) => menu.open(e, moreItems)}>
          <MoreHorizontal size={15} />
        </button>
        <button className="btn ghost icon" title="Close (Esc)" onClick={props.onClose}>
          <X size={16} />
        </button>
      </div>
      <div className="row" style={{ padding: "6px 10px", borderBottom: "1px solid var(--border)", gap: 6 }}>
        <button className="btn" onClick={props.onInsertCanvas} title={props.onCanvas ? "Show this diagram on the canvas" : "Put this diagram on the canvas"}>
          <MapIcon size={14} /> {props.onCanvas ? "Show on canvas" : "Add to canvas"}
        </button>
        <button className="btn" onClick={props.onInsertDoc} title="Insert into the document at the cursor">
          <FileText size={14} /> Add to document
        </button>
        <span className="spacer" />
        <span className="faint" style={{ fontSize: 12 }}>
          Updates live
        </span>
      </div>
      {help && (
        <div className="help">
          <button className="btn" style={{ float: "right" }} onClick={() => openGuide(d.type)}>
            <BookOpen size={14} /> Full guide
          </button>
          {SYNTAX_HELP[d.type]}
        </div>
      )}
      {r.error && (
        <div className="code-err">
          {r.error.line ? `Line ${r.error.line}: ` : ""}
          {r.error.message}
        </div>
      )}
      <div className="code-wrap">
        <div className="code-gutter" ref={gutRef}>
          {Array.from({ length: lines }, (_, i) => (
            <div key={i} className={r.error?.line === i + 1 ? "err" : ""}>
              {i + 1}
            </div>
          ))}
        </div>
        <textarea
          ref={taRef}
          className="code-area"
          spellCheck={false}
          wrap="off"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={onKey}
          onScroll={(e) => gutRef.current && (gutRef.current.scrollTop = e.currentTarget.scrollTop)}
          autoFocus
        />
      </div>
      <div className="preview">{!r.error && r.svg ? <div dangerouslySetInnerHTML={{ __html: r.svg }} /> : <span className="faint">Fix the error to see the preview</span>}</div>
      {menu.node}
    </div>
  );
}

export function DiagramTypePicker(props: { onPick: (t: DiagramType) => void; onClose: () => void }) {
  return (
    <div className="type-grid">
      {DIAGRAM_TYPES.map((t) => (
        <button key={t.type} className="tpl" onClick={() => props.onPick(t.type)}>
          <div>
            <b>{t.label}</b>
            <span>{t.desc}</span>
          </div>
        </button>
      ))}
    </div>
  );
}
