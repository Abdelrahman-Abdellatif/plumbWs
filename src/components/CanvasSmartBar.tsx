import { useEffect, useState } from "react";
import { convertToExcalidrawElements, newElementWith, CaptureUpdateAction, FONT_FAMILY } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { ArrowRight, ArrowDown, Spline, CornerDownRight, Minus as LineIcon, Plus, Minus, Type, Link2 } from "lucide-react";
import { uid } from "../lib/db";

/* ------------------------------------------------------------------ */
/* Fonts                                                                */
/* ------------------------------------------------------------------ */

export const FONTS: { id: number; label: string; css: string; lineHeight: number }[] = [
  { id: FONT_FAMILY.Excalifont, label: "Hand-drawn", css: "Excalifont", lineHeight: 1.25 },
  { id: FONT_FAMILY.Virgil, label: "Sketchy (Virgil)", css: "Virgil", lineHeight: 1.25 },
  { id: FONT_FAMILY.Nunito, label: "Rounded (Nunito)", css: "Nunito", lineHeight: 1.35 },
  { id: FONT_FAMILY["Liberation Sans"], label: "Clean (Sans)", css: "Liberation Sans", lineHeight: 1.15 },
  { id: FONT_FAMILY.Helvetica, label: "Helvetica", css: "Helvetica", lineHeight: 1.15 },
  { id: FONT_FAMILY["Lilita One"], label: "Bold title (Lilita)", css: "Lilita One", lineHeight: 1.15 },
  { id: FONT_FAMILY["Comic Shanns"], label: "Comic", css: "Comic Shanns", lineHeight: 1.25 },
  { id: FONT_FAMILY.Cascadia, label: "Code (Cascadia)", css: "Cascadia", lineHeight: 1.2 },
];
const fontById = (id: number) => FONTS.find((f) => f.id === id) ?? FONTS[0];
const SIZES = [12, 16, 20, 24, 28, 36, 48, 64, 80, 96];

let ctx: CanvasRenderingContext2D | null = null;
function measure(text: string, size: number, font: string) {
  if (!ctx) ctx = document.createElement("canvas").getContext("2d");
  ctx!.font = `${size}px "${font}", "Segoe UI Emoji"`;
  return ctx!.measureText(text).width;
}
function wrap(text: string, size: number, font: string, maxW: number) {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    const words = para.split(" ");
    let cur = "";
    for (const w of words) {
      const t = cur ? cur + " " + w : w;
      if (!cur || measure(t, size, font) <= maxW) cur = t;
      else {
        out.push(cur);
        cur = w;
      }
    }
    out.push(cur);
  }
  return out;
}

