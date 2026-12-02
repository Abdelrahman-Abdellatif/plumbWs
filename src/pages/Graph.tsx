import { useEffect, useMemo, useRef, useState } from "react";
import { Network } from "lucide-react";
import { db, type Course, type FileContent, type FileMeta, type Project } from "../lib/db";
import { useLive } from "../lib/live";
import { go } from "../lib/router";
import { colorFor } from "../lib/theme";

interface GNode {
  id: string;
  title: string;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  deg: number;
}
interface GEdge {
  a: string;
  b: string;
  kind: "link" | "course" | "project";
}

function linksIn(doc: any, out: Set<string>) {
  if (!doc) return;
  if (doc.type === "wikilink" && doc.attrs?.fileId) out.add(doc.attrs.fileId);
  doc.content?.forEach((c: any) => linksIn(c, out));
}

function layout(nodes: GNode[], edges: GEdge[]) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const n = nodes.length;
  nodes.forEach((p, i) => {
    const a = (i / Math.max(n, 1)) * Math.PI * 2;
    const r = 120 + 12 * Math.sqrt(n) * ((i % 5) + 1);
    p.x = Math.cos(a) * r;
    p.y = Math.sin(a) * r;
  });
  for (let it = 0; it < 300; it++) {
    const t = 1 - it / 300;
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const p = nodes[i],
          q = nodes[j];
        let dx = p.x - q.x,
          dy = p.y - q.y;
        const d2 = dx * dx + dy * dy + 0.01;
        const f = 18000 / d2;
        const d = Math.sqrt(d2);
        dx /= d;
        dy /= d;
        p.vx += dx * f;
        p.vy += dy * f;
        q.vx -= dx * f;
        q.vy -= dy * f;
      }
    for (const e of edges) {
      const p = byId.get(e.a),
        q = byId.get(e.b);
      if (!p || !q) continue;
      const dx = q.x - p.x,
        dy = q.y - p.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const f = (d - 150) * 0.04;
      p.vx += (dx / d) * f;
      p.vy += (dy / d) * f;
      q.vx -= (dx / d) * f;
      q.vy -= (dy / d) * f;
    }
    for (const p of nodes) {
      p.vx -= p.x * 0.012; // gravity to center
      p.vy -= p.y * 0.012;
      p.x += Math.max(-30, Math.min(30, p.vx)) * t;
      p.y += Math.max(-30, Math.min(30, p.vy)) * t;
      p.vx *= 0.5;
      p.vy *= 0.5;
    }
  }
}

