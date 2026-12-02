/**
 * Folder saving / sync.
 *
 * Desktop app: always saves to a real folder on this computer (default ~/Documents/PlumbWS),
 *   including a readable Markdown copy of every document.
 * Browser: optional "sync folder" picked by the user (File System Access API: Chrome, Edge, Brave).
 *
 * Put the folder inside Google Drive / Dropbox / OneDrive and other computers can merge it.
 */
import { useSyncExternalStore } from "react";
import { db, exportWorkspace, uid } from "./db";
import { docToMarkdown } from "./markdown";
import { safeName } from "./util";

const MAIN = "PlumbWS-workspace.json";
const BACKUP_DIR = "PlumbWS-daily-backups";
const NOTES_DIR = "Notes (Markdown copies)";
const KEEP_DAYS = 7;

export type SyncStatus = "off" | "unsupported" | "needs-permission" | "saving" | "saved" | "error";

interface SyncState {
  status: SyncStatus;
  folderName?: string;
  lastSaved?: number;
  lastLoaded?: number;
  error?: string;
}

/* ---------- storage backends ---------- */
interface Backend {
  write(path: string, text: string): Promise<void>;
  read(path: string): Promise<{ text: string; modified: number } | null>;
  list(dir: string): Promise<string[]>;
  remove(path: string): Promise<void>;
}

const desktopApi: any = typeof window !== "undefined" ? (window as any).plumbDesktop : undefined;
export const isDesktop = !!desktopApi?.isDesktop;
export const syncSupported = isDesktop || (typeof window !== "undefined" && "showDirectoryPicker" in window);

const desktopBackend: Backend = {
  write: async (p, t) => void (await desktopApi.write(p, t)),
  read: (p) => desktopApi.read(p),
  list: (d) => desktopApi.list(d),
  remove: async (p) => void (await desktopApi.remove(p)),
};
/** Last-modified time of a file in the data folder (desktop only), used to notice outside changes cheaply. */
const desktopStat = (p: string): Promise<number | null> => (desktopApi?.stat ? desktopApi.stat(p) : Promise.resolve(null));

function browserBackend(root: any): Backend {
  const dirOf = async (parts: string[], create: boolean) => {
    let d = root;
    for (const part of parts) d = await d.getDirectoryHandle(part, { create });
    return d;
  };
  const split = (p: string) => {
    const parts = p.split("/");
    return { dirs: parts.slice(0, -1), name: parts[parts.length - 1] };
  };
  return {
    async write(p, text) {
      const { dirs, name } = split(p);
      const fh = await (await dirOf(dirs, true)).getFileHandle(name, { create: true });
      const w = await fh.createWritable();
      await w.write(text);
      await w.close();
    },
    async read(p) {
      try {
        const { dirs, name } = split(p);
        const file = await (await (await dirOf(dirs, false)).getFileHandle(name)).getFile();
        return { text: await file.text(), modified: file.lastModified };
      } catch {
        return null;
      }
    },
    async list(d) {
      try {
        const dir = await dirOf(d ? d.split("/") : [], false);
        const out: string[] = [];
        for await (const [n] of dir.entries()) out.push(n);
        return out;
      } catch {
        return [];
      }
    },
    async remove(p) {
      try {
        const { dirs, name } = split(p);
        await (await dirOf(dirs, false)).removeEntry(name);
      } catch {}
    },
  };
}

/* ---------- state ---------- */
let state: SyncState = { status: syncSupported ? "off" : "unsupported" };
const subs = new Set<() => void>();
const set = (p: Partial<SyncState>) => {
  state = { ...state, ...p };
  subs.forEach((s) => s());
};
export const useSync = () =>
  useSyncExternalStore(
    (cb) => (subs.add(cb), () => void subs.delete(cb)),
    () => state
  );

let handle: any = null; // browser: FileSystemDirectoryHandle
let backend: Backend | null = null;
let suppress = false;
let timer: any = null;

const kvGet = async (key: string) => (await db.kv.get(key))?.value;
const kvSet = (key: string, value: any) => db.kv.put({ key, value });

async function deviceId(): Promise<string> {
  let id = await kvGet("deviceId");
  if (!id) {
    id = uid();
    await kvSet("deviceId", id);
  }
  return id;
}

async function hasPermission(h: any, ask: boolean) {
  const opts = { mode: "readwrite" };
  if ((await h.queryPermission(opts)) === "granted") return true;
  if (ask && (await h.requestPermission(opts)) === "granted") return true;
  return false;
}

