import { useEffect, useRef, useState } from "react";
import { exportToSvg } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { renderDiagram } from "../dsl";
import type { Diagram } from "../lib/db";

export type Slide = { kind: "html"; html: string } | { kind: "svg"; svg: string };

/** Splits the document into slides at every Heading 1 / Heading 2. */
export function docSlides(html: string, diagrams: Diagram[], title: string): Slide[] {
  const dom = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  dom.querySelectorAll("[data-diagram-embed]").forEach((el) => {
    const d = diagrams.find((x) => x.id === el.getAttribute("data-id"));
    if (!d) return el.remove();
    el.innerHTML = renderDiagram(d.type, d.code, false).svg;
    el.className = "slide-diagram";
  });
  const slides: string[] = [];
  let cur = "";
  for (const node of Array.from(dom.body.firstElementChild!.childNodes)) {
    const el = node as HTMLElement;
    if ((el.tagName === "H1" || el.tagName === "H2") && cur.trim()) {
      slides.push(cur);
      cur = "";
    }
    cur += el.outerHTML ?? el.textContent ?? "";
  }
  if (cur.trim()) slides.push(cur);
  if (!slides.length) slides.push(`<h1>${title}</h1>`);
  return slides.map((html) => ({ kind: "html", html }));
}

/** One slide per frame on the canvas (or the whole canvas if there are no frames). */
export async function canvasSlides(api: ExcalidrawImperativeAPI): Promise<Slide[]> {
  const elements = api.getSceneElements();
  const files = api.getFiles();
  const appState = { exportBackground: true, viewBackgroundColor: api.getAppState().viewBackgroundColor || "#ffffff" };
  const frames = elements
    .filter((e) => e.type === "frame" || e.type === "magicframe")
    .sort((a, b) => (Math.abs(a.y - b.y) > 80 ? a.y - b.y : a.x - b.x));
  const out: Slide[] = [];
  if (!frames.length) {
    if (!elements.length) return [];
    const svg = await exportToSvg({ elements, files, appState, exportPadding: 30 } as any);
    return [{ kind: "svg", svg: svg.outerHTML }];
  }
  for (const f of frames) {
    const svg = await exportToSvg({ elements, files, appState, exportingFrame: f, exportPadding: 0 } as any);
    out.push({ kind: "svg", svg: svg.outerHTML });
  }
  return out;
}

export function Presenter({ slides, onClose }: { slides: Slide[]; onClose: () => void }) {
  const [i, setI] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.requestFullscreen?.().catch(() => {});
    const on = (e: KeyboardEvent) => {
      if (["ArrowRight", "ArrowDown", " ", "PageDown", "Enter"].includes(e.key)) (e.preventDefault(), setI((x) => Math.min(x + 1, slides.length - 1)));
      else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(e.key)) (e.preventDefault(), setI((x) => Math.max(x - 1, 0)));
      else if (e.key === "Escape") onClose();
      else if (e.key === "Home") setI(0);
      else if (e.key === "End") setI(slides.length - 1);
    };
    const fs = () => !document.fullscreenElement && onClose();
    window.addEventListener("keydown", on, true);
    document.addEventListener("fullscreenchange", fs);
    return () => {
      window.removeEventListener("keydown", on, true);
      document.removeEventListener("fullscreenchange", fs);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);
  const s = slides[i];
  return (
    <div className="presenter" ref={ref} onClick={(e) => e.target === e.currentTarget && setI((x) => Math.min(x + 1, slides.length - 1))}>
      {s.kind === "html" ? (
        <div className="slide-html" dangerouslySetInnerHTML={{ __html: s.html }} />
      ) : (
        <div className="slide-svg" dangerouslySetInnerHTML={{ __html: s.svg }} />
      )}
      <div className="presenter-bar">
        <button onClick={() => setI(Math.max(i - 1, 0))} disabled={i === 0}><ChevronLeft size={18} /></button>
        <span>{i + 1} / {slides.length}</span>
        <button onClick={() => setI(Math.min(i + 1, slides.length - 1))} disabled={i === slides.length - 1}><ChevronRight size={18} /></button>
        <button onClick={onClose} title="Exit (Esc)"><X size={18} /></button>
      </div>
      <div className="presenter-progress" style={{ width: `${((i + 1) / slides.length) * 100}%` }} />
    </div>
  );
}
