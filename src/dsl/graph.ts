import dagre from "@dagrejs/dagre";
import {
  DslError,
  autoColor,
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
  splitTop,
  svgIcon,
  svgText,
  textWidth,
  tryStyleLine,
  withTitle,
  wrapSvg,
  wrapText,
  type LegendItem,
  type Props,
  type Style,
} from "./common";
import { opStyle, parseConnection, tokenize } from "./parse";
import { renderEdges, type Box, type EdgeSpec } from "./route";

export interface GNode {
  id: string;
  props: Props;
  parent: string | null;
  isGroup: boolean;
  line: number;
}
export interface GEdge {
  from: string;
  to: string;
  dashed: boolean;
  arrowStart: boolean;
  arrowEnd: boolean;
  label?: string;
  props: Props;
}
export interface GraphModel {
  nodes: Map<string, GNode>;
  order: string[];
  edges: GEdge[];
  style: Style;
  legend: LegendItem[];
  legendPos?: string;
}

export function parseGraph(code: string, style: Style): GraphModel {
  const nodes = new Map<string, GNode>();
  const order: string[] = [];
  const edges: GEdge[] = [];
  const legend: LegendItem[] = [];
  let legendPos: string | undefined;
  const stack: (string | "__legend__")[] = [];

  const ensure = (id: string, line: number, parent: string | null, props: Props = {}, declare = false) => {
    let n = nodes.get(id);
    if (!n) {
      n = { id, props: {}, parent, isGroup: false, line };
      nodes.set(id, n);
      order.push(id);
    } else if (declare && parent !== null) n.parent = parent;
    Object.assign(n.props, props);
    return n;
  };

  for (const st of tokenize(code)) {
    const top = stack.length ? stack[stack.length - 1] : null;
    const parent = top && top !== "__legend__" ? top : null;
    if (st.kind === "close") {
      if (!stack.length) throw new DslError("Unexpected '}'", st.line);
      stack.pop();
      continue;
    }
    if (st.kind === "open") {
      const { name, props } = nameAndProps(st.text);
      if (!name) throw new DslError("A group needs a name before '{'", st.line);
      if (name.toLowerCase() === "legend") {
        legendPos = props.position;
        stack.push("__legend__");
        continue;
      }
      const g = ensure(name, st.line, parent, props, true);
      g.isGroup = true;
      if (parent) g.parent = parent;
      stack.push(name);
      continue;
    }
    // statement
    if (top === "__legend__") {
      const li = parseLegendLine(st.text);
      if (li) legend.push(li);
      continue;
    }
    if (tryStyleLine(st.text, style)) continue;
    const conn = parseConnection(st.text);
    if (conn) {
      let labelText = conn.label.trim();
      let eprops: Props = {};
      const bi = labelText.indexOf("[");
      if (bi >= 0 && labelText.trim().endsWith("]")) {
        eprops = parseProps(labelText.slice(bi));
        labelText = labelText.slice(0, bi).trim();
      }
      const groups = conn.endpoints.map((seg) =>
        splitTop(seg, ",")
          .map((s) => s.trim())
          .filter(Boolean)
          .map((s) => {
            const { name, props } = nameAndProps(s);
            ensure(name, st.line, parent, props);
            return name;
          })
      );
      for (let i = 0; i < conn.ops.length; i++) {
        let op = opStyle(conn.ops[i]);
        for (const a of groups[i])
          for (const b of groups[i + 1]) {
            edges.push({
              from: a,
              to: b,
              ...op,
              label: conn.ops.length === 1 ? labelText || undefined : undefined,
              props: eprops,
            });
          }
      }
      continue;
    }
    for (const part of splitTop(st.text, ",")) {
      if (!part.trim()) continue;
      const { name, props } = nameAndProps(part);
      if (!name) throw new DslError(`Could not understand "${st.text}"`, st.line);
      ensure(name, st.line, parent, props, true);
    }
  }
  if (stack.length) throw new DslError("Missing '}' — a group was not closed", code.split("\n").length);
  return { nodes, order, edges, style, legend, legendPos };
}

/* ------------------------------------------------------------------ */

type Kind = "flowchart" | "architecture";

interface Sized {
  w: number;
  h: number;
  labelLines: string[];
}