/* ---------- start-up ---------- */
export async function initSync() {
  if (!syncSupported) return;
  installHooks();
  window.addEventListener("focus", () => state.status === "saved" && pullIfNewer());
  window.addEventListener("beforeunload", () => timer && saveNow());
  if (isDesktop) {
    backend = desktopBackend;
    set({ status: "saved", folderName: await desktopApi.getDataDir(), lastSaved: await kvGet("lastSaved") });
    await pullIfNewer();
    if (!(await backend.read(MAIN))) scheduleSave(500); // first run: write the folder right away
    watchFolder();
    return;
  }
  handle = await kvGet("syncHandle");
  if (!handle) return set({ status: "off" });
  set({ folderName: handle.name, lastSaved: await kvGet("lastSaved") });
  if (await hasPermission(handle, false)) {
    backend = browserBackend(handle);
    set({ status: "saved" });
    await pullIfNewer();
  } else set({ status: "needs-permission" });
}

export async function reconnect() {
  if (!handle) return;
  if (await hasPermission(handle, true)) {
    backend = browserBackend(handle);
    set({ status: "saved" });
    await pullIfNewer();
    scheduleSave(100);
  }
}

/** Lets the user pick a folder. Returns "loaded" if work was already there and got merged. */
export async function chooseFolder(): Promise<"new" | "loaded" | "cancelled"> {
  if (isDesktop) {
    const dir = await desktopApi.chooseDataDir();
    if (!dir) return "cancelled";
    backend = desktopBackend;
    set({ folderName: dir, status: "saved", error: undefined });
  } else {
    let h: any;
    try {
      h = await (window as any).showDirectoryPicker({ id: "plumbws-sync", mode: "readwrite" });
    } catch {
      return "cancelled";
    }
    if (!(await hasPermission(h, true))) return "cancelled";
    handle = h;
    backend = browserBackend(h);
    await kvSet("syncHandle", h);
    set({ folderName: h.name, status: "saved", error: undefined });
  }
  const existing = await readMain();
  if (existing) {
    await merge(existing.data);
    set({ lastLoaded: Date.now() });
  }
  await saveNow();
  return existing ? "loaded" : "new";
}

export const openFolder = () => isDesktop && desktopApi.openDataDir();

export async function disconnect() {
  if (isDesktop) return;
  handle = null;
  backend = null;
  await db.kv.delete("syncHandle");
  set({ status: "off", folderName: undefined });
}

/** Desktop: notice when something else (another computer, the PlumbWS MCP server) changed the folder. */
let lastMtime: number | null = null;
function watchFolder() {
  setInterval(async () => {
    if (!backend || state.status !== "saved" || timer) return;
    const m = await desktopStat(MAIN).catch(() => null);
    if (m == null || m === lastMtime) return;
    lastMtime = m;
    await pullIfNewer().catch(() => {});
  }, 3000);
}

/* ---------- saving ---------- */
function installHooks() {
  const mark = () => {
    if (!suppress) scheduleSave();
  };
  for (const t of [db.files, db.contents, db.folders, db.cards, db.courses, db.boards, db.projects] as any[]) {
    t.hook("creating", mark);
    t.hook("updating", mark);
    t.hook("deleting", mark);
  }
}

function scheduleSave(ms = 3000) {
  if (!backend || state.status === "needs-permission" || state.status === "off") return;
  clearTimeout(timer);
  timer = setTimeout(saveNow, ms);
}

