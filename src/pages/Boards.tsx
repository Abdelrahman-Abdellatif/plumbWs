import { useMemo, useState } from "react";
import { CalendarDays, Columns3, FileText, Flag, Kanban, MoreHorizontal, Pencil, Plus, Trash2, GanttChartSquare } from "lucide-react";
import { db, uid, type Board, type BoardTask, type FileMeta } from "../lib/db";
import { useLive } from "../lib/live";
import { go } from "../lib/router";
import { colorFor } from "../lib/theme";
import { Modal, confirm, prompt, useMenu } from "../components/ui";

const DEFAULT_COLUMNS = [
  { id: "todo", name: "To do", color: "#3b82f6" },
  { id: "doing", name: "In progress", color: "#f59e0b" },
  { id: "done", name: "Done", color: "#10b981" },
];
const PRIORITY_COLOR = { low: "#94a3b8", medium: "#f59e0b", high: "#ef4444" };

export async function newBoard() {
  const title = await prompt("New board", "", { placeholder: "e.g. Graduation project, Exams week…", ok: "Create" });
  if (!title?.trim()) return;
  const id = uid();
  await db.boards.add({ id, title: title.trim(), columns: DEFAULT_COLUMNS, tasks: [], createdAt: Date.now(), updatedAt: Date.now() });
  go("/board/" + id);
}

export function BoardList() {
  const boards = useLive(() => db.boards.orderBy("updatedAt").reverse().toArray(), [], [] as Board[]);
  if (!boards.length)
    return (
      <div className="empty">
        <Kanban size={42} color="var(--accent)" />
        <h2>Plan projects with boards</h2>
        <p>
          Move tasks between columns (To do → In progress → Done), set start and due dates,
          <br />
          and see everything on a timeline. Tasks can link to your files.
        </p>
        <button className="btn primary" onClick={newBoard}>
          <Plus size={15} /> New board
        </button>
      </div>
    );
  return (
    <div className="deck-grid">
      {boards.map((b) => {
        const done = b.tasks.filter((t) => t.column === b.columns[b.columns.length - 1]?.id).length;
        return (
          <div key={b.id} className="deck clickable" style={{ ["--deck" as any]: colorFor(b.id) }} onClick={() => go("/board/" + b.id)}>
            <div className="row">
              <Kanban size={18} color={colorFor(b.id)} />
              <b className="card-title" style={{ flex: 1 }}>{b.title}</b>
            </div>
            <div className="board-mini">
              {b.columns.map((c) => (
                <span key={c.id} style={{ ["--c" as any]: c.color }}>
                  {c.name} <b>{b.tasks.filter((t) => t.column === c.id).length}</b>
                </span>
              ))}
            </div>
            <div className="progress"><div style={{ width: `${b.tasks.length ? (done / b.tasks.length) * 100 : 0}%` }} /></div>
          </div>
        );
      })}
    </div>
  );
}

