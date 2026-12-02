import { icons } from "lucide";

export type Props = Record<string, string>;

export interface Style {
  colorMode: "pastel" | "bold" | "outline";
  styleMode: "plain" | "shadow" | "watercolor";
  typeface: "clean" | "rough" | "mono";
  textSize: number;
  connectorStyle: "elbow" | "straight" | "arc";
  direction: "down" | "up" | "right" | "left";
  title?: string;
  dark: boolean;
  [k: string]: any;
}

export class DslError extends Error {
  line: number;
  constructor(msg: string, line: number) {
    super(msg);
    this.line = line;
  }
}

/* ---------------- text scanning helpers ---------------- */

/** Remove a // comment that is not inside quotes. */
export function stripComment(line: string): string {
  let q = false;
  for (let i = 0; i < line.length - 1; i++) {
    const c = line[i];
    if (c === '"') q = !q;
    if (!q && c === "/" && line[i + 1] === "/" && line[i - 1] !== ":") return line.slice(0, i);
  }
  return line;
}

export function unquote(s: string): string {
  s = s.trim();
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) return s.slice(1, -1);
  return s;
}

/** Split by a separator char, ignoring separators inside quotes or brackets. */
export function splitTop(s: string, sep: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let q = false;
  let cur = "";
  for (const c of s) {
    if (c === '"') q = !q;
    if (!q) {
      if (c === "[" || c === "(") depth++;
      if (c === "]" || c === ")") depth--;
      if (c === sep && depth === 0) {
        out.push(cur);
        cur = "";
        continue;
      }
    }
    cur += c;
  }
  out.push(cur);
  return out;
}

/** Index of first char `ch` outside quotes and brackets, or -1. */
export function indexTop(s: string, ch: string, from = 0): number {
  let depth = 0;
  let q = false;
  for (let i = from; i < s.length; i++) {
    const c = s[i];
    if (c === '"') q = !q;
    if (q) continue;
    if (c === "[") depth++;
    else if (c === "]") depth--;
    else if (c === ch && depth === 0) return i;
  }
  return -1;
}

/** Parses `[a: b, c: "d, e"]` → { a: "b", c: "d, e" } */
export function parseProps(s: string): Props {
  const props: Props = {};
  s = s.trim();
  if (s.startsWith("[")) s = s.slice(1);
  if (s.endsWith("]")) s = s.slice(0, -1);
  for (const part of splitTop(s, ",")) {
    const i = part.indexOf(":");
    if (i < 0) {
      if (part.trim()) props[part.trim()] = "true";
      continue;
    }
    const k = part.slice(0, i).trim();
    const v = unquote(part.slice(i + 1));
    if (k) props[k] = v;
  }
  return props;
}

/** Splits `Name [props]` into name + props. */
export function nameAndProps(s: string): { name: string; props: Props } {
  s = s.trim();
  const i = indexTop(s, "[");
  // indexTop counts depth AFTER seeing '[', so look for a raw '[' outside quotes
  let bi = -1;
  let q = false;
  for (let j = 0; j < s.length; j++) {
    if (s[j] === '"') q = !q;
    if (!q && s[j] === "[") {
      bi = j;
      break;
    }
  }
  void i;
  if (bi < 0) return { name: unquote(s), props: {} };
  return { name: unquote(s.slice(0, bi)), props: parseProps(s.slice(bi)) };
}

/* ---------------- diagram-level settings ---------------- */

const STYLE_KEYS = [
  "direction",
  "colorMode",
  "styleMode",
  "typeface",
  "textSize",
  "connectorStyle",
  "title",
  "notation",
  "autoNumber",
  "layout",
  "wrap",
  "colors",
];

