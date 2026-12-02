/**
 * Reads and writes the PlumbWS data folder (the same folder the app saves to).
 *
 * The app keeps its own database and merges the folder in when the file changes:
 * for every item the newer `updatedAt` wins, and nothing is ever hard-deleted.
 * So this server only has to (1) bump `updatedAt` on whatever it changes and
 * (2) stamp the file with a new `savedAt` and its own `device` id.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

export const MAIN = "PlumbWS-workspace.json";
export const DEVICE = "mcp-server";

export interface Workspace {
  app: string;
  version: number;
  exportedAt?: string;
  device?: string;
  savedAt?: number;
  folders: any[];
  files: any[];
  contents: any[];
  cards: any[];
  courses: any[];
  boards: any[];
  projects: any[];
}

export const uid = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

function documentsDir() {
  if (process.platform === "linux") {
    try {
      const d = execFileSync("xdg-user-dir", ["DOCUMENTS"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
      if (d && d !== os.homedir()) return d;
    } catch {}
  }
  return path.join(os.homedir(), "Documents");
}

/** Where the desktop app keeps its settings (Electron's userData folder) on each OS. */
function appConfigDirs(): string[] {
  const home = os.homedir();
  const base =
    process.platform === "win32"
      ? process.env.APPDATA || path.join(home, "AppData", "Roaming")
      : process.platform === "darwin"
        ? path.join(home, "Library", "Application Support")
        : process.env.XDG_CONFIG_HOME || path.join(home, ".config");
  return ["PlumbWS", "plumbws"].map((n) => path.join(base, n));
}

/** Where PlumbWS keeps its files: $PLUMBWS_DIR, else the folder the desktop app uses, else ~/Documents/PlumbWS. */
export function dataDir(): string {
  if (process.env.PLUMBWS_DIR) return path.resolve(process.env.PLUMBWS_DIR.replace(/^~(?=$|[\\/])/, os.homedir()));
  for (const dir of appConfigDirs()) {
    try {
      const s = JSON.parse(fs.readFileSync(path.join(dir, "desktop-settings.json"), "utf8"));
      if (s.dataDir || s.lastDataDir) return s.dataDir || s.lastDataDir;
    } catch {}
  }
  return path.join(documentsDir(), "PlumbWS");
}

const empty = (): Workspace => ({
  app: "plumbws",
  version: 1,
  folders: [],
  files: [],
  contents: [],
  cards: [],
  courses: [],
  boards: [],
  projects: [],
});

export function load(): Workspace {
  const file = path.join(dataDir(), MAIN);
  let data: any;
  try {
    data = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e: any) {
    if (e?.code === "ENOENT") return empty();
    throw new Error(`Could not read ${file}: ${e?.message ?? e}`);
  }
  if (data?.app !== "plumbws" && data?.app !== "chalk") throw new Error(`${file} is not a PlumbWS workspace file`);
  const ws = { ...empty(), ...data };
  for (const k of ["folders", "files", "contents", "cards", "courses", "boards", "projects"] as const) if (!Array.isArray(ws[k])) ws[k] = [];
  return ws;
}

function save(ws: Workspace) {
  const dir = dataDir();
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, MAIN);
  // keep one safety copy of what was there before the AI's last change
  try {
    fs.mkdirSync(path.join(dir, "PlumbWS-daily-backups"), { recursive: true });
    fs.copyFileSync(file, path.join(dir, "PlumbWS-daily-backups", "before-last-mcp-change.json"));
  } catch {}
  const out = { ...ws, exportedAt: new Date().toISOString(), device: DEVICE, savedAt: Math.max(Date.now(), (ws.savedAt ?? 0) + 1) };
  const json = JSON.stringify(out);
  const tmp = file + ".mcp.tmp";
  fs.writeFileSync(tmp, json, "utf8");
  // atomic: the app never sees a half-written file. Windows antivirus / OneDrive can lock
  // the file for a moment, so retry, then fall back to writing in place.
  for (let i = 0; ; i++) {
    try {
      fs.renameSync(tmp, file);
      return;
    } catch (e: any) {
      if (i >= 8 || !["EPERM", "EBUSY", "EACCES"].includes(e?.code)) {
        fs.writeFileSync(file, json, "utf8");
        fs.rmSync(tmp, { force: true });
        return;
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50 * (i + 1));
    }
  }
}

