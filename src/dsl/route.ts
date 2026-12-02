import { color, esc, markerId, palette, textWidth, type Style } from "./common";

export interface Box {
  x: number; // left
  y: number; // top
  w: number;
  h: number;
  /** Optional inner area (e.g. an icon) that side connections attach to. */
  core?: { x: number; y: number; w: number; h: number };
  /** Shapes like diamonds/circles only connect at the middle of each side. */
  centerPorts?: boolean;
}
export type Side = "top" | "bottom" | "left" | "right";
export interface Pt {
  x: number;
  y: number;
}

export interface EdgeSpec {
  from: Box;
  to: Box;
  fromKey: string;
  toKey: string;
  dashed: boolean;
  arrowStart: boolean;
  arrowEnd: boolean;
  label?: string;
  color?: string;
  connectorStyle?: string;
}

const cx = (b: Box) => b.x + b.w / 2;
const cy = (b: Box) => b.y + b.h / 2;

function chooseSides(a: Box, b: Box, vertical: boolean): [Side, Side] {
  const down = b.y - (a.y + a.h);
  const up = a.y - (b.y + b.h);
  const right = b.x - (a.x + a.w);
  const left = a.x - (b.x + b.w);
  const v: [number, Side, Side][] = [
    [down, "bottom", "top"],
    [up, "top", "bottom"],
  ];
  const h: [number, Side, Side][] = [
    [right, "right", "left"],
    [left, "left", "right"],
  ];
  const order = vertical ? [...v, ...h] : [...h, ...v];
  for (const [gap, s1, s2] of order) if (gap > 12) return [s1, s2];
  // overlapping: loop around on the far side
  return vertical ? ["right", "right"] : ["bottom", "bottom"];
}

function portPoint(box: Box, side: Side, t: number): Pt {
  const b = box.core && (side === "left" || side === "right") ? box.core : box;
  if (box.core && (side === "top" || side === "bottom")) {
    const c = box.core;
    return { x: c.x + c.w * t, y: side === "top" ? c.y : box.y + box.h };
  }
  switch (side) {
    case "top":
      return { x: b.x + b.w * t, y: b.y };
    case "bottom":
      return { x: b.x + b.w * t, y: b.y + b.h };
    case "left":
      return { x: b.x, y: b.y + b.h * t };
    case "right":
      return { x: b.x + b.w, y: b.y + b.h * t };
  }
}

function elbow(p1: Pt, s1: Side, p2: Pt, s2: Side): Pt[] {
  const vert = (s: Side) => s === "top" || s === "bottom";
  if (s1 === s2) {
    // loop around the same side
    const off = 28;
    if (s1 === "right") {
      const x = Math.max(p1.x, p2.x) + off;
      return [p1, { x, y: p1.y }, { x, y: p2.y }, p2];
    }
    if (s1 === "left") {
      const x = Math.min(p1.x, p2.x) - off;
      return [p1, { x, y: p1.y }, { x, y: p2.y }, p2];
    }
    if (s1 === "bottom") {
      const y = Math.max(p1.y, p2.y) + off;
      return [p1, { x: p1.x, y }, { x: p2.x, y }, p2];
    }
    const y = Math.min(p1.y, p2.y) - off;
    return [p1, { x: p1.x, y }, { x: p2.x, y }, p2];
  }
  if (vert(s1) && vert(s2)) {
    const my = (p1.y + p2.y) / 2;
    if (Math.abs(p1.x - p2.x) < 1) return [p1, p2];
    return [p1, { x: p1.x, y: my }, { x: p2.x, y: my }, p2];
  }
  if (!vert(s1) && !vert(s2)) {
    const mx = (p1.x + p2.x) / 2;
    if (Math.abs(p1.y - p2.y) < 1) return [p1, p2];
    return [p1, { x: mx, y: p1.y }, { x: mx, y: p2.y }, p2];
  }
  if (vert(s1)) return [p1, { x: p1.x, y: p2.y }, p2];
  return [p1, { x: p2.x, y: p1.y }, p2];
}

export function roundedPath(pts: Pt[], r = 8): string {
  if (pts.length < 2) return "";
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p0 = pts[i - 1],
      p = pts[i],
      p1 = pts[i + 1];
    const d0 = Math.hypot(p.x - p0.x, p.y - p0.y);
    const d1 = Math.hypot(p1.x - p.x, p1.y - p.y);
    const rr = Math.min(r, d0 / 2, d1 / 2);
    const a = { x: p.x - ((p.x - p0.x) / (d0 || 1)) * rr, y: p.y - ((p.y - p0.y) / (d0 || 1)) * rr };
    const b = { x: p.x + ((p1.x - p.x) / (d1 || 1)) * rr, y: p.y + ((p1.y - p.y) / (d1 || 1)) * rr };
    d += ` L${a.x},${a.y} Q${p.x},${p.y} ${b.x},${b.y}`;
  }
  const last = pts[pts.length - 1];
  d += ` L${last.x},${last.y}`;
  return d;
}

