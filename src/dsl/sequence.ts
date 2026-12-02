import {
  DslError,
  autoColor,
  color,
  defaultStyle,
  defs,
  esc,
  markerId,
  nameAndProps,
  palette,
  parseProps,
  shapeColors,
  shapeFilter,
  splitTop,
  svgIcon,
  textWidth,
  tryStyleLine,
  unquote,
  withTitle,
  wrapSvg,
  type Props,
} from "./common";
import { opStyle, parseConnection, tokenize } from "./parse";

type Item =
  | { t: "msg"; from: string; to: string; label: string; dashed: boolean; arrowEnd: boolean; arrowStart: boolean; props: Props }
  | { t: "act"; who: string; on: boolean }
  | { t: "open"; kind: string; label: string; props: Props }
  | { t: "section"; kind: string; label: string }
  | { t: "close" };

const BLOCKS = ["opt", "loop", "alt", "par", "break", "else", "and", "critical"];

export function renderSequence(code: string, dark: boolean) {
  const style = defaultStyle(dark, "right");
  style.autoNumber = "off";
  const parts = new Map<string, Props>();
  const order: string[] = [];
  let explicitOrder: string[] | null = null;
  const items: Item[] = [];
  const stack: string[] = [];

  const ensure = (name: string, props: Props = {}) => {
    if (!parts.has(name)) {
      parts.set(name, {});
      order.push(name);
    }
    Object.assign(parts.get(name)!, props);
  };

  for (const st of tokenize(code)) {
    if (st.kind === "open") {
      const m = st.text.match(/^([a-zA-Z]+)\s*(.*)$/);
      const kind = m?.[1]?.toLowerCase() ?? "";
      if (!BLOCKS.includes(kind)) throw new DslError(`Unknown block "${st.text}". Use opt, loop, alt/else, par/and, break.`, st.line);
      const props = m![2] ? parseProps(m![2]) : {};
      const label = props.label ?? (m![2] && !m![2].trim().startsWith("[") ? unquote(m![2]) : "");
      if (kind === "else" || kind === "and") {
        // must follow a closed alt/par: reopen it with a new section
        const last = items[items.length - 1];
        if (!last || last.t !== "close") throw new DslError(`"${kind}" must come right after the "}" of an ${kind === "else" ? "alt" : "par"} block`, st.line);
        items.pop();
        items.push({ t: "section", kind, label });
        stack.push(kind);
      } else {
        items.push({ t: "open", kind, label, props });
        stack.push(kind);
      }
      continue;
    }
    if (st.kind === "close") {
      if (!stack.length) throw new DslError("Unexpected '}'", st.line);
      stack.pop();
      items.push({ t: "close" });
      continue;
    }
    const text = st.text;
    const act = text.match(/^(activate|deactivate)\s+(.+)$/i);
    if (act) {
      const who = unquote(act[2]);
      ensure(who);
      items.push({ t: "act", who, on: act[1].toLowerCase() === "activate" });
      continue;
    }
    const ord = text.match(/^order\s+(.+)$/i);
    if (ord) {
      explicitOrder = splitTop(ord[1], ",").map((s) => unquote(s));
      continue;
    }
    if (tryStyleLine(text, style)) continue;
    const conn = parseConnection(text);
    if (conn) {
      let label = conn.label.trim();
      let props: Props = {};
      const bi = label.lastIndexOf("[");
      if (bi >= 0 && label.endsWith("]")) {
        props = parseProps(label.slice(bi));
        label = label.slice(0, bi).trim();
      }
      for (let i = 0; i < conn.ops.length; i++) {
        const a = nameAndProps(conn.endpoints[i]);
        const b = nameAndProps(conn.endpoints[i + 1]);
        ensure(a.name, a.props);
        ensure(b.name, b.props);
        const os = opStyle(conn.ops[i]);
        // "<" means b → a
        const rev = os.arrowStart && !os.arrowEnd;
        items.push({
          t: "msg",
          from: rev ? b.name : a.name,
          to: rev ? a.name : b.name,
          label: i === conn.ops.length - 1 ? label : "",
          dashed: os.dashed,
          arrowEnd: os.arrowEnd || os.arrowStart,
          arrowStart: os.arrowEnd && os.arrowStart,
          props,
        });
      }
      continue;
    }
    const { name, props } = nameAndProps(text);
    if (!name) throw new DslError(`Could not understand "${text}"`, st.line);
    ensure(name, props);
  }
  if (stack.length) throw new DslError("Missing '}' — a block was not closed", code.split("\n").length);

  const pal = palette(style);
  let cols = order.slice();
  if (explicitOrder) cols = [...explicitOrder.filter((n) => parts.has(n)), ...order.filter((n) => !explicitOrder!.includes(n))];
  if (!cols.length) return { svg: wrapSvg("", 10, 10, style), width: 10, height: 10 };
  const size = style.textSize;
  const idx = new Map(cols.map((c, i) => [c, i]));

  // column widths
  const boxW = cols.map((c) => Math.max(textWidth(parts.get(c)!.label ?? c, size, style, 600) + (parts.get(c)!.icon ? 30 : 0) + 28, 110));
  const gaps = cols.map(() => 0);
  for (let i = 0; i < cols.length - 1; i++) gaps[i] = boxW[i] / 2 + boxW[i + 1] / 2 + 40;
  // ensure message labels fit
  for (const it of items) {
    if (it.t !== "msg") continue;
    const a = idx.get(it.from)!,
      b = idx.get(it.to)!;
    const lo = Math.min(a, b),
      hi = Math.max(a, b);
    const need = textWidth(it.label, size - 1, style) + 50;
    if (lo === hi) {
      if (lo < cols.length - 1) gaps[lo] = Math.max(gaps[lo], need + 20);
      continue;
    }
    let have = 0;
    for (let k = lo; k < hi; k++) have += gaps[k];
    if (have < need) for (let k = lo; k < hi; k++) gaps[k] += (need - have) / (hi - lo);
  }
  const xs: number[] = [];
  let x = 40 + boxW[0] / 2;
  cols.forEach((_, i) => {
    xs.push(x);
    x += gaps[i];
  });
  const rightEdge = xs[xs.length - 1] + boxW[boxW.length - 1] / 2 + 40;

  const headH = 44;
  const top = 20;
  let y = top + headH + 30;
  let body = "";
  let overlay = "";
  const filter = shapeFilter(style);
  const colorsUsed: string[] = [];

  // activations
  const actStack = new Map<string, number[]>();
  const actRects: { col: number; y1: number; y2: number; depth: number }[] = [];
  const actDepth = (who: string) => actStack.get(who)?.length ?? 0;

  // blocks
  interface Open {
    kind: string;
    label: string;
    y: number;
    minCol: number;
    maxCol: number;
    sections: { y: number; label: string }[];
    color?: string;
    depth: number;
    maxX: number;
  }
  const blockStack: Open[] = [];
  let maxRight = 0;
  const blocks: (Open & { y2: number })[] = [];
  const counters: number[] = [0];
  const numberLabel = () => {
    if (style.autoNumber === "on") {
      counters[0]++;
      return counters[0] + ". ";
    }
    if (style.autoNumber === "nested") {
      counters[counters.length - 1]++;
      return counters.join(".") + ". ";
    }
    return "";
  };

  const touch = (col: number) => blockStack.forEach((b) => ((b.minCol = Math.min(b.minCol, col)), (b.maxCol = Math.max(b.maxCol, col))));

  for (const it of items) {
    if (it.t === "open") {
      y += 8;
      blockStack.push({ kind: it.kind, label: it.label, y, minCol: Infinity, maxCol: -Infinity, sections: [], color: it.props.color, depth: blockStack.length, maxX: 0 });
      if (style.autoNumber === "nested") counters.push(0);
      y += 46;
      continue;
    }
    if (it.t === "section") {
      // a new section (else / and) of the block that is still open
      const b = blockStack[blockStack.length - 1];
      y += 4;
      if (b) b.sections.push({ y, label: it.label });
      y += 42;
      continue;
    }
    if (it.t === "close") {
      const b = blockStack.pop()!;
      if (style.autoNumber === "nested" && counters.length > 1) counters.pop();
      y += 2;
      blocks.push({ ...b, y2: y });
      y += 34;
      continue;
    }
    if (it.t === "act") {
      const col = idx.get(it.who)!;
      if (it.on) {
        if (!actStack.has(it.who)) actStack.set(it.who, []);
        actStack.get(it.who)!.push(y - 10);
      } else {
        const s = actStack.get(it.who);
        const y1 = s?.pop();
        if (y1 !== undefined) actRects.push({ col, y1, y2: y - 6, depth: s!.length });
      }
      continue;
    }
    // message
    const a = idx.get(it.from)!,
      b = idx.get(it.to)!;
    touch(a);
    touch(b);
    const c = color(it.props.color) ?? pal.line;
    colorsUsed.push(c);
    const m = markerId(c);
    const label = numberLabel() + it.label;
    const dash = it.dashed ? ' stroke-dasharray="6 5"' : "";
    const markers = `${it.arrowEnd ? ` marker-end="url(#arr-${m})"` : ""}${it.arrowStart ? ` marker-start="url(#arr-${m})"` : ""}`;
    if (a === b) {
      const x0 = xs[a] + (actDepth(it.from) ? 6 : 0);
      body += `<path d="M${x0},${y} L${x0 + 44},${y} L${x0 + 44},${y + 26} L${x0 + 2},${y + 26}" fill="none" stroke="${c}" stroke-width="1.5"${dash}${markers}/>`;
      const right = x0 + 60 + textWidth(label, size - 1, style);
      blockStack.forEach((bk) => (bk.maxX = Math.max(bk.maxX, right)));
      maxRight = Math.max(maxRight, right);
      if (label)
        overlay += `<text x="${x0 + 52}" y="${y + 13}" font-size="${size - 1}" fill="${pal.fg}" dominant-baseline="central">${esc(label)}</text>`;
      y += 50;
    } else {
      const dir = b > a ? 1 : -1;
      const x1 = xs[a] + dir * (actDepth(it.from) ? 6 : 0);
      const x2 = xs[b] - dir * (actDepth(it.to) ? 6 : 1);
      body += `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${c}" stroke-width="1.5"${dash}${markers}/>`;
      if (label)
        overlay += `<text x="${(x1 + x2) / 2}" y="${y - 9}" font-size="${size - 1}" fill="${pal.fg}" text-anchor="middle">${esc(label)}</text>`;
      y += 42;
    }
  }
  // close dangling activations
  for (const [who, s] of actStack) while (s.length) actRects.push({ col: idx.get(who)!, y1: s.pop()!, y2: y - 10, depth: s.length });

  const bottom = y + 10;
  // lifelines + headers
  let heads = "";
  cols.forEach((cName, i) => {
    const p = parts.get(cName)!;
    const sc = shapeColors(style, autoColor(style, cName, p.color));
    heads += `<line x1="${xs[i]}" y1="${top + headH}" x2="${xs[i]}" y2="${bottom}" stroke="${pal.nodeStroke}" stroke-dasharray="4 4"/>`;
    const bx = xs[i] - boxW[i] / 2;
    heads += `<g data-node="${esc(cName)}"><rect x="${bx}" y="${top}" width="${boxW[i]}" height="${headH}" rx="8" fill="${sc.fill}" fill-opacity="${sc.fillOpacity}" stroke="${sc.stroke}" stroke-width="1.4"${filter}/>`;
    const label = p.label ?? cName;
    const tw = textWidth(label, size, style, 600);
    let tx = xs[i] - tw / 2;
    if (p.icon) {
      tx += 13;
      heads += svgIcon(p.icon, tx - 26, top + headH / 2 - 9, 18, sc.iconColor);
    }
    heads += `<text x="${tx}" y="${top + headH / 2}" font-size="${size}" font-weight="600" fill="${sc.text}" dominant-baseline="central">${esc(label)}</text></g>`;
  });
  let acts = "";
  for (const r of actRects) {
    acts += `<rect x="${xs[r.col] - 6 + r.depth * 4}" y="${r.y1}" width="12" height="${Math.max(r.y2 - r.y1, 12)}" fill="${pal.nodeFill}" stroke="${pal.nodeStroke}" stroke-width="1.3"/>`;
  }
  // blocks
  let blk = "";
  blocks.sort((a, b) => a.depth - b.depth);
  for (const b of blocks) {
    const minC = isFinite(b.minCol) ? b.minCol : 0;
    const maxC = isFinite(b.maxCol) ? b.maxCol : cols.length - 1;
    const pad = 70 - b.depth * 10;
    const bx1 = xs[minC] - pad;
    const bx2 = Math.max((maxC === minC ? xs[maxC] + 60 : xs[maxC]) + pad, b.maxX + 12);
    const c = color(b.color) ?? (style.dark ? "#9ca3af" : "#94a3b8");
    const tag = b.kind.toUpperCase();
    const tagW = textWidth(tag, size - 2, style, 700) + 18;
    blk += `<rect x="${bx1}" y="${b.y}" width="${bx2 - bx1}" height="${b.y2 - b.y}" rx="6" fill="${c}" fill-opacity="${b.color ? 0.06 : 0.03}" stroke="${c}" stroke-width="1.2"/>`;
    blk += `<path d="M${bx1},${b.y + 22} L${bx1},${b.y + 6} Q${bx1},${b.y} ${bx1 + 6},${b.y} L${bx1 + tagW},${b.y} L${bx1 + tagW},${b.y + 14} L${bx1 + tagW - 8},${b.y + 22} Z" fill="${c}" fill-opacity="0.85"/>`;
    blk += `<text x="${bx1 + 8}" y="${b.y + 11}" font-size="${size - 2}" font-weight="700" fill="#fff" dominant-baseline="central">${tag}</text>`;
    if (b.label)
      blk += `<text x="${bx1 + tagW + 10}" y="${b.y + 12}" font-size="${size - 1}" fill="${pal.muted}" dominant-baseline="central">[${esc(b.label)}]</text>`;
    for (const s of b.sections) {
      blk += `<line x1="${bx1}" x2="${bx2}" y1="${s.y}" y2="${s.y}" stroke="${c}" stroke-dasharray="6 4"/>`;
      if (s.label)
        blk += `<text x="${bx1 + 10}" y="${s.y + 13}" font-size="${size - 1}" fill="${pal.muted}" dominant-baseline="central">[${esc(s.label)}]</text>`;
    }
  }

  let W = Math.max(rightEdge, maxRight + 20, ...blocks.map((b) => Math.max(xs[isFinite(b.maxCol) ? b.maxCol : cols.length - 1] + 90, b.maxX + 30)));
  let H = bottom + 20;
  let inner = defs(style, colorsUsed) + blk + heads + acts + body + overlay;
  ({ inner, w: W, h: H } = withTitle(inner, W, H, style));
  return { svg: wrapSvg(inner, W, H, style), width: W, height: H };
}