/** Loads the newest copy from disk, lets `fn` change it, and saves it back. */
export function mutate<T>(fn: (ws: Workspace) => T): T {
  const ws = load();
  const result = fn(ws);
  save(ws);
  return result;
}

/* ---------------- lookups ---------------- */

const norm = (s: string) => s.trim().toLowerCase();

/** Finds a document by id or (case-insensitive) title. Prefers non-trashed ones. */
export function findFile(ws: Workspace, ref: string) {
  const byId = ws.files.find((f) => f.id === ref);
  if (byId) return byId;
  const matches = ws.files.filter((f) => norm(f.title ?? "") === norm(ref));
  const live = matches.filter((f) => !f.archived);
  const hit = live[0] ?? matches[0];
  if (hit) return hit;
  const partial = ws.files.filter((f) => !f.archived && norm(f.title ?? "").includes(norm(ref)));
  if (partial.length === 1) return partial[0];
  if (partial.length > 1)
    throw new Error(`"${ref}" matches several documents: ${partial.slice(0, 8).map((f) => `"${f.title}" (${f.id})`).join(", ")}. Use the id.`);
  throw new Error(`No document called "${ref}". Use list_documents or search to find it.`);
}

export function contentOf(ws: Workspace, id: string) {
  let c = ws.contents.find((x) => x.id === id);
  if (!c) {
    c = { id, doc: { type: "doc", content: [{ type: "paragraph" }] }, canvas: { elements: [], files: {} }, diagrams: [] };
    ws.contents.push(c);
  }
  c.diagrams ??= [];
  return c;
}

function findBy<T extends { id: string }>(list: T[], ref: string, key: keyof T, what: string, listTool: string): T {
  const hit = list.find((x) => x.id === ref) ?? list.find((x) => norm(String(x[key] ?? "")) === norm(ref));
  if (!hit) throw new Error(`No ${what} called "${ref}". Use ${listTool} to see what exists.`);
  return hit;
}
export const findProject = (ws: Workspace, ref: string) => findBy(ws.projects, ref, "title" as any, "project", "list_projects");
export const findBoard = (ws: Workspace, ref: string) => findBy(ws.boards, ref, "title" as any, "board", "list_boards");
export const findCourse = (ws: Workspace, ref: string) => findBy(ws.courses, ref, "title" as any, "course", "list_courses");

/** Finds a folder by id or path like "School/Physics"; creates missing parts when `create` is set. */
export function findFolder(ws: Workspace, ref: string, create: boolean): any {
  const byId = ws.folders.find((f) => f.id === ref);
  if (byId) return byId;
  let parent: string | null = null;
  let folder: any = null;
  for (const part of ref.split("/").map((p) => p.trim()).filter(Boolean)) {
    folder = ws.folders.find((f) => (f.parentId ?? null) === parent && norm(f.name) === norm(part));
    if (!folder) {
      if (!create) throw new Error(`No folder "${ref}".`);
      folder = { id: uid(), name: part, parentId: parent, createdAt: Date.now() };
      ws.folders.push(folder);
    }
    parent = folder.id;
  }
  if (!folder) throw new Error("Empty folder name");
  return folder;
}

export function folderPath(ws: Workspace, id: string | null | undefined): string {
  const parts: string[] = [];
  let cur = ws.folders.find((f) => f.id === id);
  let guard = 0;
  while (cur && guard++ < 50) {
    parts.unshift(cur.name);
    cur = ws.folders.find((f) => f.id === cur.parentId);
  }
  return parts.join("/");
}