/** Point where the line from the box center toward `toward` crosses the box border. */
export function clipToBox(b: Box, toward: Pt): Pt {
  const c = { x: cx(b), y: cy(b) };
  const dx = toward.x - c.x,
    dy = toward.y - c.y;
  if (!dx && !dy) return c;
  const sx = dx ? b.w / 2 / Math.abs(dx) : Infinity;
  const sy = dy ? b.h / 2 / Math.abs(dy) : Infinity;
  const s = Math.min(sx, sy);
  return { x: c.x + dx * s, y: c.y + dy * s };
}

export function midOfPolyline(pts: Pt[]): Pt {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  let half = total / 2;
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (half <= seg) {
      const t = seg ? half / seg : 0;
      return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t };
    }
    half -= seg;
  }
  return pts[0];
}

export function edgeLabel(text: string, p: Pt, style: Style): string {
  const pal = palette(style);
  const size = style.textSize - 2;
  const w = textWidth(text, size, style) + 12;
  const h = size + 8;
  return `<rect x="${p.x - w / 2}" y="${p.y - h / 2}" width="${w}" height="${h}" rx="4" fill="${pal.bg}" fill-opacity="0.92"/><text x="${p.x}" y="${p.y}" font-size="${size}" fill="${pal.muted}" text-anchor="middle" dominant-baseline="central">${esc(text)}</text>`;
}

/** Routes and renders a set of edges with port distribution. */
export function renderEdges(edges: EdgeSpec[], style: Style): { svg: string; colors: string[] } {
  const pal = palette(style);
  const vertical = style.direction === "down" || style.direction === "up";
  const cs = style.connectorStyle;

  // Pass 1: choose sides
  const sides = edges.map((e) => chooseSides(e.from, e.to, vertical));
  // Pass 2: distribute ports per (node, side)
  const buckets = new Map<string, { idx: number; end: 0 | 1; other: Pt }[]>();
  edges.forEach((e, i) => {
    const k1 = e.fromKey + "|" + sides[i][0];
    const k2 = e.toKey + "|" + sides[i][1];
    if (!buckets.has(k1)) buckets.set(k1, []);
    if (!buckets.has(k2)) buckets.set(k2, []);
    buckets.get(k1)!.push({ idx: i, end: 0, other: { x: cx(e.to), y: cy(e.to) } });
    buckets.get(k2)!.push({ idx: i, end: 1, other: { x: cx(e.from), y: cy(e.from) } });
  });
  const ports: [number, number][] = edges.map(() => [0.5, 0.5]);
  for (const [k, list] of buckets) {
    const side = k.split("|").pop() as Side;
    const horiz = side === "top" || side === "bottom";
    list.sort((a, b) => (horiz ? a.other.x - b.other.x : a.other.y - b.other.y));
    list.forEach((it, j) => {
      const e = edges[it.idx];
      const box = it.end === 0 ? e.from : e.to;
      ports[it.idx][it.end] = list.length === 1 || box.centerPorts ? 0.5 : 0.2 + (0.6 * j) / (list.length - 1);
    });
  }

  const colors: string[] = [];
  let svg = "";
  let labels = "";
  edges.forEach((e, i) => {
    const c = color(e.color) ?? pal.line;
    colors.push(c);
    let pts: Pt[];
    let d: string;
    const style_ = e.connectorStyle ?? cs;
    if (style_ === "straight" || style_ === "arc") {
      const a = clipToBox(e.from, { x: cx(e.to), y: cy(e.to) });
      const b = clipToBox(e.to, { x: cx(e.from), y: cy(e.from) });
      pts = [a, b];
      if (style_ === "arc") {
        const mx = (a.x + b.x) / 2,
          my = (a.y + b.y) / 2;
        const nx = -(b.y - a.y) * 0.2,
          ny = (b.x - a.x) * 0.2;
        d = `M${a.x},${a.y} Q${mx + nx},${my + ny} ${b.x},${b.y}`;
        pts = [a, { x: mx + nx / 2, y: my + ny / 2 }, b];
      } else d = `M${a.x},${a.y} L${b.x},${b.y}`;
    } else {
      const [s1, s2] = sides[i];
      const p1 = portPoint(e.from, s1, ports[i][0]);
      const p2 = portPoint(e.to, s2, ports[i][1]);
      pts = elbow(p1, s1, p2, s2);
      d = roundedPath(pts);
    }
    const m = markerId(c);
    svg += `<path d="${d}" fill="none" stroke="${c}" stroke-width="1.6"${e.dashed ? ' stroke-dasharray="6 5"' : ""}${
      e.arrowEnd ? ` marker-end="url(#arr-${m})"` : ""
    }${e.arrowStart ? ` marker-start="url(#arr-${m})"` : ""}/>`;
    if (e.label) labels += edgeLabel(e.label, midOfPolyline(pts), style);
  });
  return { svg: svg + labels, colors };
}
