import { stripComment } from "./common";

export interface Stmt {
  kind: "open" | "close" | "stmt";
  text: string; // for "open": the header before "{"
  line: number; // 1-based
}

/** Splits code into statements, breaking lines on top-level `{` and `}`. */
export function tokenize(code: string): Stmt[] {
  const out: Stmt[] = [];
  const lines = code.split(/\r?\n/);
  lines.forEach((raw, idx) => {
    const line = stripComment(raw);
    let cur = "";
    let q = false;
    let depth = 0;
    const flush = () => {
      const t = cur.trim();
      if (t) for (const part of splitCommaStmts(t)) out.push({ kind: "stmt", text: part, line: idx + 1 });
      cur = "";
    };
    for (const c of line) {
      if (c === '"') q = !q;
      if (!q) {
        if (c === "[") depth++;
        if (c === "]") depth--;
        if (depth === 0 && c === "{") {
          out.push({ kind: "open", text: cur.trim(), line: idx + 1 });
          cur = "";
          continue;
        }
        if (depth === 0 && c === "}") {
          flush();
          out.push({ kind: "close", text: "", line: idx + 1 });
          continue;
        }
      }
      cur += c;
    }
    flush();
  });
  return out;
}

// Statements are kept whole (commas are handled by each diagram parser).
function splitCommaStmts(t: string) {
  return [t];
}

export type ConnOp = "<-->" | "<--" | "-->" | "<>" | "--" | ">" | "<" | "-";
const OPS: ConnOp[] = ["<-->", "<--", "-->", "<>", "--", ">", "<", "-"];

export interface ConnParse {
  endpoints: string[]; // raw endpoint segments (may contain commas)
  ops: ConnOp[];
  label: string; // raw text after ':' (may contain [props])
}

/** Finds connector operators at the top level. Returns null if the line is not a connection. */
export function parseConnection(text: string): ConnParse | null {
  const endpoints: string[] = [];
  const ops: ConnOp[] = [];
  let q = false;
  let depth = 0;
  let start = 0;
  let label = "";
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === '"') {
      q = !q;
      i++;
      continue;
    }
    if (q) {
      i++;
      continue;
    }
    if (c === "[" || c === "(") depth++;
    else if (c === "]" || c === ")") depth--;
    if (depth === 0) {
      if (c === ":" && ops.length) {
        endpoints.push(text.slice(start, i));
        label = text.slice(i + 1);
        start = -1;
        break;
      }
      const op = OPS.find((o) => text.startsWith(o, i));
      if (op) {
        const needsSpace = op.includes("-");
        const before = text[i - 1];
        const after = text[i + op.length];
        const okSpace = !needsSpace || ((i === 0 || /\s/.test(before)) && (after === undefined || /\s/.test(after)));
        if (okSpace && i > 0) {
          endpoints.push(text.slice(start, i));
          ops.push(op);
          i += op.length;
          start = i;
          continue;
        }
      }
    }
    i++;
  }
  if (!ops.length) return null;
  if (start >= 0) endpoints.push(text.slice(start));
  if (endpoints.some((e) => !e.trim())) return null;
  return { endpoints, ops, label };
}

export function opStyle(op: ConnOp) {
  return {
    dashed: op.startsWith("<--") || op.includes("--"),
    arrowEnd: op.endsWith(">"),
    arrowStart: op.startsWith("<"),
  };
}