async function applyText(api: ExcalidrawImperativeAPI, patch: { fontFamily?: number; fontSize?: number; delta?: number }) {
  const all = api.getSceneElementsIncludingDeleted();
  const byId = new Map(all.map((e) => [e.id, e]));
  const sel = api.getAppState().selectedElementIds;
  const targets = new Set<string>();
  for (const e of all) {
    if (!sel[e.id] || e.isDeleted) continue;
    if (e.type === "text") targets.add(e.id);
    for (const b of e.boundElements ?? []) if (b.type === "text") targets.add(b.id);
  }
  if (!targets.size) return;
  const updates = new Map<string, any>();
  let lastFamily = 0,
    lastSize = 0;
  for (const id of targets) {
    const t: any = byId.get(id);
    if (!t) continue;
    const family = patch.fontFamily ?? t.fontFamily;
    const size = Math.max(6, Math.min(400, patch.fontSize ?? (patch.delta ? t.fontSize + patch.delta : t.fontSize)));
    const f = fontById(family);
    await document.fonts.load(`${size}px "${f.css}"`).catch(() => {});
    const container: any = t.containerId ? byId.get(t.containerId) : null;
    const raw = t.originalText ?? t.text;
    const lines = container ? wrap(raw, size, f.css, Math.max(20, container.width - 10)) : raw.split("\n");
    const w = Math.max(...lines.map((l: string) => measure(l, size, f.css)), 1);
    const h = lines.length * size * f.lineHeight;
    const upd: any = { fontFamily: family, fontSize: size, lineHeight: f.lineHeight, width: w, height: h, text: lines.join("\n") };
    if (container) {
      const ch = Math.max(container.height, h + 10);
      if (ch !== container.height) updates.set(container.id, newElementWith(container, { height: ch }));
      upd.x = container.x + (container.width - w) / 2;
      upd.y = container.y + (ch - h) / 2;
    }
    updates.set(id, newElementWith(t, upd));
    lastFamily = family;
    lastSize = size;
  }
  api.updateScene({
    elements: all.map((e) => updates.get(e.id) ?? e),
    appState: { currentItemFontFamily: lastFamily as any, currentItemFontSize: lastSize },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
}

/* ------------------------------------------------------------------ */
/* Connections                                                          */
/* ------------------------------------------------------------------ */

export type ArrowStyle = "elbow" | "curved" | "straight";
const BINDABLE = new Set(["rectangle", "ellipse", "diamond", "image", "frame", "embeddable", "iframe"]);

type Side = "left" | "right" | "top" | "bottom";
const GAP = 6;

function chooseSides(a: any, b: any): [Side, Side] {
  const right = b.x - (a.x + a.width),
    left = a.x - (b.x + b.width),
    down = b.y - (a.y + a.height),
    up = a.y - (b.y + b.height);
  const best = Math.max(right, left, down, up);
  if (best < 20) return ["right", "right"];
  if (best === right) return ["right", "left"];
  if (best === left) return ["left", "right"];
  if (best === down) return ["bottom", "top"];
  return ["top", "bottom"];
}

function sidePoint(e: any, side: Side): [number, number] {
  const cx = e.x + e.width / 2,
    cy = e.y + e.height / 2;
  if (side === "left") return [e.x - GAP, cy];
  if (side === "right") return [e.x + e.width + GAP, cy];
  if (side === "top") return [cx, e.y - GAP];
  return [cx, e.y + e.height + GAP];
}
const FIXED: Record<Side, [number, number]> = { left: [0, 0.5001], right: [1, 0.5001], top: [0.5001, 0], bottom: [0.5001, 1] };

/** Builds an arrow from a to b that is bound (glued) to both shapes. */
function buildArrow(a: any, b: any, style: ArrowStyle, api: ExcalidrawImperativeAPI) {
  const st = api.getAppState();
  const [s1, s2] = chooseSides(a, b);
  const p1 = sidePoint(a, s1),
    p2 = sidePoint(b, s2);
  let pts: [number, number][];
  if (style === "elbow") {
    const vert = (s: Side) => s === "top" || s === "bottom";
    if (s1 === s2) {
      const x = Math.max(p1[0], p2[0]) + 40;
      pts = [p1, [x, p1[1]], [x, p2[1]], p2];
    } else if (vert(s1)) {
      const my = (p1[1] + p2[1]) / 2;
      pts = Math.abs(p1[0] - p2[0]) < 1 ? [p1, p2] : [p1, [p1[0], my], [p2[0], my], p2];
    } else {
      const mx = (p1[0] + p2[0]) / 2;
      pts = Math.abs(p1[1] - p2[1]) < 1 ? [p1, p2] : [p1, [mx, p1[1]], [mx, p2[1]], p2];
    }
  } else pts = [p1, p2];
  const [arrow] = convertToExcalidrawElements([
    {
      type: "arrow",
      x: p1[0],
      y: p1[1],
      points: pts.map(([x, y]) => [x - p1[0], y - p1[1]]),
      strokeColor: st.currentItemStrokeColor,
      strokeWidth: st.currentItemStrokeWidth,
      roughness: style === "elbow" ? 0 : st.currentItemRoughness,
      elbowed: style === "elbow",
      roundness: style === "curved" ? { type: 2 } : null,
      endArrowhead: "arrow",
    } as any,
  ]) as any[];
  arrow.startBinding = { elementId: a.id, focus: 0, gap: GAP, ...(style === "elbow" ? { fixedPoint: FIXED[s1] } : {}) };
  arrow.endBinding = { elementId: b.id, focus: 0, gap: GAP, ...(style === "elbow" ? { fixedPoint: FIXED[s2] } : {}) };
  return arrow;
}

/** Connects the given elements in order with bound arrows. */
export function connectElements(api: ExcalidrawImperativeAPI, ids: string[], style: ArrowStyle) {
  const all = api.getSceneElementsIncludingDeleted();
  const byId = new Map(all.map((e) => [e.id, e]));
  const shapes = ids.map((id) => byId.get(id)!).filter(Boolean);
  if (shapes.length < 2) return;
  const newArrows: any[] = [];
  const bound = new Map<string, any[]>();
  for (let i = 0; i < shapes.length - 1; i++) {
    const a: any = shapes[i],
      b: any = shapes[i + 1];
    const arrow = buildArrow(a, b, style, api);
    newArrows.push(arrow);
    for (const s of [a, b]) bound.set(s.id, [...(bound.get(s.id) ?? []), { id: arrow.id, type: "arrow" }]);
  }
  const next = all.map((e) => (bound.has(e.id) ? newElementWith(e as any, { boundElements: [...(e.boundElements ?? []), ...bound.get(e.id)!] }) : e));
  api.updateScene({ elements: [...next, ...newArrows], captureUpdate: CaptureUpdateAction.IMMEDIATELY });
}

/** Adds a copy of the selected shape next to it, connected with an arrow. */
function addNext(api: ExcalidrawImperativeAPI, src: any, dir: "right" | "down", style: ArrowStyle) {
  const gap = 90;
  const [shape] = convertToExcalidrawElements([
    {
      type: src.type,
      x: dir === "right" ? src.x + src.width + gap : src.x,
      y: dir === "down" ? src.y + src.height + gap : src.y,
      width: src.width,
      height: src.height,
      strokeColor: src.strokeColor,
      backgroundColor: src.backgroundColor,
      fillStyle: src.fillStyle,
      strokeWidth: src.strokeWidth,
      strokeStyle: src.strokeStyle,
      roughness: src.roughness,
      roundness: src.roundness,
    } as any,
  ]) as any[];
  const arrow = buildArrow(src, shape, style, api);
  shape.boundElements = [{ id: arrow.id, type: "arrow" }];
  const all = api.getSceneElementsIncludingDeleted();
  const next = all.map((e) =>
    e.id === src.id ? newElementWith(e as any, { boundElements: [...(e.boundElements ?? []), { id: arrow.id, type: "arrow" }] }) : e
  );
  api.updateScene({
    elements: [...next, shape, arrow],
    appState: { selectedElementIds: { [shape.id]: true } as any },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
}

/* ------------------------------------------------------------------ */
/* Sticky notes                                                         */
/* ------------------------------------------------------------------ */

const NOTE_COLORS = ["#ffec99", "#ffc9c9", "#b2f2bb", "#a5d8ff", "#eebefa", "#ffd8a8"];
let noteIdx = 0;
export function addStickyNote(api: ExcalidrawImperativeAPI) {
  const st = api.getAppState();
  const z = st.zoom.value;
  const cx = -st.scrollX + st.width / 2 / z - 90 + (noteIdx % 4) * 24;
  const cy = -st.scrollY + st.height / 2 / z - 90 + (noteIdx % 4) * 24;
  const color = NOTE_COLORS[noteIdx++ % NOTE_COLORS.length];
  const els = convertToExcalidrawElements([
    {
      type: "rectangle",
      x: cx,
      y: cy,
      width: 180,
      height: 180,
      backgroundColor: color,
      fillStyle: "solid",
      strokeColor: "#1e1e1e",
      strokeWidth: 1,
      roughness: 0,
      roundness: { type: 3 },
      label: { text: "Note", fontSize: 20, fontFamily: FONT_FAMILY.Excalifont, strokeColor: "#1e1e1e" },
    } as any,
  ]);
  api.updateScene({
    elements: [...api.getSceneElementsIncludingDeleted(), ...els],
    appState: { selectedElementIds: { [els[0].id]: true } as any },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
}

/* ------------------------------------------------------------------ */
/* The floating bar                                                     */
/* ------------------------------------------------------------------ */

export function CanvasSmartBar({ api }: { api: ExcalidrawImperativeAPI }) {
  const [sel, setSel] = useState<any[]>([]);
  const [editing, setEditing] = useState(false);
  const [arrowStyle, setArrowStyle] = useState<ArrowStyle>(() => (localStorage.getItem("plumb-arrow") as ArrowStyle) || "elbow");

  useEffect(() => {
    let last = "";
    const update = (elements: readonly any[], appState: any) => {
      const ids = Object.keys(appState.selectedElementIds).filter((k) => appState.selectedElementIds[k]);
      const key = ids.join(",") + "|" + (appState.editingTextElement ? 1 : 0) + "|" + elements.length;
      if (key === last) return;
      last = key;
      const map = new Map(elements.map((e) => [e.id, e]));
      setSel(ids.map((i) => map.get(i)).filter(Boolean));
      setEditing(!!appState.editingTextElement || !!appState.newElement);
    };
    update(api.getSceneElements(), api.getAppState());
    return api.onChange(update as any);
  }, [api]);

  if (!sel.length || editing) return null;

  const all = api.getSceneElements();
  const textEls = sel.flatMap((e) =>
    e.type === "text" ? [e] : (e.boundElements ?? []).filter((b: any) => b.type === "text").map((b: any) => all.find((x) => x.id === b.id))
  ).filter(Boolean) as any[];
  const shapes = sel.filter((e) => BINDABLE.has(e.type));
  const curFont = textEls[0]?.fontFamily;
  const curSize = textEls[0] ? Math.round(textEls[0].fontSize) : null;

  const setStyle = (s: ArrowStyle) => {
    setArrowStyle(s);
    localStorage.setItem("plumb-arrow", s);
    api.updateScene({ appState: { currentItemArrowType: s === "elbow" ? "elbow" : s === "curved" ? "round" : "sharp" } as any });
  };

  const orderShapes = () => {
    const xs = shapes.map((s) => s.x),
      ys = shapes.map((s) => s.y);
    const horiz = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys);
    return [...shapes].sort((a, b) => (horiz ? a.x - b.x : a.y - b.y)).map((s) => s.id);
  };

  return (
    <div className="smartbar" onPointerDown={(e) => e.stopPropagation()}>
      {textEls.length > 0 && (
        <>
          <Type size={14} className="faint" />
          <select
            className="sb-select"
            value={curFont}
            title="Font style"
            onChange={(e) => applyText(api, { fontFamily: Number(e.target.value) })}
          >
            {FONTS.map((f) => (
              <option key={f.id} value={f.id} style={{ fontFamily: f.css }}>
                {f.label}
              </option>
            ))}
          </select>
          <button className="btn ghost icon" title="Smaller text" onClick={() => applyText(api, { delta: -2 })}>
            <Minus size={14} />
          </button>
          <select
            className="sb-select"
            style={{ width: 64 }}
            value={curSize ?? ""}
            title="Font size"
            onChange={(e) => applyText(api, { fontSize: Number(e.target.value) })}
          >
            {curSize && !SIZES.includes(curSize) && <option value={curSize}>{curSize}</option>}
            {SIZES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <button className="btn ghost icon" title="Bigger text" onClick={() => applyText(api, { delta: 2 })}>
            <Plus size={14} />
          </button>
        </>
      )}
      {shapes.length >= 1 && (
        <>
          {textEls.length > 0 && <span className="sb-sep" />}
          <div className="seg" title="Arrow style for new connections">
            <button className={arrowStyle === "elbow" ? "on" : ""} onClick={() => setStyle("elbow")} title="Elbow (auto-routing)">
              <CornerDownRight size={13} />
            </button>
            <button className={arrowStyle === "curved" ? "on" : ""} onClick={() => setStyle("curved")} title="Curved">
              <Spline size={13} />
            </button>
            <button className={arrowStyle === "straight" ? "on" : ""} onClick={() => setStyle("straight")} title="Straight">
              <LineIcon size={13} />
            </button>
          </div>
          {shapes.length >= 2 ? (
            <button className="btn primary" onClick={() => connectElements(api, orderShapes(), arrowStyle)} title="Connect the selected shapes with arrows">
              <Link2 size={14} /> Connect {shapes.length}
            </button>
          ) : (
            ["rectangle", "ellipse", "diamond"].includes(shapes[0].type) && (
              <>
                <button className="btn" onClick={() => addNext(api, shapes[0], "right", arrowStyle)} title="Add a connected shape to the right">
                  <Plus size={13} /> <ArrowRight size={14} />
                </button>
                <button className="btn" onClick={() => addNext(api, shapes[0], "down", arrowStyle)} title="Add a connected shape below">
                  <Plus size={13} /> <ArrowDown size={14} />
                </button>
              </>
            )
          )}
        </>
      )}
    </div>
  );
}