export function BoardPage({ id, files }: { id: string; files: FileMeta[] }) {
  const board = useLive(() => db.boards.get(id), [id], undefined as Board | undefined);
  const [view, setView] = useState<"kanban" | "timeline">(() => (localStorage.getItem("plumb-board-view") as any) || "kanban");
  const [editing, setEditing] = useState<BoardTask | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const menu = useMenu();
  if (!board) return <div className="empty">Board not found.</div>;

  const save = (patch: Partial<Board>) => db.boards.update(id, { ...patch, updatedAt: Date.now() });
  const saveTask = (t: BoardTask) => {
    const exists = board.tasks.some((x) => x.id === t.id);
    save({ tasks: exists ? board.tasks.map((x) => (x.id === t.id ? t : x)) : [...board.tasks, t] });
  };
  const addTask = async (column: string) => {
    const title = await prompt("New task", "", { placeholder: "What needs to be done?", ok: "Add" });
    if (title?.trim()) saveTask({ id: uid(), title: title.trim(), notes: "", column, priority: "medium", createdAt: Date.now() });
  };
  const moveTask = (taskId: string, column: string, beforeId?: string) => {
    const t = board.tasks.find((x) => x.id === taskId);
    if (!t) return;
    const rest = board.tasks.filter((x) => x.id !== taskId);
    const moved = { ...t, column };
    const idx = beforeId ? rest.findIndex((x) => x.id === beforeId) : -1;
    if (idx >= 0) rest.splice(idx, 0, moved);
    else rest.push(moved);
    save({ tasks: rest });
  };
  const columnMenu = (c: Board["columns"][number]) => [
    {
      label: "Rename column",
      icon: <Pencil size={15} />,
      onClick: async () => {
        const n = await prompt("Rename column", c.name);
        if (n?.trim()) save({ columns: board.columns.map((x) => (x.id === c.id ? { ...x, name: n.trim() } : x)) });
      },
    },
    {
      label: "Delete column",
      icon: <Trash2 size={15} />,
      danger: true,
      disabled: board.columns.length <= 1,
      onClick: async () => {
        const n = board.tasks.filter((t) => t.column === c.id).length;
        if (n && !(await confirm("Delete column?", `Its ${n} task(s) will move to “${board.columns.find((x) => x.id !== c.id)!.name}”.`, { ok: "Delete", danger: true })))
          return;
        const other = board.columns.find((x) => x.id !== c.id)!.id;
        save({ columns: board.columns.filter((x) => x.id !== c.id), tasks: board.tasks.map((t) => (t.column === c.id ? { ...t, column: other } : t)) });
      },
    },
  ];

  return (
    <div className="board" style={{ ["--deck" as any]: colorFor(board.id) }}>
      <div className="row" style={{ marginBottom: 14 }}>
        <h2 style={{ margin: 0 }}>{board.title}</h2>
        <button
          className="btn ghost icon"
          onClick={(e) =>
            menu.open(e, [
              {
                label: "Rename board",
                icon: <Pencil size={15} />,
                onClick: async () => {
                  const t = await prompt("Rename board", board.title);
                  if (t?.trim()) save({ title: t.trim() });
                },
              },
              {
                label: "Add column",
                icon: <Columns3 size={15} />,
                onClick: async () => {
                  const n = await prompt("New column", "", { placeholder: "e.g. Review" });
                  if (n?.trim()) save({ columns: [...board.columns, { id: uid(), name: n.trim(), color: colorFor(n) }] });
                },
              },
              { sep: true },
              {
                label: "Delete board",
                icon: <Trash2 size={15} />,
                danger: true,
                onClick: async () => {
                  if (await confirm("Delete board?", "All its tasks will be deleted.", { ok: "Delete", danger: true })) {
                    await db.boards.delete(id);
                    go("/boards");
                  }
                },
              },
            ])
          }
        >
          <MoreHorizontal size={16} />
        </button>
        <span className="spacer" />
        <div className="seg">
          <button className={view === "kanban" ? "on" : ""} onClick={() => (setView("kanban"), localStorage.setItem("plumb-board-view", "kanban"))}>
            <Kanban size={14} /> Board
          </button>
          <button className={view === "timeline" ? "on" : ""} onClick={() => (setView("timeline"), localStorage.setItem("plumb-board-view", "timeline"))}>
            <GanttChartSquare size={14} /> Timeline
          </button>
        </div>
      </div>

      {view === "kanban" ? (
        <div className="kanban">
          {board.columns.map((c) => {
            const tasks = board.tasks.filter((t) => t.column === c.id);
            return (
              <div
                key={c.id}
                className={`kcol ${dragOver === c.id ? "over" : ""}`}
                style={{ ["--c" as any]: c.color }}
                onDragOver={(e) => (e.preventDefault(), setDragOver(c.id))}
                onDragLeave={() => setDragOver(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(null);
                  moveTask(e.dataTransfer.getData("text/plumb-task"), c.id);
                }}
              >
                <div className="kcol-head">
                  <span className="dot" style={{ background: c.color }} />
                  <b>{c.name}</b>
                  <span className="faint">{tasks.length}</span>
                  <span className="spacer" />
                  <button className="btn ghost icon" onClick={(e) => menu.open(e, columnMenu(c))}>
                    <MoreHorizontal size={15} />
                  </button>
                </div>
                {tasks.map((t) => (
                  <div
                    key={t.id}
                    className="ktask"
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData("text/plumb-task", t.id)}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setDragOver(null);
                      const tid = e.dataTransfer.getData("text/plumb-task");
                      if (tid !== t.id) moveTask(tid, c.id, t.id);
                    }}
                    onClick={() => setEditing(t)}
                  >
                    <div className="ktask-title">{t.title}</div>
                    <div className="ktask-meta">
                      <span title={`${t.priority} priority`} style={{ color: PRIORITY_COLOR[t.priority] }}>
                        <Flag size={12} fill="currentColor" />
                      </span>
                      {t.due && (
                        <span className={dueClass(t.due, c.id === board.columns[board.columns.length - 1].id)}>
                          <CalendarDays size={12} /> {fmtDate(t.due)}
                        </span>
                      )}
                      {t.fileId && files.find((f) => f.id === t.fileId) && (
                        <span className="link" onClick={(e) => (e.stopPropagation(), go("/file/" + t.fileId))}>
                          <FileText size={12} /> {files.find((f) => f.id === t.fileId)!.title}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
                <button className="btn ghost kadd" onClick={() => addTask(c.id)}>
                  <Plus size={14} /> Add task
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <Timeline board={board} onEdit={setEditing} onSave={saveTask} />
      )}

      {editing && (
        <TaskEditor
          task={editing}
          board={board}
          files={files}
          onClose={() => setEditing(null)}
          onSave={(t) => (saveTask(t), setEditing(null))}
          onDelete={() => (save({ tasks: board.tasks.filter((x) => x.id !== editing.id) }), setEditing(null))}
        />
      )}
      {menu.node}
    </div>
  );
}

const fmtDate = (d: string) => new Date(d + "T00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" });
const todayStr = () => new Date().toISOString().slice(0, 10);
function dueClass(due: string, isDone: boolean) {
  if (isDone) return "due";
  if (due < todayStr()) return "due late";
  if (due === todayStr()) return "due today";
  return "due";
}

function TaskEditor(props: { task: BoardTask; board: Board; files: FileMeta[]; onClose: () => void; onSave: (t: BoardTask) => void; onDelete: () => void }) {
  const [t, setT] = useState(props.task);
  const up = (p: Partial<BoardTask>) => setT({ ...t, ...p });
  return (
    <Modal
      title="Task"
      onClose={props.onClose}
      footer={
        <>
          <button className="btn ghost danger" onClick={props.onDelete}>
            <Trash2 size={14} /> Delete
          </button>
          <span className="spacer" />
          <button className="btn" onClick={props.onClose}>Cancel</button>
          <button className="btn primary" onClick={() => props.onSave(t)}>Save</button>
        </>
      }
    >
      <div className="modal-body form">
        <label>Title<input className="input" autoFocus value={t.title} onChange={(e) => up({ title: e.target.value })} /></label>
        <label>
          Notes
          <textarea className="input" rows={4} style={{ height: "auto", padding: 8 }} value={t.notes} onChange={(e) => up({ notes: e.target.value })} />
        </label>
        <div className="row" style={{ gap: 10 }}>
          <label style={{ flex: 1 }}>
            Status
            <select className="input" value={t.column} onChange={(e) => up({ column: e.target.value })}>
              {props.board.columns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label style={{ flex: 1 }}>
            Priority
            <select className="input" value={t.priority} onChange={(e) => up({ priority: e.target.value as any })}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
        </div>
        <div className="row" style={{ gap: 10 }}>
          <label style={{ flex: 1 }}>Start<input className="input" type="date" value={t.start ?? ""} onChange={(e) => up({ start: e.target.value || undefined })} /></label>
          <label style={{ flex: 1 }}>Due<input className="input" type="date" value={t.due ?? ""} onChange={(e) => up({ due: e.target.value || undefined })} /></label>
        </div>
        <label>
          Linked file
          <select className="input" value={t.fileId ?? ""} onChange={(e) => up({ fileId: e.target.value || undefined })}>
            <option value="">— none —</option>
            {props.files.filter((f) => !f.archived).map((f) => <option key={f.id} value={f.id}>{f.title || "Untitled"}</option>)}
          </select>
        </label>
      </div>
    </Modal>
  );
}

function Timeline({ board, onEdit, onSave }: { board: Board; onEdit: (t: BoardTask) => void; onSave: (t: BoardTask) => void }) {
  const DAY = 86400000;
  const dated = board.tasks.filter((t) => t.start || t.due);
  const undated = board.tasks.filter((t) => !t.start && !t.due);
  const range = useMemo(() => {
    const ds = dated.flatMap((t) => [t.start, t.due].filter(Boolean) as string[]).map((d) => new Date(d + "T00:00").getTime());
    const today = new Date(todayStr() + "T00:00").getTime();
    const min = Math.min(today, ...ds) - 3 * DAY;
    const max = Math.max(today + 14 * DAY, ...ds) + 4 * DAY;
    return { min, days: Math.round((max - min) / DAY) };
  }, [board]);
  const W = 34;
  const x = (d: string) => (Math.round((new Date(d + "T00:00").getTime() - range.min) / DAY)) * W;
  const colOf = (t: BoardTask) => board.columns.find((c) => c.id === t.column);
  const todayX = x(todayStr());

  return (
    <div>
      <div className="gantt">
        <div className="gantt-names">
          <div className="gantt-head" />
          {dated.map((t) => (
            <div key={t.id} className="gantt-name" onClick={() => onEdit(t)}>
              <span className="dot" style={{ background: colOf(t)?.color }} /> {t.title}
            </div>
          ))}
        </div>
        <div className="gantt-scroll">
          <div style={{ width: range.days * W, position: "relative" }}>
            <div className="gantt-head">
              {Array.from({ length: range.days }, (_, i) => {
                const d = new Date(range.min + i * DAY);
                const we = d.getDay() === 0 || d.getDay() === 6;
                return (
                  <div key={i} className={`gday ${we ? "we" : ""}`} style={{ width: W }}>
                    {d.getDate() === 1 || i === 0 ? <b>{d.toLocaleDateString(undefined, { month: "short" })}</b> : null}
                    <span>{d.getDate()}</span>
                  </div>
                );
              })}
            </div>
            <div className="gantt-today" style={{ left: todayX + W / 2 }} />
            {dated.map((t) => {
              const s = t.start ?? t.due!;
              const e = t.due ?? t.start!;
              const left = x(s < e ? s : e);
              const width = Math.abs(x(e) - x(s)) + W;
              const c = colOf(t)?.color ?? "var(--accent)";
              return (
                <div key={t.id} className="gantt-row">
                  <div
                    className="gbar"
                    style={{ left, width, background: c }}
                    title={`${t.title}: ${s} → ${e}`}
                    onClick={() => onEdit(t)}
                  >
                    {t.title}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {!dated.length && <p className="faint">Give tasks a start or due date to see them on the timeline.</p>}
      {undated.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <b style={{ fontSize: 13 }}>Without dates</b>
          <div className="row" style={{ flexWrap: "wrap", marginTop: 8 }}>
            {undated.map((t) => (
              <button key={t.id} className="btn" onClick={() => onSave({ ...t, start: todayStr(), due: new Date(Date.now() + 3 * DAY).toISOString().slice(0, 10) })} title="Schedule from today">
                <CalendarDays size={13} /> {t.title}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
