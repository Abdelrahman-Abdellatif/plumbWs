import { useEffect, useState } from "react";
import { exportToBlob, exportToSvg } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { Editor } from "@tiptap/react";
import { Download, Printer, Copy } from "lucide-react";
import { renderDiagram } from "../dsl";
import { exportSingleFile, type Diagram } from "../lib/db";
import { docToMarkdown } from "../lib/markdown";
import { download, safeName, svgToPngBlob } from "../lib/util";
import { Modal, toast } from "./ui";

type Tab = "canvas" | "doc" | "diagrams" | "file";

export function ExportDialog(props: {
  fileId: string;
  title: string;
  api: ExcalidrawImperativeAPI | null;
  editor: Editor | null;
  diagrams: Diagram[];
  onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>(props.api ? "canvas" : "doc");
  const [fmt, setFmt] = useState<"png" | "svg">("png");
  const [scale, setScale] = useState(2);
  const [bg, setBg] = useState(true);
  const [dark, setDark] = useState(false);
  const [onlySel, setOnlySel] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const name = safeName(props.title);

  const canvasData = () => {
    const api = props.api!;
    let elements = api.getSceneElements();
    const sel = api.getAppState().selectedElementIds;
    if (onlySel && Object.keys(sel).length) elements = elements.filter((e) => sel[e.id]);
    return {
      elements,
      files: api.getFiles(),
      appState: {
        exportBackground: bg,
        exportWithDarkMode: dark,
        exportScale: scale,
        viewBackgroundColor: api.getAppState().viewBackgroundColor,
      },
      exportPadding: 20,
    };
  };

  useEffect(() => {
    if (tab !== "canvas" || !props.api) return;
    let url: string | null = null;
    const data = canvasData();
    if (!data.elements.length) {
      setPreview(null);
      return;
    }
    exportToBlob({ ...data, mimeType: "image/png", appState: { ...data.appState, exportScale: 1 } } as any).then((b: Blob) => {
      url = URL.createObjectURL(b);
      setPreview(url);
    });
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [tab, bg, dark, onlySel]);

  const exportCanvas = async () => {
    const data = canvasData();
    if (!data.elements.length) return toast("The canvas is empty");
    if (fmt === "png") download(name + ".png", await exportToBlob({ ...data, mimeType: "image/png" } as any));
    else {
      const svg = await exportToSvg({ ...data, appState: { ...data.appState, exportEmbedScene: false } } as any);
      download(name + ".svg", new XMLSerializer().serializeToString(svg), "image/svg+xml");
    }
  };

  const copyCanvasPng = async () => {
    const data = canvasData();
    if (!data.elements.length) return toast("The canvas is empty");
    const blob = await exportToBlob({ ...data, mimeType: "image/png" } as any);
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    toast("Copied image to clipboard");
  };

  const docHtml = () => {
    const html = props.editor?.getHTML() ?? "";
    const dom = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
    dom.querySelectorAll("[data-diagram-embed]").forEach((el) => {
      const d = props.diagrams.find((x) => x.id === el.getAttribute("data-id"));
      if (!d) return el.remove();
      const r = renderDiagram(d.type, d.code, false);
      el.innerHTML = r.svg;
      el.setAttribute("style", "text-align:center;margin:1em 0");
    });
    return dom.body.firstElementChild!.innerHTML;
  };

  const fullHtml = () => `<!doctype html><html><head><meta charset="utf-8"><title>${props.title}</title>
<style>body{font-family:Inter,Segoe UI,system-ui,sans-serif;max-width:780px;margin:40px auto;padding:0 24px;line-height:1.6;color:#1d1d1b}
h1,h2,h3{line-height:1.25}h2{border-bottom:1px solid #e4e4e0;padding-bottom:.2em}pre{background:#f5f5f3;padding:12px;border-radius:8px;overflow:auto}
code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.9em}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ddd;padding:6px 9px;text-align:left}
th{background:#f2f2ef}blockquote{border-left:3px solid #ddd;margin:0;padding-left:14px;color:#555}svg{max-width:100%;height:auto}
ul[data-type=taskList]{list-style:none;padding-left:0}ul[data-type=taskList] li{display:flex;gap:8px}ul[data-type=taskList] li>label{margin-top:2px}
@media print{body{margin:0}}</style></head><body>${docHtml()}</body></html>`;

  const printPdf = () => {
    const iframe = document.createElement("iframe");
    iframe.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
    document.body.appendChild(iframe);
    const w = iframe.contentWindow!;
    w.document.open();
    w.document.write(fullHtml());
    w.document.close();
    setTimeout(() => {
      w.focus();
      w.print();
      setTimeout(() => iframe.remove(), 1000);
    }, 300);
  };

  const tabs: [Tab, string][] = [
    ["canvas", "Canvas"],
    ["doc", "Document"],
    ["diagrams", "Diagrams"],
    ["file", "Whole file"],
  ];

  return (
    <Modal title="Export" onClose={props.onClose}>
      <div className="modal-body">
        <div className="seg" style={{ marginBottom: 16 }}>
          {tabs.map(([t, l]) => (
            <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)} disabled={t === "canvas" && !props.api}>
              {l}
            </button>
          ))}
        </div>

        {tab === "canvas" && (
          <>
            <div className="export-preview">{preview ? <img src={preview} alt="preview" /> : <span className="faint">Nothing to export</span>}</div>
            <div className="opt-group">
              <label>Format</label>
              <div className="seg">
                <button className={fmt === "png" ? "on" : ""} onClick={() => setFmt("png")}>PNG</button>
                <button className={fmt === "svg" ? "on" : ""} onClick={() => setFmt("svg")}>SVG</button>
              </div>
              {fmt === "png" && (
                <div className="seg" style={{ marginLeft: 10 }}>
                  {[1, 2, 3].map((s) => (
                    <button key={s} className={scale === s ? "on" : ""} onClick={() => setScale(s)}>
                      {s}x
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="opt-group row" style={{ gap: 18 }}>
              <label className="row" style={{ textTransform: "none", fontWeight: 400, fontSize: 13, margin: 0 }}>
                <input type="checkbox" checked={bg} onChange={(e) => setBg(e.target.checked)} /> Background
              </label>
              <label className="row" style={{ textTransform: "none", fontWeight: 400, fontSize: 13, margin: 0 }}>
                <input type="checkbox" checked={dark} onChange={(e) => setDark(e.target.checked)} /> Dark mode
              </label>
              <label className="row" style={{ textTransform: "none", fontWeight: 400, fontSize: 13, margin: 0 }}>
                <input type="checkbox" checked={onlySel} onChange={(e) => setOnlySel(e.target.checked)} /> Only selected
              </label>
            </div>
            <div className="row">
              <button className="btn primary" onClick={exportCanvas}>
                <Download size={15} /> Download {fmt.toUpperCase()}
              </button>
              <button className="btn" onClick={copyCanvasPng}>
                <Copy size={15} /> Copy as PNG
              </button>
            </div>
          </>
        )}

        {tab === "doc" && (
          <div className="row" style={{ flexWrap: "wrap" }}>
            <button
              className="btn primary"
              onClick={() => download(name + ".md", docToMarkdown(props.editor?.getJSON() as any, props.diagrams), "text/markdown")}
            >
              <Download size={15} /> Markdown (.md)
            </button>
            <button className="btn" onClick={() => download(name + ".html", fullHtml(), "text/html")}>
              <Download size={15} /> HTML page
            </button>
            <button className="btn" onClick={printPdf}>
              <Printer size={15} /> PDF (print)
            </button>
            <button
              className="btn"
              onClick={() => (navigator.clipboard.writeText(docToMarkdown(props.editor?.getJSON() as any, props.diagrams)), toast("Markdown copied"))}
            >
              <Copy size={15} /> Copy Markdown
            </button>
            <p className="faint" style={{ fontSize: 12.5, width: "100%" }}>
              For PDF, pick “Save as PDF” as the printer. Diagrams in the document are included as images (in Markdown as code).
            </p>
          </div>
        )}

        {tab === "diagrams" && (
          <div>
            {!props.diagrams.length && <p className="faint">This file has no diagrams yet.</p>}
            {props.diagrams.map((d) => (
              <div key={d.id} className="row" style={{ padding: "6px 0", borderBottom: "1px solid var(--border)" }}>
                <span style={{ flex: 1 }}>{d.name}</span>
                <button
                  className="btn"
                  onClick={() => {
                    const r = renderDiagram(d.type, d.code, false);
                    if (!r.error) download(safeName(d.name) + ".svg", r.svg, "image/svg+xml");
                  }}
                >
                  SVG
                </button>
                <button
                  className="btn"
                  onClick={async () => {
                    const r = renderDiagram(d.type, d.code, false);
                    if (!r.error) download(safeName(d.name) + ".png", await svgToPngBlob(r.svg, r.width, r.height, 2, "#ffffff"));
                  }}
                >
                  PNG
                </button>
                <button className="btn" onClick={() => download(safeName(d.name) + ".txt", d.code, "text/plain")}>
                  Code
                </button>
              </div>
            ))}
          </div>
        )}

        {tab === "file" && (
          <div>
            <p className="muted" style={{ marginTop: 0 }}>
              Saves the document, canvas and diagrams into one file. Open it later with <b>Backup &amp; import → Import a file</b>.
            </p>
            <button
              className="btn primary"
              onClick={async () => download(name + ".plumb.json", JSON.stringify(await exportSingleFile(props.fileId)), "application/json")}
            >
              <Download size={15} /> Download .plumb.json
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