export function GraphPage({ files }: { files: FileMeta[] }) {
  const contents = useLive(() => db.contents.toArray(), [], [] as FileContent[]);
  const courses = useLive(() => db.courses.toArray(), [], [] as Course[]);
  const projects = useLive(() => db.projects.toArray(), [], [] as Project[]);
  const [hover, setHover] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ sx: number; sy: number; vx: number; vy: number } | null>(null);

  const { nodes, edges } = useMemo(() => {
    const live = files.filter((f) => !f.archived);
    const ids = new Set(live.map((f) => f.id));
    const edges: GEdge[] = [];
    const seen = new Set<string>();
    for (const c of contents) {
      if (!ids.has(c.id)) continue;
      const out = new Set<string>();
      linksIn(c.doc, out);
      for (const t of out)
        if (ids.has(t) && t !== c.id) {
          const k = [c.id, t].sort().join("|");
          if (!seen.has(k)) (seen.add(k), edges.push({ a: c.id, b: t, kind: "link" }));
        }
    }
    for (const co of courses)
      for (let i = 1; i < co.lessons.length; i++) {
        const a = co.lessons[i - 1].fileId,
          b = co.lessons[i].fileId;
        if (ids.has(a) && ids.has(b)) edges.push({ a, b, kind: "course" });
      }
    // project hubs: project → top-level pages, parent page → sub-pages
    for (const f of live) {
      if (!f.projectId) continue;
      if (f.parentPageId && ids.has(f.parentPageId)) edges.push({ a: f.parentPageId, b: f.id, kind: "project" });
      else if (projects.some((p) => p.id === f.projectId)) edges.push({ a: "project:" + f.projectId, b: f.id, kind: "project" });
    }
    const nodes: GNode[] = live.map((f) => ({ id: f.id, title: f.title || "Untitled", color: colorFor(f.projectId ?? f.folderId ?? f.id), x: 0, y: 0, vx: 0, vy: 0, deg: 0 }));
    for (const p of projects) nodes.push({ id: "project:" + p.id, title: "📁 " + p.title, color: colorFor(p.id), x: 0, y: 0, vx: 0, vy: 0, deg: 2 });
    const nm = new Map(nodes.map((n) => [n.id, n]));
    for (const e of edges) {
      nm.get(e.a)!.deg++;
      nm.get(e.b)!.deg++;
    }
    layout(nodes, edges);
    return { nodes, edges };
  }, [files, contents, courses, projects]);

  // center the view on first render
  useEffect(() => {
    const r = box.current?.getBoundingClientRect();
    if (!r || !nodes.length) return;
    const xs = nodes.map((n) => n.x),
      ys = nodes.map((n) => n.y);
    const bw = Math.max(...xs) - Math.min(...xs) + 200,
      bh = Math.max(...ys) - Math.min(...ys) + 120;
    const k = Math.max(0.3, Math.min(2, r.width / bw, r.height / bh));
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2,
      cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    setView({ k, x: r.width / 2 - cx * k, y: r.height / 2 - cy * k });
  }, [nodes.length]);

  const nm = new Map(nodes.map((n) => [n.id, n]));
  const neighbors = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const e of edges) {
      if (!m.has(e.a)) m.set(e.a, new Set());
      if (!m.has(e.b)) m.set(e.b, new Set());
      m.get(e.a)!.add(e.b);
      m.get(e.b)!.add(e.a);
    }
    return m;
  }, [edges]);
  const match = q.trim().toLowerCase();
  const dim = (id: string) =>
    (hover && hover !== id && !neighbors.get(hover)?.has(id)) || (match && !nm.get(id)!.title.toLowerCase().includes(match));

  if (!nodes.length)
    return (
      <div className="empty">
        <Network size={42} color="var(--accent)" />
        <h2>Your knowledge graph</h2>
        <p>Create files and link them with <code>[[</code> in a document — they show up here as a connected map.</p>
      </div>
    );

  return (
    <div className="graph-wrap">
      <div className="row graph-tools">
        <input className="input" style={{ width: 220 }} placeholder="Highlight files…" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="faint" style={{ fontSize: 12 }}>
          {nodes.length} files · {edges.filter((e) => e.kind === "link").length} links · scroll to zoom, drag to move, click to open
        </span>
        <span className="spacer" />
        <span className="row faint" style={{ fontSize: 12 }}>
          <svg width="26" height="8"><line x1="0" y1="4" x2="26" y2="4" stroke="var(--text-3)" strokeWidth="1.5" /></svg> link
          <svg width="26" height="8"><line x1="0" y1="4" x2="26" y2="4" stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="4 3" /></svg> course order
          <svg width="26" height="8"><line x1="0" y1="4" x2="26" y2="4" stroke="#f97316" strokeWidth="1.5" strokeDasharray="2 3" /></svg> project pages
        </span>
      </div>
      <div
        className="graph"
        ref={box}
        onWheel={(e) => {
          const r = box.current!.getBoundingClientRect();
          const mx = e.clientX - r.left,
            my = e.clientY - r.top;
          const k = Math.min(4, Math.max(0.2, view.k * (e.deltaY < 0 ? 1.12 : 0.89)));
          setView({ k, x: mx - ((mx - view.x) / view.k) * k, y: my - ((my - view.y) / view.k) * k });
        }}
        onMouseDown={(e) => (drag.current = { sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y })}
        onMouseMove={(e) => drag.current && setView({ ...view, x: drag.current.vx + e.clientX - drag.current.sx, y: drag.current.vy + e.clientY - drag.current.sy })}
        onMouseUp={() => (drag.current = null)}
        onMouseLeave={() => (drag.current = null)}
      >
        <svg width="100%" height="100%">
          <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
            {edges.map((e, i) => {
              const a = nm.get(e.a)!,
                b = nm.get(e.b)!;
              const on = hover && (e.a === hover || e.b === hover);
              return (
                <line
                  key={i}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={e.kind === "course" ? "var(--accent)" : e.kind === "project" ? "#f97316" : on ? "var(--text)" : "var(--text-3)"}
                  strokeOpacity={hover && !on ? 0.15 : 0.7}
                  strokeWidth={on ? 2 : 1.3}
                  strokeDasharray={e.kind === "course" ? "5 4" : e.kind === "project" ? "2 3" : undefined}
                />
              );
            })}
            {nodes.map((n) => {
              const r = 7 + Math.min(12, n.deg * 2.2);
              return (
                <g
                  key={n.id}
                  transform={`translate(${n.x},${n.y})`}
                  style={{ cursor: "pointer", opacity: dim(n.id) ? 0.2 : 1 }}
                  onMouseEnter={() => setHover(n.id)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => go(n.id.startsWith("project:") ? "/project/" + n.id.slice(8) : "/file/" + n.id)}
                >
                  <circle r={r} fill={n.color} fillOpacity={0.85} stroke="var(--bg-2)" strokeWidth={2} />
                  <text y={r + 13} textAnchor="middle" fontSize={12} fill="var(--text)" style={{ pointerEvents: "none" }}>
                    {n.title.length > 28 ? n.title.slice(0, 27) + "…" : n.title}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      </div>
    </div>
  );
}