export async function saveNow() {
  clearTimeout(timer);
  timer = null;
  if (!backend) return;
  try {
    if (handle && !isDesktop && !(await hasPermission(handle, false))) return set({ status: "needs-permission" });
    // never overwrite newer work that another computer or the MCP server put in the folder
    await pullIfNewer().catch(() => {});
    set({ status: "saving" });
    const data = { ...(await exportWorkspace()), device: await deviceId(), savedAt: Date.now() };
    const json = JSON.stringify(data);
    await backend.write(MAIN, json);
    // one extra copy per day, keep the last few days
    await backend.write(`${BACKUP_DIR}/plumbws-${new Date().toISOString().slice(0, 10)}.json`, json);
    const names = (await backend.list(BACKUP_DIR)).filter((n) => /^plumbws-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort();
    for (const n of names.slice(0, Math.max(0, names.length - KEEP_DAYS))) await backend.remove(`${BACKUP_DIR}/${n}`);
    if (isDesktop) await writeMarkdownCopies(data);
    const now = Date.now();
    await kvSet("lastSaved", now);
    await kvSet("lastSeenRemote", data.savedAt);
    if (isDesktop) lastMtime = await desktopStat(MAIN).catch(() => null);
    set({ status: "saved", lastSaved: now, error: undefined });
  } catch (e: any) {
    set({ status: "error", error: e?.message ?? String(e) });
  }
}

/** Keeps a readable .md copy of every document in the data folder. */
async function writeMarkdownCopies(data: any) {
  const contents = new Map((data.contents ?? []).map((c: any) => [c.id, c]));
  const used = new Set<string>();
  for (const f of data.files ?? []) {
    if (f.archived) continue;
    const c: any = contents.get(f.id);
    if (!c) continue;
    let name = safeName(f.title || "Untitled");
    let n = 2;
    while (used.has(name.toLowerCase())) name = `${safeName(f.title || "Untitled")} (${n++})`;
    used.add(name.toLowerCase());
    const body = docToMarkdown(c.doc, c.diagrams);
    const md = body.startsWith("# ") ? body : `# ${f.title || "Untitled"}\n\n` + body;
    const path = `${NOTES_DIR}/${name}.md`;
    const old = await backend!.read(path);
    if (old?.text !== md) await backend!.write(path, md);
  }
  for (const n of await backend!.list(NOTES_DIR)) if (n.endsWith(".md") && !used.has(n.slice(0, -3).toLowerCase())) await backend!.remove(`${NOTES_DIR}/${n}`);
}

/* ---------- loading ---------- */
async function readMain(): Promise<{ data: any; modified: number } | null> {
  if (!backend) return null;
  const r = await backend.read(MAIN);
  if (!r) return null;
  try {
    return { data: JSON.parse(r.text), modified: r.modified };
  } catch {
    return null;
  }
}

/** If another computer saved a newer version into the folder, merge it in. */
export async function pullIfNewer(): Promise<boolean> {
  const main = await readMain();
  if (!main?.data) return false;
  const me = await deviceId();
  const lastSeen = (await kvGet("lastSeenRemote")) ?? 0;
  if (main.data.device === me || (main.data.savedAt ?? 0) <= lastSeen) return false;
  const changed = await merge(main.data);
  await kvSet("lastSeenRemote", main.data.savedAt ?? Date.now());
  set({ lastLoaded: Date.now() });
  window.dispatchEvent(new CustomEvent("plumb:synced", { detail: { files: changed, from: main.data.device } }));
  return true;
}

/** Merges a workspace into this one: for each item, the newer version wins. Nothing is deleted.
 *  Returns the ids of files whose content changed. */
export async function merge(data: any): Promise<string[]> {
  const changed: string[] = [];
  if (!data || (data.app !== "plumbws" && data.app !== "chalk")) throw new Error("Not a PlumbWS workspace file");
  suppress = true;
  try {
    await db.transaction("rw", [db.folders, db.files, db.contents, db.cards, db.courses, db.boards, db.projects], async () => {
      for (const [table, rows] of [
        [db.courses, data.courses],
        [db.boards, data.boards],
        [db.projects, data.projects],
      ] as [any, any[]][]) {
        const local = new Map(((await table.toArray()) as any[]).map((r) => [r.id, r]));
        await table.bulkPut((rows ?? []).filter((r: any) => !local.has(r.id) || (r.updatedAt ?? 0) > (local.get(r.id).updatedAt ?? 0)));
      }
      const localFolders = new Set((await db.folders.toArray()).map((f) => f.id));
      await db.folders.bulkPut((data.folders ?? []).filter((f: any) => !localFolders.has(f.id)));

      const localFiles = new Map((await db.files.toArray()).map((f) => [f.id, f]));
      const contents = new Map((data.contents ?? []).map((c: any) => [c.id, c]));
      for (const f of data.files ?? []) {
        const mine = localFiles.get(f.id);
        if (!mine || (f.updatedAt ?? 0) > (mine.updatedAt ?? 0)) {
          await db.files.put(f);
          changed.push(f.id);
          const c = contents.get(f.id);
          if (c) await db.contents.put(c as any);
        }
      }

      const localCards = new Map((await db.cards.toArray()).map((c) => [c.id, c]));
      const stamp = (c: any) => c.lastReview ?? c.createdAt ?? 0;
      await db.cards.bulkPut((data.cards ?? []).filter((c: any) => !localCards.has(c.id) || stamp(c) > stamp(localCards.get(c.id))));
    });
  } finally {
    suppress = false;
  }
  return changed;
}
