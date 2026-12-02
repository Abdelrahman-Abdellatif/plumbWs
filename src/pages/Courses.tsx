import { useMemo } from "react";
import { ArrowDown, ArrowUp, BookOpen, CheckCircle2, Circle, FilePlus, GraduationCap, Link2, MoreHorizontal, Pencil, Play, Plus, Trash2, X } from "lucide-react";
import { createFile, db, uid, type Course, type FileMeta } from "../lib/db";
import { useLive } from "../lib/live";
import { go } from "../lib/router";
import { colorFor } from "../lib/theme";
import { confirm, prompt, toast, useMenu } from "../components/ui";

export async function newCourse() {
  const title = await prompt("New course", "", { placeholder: "e.g. Learn Python, Calculus 1…", ok: "Create" });
  if (!title?.trim()) return;
  const id = uid();
  await db.courses.add({ id, title: title.trim(), description: "", lessons: [], createdAt: Date.now(), updatedAt: Date.now() });
  go("/course/" + id);
}

export const courseProgress = (c: Course) => (c.lessons.length ? c.lessons.filter((l) => l.done).length / c.lessons.length : 0);

export function CourseList() {
  const courses = useLive(() => db.courses.orderBy("updatedAt").reverse().toArray(), [], [] as Course[]);
  if (!courses.length)
    return (
      <div className="empty">
        <GraduationCap size={42} color="var(--accent)" />
        <h2>Build your own courses</h2>
        <p>
          A course is a series of lessons in order. Each lesson is a normal file (notes + canvas + diagrams + flashcards).
          <br />
          Mark lessons done as you go and PlumbWS shows your progress.
        </p>
        <button className="btn primary" onClick={newCourse}>
          <Plus size={15} /> New course
        </button>
      </div>
    );
  return (
    <div className="deck-grid">
      {courses.map((c) => {
        const p = courseProgress(c);
        const next = c.lessons.find((l) => !l.done);
        return (
          <div key={c.id} className="deck clickable" style={{ ["--deck" as any]: colorFor(c.id) }} onClick={() => go("/course/" + c.id)}>
            <div className="row">
              <GraduationCap size={18} color={colorFor(c.id)} />
              <b className="card-title" style={{ flex: 1 }}>{c.title}</b>
            </div>
            {c.description && <div className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>{c.description}</div>}
            <div className="deck-nums">
              <span><b>{c.lessons.filter((l) => l.done).length}</b> / {c.lessons.length} lessons</span>
            </div>
            <div className="progress"><div style={{ width: `${p * 100}%` }} /></div>
            <div className="row" style={{ marginTop: 10 }}>
              <span className="faint" style={{ fontSize: 12 }}>{Math.round(p * 100)}% complete</span>
              <span className="spacer" />
              {next && (
                <button className="btn primary" onClick={(e) => (e.stopPropagation(), go("/file/" + next.fileId))}>
                  <Play size={13} /> Continue
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function CoursePage({ id, files }: { id: string; files: FileMeta[] }) {
  const course = useLive(() => db.courses.get(id), [id], undefined as Course | undefined);
  const menu = useMenu();
  const fileMap = useMemo(() => new Map(files.map((f) => [f.id, f])), [files]);
  if (!course) return <div className="empty">Course not found.</div>;

  const save = (patch: Partial<Course>) => db.courses.update(id, { ...patch, updatedAt: Date.now() });
  const lessons = course.lessons.filter((l) => fileMap.has(l.fileId));
  const p = courseProgress({ ...course, lessons });
  const next = lessons.find((l) => !l.done);

  const addNew = async () => {
    const t = await prompt("New lesson", `Lesson ${lessons.length + 1}: `, { ok: "Create" });
    if (!t?.trim()) return;
    const fid = await createFile({ title: t.trim(), layout: "both" });
    await save({ lessons: [...course.lessons, { fileId: fid, done: false }] });
  };
  const addExisting = (e: React.MouseEvent) => {
    const used = new Set(course.lessons.map((l) => l.fileId));
    const avail = files.filter((f) => !f.archived && !used.has(f.id)).sort((a, b) => b.updatedAt - a.updatedAt);
    menu.open(
      e,
      avail.length
        ? avail.slice(0, 40).map((f) => ({ label: f.title || "Untitled", onClick: () => save({ lessons: [...course.lessons, { fileId: f.id, done: false }] }) }))
        : [{ label: "No other files yet", disabled: true }]
    );
  };
  const move = (i: number, d: number) => {
    const arr = [...course.lessons];
    const j = i + d;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    save({ lessons: arr });
  };
  const toggle = (fid: string) =>
    save({ lessons: course.lessons.map((l) => (l.fileId === fid ? { ...l, done: !l.done, doneAt: !l.done ? Date.now() : undefined } : l)) });

  return (
    <div className="course" style={{ ["--deck" as any]: colorFor(course.id) }}>
      <div className="course-head">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="row">
            <h2 style={{ margin: 0 }}>{course.title}</h2>
            <button
              className="btn ghost icon"
              onClick={(e) =>
                menu.open(e, [
                  {
                    label: "Rename course",
                    icon: <Pencil size={15} />,
                    onClick: async () => {
                      const t = await prompt("Rename course", course.title);
                      if (t?.trim()) save({ title: t.trim() });
                    },
                  },
                  {
                    label: "Edit description",
                    icon: <BookOpen size={15} />,
                    onClick: async () => {
                      const t = await prompt("Description", course.description, { placeholder: "What is this course about?" });
                      if (t !== null) save({ description: t });
                    },
                  },
                  { sep: true },
                  {
                    label: "Delete course",
                    icon: <Trash2 size={15} />,
                    danger: true,
                    onClick: async () => {
                      if (await confirm("Delete course?", "The lesson files are kept; only the course is removed.", { ok: "Delete", danger: true })) {
                        await db.courses.delete(id);
                        go("/courses");
                      }
                    },
                  },
                ])
              }
            >
              <MoreHorizontal size={16} />
            </button>
          </div>
          {course.description && <p className="muted" style={{ margin: "6px 0 0" }}>{course.description}</p>}
          <div className="row" style={{ marginTop: 12 }}>
            <div className="progress" style={{ flex: 1, height: 8 }}>
              <div style={{ width: `${p * 100}%` }} />
            </div>
            <b style={{ fontSize: 13 }}>{Math.round(p * 100)}%</b>
          </div>
        </div>
        {next && (
          <button className="btn primary" style={{ height: 38 }} onClick={() => go("/file/" + next.fileId)}>
            <Play size={15} /> {lessons.some((l) => l.done) ? "Continue" : "Start"}
          </button>
        )}
      </div>

      <div className="lessons">
        {lessons.map((l, i) => {
          const f = fileMap.get(l.fileId)!;
          const isNext = l === next;
          return (
            <div key={l.fileId} className={`lesson-row ${l.done ? "done" : ""} ${isNext ? "next" : ""}`}>
              <button className="lesson-check" onClick={() => toggle(l.fileId)} title={l.done ? "Mark as not done" : "Mark as done"}>
                {l.done ? <CheckCircle2 size={20} /> : <Circle size={20} />}
              </button>
              <span className="lesson-num">{i + 1}</span>
              <button className="lesson-title" onClick={() => go("/file/" + l.fileId)}>
                {f.title || "Untitled"}
                {isNext && <span className="pill">Up next</span>}
              </button>
              <span className="faint" style={{ fontSize: 12 }}>{l.done && l.doneAt ? "Done " + new Date(l.doneAt).toLocaleDateString() : ""}</span>
              <span className="row" style={{ gap: 0 }}>
                <button className="btn ghost icon" title="Move up" onClick={() => move(course.lessons.indexOf(l), -1)}>
                  <ArrowUp size={14} />
                </button>
                <button className="btn ghost icon" title="Move down" onClick={() => move(course.lessons.indexOf(l), 1)}>
                  <ArrowDown size={14} />
                </button>
                <button
                  className="btn ghost icon"
                  title="Remove from course (keeps the file)"
                  onClick={() => save({ lessons: course.lessons.filter((x) => x.fileId !== l.fileId) })}
                >
                  <X size={14} />
                </button>
              </span>
            </div>
          );
        })}
        {!lessons.length && <div className="faint" style={{ padding: 20, textAlign: "center" }}>No lessons yet — add the first one below.</div>}
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn primary" onClick={addNew}>
          <FilePlus size={15} /> New lesson
        </button>
        <button className="btn" onClick={addExisting}>
          <Link2 size={15} /> Add an existing file
        </button>
      </div>
      {menu.node}
    </div>
  );
}

/** Shown at the top of a file that belongs to a course. */
export function LessonBar({ fileId }: { fileId: string }) {
  const courses = useLive(() => db.courses.toArray(), [], [] as Course[]);
  const c = courses.find((x) => x.lessons.some((l) => l.fileId === fileId));
  if (!c) return null;
  const i = c.lessons.findIndex((l) => l.fileId === fileId);
  const l = c.lessons[i];
  const prev = c.lessons[i - 1];
  const nxt = c.lessons[i + 1];
  const toggle = () =>
    db.courses.update(c.id, {
      updatedAt: Date.now(),
      lessons: c.lessons.map((x) => (x.fileId === fileId ? { ...x, done: !x.done, doneAt: !x.done ? Date.now() : undefined } : x)),
    });
  return (
    <div className="lesson-bar" style={{ ["--deck" as any]: colorFor(c.id) }}>
      <GraduationCap size={15} />
      <button className="link" onClick={() => go("/course/" + c.id)}>{c.title}</button>
      <span className="faint">· Lesson {i + 1} of {c.lessons.length}</span>
      <div className="progress" style={{ width: 120 }}>
        <div style={{ width: `${courseProgress(c) * 100}%` }} />
      </div>
      <span className="spacer" />
      {prev && (
        <button className="btn ghost" onClick={() => go("/file/" + prev.fileId)}>
          ← Previous
        </button>
      )}
      <button className={`btn ${l.done ? "" : "primary"}`} onClick={() => (toggle(), !l.done && toast("Lesson complete! 🎉"))}>
        <CheckCircle2 size={14} /> {l.done ? "Done" : "Mark done"}
      </button>
      {nxt && (
        <button className="btn" onClick={() => go("/file/" + nxt.fileId)}>
          Next →
        </button>
      )}
    </div>
  );
}
