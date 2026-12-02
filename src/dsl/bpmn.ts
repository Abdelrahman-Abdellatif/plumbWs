import dagre from "@dagrejs/dagre";
import {
  autoColor,
  defaultStyle,
  defs,
  esc,
  palette,
  shapeColors,
  shapeFilter,
  svgIcon,
  svgText,
  textWidth,
  withTitle,
  wrapSvg,
  wrapText,
  color,
} from "./common";
import { parseGraph, shapeSvg, type GNode } from "./graph";
import { renderEdges, type Box, type EdgeSpec } from "./route";

interface Lane {
  id: string | null; // null = implicit
  pool: string | null;
  nodes: string[];
}

export function renderBpmn(code: string, dark: boolean) {
  const style = defaultStyle(dark, "right");
  style.layout = "compact";
  const model = parseGraph(code, style);
  const pal = palette(style);
  const { nodes, edges } = model;
  const vertical = style.direction === "down";
  if (!nodes.size) return { svg: wrapSvg("", 10, 10, style), width: 10, height: 10 };

  const kids = (id: string | null) => [...nodes.values()].filter((n) => n.parent === id);
  const hasKids = (id: string) => kids(id).length > 0;

  // Build lanes: pools are top-level groups; lanes are groups inside pools.
  const lanes: Lane[] = [];
  const pools: { id: string; lanes: Lane[] }[] = [];
  const free: Lane = { id: null, pool: null, nodes: [] };
  for (const n of kids(null)) {
    if (hasKids(n.id)) {
      const p = { id: n.id, lanes: [] as Lane[] };
      const direct: Lane = { id: null, pool: n.id, nodes: [] };
      for (const c of kids(n.id)) {
        if (hasKids(c.id)) {
          const l: Lane = { id: c.id, pool: n.id, nodes: [] };
          const collect = (id: string) => kids(id).forEach((k) => (hasKids(k.id) ? collect(k.id) : l.nodes.push(k.id)));
          collect(c.id);
          p.lanes.push(l);
        } else direct.nodes.push(c.id);
      }
      if (direct.nodes.length || !p.lanes.length) p.lanes.unshift(direct);
      pools.push(p);
      lanes.push(...p.lanes);
    } else free.nodes.push(n.id);
  }
  if (free.nodes.length) lanes.unshift(free);

  // sizes
  const size = style.textSize;
  const dims = new Map<string, { w: number; h: number; lines: string[] }>();
  for (const n of nodes.values()) {
    if (hasKids(n.id)) continue;
    const type = (n.props.type ?? "activity").toLowerCase();
    const label = n.props.label ?? n.id;
    if (type === "activity") {
      const lines = wrapText(label, size, style, 130);
      const tw = Math.max(...lines.map((l) => textWidth(l, size, style)));
      dims.set(n.id, { w: Math.max(tw + 28 + (n.props.icon ? 22 : 0), 120), h: Math.max(lines.length * size * 1.3 + 24, 56), lines });
    } else {
      const lines = wrapText(label, size - 1, style, 110);
      dims.set(n.id, { w: type === "event" ? 40 : 48, h: type === "event" ? 40 : 48, lines });
    }
  }

  // Flow-axis positions from dagre (ignoring lanes)
  const g = new dagre.graphlib.Graph({ multigraph: true });
  g.setGraph({ rankdir: vertical ? "TB" : "LR", nodesep: 30, ranksep: style.layout === "sequential" ? 60 : 70 });
  g.setDefaultEdgeLabel(() => ({}));
  for (const [id, d] of dims) g.setNode(id, { width: vertical ? d.w : d.w, height: d.h + 30 });
  edges.forEach((e, i) => dims.has(e.from) && dims.has(e.to) && g.setEdge(e.from, e.to, {}, "e" + i));
  dagre.layout(g);

  // flow coordinate (center) per node
  const flow = new Map<string, number>();
  for (const id of dims.keys()) {
    const n = g.node(id) as any;
    flow.set(id, vertical ? n.y : n.x);
  }
  if (style.layout === "sequential") {
    // each node gets its own column, in order of dagre flow
    const ordered = [...flow.entries()].sort((a, b) => a[1] - b[1]);
    let f = 0;
    for (const [id] of ordered) {
      const d = dims.get(id)!;
      const span = vertical ? d.h + 40 : d.w;
      flow.set(id, f + span / 2);
      f += span + 50;
    }
  }
  const minFlow = Math.min(...[...flow.entries()].map(([id, f]) => f - (vertical ? dims.get(id)!.h : dims.get(id)!.w) / 2));

  const header = 34; // lane header strip thickness
  const poolHeader = pools.length ? 34 : 0;
  const flowStart = poolHeader + header + 30;
  const crossSpacing = 26;

  // cross positions: within a lane, stack nodes that collide on the flow axis
  const boxes = new Map<string, Box>();
  const laneSpan: { lane: Lane; c1: number; c2: number }[] = [];
  let cross = 10;
  let maxFlow = 0;
  for (const lane of lanes) {
    const placed: { f1: number; f2: number; c: number; ch: number }[] = [];
    let laneCross = 0;
    const sorted = lane.nodes.filter((id) => dims.has(id)).sort((a, b) => flow.get(a)! - flow.get(b)!);
    for (const id of sorted) {
      const d = dims.get(id)!;
      const fl = vertical ? d.h : d.w;
      const cr = (vertical ? d.w : d.h) + (vertical ? 0 : d.lines.length && !isActivity(nodes.get(id)!) ? 22 : 0);
      const f1 = flow.get(id)! - minFlow - fl / 2 + flowStart;
      let c = 20;
      // find first cross slot that doesn't overlap
      for (;;) {
        const hit = placed.find((p) => f1 < p.f2 + 20 && f1 + fl > p.f1 - 20 && c < p.c + p.ch + crossSpacing && c + cr > p.c - crossSpacing);
        if (!hit) break;
        c = hit.c + hit.ch + crossSpacing;
      }
      placed.push({ f1, f2: f1 + fl, c, ch: cr });
      laneCross = Math.max(laneCross, c + cr + 20);
      maxFlow = Math.max(maxFlow, f1 + fl);
      boxes.set(id, vertical ? { x: cross + c, y: f1, w: d.w, h: d.h } : { x: f1, y: cross + c, w: d.w, h: d.h });
    }
    laneCross = Math.max(laneCross, 90);
    // center the lane contents along the cross axis
    const used = Math.max(0, ...placed.map((p) => p.c + p.ch)) + 20;
    const shift = (laneCross - used) / 2;
    if (shift > 0) for (const id of sorted) {
      const b = boxes.get(id)!;
      if (vertical) b.x += shift;
      else b.y += shift;
    }
    laneSpan.push({ lane, c1: cross, c2: cross + laneCross });
    cross += laneCross;
  }
  const flowEnd = maxFlow + 40;

  // render lanes and pools
  let bg = "";
  const filter = shapeFilter(style);
  const rectFC = (f1: number, f2: number, c1: number, c2: number) =>
    vertical ? { x: c1, y: f1, w: c2 - c1, h: f2 - f1 } : { x: f1, y: c1, w: f2 - f1, h: c2 - c1 };
  for (const p of pools) {
    const spans = laneSpan.filter((s) => s.lane.pool === p.id);
    const c1 = Math.min(...spans.map((s) => s.c1)),
      c2 = Math.max(...spans.map((s) => s.c2));
    const pn = nodes.get(p.id)!;
    const sc = shapeColors(style, autoColor(style, p.id, pn.props.color) ?? "gray", true);
    const r = rectFC(0, flowEnd, c1, c2);
    bg += `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${sc.fill}" fill-opacity="${sc.fillOpacity}" stroke="${sc.stroke}" stroke-width="1.4"/>`;
    const hr = rectFC(0, poolHeader, c1, c2);
    bg += `<rect x="${hr.x}" y="${hr.y}" width="${hr.w}" height="${hr.h}" fill="${sc.stroke}" fill-opacity="0.18" stroke="${sc.stroke}" stroke-width="1.4"/>`;
    bg += laneLabel(pn.props.label ?? p.id, hr, vertical, size, pal.fg, 600);
    for (const s of spans) {
      if (!s.lane.id) continue;
      const ln = nodes.get(s.lane.id)!;
      const lc = color(ln.props.color) ?? color(autoColor(style, s.lane.id)) ?? sc.stroke;
      const lr = rectFC(poolHeader, flowEnd, s.c1, s.c2);
      bg += `<rect x="${lr.x}" y="${lr.y}" width="${lr.w}" height="${lr.h}" fill="${lc}" fill-opacity="0.04" stroke="${sc.stroke}" stroke-width="1"/>`;
      const lh = rectFC(poolHeader, poolHeader + header, s.c1, s.c2);
      bg += `<rect x="${lh.x}" y="${lh.y}" width="${lh.w}" height="${lh.h}" fill="${lc}" fill-opacity="0.12" stroke="${sc.stroke}" stroke-width="1"/>`;
      bg += laneLabel(ln.props.label ?? s.lane.id, lh, vertical, size - 1, pal.fg, 500);
    }
  }

  for (const [id] of dims) if (!isActivity(nodes.get(id)!)) boxes.get(id)!.centerPorts = true;
  // edges
  const specs: EdgeSpec[] = edges
    .filter((e) => boxes.has(e.from) && boxes.has(e.to) && e.from !== e.to)
    .map((e) => ({
      from: boxes.get(e.from)!,
      to: boxes.get(e.to)!,
      fromKey: e.from,
      toKey: e.to,
      dashed: e.dashed,
      arrowStart: e.arrowStart,
      arrowEnd: e.arrowEnd,
      label: e.label,
      color: e.props.color,
    }));
  style.direction = vertical ? "down" : "right";
  const er = renderEdges(specs, style);

  // nodes
  let ns = "";
  for (const [id, d] of dims) {
    const n = nodes.get(id)!;
    const b = boxes.get(id)!;
    const type = (n.props.type ?? "activity").toLowerCase();
    const laneId = n.parent && nodes.get(n.parent)?.parent ? n.parent : null;
    const c = shapeColors(style, n.props.color ?? (laneId ? nodes.get(laneId)!.props.color ?? autoColor(style, laneId) : undefined));
    ns += `<g data-node="${esc(id)}">`;
    if (type === "activity") {
      ns += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="10" fill="${c.fill}" fill-opacity="${c.fillOpacity}" stroke="${c.stroke}" stroke-width="1.5"${filter}/>`;
      if (n.props.icon) {
        ns += svgIcon(n.props.icon, b.x + 8, b.y + 6, 16, c.iconColor);
      }
      ns += svgText(d.lines, b.x + b.w / 2, b.y + b.h / 2, size, c.text);
    } else {
      if (type === "event") {
        ns += `<circle cx="${b.x + b.w / 2}" cy="${b.y + b.h / 2}" r="${b.w / 2}" fill="${c.fill}" fill-opacity="${c.fillOpacity}" stroke="${c.stroke}" stroke-width="2"${filter}/>`;
      } else {
        ns += shapeSvg("diamond", b, c.fill, c.fillOpacity, c.stroke, filter);
        if (!n.props.icon)
          ns += `<path d="M${b.x + b.w / 2 - 8},${b.y + b.h / 2 - 8} l16,16 M${b.x + b.w / 2 + 8},${b.y + b.h / 2 - 8} l-16,16" stroke="${c.stroke}" stroke-width="2"/>`;
      }
      if (n.props.icon) ns += svgIcon(n.props.icon, b.x + b.w / 2 - 9, b.y + b.h / 2 - 9, 18, c.iconColor);
      ns += svgText(d.lines, b.x + b.w / 2, b.y + b.h + 8 + (d.lines.length * (size - 1) * 1.3) / 2, size - 1, pal.fg);
    }
    ns += "</g>";
  }

  let W = vertical ? cross + 10 : flowEnd + 10;
  let H = vertical ? flowEnd + 10 : cross + 10;
  let inner = defs(style, er.colors) + bg + er.svg + ns;
  ({ inner, w: W, h: H } = withTitle(inner, W, H, style));
  return { svg: wrapSvg(inner, W, H, style), width: W, height: H };
}

function isActivity(n: GNode) {
  return (n.props.type ?? "activity").toLowerCase() === "activity";
}

function laneLabel(text: string, r: Box, vertical: boolean, size: number, fill: string, weight: number) {
  if (vertical) return svgText([text], r.x + r.w / 2, r.y + r.h / 2, size, fill, { weight });
  const cx = r.x + r.w / 2,
    cy = r.y + r.h / 2;
  return `<g transform="rotate(-90 ${cx} ${cy})">${svgText([text], cx, cy, size, fill, { weight })}</g>`;
}
