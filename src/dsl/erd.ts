import dagre from "@dagrejs/dagre";
import {
  DslError,
  autoColor,
  color,
  defaultStyle,
  defs,
  esc,
  nameAndProps,
  palette,
  parseLegendLine,
  parseProps,
  placeLegend,
  renderLegend,
  shapeColors,
  shapeFilter,
  svgIcon,
  textWidth,
  tryStyleLine,
  unquote,
  withTitle,
  wrapSvg,
  type LegendItem,
  type Props,
} from "./common";
import { parseConnection, type ConnOp } from "./parse";
import { roundedPath, edgeLabel, midOfPolyline, type Pt } from "./route";
import { tokenize } from "./parse";

interface Attr {
  name: string;
  type: string;
  meta: string;
}
interface Entity {
  id: string;
  props: Props;
  attrs: Attr[];
}
interface Rel {
  from: string;
  fromAttr?: string;
  to: string;
  toAttr?: string;
  op: ConnOp;
  label?: string;
  props: Props;
}

function splitAttr(line: string): Attr {
  // tokens, keeping quoted strings together
  const toks = line.match(/"[^"]*"|\S+/g) ?? [];
  const name = unquote(toks[0] ?? "");
  const type = toks[1] ? unquote(toks[1]) : "";
  const meta = toks.slice(2).map(unquote).join(" ");
  return { name, type, meta };
}

