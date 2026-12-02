import { useMemo, useState } from "react";
import * as Icons from "lucide-react";
import {
  Archive,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Download,
  FileText,
  Folder as FolderIcon,
  FolderPlus,
  LayoutGrid,
  List,
  Moon,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Star,
  Sun,
  Trash2,
  Upload,
  ArchiveRestore,
  Files,
  LayoutTemplate,
  HardDriveDownload,
  HardDriveUpload,
  GraduationCap,
  BookOpen,
  FolderSync,
  Brain,
  Kanban as KanbanIcon,
  Network,
  Sparkles,
  FolderKanban,
} from "lucide-react";
import { openGuide } from "../lib/guide";
import { StudyHome } from "./Study";
import { CourseList, CoursePage, newCourse } from "./Courses";
import { BoardList, BoardPage, newBoard } from "./Boards";
import { GraphPage } from "./Graph";
import { ProjectList, ProjectPage, newProject } from "./Projects";
import { FocusTimerButton } from "../components/FocusTimer";
import { SyncDialog, SyncStatusLabel } from "../components/SyncDialog";
import { isDesktop } from "../lib/sync";
import { AISettingsDialog } from "../components/AIDialog";
import {
  createFile,
  db,
  deleteFileForever,
  deleteFolder,
  duplicateFile,
  exportSingleFile,
  exportWorkspace,
  importSingleFile,
  importWorkspace,
  uid,
  type FileMeta,
  type Folder,
  type Project,
} from "../lib/db";
import { useLive } from "../lib/live";
import { go, type Route } from "../lib/router";
import { colorFor, useThemePref } from "../lib/theme";
import { download, pickFile, safeName, timeAgo, MOD } from "../lib/util";
import { TEMPLATES, type Template } from "../lib/templates";
import { Logo } from "../components/Logo";
import { Modal, confirm, prompt, toast, useMenu, type MenuItem } from "../components/ui";

type Sort = "updated" | "created" | "name";

