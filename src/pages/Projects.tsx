import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  FileText,
  FolderKanban,
  IndentDecrease,
  IndentIncrease,
  Link2,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { createFile, db, uid, type FileMeta, type Project } from "../lib/db";
import { useLive } from "../lib/live";
import { go } from "../lib/router";
import { colorFor } from "../lib/theme";
import { confirm, prompt, toast, useMenu } from "../components/ui";

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

export interface PageNode {
  file: FileMeta;
  children: PageNode[];
}

export function buildTree(files: FileMeta[], projectId: string): PageNode[] {
  const pages = files.filter((f) => f.projectId === projectId && !f.archived);
  const ids = new Set(pages.map((p) => p.id));
  const byParent = new Map<string, FileMeta[]>();
  for (const p of pages) {
    const parent = p.parentPageId && ids.has(p.parentPageId) ? p.parentPageId : "";
    if (!byParent.has(parent)) byParent.set(parent, []);
    byParent.get(parent)!.push(p);
  }
  const make = (parent: string): PageNode[] =>
    (byParent.get(parent) ?? [])
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.createdAt - b.createdAt)
      .map((file) => ({ file, children: make(file.id) }));
  return make("");
}

const siblingsOf = (files: FileMeta[], projectId: string, parentId: string | null) =>
  files
    .filter((f) => f.projectId === projectId && !f.archived && (f.parentPageId ?? null) === (parentId ?? null))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.createdAt - b.createdAt);

async function renumber(list: FileMeta[]) {
  await Promise.all(list.map((f, i) => db.files.update(f.id, { order: i, updatedAt: Date.now() })));
}

export async function addPage(projectId: string, parentId: string | null, open = true) {
  const title = await prompt(parentId ? "New sub-page" : "New page", "", { placeholder: "Page title", ok: "Create" });
  if (!title?.trim()) return;
  const all = await db.files.toArray();
  const sibs = siblingsOf(all, projectId, parentId);
  const id = await createFile({ title: title.trim(), projectId, parentPageId: parentId, order: sibs.length, layout: "doc" });
  await db.projects.update(projectId, { updatedAt: Date.now() });
  if (open) go("/file/" + id);
  return id;
}

async function movePage(f: FileMeta, dir: -1 | 1) {
  const all = await db.files.toArray();
  const sibs = siblingsOf(all, f.projectId!, f.parentPageId ?? null);
  const i = sibs.findIndex((x) => x.id === f.id);
  const j = i + dir;
  if (j < 0 || j >= sibs.length) return;
  [sibs[i], sibs[j]] = [sibs[j], sibs[i]];
  await renumber(sibs);
}

async function indentPage(f: FileMeta) {
  const all = await db.files.toArray();
  const sibs = siblingsOf(all, f.projectId!, f.parentPageId ?? null);
  const i = sibs.findIndex((x) => x.id === f.id);
  if (i <= 0) return toast("Move it below another page first");
  const newParent = sibs[i - 1];
  const kids = siblingsOf(all, f.projectId!, newParent.id);
  await db.files.update(f.id, { parentPageId: newParent.id, order: kids.length, updatedAt: Date.now() });
  await renumber(sibs.filter((x) => x.id !== f.id));
}

async function outdentPage(f: FileMeta) {
  if (!f.parentPageId) return;
  const all = await db.files.toArray();
  const parent = all.find((x) => x.id === f.parentPageId);
  const newParentId = parent?.parentPageId ?? null;
  const sibs = siblingsOf(all, f.projectId!, newParentId).filter((x) => x.id !== f.id);
  const at = parent ? sibs.findIndex((x) => x.id === parent.id) + 1 : sibs.length;
  sibs.splice(at, 0, { ...f, parentPageId: newParentId });
  await db.files.update(f.id, { parentPageId: newParentId, updatedAt: Date.now() });
  await renumber(sibs);
  await renumber(siblingsOf(await db.files.toArray(), f.projectId!, f.parentPageId));
}

export async function newProject() {
  const title = await prompt("New project", "", { placeholder: "e.g. Graduation project, Embedded Linux course…", ok: "Create" });
  if (!title?.trim()) return;
  const id = uid();
  await db.projects.add({ id, title: title.trim(), description: "", createdAt: Date.now(), updatedAt: Date.now() });
  go("/project/" + id);
}

/* ------------------------------------------------------------------ */
/* Project list                                                         */
/* ------------------------------------------------------------------ */