export function tryStyleLine(line: string, style: Style): boolean {
  const m = line.match(/^([a-zA-Z]+)\s+(.+)$/);
  if (!m) return false;
  const key = STYLE_KEYS.find((k) => k.toLowerCase() === m[1].toLowerCase());
  if (!key) return false;
  // Avoid treating "title > X" etc as a setting
  if (/[>{}\[]/.test(m[2]) || /^(<|-)/.test(m[2].trim())) return false;
  const v = unquote(m[2]);
  if (key === "textSize") style.textSize = v === "small" ? 12 : v === "large" ? 18 : 14;
  else style[key] = v;
  return true;
}

export function defaultStyle(dark: boolean, direction: Style["direction"]): Style {
  return {
    colorMode: "pastel",
    styleMode: "plain",
    typeface: "clean",
    textSize: 14,
    connectorStyle: "elbow",
    direction,
    dark,
  };
}

/* ---------------- colors ---------------- */

const NAMED: Record<string, string> = {
  blue: "#3b82f6",
  lightblue: "#60a5fa",
  darkblue: "#1e40af",
  red: "#ef4444",
  green: "#22c55e",
  lightgreen: "#4ade80",
  darkgreen: "#15803d",
  orange: "#f97316",
  purple: "#a855f7",
  violet: "#8b5cf6",
  yellow: "#eab308",
  pink: "#ec4899",
  gray: "#6b7280",
  grey: "#6b7280",
  black: "#111827",
  white: "#f8fafc",
  teal: "#14b8a6",
  cyan: "#06b6d4",
  brown: "#a16207",
  indigo: "#6366f1",
};

export function color(c?: string): string | undefined {
  if (!c) return undefined;
  const k = c.toLowerCase().replace(/\s|-/g, "");
  return NAMED[k] ?? c;
}

const AUTO = ["blue", "purple", "green", "orange", "pink", "teal", "indigo", "red", "cyan", "yellow"];
/** Picks a color automatically for things that have none (unless `colors plain`). */
export function autoColor(style: Style, key: string, given?: string): string | undefined {
  if (given) return given;
  if (style.colors === "plain" || style.colors === "off" || style.colors === "none") return undefined;
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return AUTO[h % AUTO.length];
}

export function palette(style: Style) {
  return style.dark
    ? { bg: "#121212", fg: "#e5e7eb", muted: "#9ca3af", line: "#9ca3af", nodeFill: "#1f2937", nodeStroke: "#6b7280" }
    : { bg: "#ffffff", fg: "#1f2937", muted: "#6b7280", line: "#64748b", nodeFill: "#ffffff", nodeStroke: "#94a3b8" };
}

/** Returns fill/stroke/text colors for a shape with optional user color. */
export function shapeColors(style: Style, userColor?: string, isGroup = false) {
  const p = palette(style);
  const c = color(userColor);
  if (!c) {
    return isGroup
      ? { fill: "none", fillOpacity: 0, stroke: p.nodeStroke, text: p.fg, iconColor: p.fg }
      : { fill: p.nodeFill, fillOpacity: 1, stroke: p.nodeStroke, text: p.fg, iconColor: p.fg };
  }
  if (style.colorMode === "bold" && !isGroup)
    return { fill: c, fillOpacity: 1, stroke: c, text: "#ffffff", iconColor: "#ffffff" };
  if (style.colorMode === "outline")
    return { fill: "none", fillOpacity: 0, stroke: c, text: p.fg, iconColor: c };
  return {
    fill: c,
    fillOpacity: isGroup ? 0.08 : style.dark ? 0.22 : 0.14,
    stroke: c,
    text: p.fg,
    iconColor: c,
  };
}

/* ---------------- fonts + text measuring ---------------- */

export function fontFamily(style: Style) {
  if (style.typeface === "mono") return "ui-monospace, 'Cascadia Code', Menlo, Consolas, monospace";
  if (style.typeface === "rough") return "'Comic Sans MS', 'Comic Neue', 'Segoe Print', cursive";
  return "Inter, 'Segoe UI', system-ui, -apple-system, Roboto, Helvetica, Arial, sans-serif";
}

let measureCtx: CanvasRenderingContext2D | null = null;
export function textWidth(text: string, size: number, style: Style, weight = 400): number {
  if (!measureCtx && typeof document !== "undefined") measureCtx = document.createElement("canvas").getContext("2d");
  if (!measureCtx) return text.length * size * 0.6;
  measureCtx.font = `${weight} ${size}px ${fontFamily(style)}`;
  return measureCtx.measureText(text).width;
}

/** Wraps text into lines no longer than maxW. */
export function wrapText(text: string, size: number, style: Style, maxW: number, weight = 400): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return [""];
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? cur + " " + w : w;
    if (textWidth(t, size, style, weight) <= maxW || !cur) cur = t;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/* ---------------- svg helpers ---------------- */

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function svgText(
  lines: string[],
  cx: number,
  cy: number,
  size: number,
  fill: string,
  opts: { weight?: number; anchor?: "middle" | "start" | "end" } = {}
): string {
  const lh = size * 1.3;
  const startY = cy - ((lines.length - 1) * lh) / 2;
  return lines
    .map(
      (l, i) =>
        `<text x="${cx}" y="${startY + i * lh}" font-size="${size}" fill="${fill}" text-anchor="${
          opts.anchor ?? "middle"
        }" dominant-baseline="central" font-weight="${opts.weight ?? 400}">${esc(l)}</text>`
    )
    .join("");
}

/* ---------------- icons ---------------- */

const ICON_ALIASES: [RegExp, string][] = [
  [/(ec2|compute|vm|instance|server|engine|app-service|virtual-machine)/, "Server"],
  [/(rds|sql|database|dynamo|aurora|postgres|mysql|mongo|cosmos|spanner|firestore|bigtable|db)/, "Database"],
  [/(s3|storage|bucket|blob|disk|ebs|efs|drive)/, "HardDrive"],
  [/(lambda|function|cloud-run|serverless)/, "SquareFunction"],
  [/(sqs|queue|pubsub|pub-sub|kafka|rabbit|kinesis|event-hub|service-bus)/, "ListOrdered"],
  [/(sns|notification|bell)/, "Bell"],
  [/(api-gateway|gateway|apim)/, "Network"],
  [/(cloudfront|cdn|front-door)/, "Globe"],
  [/(elb|load-balancer|alb|nlb|balancer)/, "Split"],
  [/(vpc|network|subnet|vnet)/, "Network"],
  [/(iam|cognito|auth|identity|active-directory|entra)/, "ShieldCheck"],
  [/(kms|key|secret)/, "KeyRound"],
  [/(eks|ecs|fargate|kubernetes|k8s|aks|gke|docker|container|pod)/, "Container"],
  [/(redis|cache|elasticache|memcache|memorystore)/, "Zap"],
  [/(cloudwatch|monitor|logging|logs|metrics|observability|grafana|prometheus)/, "Activity"],
  [/(route53|dns)/, "Signpost"],
  [/(github|gitlab|git|bitbucket)/, "GitBranch"],
  [/(ses|email|mail)/, "Mail"],
  [/(elasticsearch|opensearch|search)/, "Search"],
  [/(sagemaker|bedrock|openai|ai|ml|machine-learning|vertex|llm)/, "Brain"],
  [/(stripe|payment|billing)/, "CreditCard"],
  [/(step-functions|workflow|logic-app)/, "Workflow"],
  [/(analytics|bigquery|redshift|athena|warehouse|snowflake)/, "ChartColumn"],
  [/(user)s$/, "Users"],
  [/(user|person|customer|client|actor)/, "User"],
  [/(browser|web|website|frontend)/, "Monitor"],
  [/(mobile|phone|ios|android)/, "Smartphone"],
  [/(laptop|desktop)/, "Laptop"],
  [/(firewall|waf|shield|security)/, "Shield"],
  [/(cloud|aws|azure|gcp|google)/, "Cloud"],
];

const iconTable = icons as unknown as Record<string, [string, Record<string, string | number>][]>;

function pascal(s: string) {
  return s
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join("");
}

export function iconNode(name?: string) {
  if (!name) return null;
  const n = name.toLowerCase().trim();
  const direct = iconTable[pascal(n)];
  if (direct) return direct;
  // strip vendor prefix then try again
  const stripped = n.replace(/^(aws|gcp|google|azure|az|k8s)-/, "");
  if (iconTable[pascal(stripped)]) return iconTable[pascal(stripped)];
  for (const [re, ic] of ICON_ALIASES) if (re.test(n) && iconTable[ic]) return iconTable[ic];
  return iconTable["Box"] ?? null;
}

/** Returns svg markup for a lucide icon at (x, y) with given size. */
export function svgIcon(name: string | undefined, x: number, y: number, size: number, stroke: string): string {
  const node = iconNode(name);
  if (!node) return "";
  const s = size / 24;
  const inner = node
    .map(([tag, attrs]) => {
      const a = Object.entries(attrs)
        .filter(([k]) => k !== "key")
        .map(([k, v]) => `${k}="${esc(String(v))}"`)
        .join(" ");
      return `<${tag} ${a}/>`;
    })
    .join("");
  return `<g transform="translate(${x},${y}) scale(${s})" fill="none" stroke="${stroke}" stroke-width="${
    1.8 / Math.max(s, 0.6)
  }" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`;
}

/** Lists available icon names (kebab case) for the help panel / autocomplete. */
export function allIconNames(): string[] {
  return Object.keys(iconTable).map((k) => k.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase());
}

/* ---------------- defs (markers + filters) ---------------- */

export function defs(style: Style, extraColors: string[] = []) {
  const p = palette(style);
  const colors = Array.from(new Set([p.line, ...extraColors]));
  const markers = colors
    .map((c) => {
      const id = markerId(c);
      return `<marker id="arr-${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${c}"/></marker>`;
    })
    .join("");
  return `<defs>${markers}<filter id="shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="#000" flood-opacity="${
    style.dark ? 0.5 : 0.15
  }"/></filter><filter id="watercolor"><feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.5"/></filter></defs>`;
}

export const markerId = (c: string) => c.replace(/[^a-zA-Z0-9]/g, "");

export function shapeFilter(style: Style) {
  if (style.styleMode === "shadow") return ` filter="url(#shadow)"`;
  if (style.styleMode === "watercolor") return ` filter="url(#watercolor)"`;
  return "";
}

export function wrapSvg(inner: string, w: number, h: number, style: Style): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(w)}" height="${Math.ceil(
    h
  )}" viewBox="0 0 ${Math.ceil(w)} ${Math.ceil(h)}" font-family="${esc(fontFamily(style))}">${inner}</svg>`;
}

