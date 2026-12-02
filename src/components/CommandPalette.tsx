import { useEffect, useMemo, useState } from "react";
import { FileText, Plus, LayoutDashboard, Moon, Sun } from "lucide-react";
import { db, createFile, type FileMeta } from "../lib/db";
import { go } from "../lib/router";
import { setTheme, useTheme } from "../lib/theme";
import { Modal } from "./ui";

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState("");
  const [files, setFiles] = useState<FileMeta[]>([]);
  const [sel, setSel] = useState(0);
  const [theme] = useTheme();

  useEffect(() => {
    db.files.toArray().then((f) => setFiles(f.filter((x) => !x.archived).sort((a, b) => b.updatedAt - a.updatedAt)));
  }, []);

  const items = useMemo(() => {
    const s = q.toLowerCase().trim();
    const actions = [
      { label: "New file", icon: <Plus size={15} />, run: async () => go("/file/" + (await createFile({}))) },
      { label: "Go to dashboard", icon: <LayoutDashboard size={15} />, run: () => go("/") },
      {
        label: theme === "dark" ? "Switch to light theme" : "Switch to dark theme",
        icon: theme === "dark" ? <Sun size={15} /> : <Moon size={15} />,
        run: () => setTheme(theme === "dark" ? "light" : "dark"),
      },
    ].filter((a) => !s || a.label.toLowerCase().includes(s));
    const fs = files
      .filter((f) => !s || f.title.toLowerCase().includes(s) || f.excerpt.toLowerCase().includes(s))
      .slice(0, 30)
      .map((f) => ({ label: f.title || "Untitled", icon: <FileText size={15} />, run: () => go("/file/" + f.id) }));
    return [...fs, ...actions];
  }, [q, files, theme]);

  useEffect(() => setSel(0), [q]);

  const run = (i: number) => {
    const it = items[i];
    if (!it) return;
    onClose();
    it.run();
  };

  return (
    <Modal title={null} onClose={onClose} className="palette">
      <input
        className="input"
        autoFocus
        placeholder="Search files or type a command…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") (e.preventDefault(), setSel((s) => Math.min(s + 1, items.length - 1)));
          if (e.key === "ArrowUp") (e.preventDefault(), setSel((s) => Math.max(s - 1, 0)));
          if (e.key === "Enter") run(sel);
        }}
      />
      <div className="results">
        {items.map((it, i) => (
          <button key={i} className={`menu-item ${i === sel ? "sel" : ""}`} onMouseEnter={() => setSel(i)} onClick={() => run(i)}>
            {it.icon}
            {it.label}
          </button>
        ))}
        {!items.length && <div className="faint" style={{ padding: 12 }}>No results</div>}
      </div>
    </Modal>
  );
}