export default function Dashboard({ route }: { route: Route }) {
  const files = useLive(() => db.files.toArray(), [], [] as FileMeta[]);
  const folders = useLive(() => db.folders.toArray(), [], [] as Folder[]);
  const projects = useLive(() => db.projects.toArray(), [], [] as Project[]);
  const [q, setQ] = useState("");
  const [view, setView] = useState<"grid" | "list">(() => (localStorage.getItem("chalk-view") as any) || "grid");
  const [sort, setSort] = useState<Sort>("updated");
  const [showTpl, setShowTpl] = useState(false);
  const [showSync, setShowSync] = useState(false);
  const [showAISettings, setShowAISettings] = useState(false);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [themePref, setThemePref] = useThemePref();
  const menu = useMenu();

  const folderId = route.page === "folder" ? route.id : null;
  const dview = route.page === "dashboard" ? route.view : null;
  const currentFolder = folders.find((f) => f.id === folderId);

  const shown = useMemo(() => {
    let list = files;
    if (dview === "archive") list = list.filter((f) => f.archived);
    else {
      list = list.filter((f) => !f.archived);
      if (dview === "favorites") list = list.filter((f) => f.favorite);
      if (folderId) {
        const ids = new Set([folderId, ...folders.filter((f) => f.parentId === folderId).map((f) => f.id)]);
        list = list.filter((f) => f.folderId && ids.has(f.folderId));
      }
    }
    const s = q.toLowerCase().trim();
    if (s) list = list.filter((f) => f.title.toLowerCase().includes(s) || f.excerpt.toLowerCase().includes(s));
    list = [...list].sort((a, b) =>
      sort === "name" ? a.title.localeCompare(b.title) : sort === "created" ? b.createdAt - a.createdAt : b.updatedAt - a.updatedAt
    );
    if (dview === "recent") list = list.slice(0, 12);
    return list;
  }, [files, folders, dview, folderId, q, sort]);

  const title =
    route.page === "project" || dview === "projects" ? "Projects" : route.page === "course" || dview === "courses" ? "Courses" : route.page === "board" || dview === "boards" ? "Boards" : dview === "graph" ? "Knowledge graph" : dview === "study" ? "Study" : dview === "archive" ? "Trash" : dview === "favorites" ? "Favorites" : dview === "recent" ? "Recent" : currentFolder?.name ?? "All files";

  const newFile = async (tpl?: Template) => {
    const built = tpl?.build();
    const id = await createFile({ ...(built ?? {}), folderId });
    go("/file/" + id);
  };

  const fileMenu = (f: FileMeta): MenuItem[] => {
    const moveItems: MenuItem[] = [
      { label: "No folder", icon: <Files size={15} />, onClick: () => db.files.update(f.id, { folderId: null, updatedAt: Date.now() }) },
      ...folders.map((fo) => ({
        label: (fo.parentId ? "   " : "") + fo.name,
        icon: <FolderIcon size={15} color={colorFor(fo.id)} />,
        onClick: () => db.files.update(f.id, { folderId: fo.id, updatedAt: Date.now() }),
      })),
    ];
    if (f.archived)
      return [
        { label: "Restore", icon: <ArchiveRestore size={15} />, onClick: () => db.files.update(f.id, { archived: false, updatedAt: Date.now() }) },
        { sep: true },
        {
          label: "Delete forever",
          icon: <Trash2 size={15} />,
          danger: true,
          onClick: async () => {
            if (await confirm("Delete forever?", `"${f.title}" will be permanently deleted. This cannot be undone.`, { ok: "Delete", danger: true }))
              deleteFileForever(f.id);
          },
        },
      ];
    return [
      { label: "Open", icon: <FileText size={15} />, onClick: () => go("/file/" + f.id) },
      {
        label: "Rename",
        icon: <Pencil size={15} />,
        onClick: async () => {
          const n = await prompt("Rename file", f.title);
          if (n?.trim()) db.files.update(f.id, { title: n.trim(), updatedAt: Date.now() });
        },
      },
      { label: f.favorite ? "Remove from favorites" : "Add to favorites", icon: <Star size={15} />, onClick: () => db.files.update(f.id, { favorite: !f.favorite }) },
      { label: "Duplicate", icon: <Copy size={15} />, onClick: () => duplicateFile(f.id) },
      ...(projects.length
        ? [
            { heading: "Add to project" },
            ...projects.map((p) => ({
              label: (f.projectId === p.id ? "✓ " : "") + p.title,
              icon: <FolderKanban size={15} />,
              onClick: async () => {
                const n = files.filter((x) => x.projectId === p.id && !x.parentPageId).length;
                await db.files.update(f.id, { projectId: p.id, parentPageId: null, order: n, updatedAt: Date.now() });
                toast(`Added to ${p.title}`);
              },
            })),
          ]
        : []),
      { heading: "Move to folder" },
      ...moveItems,
      { sep: true },
      {
        label: "Export file (.plumb.json)",
        icon: <Download size={15} />,
        onClick: async () => download(safeName(f.title) + ".plumb.json", JSON.stringify(await exportSingleFile(f.id)), "application/json"),
      },
      { label: "Move to trash", icon: <Trash2 size={15} />, danger: true, onClick: () => (db.files.update(f.id, { archived: true, updatedAt: Date.now() }), toast("Moved to trash")) },
      {
        label: "Delete forever",
        icon: <Trash2 size={15} />,
        danger: true,
        onClick: async () => {
          if (await confirm("Delete forever?", `"${f.title}" will be permanently deleted, with its canvas, diagrams and flashcards. This cannot be undone.`, { ok: "Delete forever", danger: true }))
            deleteFileForever(f.id);
        },
      },
    ];
  };

  const folderMenu = (fo: Folder): MenuItem[] => [
    {
      label: "Rename",
      icon: <Pencil size={15} />,
      onClick: async () => {
        const n = await prompt("Rename folder", fo.name);
        if (n?.trim()) db.folders.update(fo.id, { name: n.trim() });
      },
    },
    ...(fo.parentId
      ? []
      : [
          {
            label: "New sub-folder",
            icon: <FolderPlus size={15} />,
            onClick: async () => {
              const n = await prompt("New sub-folder", "", { placeholder: "Folder name", ok: "Create" });
              if (n?.trim()) {
                await db.folders.add({ id: uid(), name: n.trim(), parentId: fo.id, createdAt: Date.now() });
                setOpen((o) => ({ ...o, [fo.id]: true }));
              }
            },
          },
        ]),
    { sep: true },
    {
      label: "Delete folder",
      icon: <Trash2 size={15} />,
      danger: true,
      onClick: async () => {
        if (await confirm("Delete folder?", `"${fo.name}" will be removed. Files inside move to the Trash, where you can restore them.`, { ok: "Delete", danger: true })) {
          await deleteFolder(fo.id);
          if (folderId === fo.id) go("/");
        }
      },
    },
  ];

  const newFolder = async () => {
    const n = await prompt("New folder", "", { placeholder: "Folder name", ok: "Create" });
    if (n?.trim()) await db.folders.add({ id: uid(), name: n.trim(), parentId: null, createdAt: Date.now() });
  };

  const backupMenu: MenuItem[] = [
    {
      label: "Back up everything",
      icon: <HardDriveDownload size={15} />,
      onClick: async () =>
        download(`plumbws-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(await exportWorkspace()), "application/json"),
    },
    {
      label: "Restore backup (merge)",
      icon: <HardDriveUpload size={15} />,
      onClick: () => restore("merge"),
    },
    {
      label: "Restore backup (replace all)",
      icon: <HardDriveUpload size={15} />,
      danger: true,
      onClick: () => restore("replace"),
    },
    { sep: true },
    {
      label: "Import a file (.plumb.json)",
      icon: <Upload size={15} />,
      onClick: async () => {
        const f = await pickFile(".json,application/json");
        if (!f) return;
        try {
          const id = await importSingleFile(JSON.parse(await f.text()), folderId);
          go("/file/" + id);
        } catch (e: any) {
          toast(e.message);
        }
      },
    },
  ];

  const restore = async (mode: "merge" | "replace") => {
    const f = await pickFile(".json,application/json");
    if (!f) return;
    if (mode === "replace" && !(await confirm("Replace everything?", "All current files and folders will be replaced by the backup.", { ok: "Replace", danger: true })))
      return;
    try {
      await importWorkspace(JSON.parse(await f.text()), mode);
      toast("Backup restored");
    } catch (e: any) {
      toast(e.message);
    }
  };

  const onDropFolder = (fid: string | null, e: React.DragEvent) => {
    e.preventDefault();
    setDropTarget(null);
    const id = e.dataTransfer.getData("text/chalk-file");
    if (id) {
      db.files.update(id, { folderId: fid, archived: false, updatedAt: Date.now() });
      toast("File moved");
    }
  };

  const dropProps = (fid: string | null, key: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (e.dataTransfer.types.includes("text/chalk-file")) {
        e.preventDefault();
        setDropTarget(key);
      }
    },
    onDragLeave: () => setDropTarget((d) => (d === key ? null : d)),
    onDrop: (e: React.DragEvent) => onDropFolder(fid, e),
  });

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const f of files) if (!f.archived && f.folderId) c[f.folderId] = (c[f.folderId] ?? 0) + 1;
    return c;
  }, [files]);

  const topFolders = folders.filter((f) => !f.parentId).sort((a, b) => a.name.localeCompare(b.name));
  const navBtn = (label: React.ReactNode, icon: React.ReactNode, active: boolean, onClick: (e: React.MouseEvent) => void, extra?: React.ReactNode, drop?: ReturnType<typeof dropProps>, key?: string) => (
    <button className={`nav ${active ? "on" : ""} ${key && dropTarget === key ? "drop" : ""}`} onClick={onClick} {...(drop ?? {})}>
      {icon}
      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
      {extra}
    </button>
  );

  return (
    <div className="dash">
      <aside className="side">
        <div className="brand">
          <Logo /> <span>Plumb<span className="brand-ws">WS</span></span>
        </div>
        <button className="btn primary" style={{ margin: "0 4px 10px", justifyContent: "center" }} onClick={() => setShowTpl(true)}>
          <Plus size={15} /> New file
        </button>
        {navBtn("All files", <Files size={16} color="#8b3fd9" />, dview === "all", () => go("/"), <span className="count">{files.filter((f) => !f.archived).length}</span>, dropProps(null, "__all"), "__all")}
        {navBtn("Recent", <Clock size={16} color="#3b82f6" />, dview === "recent", () => go("/recent"))}
        {navBtn("Favorites", <Star size={16} color="#f59e0b" />, dview === "favorites", () => go("/favorites"))}
        {navBtn("Templates", <LayoutTemplate size={16} color="#10b981" />, false, () => setShowTpl(true))}
        {navBtn("Projects", <FolderKanban size={16} color="#f97316" />, dview === "projects" || route.page === "project", () => go("/projects"))}
        {navBtn("Study", <Brain size={16} color="#ec4899" />, dview === "study", () => go("/study"))}
        {navBtn("Courses", <GraduationCap size={16} color="#8b3fd9" />, dview === "courses" || route.page === "course", () => go("/courses"))}
        {navBtn("Boards", <KanbanIcon size={16} color="#3b82f6" />, dview === "boards" || route.page === "board", () => go("/boards"))}
        {navBtn("Graph", <Network size={16} color="#14b8a6" />, dview === "graph", () => go("/graph"))}
        {navBtn("Diagram guide", <BookOpen size={16} color="#f97316" />, false, () => openGuide())}

        <div className="side-section">
          Folders
          <span className="spacer" />
          <button className="btn ghost icon" style={{ width: 22, height: 22 }} title="New folder" onClick={newFolder}>
            <Plus size={14} />
          </button>
        </div>
        {topFolders.length === 0 && (
          <div className="faint" style={{ fontSize: 12.5, padding: "4px 10px" }}>
            No folders yet
          </div>
        )}
        {topFolders.map((fo) => {
          const subs = folders.filter((s) => s.parentId === fo.id).sort((a, b) => a.name.localeCompare(b.name));
          return (
            <div key={fo.id}>
              {navBtn(
                fo.name,
                subs.length ? (
                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpen((o) => ({ ...o, [fo.id]: !o[fo.id] }));
                    }}
                    style={{ display: "flex" }}
                  >
                    {open[fo.id] ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  </span>
                ) : (
                  <FolderIcon size={16} color={colorFor(fo.id)} fill={colorFor(fo.id)} fillOpacity={0.18} />
                ),
                folderId === fo.id,
                () => go("/folder/" + fo.id),
                <>
                  <span className="count">{counts[fo.id] ?? ""}</span>
                  <span className="more" onClick={(e) => menu.open(e as any, folderMenu(fo))}>
                    <MoreHorizontal size={15} />
                  </span>
                </>,
                dropProps(fo.id, fo.id),
                fo.id
              )}
              {open[fo.id] &&
                subs.map((s) => (
                  <div key={s.id} style={{ paddingLeft: 18 }}>
                    {navBtn(
                      s.name,
                      <FolderIcon size={15} color={colorFor(s.id)} fill={colorFor(s.id)} fillOpacity={0.18} />,
                      folderId === s.id,
                      () => go("/folder/" + s.id),
                      <>
                        <span className="count">{counts[s.id] ?? ""}</span>
                        <span className="more" onClick={(e) => menu.open(e as any, folderMenu(s))}>
                          <MoreHorizontal size={15} />
                        </span>
                      </>,
                      dropProps(s.id, s.id),
                      s.id
                    )}
                  </div>
                ))}
            </div>
          );
        })}

        <span className="spacer" />
        {navBtn("Trash", <Trash2 size={16} color="#94a3b8" />, dview === "archive", () => go("/archive"), <span className="count">{files.filter((f) => f.archived).length || ""}</span>)}
        {navBtn(<SyncStatusLabel />, <FolderSync size={16} color="#10b981" />, false, () => setShowSync(true))}
        {navBtn("AI settings", <Sparkles size={16} color="#ec4899" />, false, () => setShowAISettings(true))}
        {navBtn("Backup & import", <HardDriveDownload size={16} color="#06b6d4" />, false, (e) => menu.open(e, backupMenu))}
        <div className="seg theme-seg" title="Color theme">
          <button className={themePref === "light" ? "on" : ""} onClick={() => setThemePref("light")}>
            <Sun size={13} /> Light
          </button>
          <button className={themePref === "dark" ? "on" : ""} onClick={() => setThemePref("dark")}>
            <Moon size={13} /> Dark
          </button>
          <button className={themePref === "system" ? "on" : ""} onClick={() => setThemePref("system")}>
            Auto
          </button>
        </div>
        <div className="faint" style={{ fontSize: 11.5, padding: "8px 10px 0" }}>
          Works offline · {isDesktop ? "saved on this computer" : "saved in this browser"} · <kbd>{MOD} K</kbd>
        </div>
      </aside>

      <main className="main">
        <div className="topbar">
          <h1>{title}</h1>
          <span className="spacer" />
          <FocusTimerButton />
          {(dview === "courses" || dview === "boards" || dview === "projects") && (
            <button className="btn primary" onClick={() => (dview === "courses" ? newCourse() : dview === "boards" ? newBoard() : newProject())}>
              <Plus size={15} /> {dview === "courses" ? "New course" : dview === "boards" ? "New board" : "New project"}
            </button>
          )}
          {route.page !== "course" && route.page !== "board" && route.page !== "project" && !["study", "courses", "boards", "graph", "projects"].includes(dview as string) && (<>
          <div className="search">
            <Search size={15} />
            <input className="input" placeholder="Search files and notes…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <select className="input" style={{ width: 150 }} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="updated">Last edited</option>
            <option value="created">Date created</option>
            <option value="name">Name</option>
          </select>
          <div className="seg">
            <button className={view === "grid" ? "on" : ""} onClick={() => (setView("grid"), localStorage.setItem("chalk-view", "grid"))} title="Grid">
              <LayoutGrid size={14} />
            </button>
            <button className={view === "list" ? "on" : ""} onClick={() => (setView("list"), localStorage.setItem("chalk-view", "list"))} title="List">
              <List size={14} />
            </button>
          </div>
          {dview === "archive" && files.some((f) => f.archived) && (
            <button
              className="btn danger"
              onClick={async () => {
                const n = files.filter((f) => f.archived).length;
                if (await confirm("Empty trash?", `${n} file(s) will be permanently deleted. This cannot be undone.`, { ok: "Empty trash", danger: true }))
                  for (const f of files.filter((x) => x.archived)) await deleteFileForever(f.id);
              }}
            >
              <Trash2 size={15} /> Empty trash
            </button>
          )}
          {dview !== "archive" && (
            <button className="btn primary" onClick={() => newFile()}>
              <Plus size={15} /> New
            </button>
          )}
          </>)}
        </div>

        <div className="content">
          {route.page === "project" ? (
            <ProjectPage id={route.id} files={files} />
          ) : dview === "projects" ? (
            <ProjectList files={files} />
          ) : route.page === "course" ? (
            <CoursePage id={route.id} files={files} />
          ) : route.page === "board" ? (
            <BoardPage id={route.id} files={files} />
          ) : dview === "courses" ? (
            <CourseList />
          ) : dview === "boards" ? (
            <BoardList />
          ) : dview === "graph" ? (
            <GraphPage files={files} />
          ) : dview === "study" ? (
            <StudyHome files={files} />
          ) : shown.length === 0 ? (
            <div className="empty">
              {dview === "archive" ? (
                <>
                  <h2>Trash is empty</h2>
                  <p>Files you move to the trash appear here. You can restore them or delete them forever.</p>
                </>
              ) : q ? (
                <>
                  <h2>No matches</h2>
                  <p>Nothing matches “{q}”.</p>
                </>
              ) : (
                <>
                  <h2>{folderId ? "This folder is empty" : "Start your first file"}</h2>
                  <p>Each file has a document and an infinite canvas side by side, with diagrams you can write as code.</p>
                  <div className="row" style={{ justifyContent: "center", marginTop: 16 }}>
                    <button className="btn primary" onClick={() => newFile()}>
                      <Plus size={15} /> Blank file
                    </button>
                    <button className="btn" onClick={() => setShowTpl(true)}>
                      <LayoutTemplate size={15} /> From a template
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : view === "grid" ? (
            <div className="grid">
              {shown.map((f) => (
                <div
                  key={f.id}
                  className="card"
                  style={{ ["--card-color" as any]: colorFor(f.folderId ?? f.id) }}
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData("text/chalk-file", f.id)}
                  onClick={(e) => (f.archived ? menu.open(e, fileMenu(f)) : go("/file/" + f.id))}
                  onContextMenu={(e) => menu.open(e, fileMenu(f))}
                >
                  <div className={`card-thumb ${f.thumbnail ? "" : "tint"}`}>
                    {f.thumbnail ? <img className="inv" src={f.thumbnail} alt="" /> : <div className="excerpt">{f.excerpt || "Empty file"}</div>}
                  </div>
                  <div className="card-body">
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="card-title">{f.title || "Untitled"}</div>
                      <div className="card-sub">Edited {timeAgo(f.updatedAt)}</div>
                    </div>
                    {f.favorite && <Star size={14} className="star" fill="currentColor" />}
                    <button className="btn ghost icon" onClick={(e) => menu.open(e, fileMenu(f))} aria-label="File menu">
                      <MoreHorizontal size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="list">
              <div className="list-row list-head">
                <span>Name</span>
                <span>Folder</span>
                <span>Last edited</span>
                <span />
              </div>
              {shown.map((f) => (
                <div
                  key={f.id}
                  className="list-row"
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData("text/chalk-file", f.id)}
                  onClick={(e) => (f.archived ? menu.open(e, fileMenu(f)) : go("/file/" + f.id))}
                  onContextMenu={(e) => menu.open(e, fileMenu(f))}
                >
                  <span className="row" style={{ minWidth: 0 }}>
                    <FileText size={15} className="faint" />
                    <span className="card-title">{f.title || "Untitled"}</span>
                    {f.favorite && <Star size={13} className="star" fill="currentColor" />}
                  </span>
                  <span className="muted">{folders.find((x) => x.id === f.folderId)?.name ?? "—"}</span>
                  <span className="muted">{timeAgo(f.updatedAt)}</span>
                  <button className="btn ghost icon" onClick={(e) => menu.open(e, fileMenu(f))} aria-label="File menu">
                    <MoreHorizontal size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      {showTpl && (
        <Modal title="New file" wide onClose={() => setShowTpl(false)}>
          <div className="modal-body">
            <div className="tpl-grid">
              {TEMPLATES.map((t) => {
                const I = (Icons as any)[t.icon] ?? FileText;
                return (
                  <button key={t.id} className="tpl" onClick={() => (setShowTpl(false), newFile(t))}>
                    <div className="tpl-icon" style={{ ["--tpl-color" as any]: colorFor(t.id + "x") }}>
                      <I size={18} />
                    </div>
                    <div>
                      <b>{t.name}</b>
                      <span>{t.description}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </Modal>
      )}
      {showSync && <SyncDialog onClose={() => setShowSync(false)} />}
      {showAISettings && <AISettingsDialog onClose={() => setShowAISettings(false)} />}
      {menu.node}
    </div>
  );
}

