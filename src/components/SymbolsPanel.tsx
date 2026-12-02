import { useMemo, useState } from "react";
import { convertToExcalidrawElements, CaptureUpdateAction, FONT_FAMILY } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { Search, X } from "lucide-react";
import { SYMBOLS, type SymbolItem } from "../lib/symbols";
import { uid } from "../lib/db";
import { svgToDataUrl } from "../lib/util";
import { toast } from "./ui";

function viewCenter(api: ExcalidrawImperativeAPI) {
  const st = api.getAppState();
  const z = st.zoom.value;
  return { x: -st.scrollX + st.width / 2 / z, y: -st.scrollY + st.height / 2 / z };
}

export function insertSymbol(api: ExcalidrawImperativeAPI, s: SymbolItem) {
  const c = viewCenter(api);
  // small random offset so repeated inserts don't stack exactly
  const jitter = () => (Math.random() - 0.5) * 40;
  let els: any[];
  if (s.text) {
    const size = s.text.length > 3 ? 28 : 44;
    els = convertToExcalidrawElements([
      {
        type: "text",
        text: s.text,
        x: c.x + jitter() - (s.text.length * size) / 4,
        y: c.y + jitter() - size / 2,
        fontSize: size,
        fontFamily: FONT_FAMILY["Liberation Sans"],
        strokeColor: api.getAppState().currentItemStrokeColor,
      } as any,
    ]);
  } else {
    const fileId = "sym-" + uid();
    api.addFiles([{ id: fileId as any, dataURL: svgToDataUrl(s.svg!) as any, mimeType: "image/svg+xml", created: Date.now() }]);
    const w = s.w ?? 100,
      h = s.h ?? 100;
    els = convertToExcalidrawElements([
      { type: "image", fileId: fileId as any, x: c.x - w / 2 + jitter(), y: c.y - h / 2 + jitter(), width: w, height: h, status: "saved" } as any,
    ]);
  }
  api.updateScene({
    elements: [...api.getSceneElementsIncludingDeleted(), ...els],
    appState: { selectedElementIds: Object.fromEntries(els.map((e) => [e.id, true])) as any },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
}

export function SymbolsPanel({ api, onClose }: { api: ExcalidrawImperativeAPI; onClose: () => void }) {
  const [cat, setCat] = useState(() => localStorage.getItem("plumb-sym-cat") || "math");
  const [q, setQ] = useState("");
  const items = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return SYMBOLS.find((c) => c.id === cat)?.items ?? [];
    return SYMBOLS.flatMap((c) => c.items).filter((i) => (i.name + " " + (i.keywords ?? "") + " " + (i.text ?? "")).toLowerCase().includes(s));
  }, [cat, q]);

  return (
    <div className="sympanel" onKeyDown={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
      <div className="row" style={{ padding: "10px 10px 6px" }}>
        <b style={{ fontSize: 14 }}>Symbols</b>
        <span className="spacer" />
        <button className="btn ghost icon" onClick={onClose} title="Close">
          <X size={16} />
        </button>
      </div>
      <div className="search" style={{ width: "auto", margin: "0 10px 8px" }}>
        <Search size={15} />
        <input className="input" placeholder="Search: pi, resistor, raspberry, gpu…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {!q && (
        <div className="sym-cats">
          {SYMBOLS.map((c) => (
            <button key={c.id} className={c.id === cat ? "on" : ""} onClick={() => (setCat(c.id), localStorage.setItem("plumb-sym-cat", c.id))}>
              {c.name}
            </button>
          ))}
        </div>
      )}
      <div className={`sym-grid ${items[0]?.text ? "text" : ""}`}>
        {items.map((s) => (
          <button
            key={s.id}
            className="sym"
            title={s.name}
            onClick={() => {
              insertSymbol(api, s);
              if (!s.text) toast(`${s.name} added — drag the corners to resize`);
            }}
          >
            {s.text ? <span className="sym-text">{s.text}</span> : <img src={svgToDataUrl(s.svg!)} alt={s.name} />}
            {!s.text && <span className="sym-name">{s.name}</span>}
          </button>
        ))}
        {!items.length && <div className="faint" style={{ padding: 16, fontSize: 13 }}>Nothing found.</div>}
      </div>
    </div>
  );
}