export function renderErd(code: string, dark: boolean) {
  const style = defaultStyle(dark, "right");
  style.notation = "chen";
  const ents = new Map<string, Entity>();
  const rels: Rel[] = [];
  const legend: LegendItem[] = [];
  let legendPos: string | undefined;
  let cur: Entity | "legend" | null = null;

  const ensure = (id: string) => {
    let e = ents.get(id);
    if (!e) {
      e = { id, props: {}, attrs: [] };
      ents.set(id, e);
    }
    return e;
  };

  for (const st of tokenize(code)) {
    if (st.kind === "open") {
      if (cur) throw new DslError("Entities cannot be nested", st.line);
      const { name, props } = nameAndProps(st.text);
      if (name.toLowerCase() === "legend") {
        legendPos = props.position;
        cur = "legend";
        continue;
      }
      const e = ensure(name);
      Object.assign(e.props, props);
      cur = e;
      continue;
    }
    if (st.kind === "close") {
      if (!cur) throw new DslError("Unexpected '}'", st.line);
      cur = null;
      continue;
    }
    if (cur === "legend") {
      const li = parseLegendLine(st.text);
      if (li) legend.push(li);
      continue;
    }
    if (cur) {
      cur.attrs.push(splitAttr(st.text));
      continue;
    }
    if (tryStyleLine(st.text, style)) continue;
    const conn = parseConnection(st.text);
    if (conn) {
      let label = conn.label.trim();
      let props: Props = {};
      const bi = label.indexOf("[");
      if (bi >= 0) {
        props = parseProps(label.slice(bi));
        label = label.slice(0, bi).trim();
      }
      for (let i = 0; i < conn.ops.length; i++) {
        const a = conn.endpoints[i].trim();
        const b = conn.endpoints[i + 1].trim();
        const [ae, aa] = a.split(".").map((s) => unquote(s));
        const [be, ba] = b.split(".").map((s) => unquote(s));
        ensure(ae);
        ensure(be);
        rels.push({ from: ae, fromAttr: aa, to: be, toAttr: ba, op: conn.ops[i], label: label || undefined, props });
      }
      continue;
    }
    const { name, props } = nameAndProps(st.text);
    if (name) Object.assign(ensure(name).props, props);
  }
  if (cur) throw new DslError("Missing '}' — an entity was not closed", code.split("\n").length);

  const pal = palette(style);
  if (!ents.size) return { svg: wrapSvg("", 10, 10, style), width: 10, height: 10 };
  const size = style.textSize - 1;
  const rowH = size + 14;
  const headH = size + 20;

  // measure tables
  const dims = new Map<string, { w: number; h: number; cols: [number, number, number] }>();
  for (const e of ents.values()) {
    const label = e.props.label ?? e.id;
    const c0 = Math.max(0, ...e.attrs.map((a) => textWidth(a.name, size, style, 500)));
    const c1 = Math.max(0, ...e.attrs.map((a) => textWidth(a.type, size, style)));
    const c2 = Math.max(0, ...e.attrs.map((a) => textWidth(a.meta, size - 1, style)));
    const head = textWidth(label, size + 1, style, 600) + (e.props.icon ? 26 : 0) + 24;
    const w = Math.max(head, c0 + c1 + c2 + 24 + 20 + (c2 ? 16 : 0), 160);
    dims.set(e.id, { w, h: headH + e.attrs.length * rowH + (e.attrs.length ? 4 : 0), cols: [c0, c1, c2] });
  }

  const g = new dagre.graphlib.Graph({ multigraph: true });
  const dir = style.direction;
  g.setGraph({ rankdir: dir === "down" ? "TB" : dir === "up" ? "BT" : dir === "left" ? "RL" : "LR", nodesep: 50, ranksep: 110, marginx: 30, marginy: 30 });
  g.setDefaultEdgeLabel(() => ({}));
  for (const [id, d] of dims) g.setNode(id, { width: d.w, height: d.h });
  rels.forEach((r, i) => r.from !== r.to && g.setEdge(r.from, r.to, {}, "r" + i));
  dagre.layout(g);

  const pos = new Map<string, { x: number; y: number }>();
  let maxX = 0,
    maxY = 0;
  for (const id of dims.keys()) {
    const n = g.node(id) as any;
    const d = dims.get(id)!;
    const x = n.x - d.w / 2,
      y = n.y - d.h / 2;
    pos.set(id, { x, y });
    maxX = Math.max(maxX, x + d.w);
    maxY = Math.max(maxY, y + d.h);
  }
  let W = maxX + 30,
    H = maxY + 30;

  const filter = shapeFilter(style);
  let tables = "";
  for (const e of ents.values()) {
    const p = pos.get(e.id)!;
    const d = dims.get(e.id)!;
    const ec = autoColor(style, e.id, e.props.color) ?? "gray";
    const c = shapeColors(style, ec);
    const head = color(ec)!;
    const label = e.props.label ?? e.id;
    tables += `<g data-node="${esc(e.id)}"><rect x="${p.x}" y="${p.y}" width="${d.w}" height="${d.h}" rx="8" fill="${pal.nodeFill}" stroke="${head}" stroke-width="1.4"${filter}/>`;
    tables += `<path d="M${p.x},${p.y + headH} L${p.x},${p.y + 8} Q${p.x},${p.y} ${p.x + 8},${p.y} L${p.x + d.w - 8},${p.y} Q${p.x + d.w},${p.y} ${p.x + d.w},${p.y + 8} L${p.x + d.w},${p.y + headH} Z" fill="${head}" fill-opacity="${style.colorMode === "bold" ? 1 : c.fillOpacity + 0.08}"/>`;
    let tx = p.x + 12;
    const headText = style.colorMode === "bold" ? "#fff" : pal.fg;
    if (e.props.icon) {
      tables += svgIcon(e.props.icon, tx, p.y + headH / 2 - 9, 18, style.colorMode === "bold" ? "#fff" : head);
      tx += 26;
    }
    tables += `<text x="${tx}" y="${p.y + headH / 2}" font-size="${size + 1}" font-weight="600" fill="${headText}" dominant-baseline="central">${esc(label)}</text>`;
    e.attrs.forEach((a, i) => {
      const ry = p.y + headH + 2 + i * rowH + rowH / 2;
      if (i > 0)
        tables += `<line x1="${p.x + 8}" x2="${p.x + d.w - 8}" y1="${ry - rowH / 2}" y2="${ry - rowH / 2}" stroke="${pal.nodeStroke}" stroke-opacity="0.35"/>`;
      tables += `<text x="${p.x + 12}" y="${ry}" font-size="${size}" font-weight="500" fill="${pal.fg}" dominant-baseline="central">${esc(a.name)}</text>`;
      tables += `<text x="${p.x + 12 + d.cols[0] + 20}" y="${ry}" font-size="${size}" fill="${pal.muted}" dominant-baseline="central">${esc(a.type)}</text>`;
      if (a.meta)
        tables += `<text x="${p.x + d.w - 12}" y="${ry}" font-size="${size - 1}" fill="${head}" text-anchor="end" dominant-baseline="central">${esc(a.meta)}</text>`;
    });
    tables += "</g>";
  }

  // relations
  const rowY = (ent: string, attr?: string) => {
    const p = pos.get(ent)!;
    const e = ents.get(ent)!;
    const idx = attr ? e.attrs.findIndex((a) => a.name === attr) : -1;
    if (idx < 0) return p.y + headH / 2;
    return p.y + headH + 2 + idx * rowH + rowH / 2;
  };
  const colorsUsed: string[] = [];
  let lines = "";
  let marks = "";
  let labels = "";
  const crows = style.notation === "crows-foot" || style.notation === "crowsfoot" || style.notation === "crows";
  for (const r of rels) {
    const c = color(r.props.color) ?? pal.line;
    colorsUsed.push(c);
    const pa = pos.get(r.from)!,
      pb = pos.get(r.to)!;
    const da = dims.get(r.from)!,
      dbb = dims.get(r.to)!;
    const ya = rowY(r.from, r.fromAttr),
      yb = rowY(r.to, r.toAttr);
    let pts: Pt[];
    let dirA: number, dirB: number; // +1 = pointing right out of the table
    const aCx = pa.x + da.w / 2,
      bCx = pb.x + dbb.w / 2;
    if (r.from === r.to) {
      const x = pa.x + da.w;
      pts = [{ x, y: ya }, { x: x + 30, y: ya }, { x: x + 30, y: yb + (ya === yb ? 20 : 0) }, { x, y: yb + (ya === yb ? 20 : 0) }];
      dirA = 1;
      dirB = 1;
    } else if (pb.x > pa.x + da.w + 20) {
      const x1 = pa.x + da.w,
        x2 = pb.x;
      const mx = (x1 + x2) / 2;
      pts = [{ x: x1, y: ya }, { x: mx, y: ya }, { x: mx, y: yb }, { x: x2, y: yb }];
      dirA = 1;
      dirB = -1;
    } else if (pa.x > pb.x + dbb.w + 20) {
      const x1 = pa.x,
        x2 = pb.x + dbb.w;
      const mx = (x1 + x2) / 2;
      pts = [{ x: x1, y: ya }, { x: mx, y: ya }, { x: mx, y: yb }, { x: x2, y: yb }];
      dirA = -1;
      dirB = 1;
    } else {
      // same column → loop on the right side
      const x = Math.max(pa.x + da.w, pb.x + dbb.w) + 30;
      pts = [{ x: pa.x + da.w, y: ya }, { x, y: ya }, { x, y: yb }, { x: pb.x + dbb.w, y: yb }];
      dirA = 1;
      dirB = 1;
      W = Math.max(W, x + 30);
    }
    void aCx;
    void bCx;
    lines += `<path d="${roundedPath(pts)}" fill="none" stroke="${c}" stroke-width="1.5"/>`;
    // cardinality
    const [aMany, bMany] =
      r.op === "<" ? [false, true] : r.op === ">" ? [true, false] : r.op === "<>" ? [true, true] : [false, false];
    const A = pts[0],
      B = pts[pts.length - 1];
    if (crows) {
      marks += cardMark(A, dirA, aMany, c) + cardMark(B, dirB, bMany, c);
    } else {
      const both = aMany && bMany;
      marks += chenLabel(A, dirA, aMany ? (both ? "M" : "N") : "1", c, size);
      marks += chenLabel(B, dirB, bMany ? "N" : "1", c, size);
    }
    if (r.label) labels += edgeLabel(r.label, midOfPolyline(pts), style);
  }

  let inner = defs(style, colorsUsed) + lines + tables + marks + labels;
  ({ inner, w: W, h: H } = placeLegend(inner, W, H, renderLegend(legend, style), legendPos));
  ({ inner, w: W, h: H } = withTitle(inner, W, H, style));
  return { svg: wrapSvg(inner, W, H, style), width: W, height: H };
}

function cardMark(p: Pt, dir: number, many: boolean, c: string) {
  const s = `stroke="${c}" stroke-width="1.5" fill="none"`;
  const x1 = p.x + dir * 12;
  let out = `<line x1="${x1}" y1="${p.y - 7}" x2="${x1}" y2="${p.y + 7}" ${s}/>`;
  if (many) {
    const tip = p.x;
    const base = p.x + dir * 14;
    out += `<path d="M${base},${p.y} L${tip},${p.y - 7} M${base},${p.y} L${tip},${p.y + 7}" ${s}/>`;
  } else {
    const x2 = p.x + dir * 6;
    out += `<line x1="${x2}" y1="${p.y - 7}" x2="${x2}" y2="${p.y + 7}" ${s}/>`;
  }
  return out;
}

function chenLabel(p: Pt, dir: number, t: string, c: string, size: number) {
  return `<text x="${p.x + dir * 10}" y="${p.y - 9}" font-size="${size - 1}" font-weight="600" fill="${c}" text-anchor="${
    dir > 0 ? "start" : "end"
  }">${t}</text>`;
}