function sizeNode(n: GNode, kind: Kind, style: Style): Sized {
  const label = n.props.label ?? n.id;
  const size = style.textSize;
  const wrap = n.props.wrap !== "off";
  const maxW = wrap ? 160 : 9999;
  const lines = wrapText(label, size, style, maxW);
  const tw = Math.max(...lines.map((l) => textWidth(l, size, style)));
  const lh = size * 1.3 * lines.length;
  if (kind === "architecture" && (n.props.icon || !n.props.shape)) {
    // icon above label
    return { w: Math.max(tw + 16, 64), h: 40 + 8 + lh, labelLines: lines };
  }
  const shape = (n.props.shape ?? "rectangle").toLowerCase();
  const iconW = n.props.icon ? 24 : 0;
  let w = Math.max(tw + 32 + iconW, 110);
  let h = Math.max(lh + 22, 44);
  if (shape === "diamond") {
    w = w * 1.45 + 10;
    h = Math.max(h * 1.6, 70);
  } else if (shape === "circle") {
    w = h = Math.max(w, h, 70);
  } else if (shape === "ellipse" || shape === "oval") {
    w += 20;
  } else if (shape === "hexagon" || shape === "parallelogram" || shape === "trapezoid") w += 30;
  else if (shape === "triangle") {
    w = w * 1.5;
    h = h * 1.8;
  } else if (shape === "star") {
    w = h = Math.max(w, 110);
  } else if (shape === "cylinder") h += 16;
  else if (shape === "document") h += 10;
  return { w, h, labelLines: lines };
}

export function shapeSvg(shape: string, b: Box, fill: string, fillOpacity: number, stroke: string, filter: string) {
  const { x, y, w, h } = b;
  const common = `fill="${fill}" fill-opacity="${fillOpacity}" stroke="${stroke}" stroke-width="1.5"${filter}`;
  const poly = (pts: [number, number][]) => `<polygon points="${pts.map((p) => p.join(",")).join(" ")}" ${common}/>`;
  switch (shape) {
    case "diamond":
      return poly([
        [x + w / 2, y],
        [x + w, y + h / 2],
        [x + w / 2, y + h],
        [x, y + h / 2],
      ]);
    case "circle":
      return `<circle cx="${x + w / 2}" cy="${y + h / 2}" r="${Math.min(w, h) / 2}" ${common}/>`;
    case "ellipse":
      return `<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2}" ${common}/>`;
    case "oval":
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" ${common}/>`;
    case "hexagon": {
      const i = 16;
      return poly([
        [x + i, y],
        [x + w - i, y],
        [x + w, y + h / 2],
        [x + w - i, y + h],
        [x + i, y + h],
        [x, y + h / 2],
      ]);
    }
    case "parallelogram": {
      const i = 18;
      return poly([
        [x + i, y],
        [x + w, y],
        [x + w - i, y + h],
        [x, y + h],
      ]);
    }
    case "trapezoid": {
      const i = 18;
      return poly([
        [x + i, y],
        [x + w - i, y],
        [x + w, y + h],
        [x, y + h],
      ]);
    }
    case "triangle":
      return poly([
        [x + w / 2, y],
        [x + w, y + h],
        [x, y + h],
      ]);
    case "star": {
      const pts: [number, number][] = [];
      const cxx = x + w / 2,
        cyy = y + h / 2,
        R = Math.min(w, h) / 2,
        r = R * 0.5;
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const rad = k % 2 ? r : R;
        pts.push([cxx + rad * Math.cos(a), cyy + rad * Math.sin(a)]);
      }
      return poly(pts);
    }
    case "cylinder": {
      const e = 8;
      return `<path d="M${x},${y + e} A${w / 2},${e} 0 0 1 ${x + w},${y + e} L${x + w},${y + h - e} A${w / 2},${e} 0 0 1 ${x},${
        y + h - e
      } Z" ${common}/><path d="M${x},${y + e} A${w / 2},${e} 0 0 0 ${x + w},${y + e}" fill="none" stroke="${stroke}" stroke-width="1.5"/>`;
    }
    case "document": {
      const wv = 8;
      return `<path d="M${x},${y} L${x + w},${y} L${x + w},${y + h - wv} Q${x + w * 0.75},${y + h - wv * 2} ${x + w / 2},${
        y + h - wv
      } T${x},${y + h - wv} Z" ${common}/>`;
    }
    default:
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" ${common}/>`;
  }
}

function rankdir(d: Style["direction"]) {
  return d === "up" ? "BT" : d === "left" ? "RL" : d === "right" ? "LR" : "TB";
}