/** Adds an optional title above the diagram; returns new inner + height offset. */
export function withTitle(inner: string, w: number, h: number, style: Style) {
  if (!style.title) return { inner, w, h };
  const p = palette(style);
  const size = style.textSize + 6;
  const tw = textWidth(style.title, size, style, 600);
  const W = Math.max(w, tw + 40);
  const off = size + 24;
  return {
    inner: `${svgText([style.title], W / 2, size / 2 + 14, size, p.fg, { weight: 600 })}<g transform="translate(${
      (W - w) / 2
    },${off})">${inner}</g>`,
    w: W,
    h: h + off,
  };
}

/* ---------------- legend ---------------- */

export interface LegendItem {
  color?: string;
  label: string;
  icon?: string;
  shape?: string;
}

export function renderLegend(items: LegendItem[], style: Style): { svg: string; w: number; h: number } {
  if (!items.length) return { svg: "", w: 0, h: 0 };
  const p = palette(style);
  const size = style.textSize - 1;
  const rowH = size + 12;
  const w = Math.max(...items.map((i) => textWidth(i.label, size, style))) + 52;
  const h = items.length * rowH + 16;
  let svg = `<rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="${p.nodeFill}" stroke="${p.nodeStroke}"/>`;
  items.forEach((it, i) => {
    const y = 8 + i * rowH + rowH / 2;
    const c = color(it.color) ?? p.line;
    if (it.icon) svg += svgIcon(it.icon, 10, y - 8, 16, c);
    else svg += `<rect x="12" y="${y - 6}" width="14" height="12" rx="3" fill="${c}" fill-opacity="0.35" stroke="${c}"/>`;
    svg += svgText([it.label], 36, y, size, p.fg, { anchor: "start" });
  });
  return { svg, w, h };
}