export function ProjectList({ files }: { files: FileMeta[] }) {
  const projects = useLive(() => db.projects.orderBy("updatedAt").reverse().toArray(), [], [] as Project[]);
  if (!projects.length)
    return (
      <div className="empty">
        <FolderKanban size={42} color="var(--accent)" />
        <h2>Projects: one space, many pages</h2>
        <p>
          A project holds as many pages as you want, and pages can have sub-pages (like chapters and lectures).
          <br />
          Each page is a full file with a document, canvas and diagrams. A table of contents links them all.
        </p>
        <button className="btn primary" onClick={newProject}>
          <Plus size={15} /> New project
        </button>
      </div>
    );
  return (
    <div className="deck-grid">
      {projects.map((p) => {
        const pages = files.filter((f) => f.projectId === p.id && !f.archived);
        return (
          <div key={p.id} className="deck clickable" style={{ ["--deck" as any]: colorFor(p.id) }} onClick={() => go("/project/" + p.id)}>
            <div className="row">
              <FolderKanban size={18} color={colorFor(p.id)} />
              <b className="card-title" style={{ flex: 1 }}>{p.title}</b>
            </div>
            {p.description && <div className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>{p.description}</div>}
            <div className="deck-nums">
              <span><b>{pages.length}</b> page{pages.length === 1 ? "" : "s"}</span>
            </div>
            <div className="faint" style={{ fontSize: 12 }}>
              {pages
                .filter((x) => !x.parentPageId)
                .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
                .slice(0, 4)
                .map((x) => x.title)
                .join(" · ")}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page tree (used on the project page and beside each page)            */
/* ------------------------------------------------------------------ */

export function PageTree(props: { projectId: string; files: FileMeta[]; currentId?: string; compact?: boolean }) {
  const tree = useMemo(() => buildTree(props.files, props.projectId), [props.files, props.projectId]);
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const menu = useMenu();

  const pageMenu = (f: FileMeta) => [
    { label: "Add sub-page", icon: <Plus size={15} />, onClick: () => addPage(props.projectId, f.id) },
    {
      label: "Rename",
      icon: <Pencil size={15} />,
      onClick: async () => {
        const t = await prompt("Rename page", f.title);
        if (t?.trim()) db.files.update(f.id, { title: t.trim(), updatedAt: Date.now() });
      },
    },
    { sep: true },
    { label: "Move up", icon: <ArrowUp size={15} />, onClick: () => movePage(f, -1) },
    { label: "Move down", icon: <ArrowDown size={15} />, onClick: () => movePage(f, 1) },
    { label: "Make it a sub-page (indent)", icon: <IndentIncrease size={15} />, onClick: () => indentPage(f) },
    { label: "Move it up a level (outdent)", icon: <IndentDecrease size={15} />, disabled: !f.parentPageId, onClick: () => outdentPage(f) },
    { sep: true },
    {
      label: "Remove from project (keep file)",
      icon: <X size={15} />,
      onClick: () => db.files.update(f.id, { projectId: null, parentPageId: null, updatedAt: Date.now() }),
    },
    {
      label: "Move to trash",
      icon: <Trash2 size={15} />,
      danger: true,
      onClick: () => (db.files.update(f.id, { archived: true, updatedAt: Date.now() }), toast("Moved to trash")),
    },
  ];

  const row = (n: PageNode, depth: number, num: string): React.ReactNode => {
    const open = !closed[n.file.id];
    return (
      <div key={n.file.id}>
        <div className={`ptree-row ${props.currentId === n.file.id ? "on" : ""}`} style={{ paddingLeft: 6 + depth * 16 }}>
          <button className="ptree-toggle" onClick={() => setClosed({ ...closed, [n.file.id]: open })} style={{ visibility: n.children.length ? "visible" : "hidden" }}>
            {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
          {!props.compact && <span className="ptree-num">{num}</span>}
          <button className="ptree-title" onClick={() => go("/file/" + n.file.id)} title={n.file.title}>
            {props.compact && <FileText size={13} className="faint" />}
            {n.file.title || "Untitled"}
          </button>
          <button className="btn ghost icon ptree-more" title="Add sub-page" onClick={() => addPage(props.projectId, n.file.id)}>
            <Plus size={14} />
          </button>
          <button className="btn ghost icon ptree-more" title="Page options" onClick={(e) => menu.open(e, pageMenu(n.file))}>
            <MoreHorizontal size={14} />
          </button>
        </div>
        {open && n.children.map((c, i) => row(c, depth + 1, `${num}${i + 1}.`))}
      </div>
    );
  };

  return (
    <div className={`ptree ${props.compact ? "compact" : ""}`}>
      {tree.map((n, i) => row(n, 0, `${i + 1}.`))}
      {!tree.length && <div className="faint" style={{ padding: "10px 8px", fontSize: 13 }}>No pages yet.</div>}
      {menu.node}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Project page                                                         */
/* ------------------------------------------------------------------ */

export function ProjectPage({ id, files }: { id: string; files: FileMeta[] }) {
  const project = useLive(() => db.projects.get(id), [id], undefined as Project | undefined);
  const menu = useMenu();
  if (!project) return <div className="empty">Project not found.</div>;
  const save = (p: Partial<Project>) => db.projects.update(id, { ...p, updatedAt: Date.now() });
  const pages = files.filter((f) => f.projectId === id && !f.archived);

  const addExisting = (e: React.MouseEvent) => {
    const avail = files.filter((f) => !f.archived && f.projectId !== id).sort((a, b) => b.updatedAt - a.updatedAt);
    menu.open(
      e,
      avail.length
        ? avail.slice(0, 40).map((f) => ({
            label: f.title || "Untitled",
            onClick: () => db.files.update(f.id, { projectId: id, parentPageId: null, order: pages.length, updatedAt: Date.now() }),
          }))
        : [{ label: "No other files", disabled: true }]
    );
  };

  return (
    <div className="course" style={{ ["--deck" as any]: colorFor(id) }}>
      <div className="course-head">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="row">
            <FolderKanban size={20} color={colorFor(id)} />
            <h2 style={{ margin: 0 }}>{project.title}</h2>
            <button
              className="btn ghost icon"
              onClick={(e) =>
                menu.open(e, [
                  {
                    label: "Rename project",
                    icon: <Pencil size={15} />,
                    onClick: async () => {
                      const t = await prompt("Rename project", project.title);
                      if (t?.trim()) save({ title: t.trim() });
                    },
                  },
                  {
                    label: "Edit description",
                    icon: <FileText size={15} />,
                    onClick: async () => {
                      const t = await prompt("Description", project.description, { placeholder: "What is this project about?" });
                      if (t !== null) save({ description: t });
                    },
                  },
                  { sep: true },
                  {
                    label: "Delete project",
                    icon: <Trash2 size={15} />,
                    danger: true,
                    onClick: async () => {
                      if (!(await confirm("Delete project?", `Its ${pages.length} page(s) move to the Trash, where you can restore them.`, { ok: "Delete", danger: true }))) return;
                      for (const p of pages) await db.files.update(p.id, { archived: true, projectId: null, parentPageId: null, updatedAt: Date.now() });
                      await db.projects.delete(id);
                      go("/projects");
                    },
                  },
                ])
              }
            >
              <MoreHorizontal size={16} />
            </button>
          </div>
          {project.description && <p className="muted" style={{ margin: "6px 0 0" }}>{project.description}</p>}
          <div className="faint" style={{ fontSize: 12.5, marginTop: 8 }}>
            {pages.length} page{pages.length === 1 ? "" : "s"} · type <code>/toc</code> in any page to insert this table of contents
          </div>
        </div>
      </div>
      <h3 style={{ margin: "0 0 8px", fontSize: 14 }}>Table of contents</h3>
      <div className="lessons">
        <PageTree projectId={id} files={files} />
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn primary" onClick={() => addPage(id, null)}>
          <Plus size={15} /> New page
        </button>
        <button className="btn" onClick={addExisting}>
          <Link2 size={15} /> Add an existing file
        </button>
      </div>
      {menu.node}
    </div>
  );
}

/** Left panel beside a page that belongs to a project. */
export function ProjectPagesPanel({ fileId, projectId }: { fileId: string; projectId: string }) {
  const project = useLive(() => db.projects.get(projectId), [projectId], undefined as Project | undefined);
  const files = useLive(() => db.files.toArray(), [], [] as FileMeta[]);
  if (!project) return null;
  return (
    <div className="ppanel" style={{ ["--deck" as any]: colorFor(projectId) }}>
      <button className="ppanel-title" onClick={() => go("/project/" + projectId)} title="Open project overview">
        <FolderKanban size={15} /> {project.title}
      </button>
      <PageTree projectId={projectId} files={files} currentId={fileId} compact />
      <button className="btn ghost" style={{ margin: "6px 6px 10px", justifyContent: "flex-start" }} onClick={() => addPage(projectId, null)}>
        <Plus size={14} /> New page
      </button>
    </div>
  );
}