export function renderGraph(code: string, kind: Kind, dark: boolean) {
  const style = defaultStyle(dark, kind === "architecture" ? "right" : "down");
  const model = parseGraph(code, style);
  const pal = palette(style);
  const { nodes, edges } = model;
  if (!nodes.size) return { svg: wrapSvg("", 10, 10, style), width: 10, height: 10 };

  const children = new Map<string, string[]>();
  for (const n of nodes.values()) {
    if (n.parent && nodes.get(n.parent)) {
      if (!children.has(n.parent)) children.set(n.parent, []);
      children.get(n.parent)!.push(n.id);
    }
  }
  const isCluster = (id: string) => (children.get(id)?.length ?? 0) > 0;
  const firstLeaf = (id: string): string => (isCluster(id) ? firstLeaf(children.get(id)![0]) : id);

  const g = new dagre.graphlib.Graph({ compound: true, multigraph: true });
  g.setGraph({ rankdir: rankdir(style.direction), nodesep: 50, ranksep: 70, marginx: 30, marginy: 30 });
  g.setDefaultEdgeLabel(() => ({}));

  const sized = new Map<string, Sized>();
  for (const n of nodes.values()) {
    if (isCluster(n.id)) {
      g.setNode(n.id, { paddingTop: 30 });
    } else {
      const s = sizeNode(n, kind, style);
      sized.set(n.id, s);
      g.setNode(n.id, { width: s.w, height: s.h });
    }
  }
  for (const n of nodes.values()) if (n.parent && nodes.get(n.parent)) g.setParent(n.id, n.parent);
  edges.forEach((e, i) => {
    const a = firstLeaf(e.from),
      b = firstLeaf(e.to);
    if (a !== b && g.parent(a) !== undefined) {
      /* noop to satisfy TS */
    }
    if (a !== b) g.setEdge(a, b, { width: e.label ? textWidth(e.label, style.textSize - 2, style) + 12 : 0, height: e.label ? 20 : 0 }, "e" + i);
  });
  dagre.layout(g);

  // boxes for leaves
  const boxes = new Map<string, Box>();
  for (const [id] of sized) {
    const d = g.node(id) as any;
    boxes.set(id, { x: d.x - d.width / 2, y: d.y - d.height / 2, w: d.width, h: d.height });
  }
  // groups: compute bounds bottom-up from children with padding + label space
  const groupBox = (id: string): Box => {
    if (boxes.has(id)) return boxes.get(id)!;
    const kids = children.get(id)!.map(groupBox);
    const minX = Math.min(...kids.map((b) => b.x)) - 20;
    const minY = Math.min(...kids.map((b) => b.y)) - 40;
    const maxX = Math.max(...kids.map((b) => b.x + b.w)) + 20;
    const maxY = Math.max(...kids.map((b) => b.y + b.h)) + 20;
    const label = nodes.get(id)!.props.label ?? id;
    const minW = textWidth(label, style.textSize, style, 600) + 60;
    const b = { x: minX, y: minY, w: Math.max(maxX - minX, minW), h: maxY - minY };
    boxes.set(id, b);
    return b;
  };
  for (const n of nodes.values()) if (isCluster(n.id)) groupBox(n.id);

  // normalize to positive coords
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const b of boxes.values()) {
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.w);
    maxY = Math.max(maxY, b.y + b.h);
  }
  const pad = 30;
  for (const b of boxes.values()) {
    b.x += pad - minX;
    b.y += pad - minY;
  }
  let W = maxX - minX + pad * 2;
  let H = maxY - minY + pad * 2;

  const filter = shapeFilter(style);
  // colors: explicit > parent group's color > automatic
  const colorCache = new Map<string, string | undefined>();
  const colorOf = (id: string): string | undefined => {
    if (colorCache.has(id)) return colorCache.get(id);
    const n = nodes.get(id)!;
    let c: string | undefined = n.props.color;
    if (!c && n.parent && nodes.get(n.parent)) c = colorOf(n.parent);
    if (!c) c = autoColor(style, id);
    colorCache.set(id, c);
    return c;
  };
  let svg = "";
  // groups, outermost first
  const depth = (id: string): number => {
    const p = nodes.get(id)?.parent;
    return p && nodes.get(p) ? depth(p) + 1 : 0;
  };
  const groups = [...nodes.values()].filter((n) => isCluster(n.id)).sort((a, b) => depth(a.id) - depth(b.id));
  for (const gn of groups) {
    const b = boxes.get(gn.id)!;
    const c = shapeColors(style, colorOf(gn.id), true);
    const label = gn.props.label ?? gn.id;
    svg += `<g data-node="${esc(gn.id)}"><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="10" fill="${c.fill}" fill-opacity="${
      c.fillOpacity
    }" stroke="${c.stroke}" stroke-width="1.3"${colorOf(gn.id) ? "" : ' stroke-dasharray="5 4"'}/>`;
    let tx = b.x + 12;
    if (gn.props.icon) {
      svg += svgIcon(gn.props.icon, tx, b.y + 9, 18, c.iconColor);
      tx += 24;
    }
    svg += svgText([label], tx, b.y + 18, style.textSize, c.text, { weight: 600, anchor: "start" });
    svg += "</g>";
  }

  // edges
  for (const [id] of sized) {
    const shape = (nodes.get(id)!.props.shape ?? "").toLowerCase();
    if (["diamond", "circle", "ellipse", "oval", "star", "triangle", "hexagon"].includes(shape)) boxes.get(id)!.centerPorts = true;
  }
  if (kind === "architecture")
    for (const [id] of sized) {
      const n = nodes.get(id)!;
      if (n.props.icon || !n.props.shape) {
        const b = boxes.get(id)!;
        b.core = { x: b.x + b.w / 2 - 22, y: b.y - 2, w: 44, h: 44 };
      }
    }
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
      connectorStyle: e.props.connectorStyle,
    }));
  const er = renderEdges(specs, style);

  // nodes
  let nodeSvg = "";
  for (const [id, s] of sized) {
    const n = nodes.get(id)!;
    const b = boxes.get(id)!;
    const c = shapeColors(style, colorOf(id));
    const linkOpen = n.props.link ? `<a href="${esc(n.props.link)}" target="_blank">` : "";
    const linkClose = n.props.link ? "</a>" : "";
    nodeSvg += `<g data-node="${esc(id)}">${linkOpen}`;
    if (kind === "architecture" && (n.props.icon || !n.props.shape)) {
      const hasColor = !!colorOf(id);
      const iconColor = hasColor ? c.iconColor : pal.fg;
      if (n.props.icon) {
        if (hasColor)
          nodeSvg += `<rect x="${b.x + b.w / 2 - 22}" y="${b.y - 2}" width="44" height="44" rx="10" fill="${c.fill}" fill-opacity="${
            style.colorMode === "bold" ? 1 : c.fillOpacity
          }" stroke="none"${filter}/>`;
        nodeSvg += svgIcon(n.props.icon, b.x + b.w / 2 - 16, b.y + 4, 32, style.colorMode === "bold" && hasColor ? "#fff" : iconColor);
      } else {
        nodeSvg += `<rect x="${b.x + b.w / 2 - 20}" y="${b.y}" width="40" height="40" rx="8" fill="${c.fill}" fill-opacity="${c.fillOpacity}" stroke="${c.stroke}" stroke-width="1.5"${filter}/>`;
      }
      nodeSvg += svgText(s.labelLines, b.x + b.w / 2, b.y + 48 + (s.labelLines.length * style.textSize * 1.3) / 2, style.textSize, pal.fg);
    } else {
      const shape = (n.props.shape ?? "rectangle").toLowerCase();
      nodeSvg += shapeSvg(shape, b, c.fill, c.fillOpacity, c.stroke, filter);
      const textCy = shape === "triangle" ? b.y + b.h * 0.65 : shape === "cylinder" ? b.y + b.h / 2 + 4 : b.y + b.h / 2;
      if (n.props.icon) {
        const tw = Math.max(...s.labelLines.map((l) => textWidth(l, style.textSize, style)));
        const startX = b.x + b.w / 2 - (tw + 24) / 2;
        nodeSvg += svgIcon(n.props.icon, startX, textCy - 9, 18, c.iconColor);
        nodeSvg += svgText(s.labelLines, startX + 24 + tw / 2, textCy, style.textSize, c.text);
      } else nodeSvg += svgText(s.labelLines, b.x + b.w / 2, textCy, style.textSize, c.text);
    }
    nodeSvg += `${linkClose}</g>`;
  }

  let inner = defs(style, er.colors) + svg + er.svg + nodeSvg;
  ({ inner, w: W, h: H } = placeLegend(inner, W, H, renderLegend(model.legend, style), model.legendPos));
  ({ inner, w: W, h: H } = withTitle(inner, W, H, style));
  return { svg: wrapSvg(inner, W, H, style), width: W, height: H };
}