export function parseLegendLine(line: string): LegendItem | null {
  const t = line.trim();
  if (!t.startsWith("[")) return null;
  const pr = parseProps(t);
  return { color: pr.color, label: pr.label ?? "", icon: pr.icon, shape: pr.shape };
}

/** Places the legend relative to the diagram bounds. */
export function placeLegend(
  inner: string,
  w: number,
  h: number,
  legend: { svg: string; w: number; h: number },
  position = "top-right"
) {
  if (!legend.svg) return { inner, w, h };
  const gap = 20;
  let x = 0,
    y = 0,
    W = w,
    H = h,
    dx = 0,
    dy = 0;
  const pos = position.toLowerCase();
  if (pos === "left" || pos === "right") {
    W = w + legend.w + gap;
    H = Math.max(h, legend.h);
    if (pos === "left") {
      dx = legend.w + gap;
      x = 0;
    } else x = w + gap;
    y = (H - legend.h) / 2;
  } else if (pos === "top" || pos === "bottom") {
    H = h + legend.h + gap;
    W = Math.max(w, legend.w);
    x = (W - legend.w) / 2;
    if (pos === "top") {
      dy = legend.h + gap;
      y = 0;
    } else y = h + gap;
  } else {
    // corners: overlay outside the corner
    W = w + legend.w + gap;
    H = Math.max(h, legend.h);
    const left = pos.includes("left");
    const bottom = pos.includes("bottom");
    if (left) dx = legend.w + gap;
    x = left ? 0 : w + gap;
    y = bottom ? H - legend.h : 0;
  }
  return {
    inner: `<g transform="translate(${dx},${dy})">${inner}</g><g transform="translate(${x},${y})">${legend.svg}</g>`,
    w: W,
    h: H,
  };
}
