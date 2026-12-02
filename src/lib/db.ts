import Dexie, { type Table } from "dexie";
import { docToText } from "./markdown";

export type Layout = "doc" | "both" | "canvas";
export type DiagramType = "flowchart" | "architecture" | "erd" | "sequence" | "bpmn";

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: number;
}

/** Lightweight metadata used by the dashboard. */
export interface FileMeta {
  id: string;
  title: string;
  folderId: string | null;
  favorite: boolean;
  archived: boolean;
  createdAt: number;
  updatedAt: number;
  layout: Layout;
  /** Plain text of the document, used for search + previews. */
  excerpt: string;
  /** Small PNG data URL of the canvas, for the dashboard card. */
  thumbnail?: string;
  /** Pages of a project: which project, which parent page, and position among siblings. */
  projectId?: string | null;
  parentPageId?: string | null;
  order?: number;
}

/** A project (space) holding a tree of pages. */
export interface Project {
  id: string;
  title: string;
  description: string;
  createdAt: number;
  updatedAt: number;
}

export interface Diagram {
  id: string;
  name: string;
  type: DiagramType;
  code: string;
}

export interface CanvasData {
  elements: any[];
  files: Record<string, any>;
  viewBackgroundColor?: string;
}

/** Heavy content, loaded only when a file is opened. */
export interface FileContent {
  id: string;
  doc: any; // Tiptap JSON
  canvas: CanvasData;
  diagrams: Diagram[];
}

/** A flashcard. Cards written as "question :: answer" in a document are synced from it. */
export interface Card {
  id: string;
  fileId: string; // deck = the file it belongs to
  front: string;
  back: string;
  source: "doc" | "manual";
  key: string; // normalized front, used to keep progress when the doc changes
  createdAt: number;
  // spaced-repetition state (SM-2)
  due: number;
  interval: number; // days
  ease: number;
  reps: number;
  lapses: number;
  lastReview?: number;
}

/** A learning course: an ordered series of files (lessons). */
export interface Course {
  id: string;
  title: string;
  description: string;
  lessons: { fileId: string; done: boolean; doneAt?: number }[];
  createdAt: number;
  updatedAt: number;
}

export interface BoardTask {
  id: string;
  title: string;
  notes: string;
  column: string;
  priority: "low" | "medium" | "high";
  start?: string; // YYYY-MM-DD
  due?: string; // YYYY-MM-DD
  fileId?: string;
  createdAt: number;
}
/** A project board shown as Kanban columns or a timeline. */
export interface Board {
  id: string;
  title: string;
  columns: { id: string; name: string; color: string }[];
  tasks: BoardTask[];
  createdAt: number;
  updatedAt: number;
}

/** A saved snapshot of a file. */
export interface Version {
  id: string;
  fileId: string;
  createdAt: number;
  label?: string;
  title: string;
  excerpt: string;
  doc: any;
  canvas: CanvasData;
  diagrams: Diagram[];
}

class ChalkDB extends Dexie {
  folders!: Table<Folder, string>;
  files!: Table<FileMeta, string>;
  contents!: Table<FileContent, string>;
  cards!: Table<Card, string>;
  kv!: Table<{ key: string; value: any }, string>;
  courses!: Table<Course, string>;
  boards!: Table<Board, string>;
  versions!: Table<Version, string>;
  projects!: Table<Project, string>;

  constructor() {
    super("chalk");
    this.version(1).stores({
      folders: "id, parentId, name",
      files: "id, folderId, updatedAt, favorite, archived, title",
      contents: "id",
    });
    this.version(2).stores({
      cards: "id, fileId, due, key",
    });
    this.version(3).stores({
      kv: "key",
    });
    this.version(4).stores({
      courses: "id, updatedAt",
      boards: "id, updatedAt",
      versions: "id, fileId, createdAt",
    });
    this.version(5).stores({
      projects: "id, updatedAt",
    });
  }
}

export const db = new ChalkDB();

export const uid = () =>
  Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);

export const emptyDoc = () => ({ type: "doc", content: [{ type: "paragraph" }] });

export async function createFile(opts: {
  title?: string;
  folderId?: string | null;
  doc?: any;
  diagrams?: Diagram[];
  canvas?: CanvasData;
  layout?: Layout;
  projectId?: string | null;
  parentPageId?: string | null;
  order?: number;
}): Promise<string> {
  const id = uid();
  const now = Date.now();
  await db.transaction("rw", db.files, db.contents, async () => {
    await db.files.add({
      id,
      title: opts.title ?? "Untitled",
      folderId: opts.folderId ?? null,
      favorite: false,
      archived: false,
      createdAt: now,
      updatedAt: now,
      layout: opts.layout ?? "both",
      excerpt: opts.doc ? docToText(opts.doc).slice(0, 600) : "",
      projectId: opts.projectId ?? null,
      parentPageId: opts.parentPageId ?? null,
      order: opts.order ?? 0,
    });
    await db.contents.add({
      id,
      doc: opts.doc ?? emptyDoc(),
      canvas: opts.canvas ?? { elements: [], files: {} },
      diagrams: opts.diagrams ?? [],
    });
  });
  return id;
}

export async function duplicateFile(id: string) {
  const meta = await db.files.get(id);
  const content = await db.contents.get(id);
  if (!meta || !content) return;
  return createFile({
    title: meta.title + " (copy)",
    folderId: meta.folderId,
    doc: structuredClone(content.doc),
    canvas: structuredClone(content.canvas),
    diagrams: content.diagrams.map((d) => ({ ...d, id: uid() })),
    layout: meta.layout,
  });
}

export async function deleteFileForever(id: string) {
  await db.transaction("rw", [db.files, db.contents, db.cards, db.versions], async () => {
    await db.files.delete(id);
    await db.contents.delete(id);
    await db.cards.where("fileId").equals(id).delete();
    await db.versions.where("fileId").equals(id).delete();
  });
}

export async function deleteFolder(id: string) {
  // Archive files inside (like Eraser) and lift child folders up.
  const folder = await db.folders.get(id);
  await db.transaction("rw", db.files, db.folders, async () => {
    const childFolders = await db.folders.where("parentId").equals(id).toArray();
    for (const cf of childFolders) await deleteFolderInner(cf.id);
    await db.files.where("folderId").equals(id).modify({ archived: true, folderId: null });
    await db.folders.delete(id);
  });
  return folder;
}
async function deleteFolderInner(id: string) {
  const childFolders = await db.folders.where("parentId").equals(id).toArray();
  for (const cf of childFolders) await deleteFolderInner(cf.id);
  await db.files.where("folderId").equals(id).modify({ archived: true, folderId: null });
  await db.folders.delete(id);
}

/* ---------- Backup / restore ---------- */

export async function exportWorkspace() {
  return {
    app: "plumbws",
    version: 1,
    exportedAt: new Date().toISOString(),
    folders: await db.folders.toArray(),
    files: await db.files.toArray(),
    contents: await db.contents.toArray(),
    cards: await db.cards.toArray(),
    courses: await db.courses.toArray(),
    boards: await db.boards.toArray(),
    projects: await db.projects.toArray(),
  };
}

export async function importWorkspace(data: any, mode: "merge" | "replace") {
  if (!data || (data.app !== "plumbws" && data.app !== "chalk")) throw new Error("This is not a PlumbWS backup file.");
  await db.transaction("rw", [db.folders, db.files, db.contents, db.cards, db.courses, db.boards, db.projects], async () => {
    if (mode === "replace") {
      await db.projects.clear();
      await db.folders.clear();
      await db.files.clear();
      await db.contents.clear();
      await db.cards.clear();
      await db.courses.clear();
      await db.boards.clear();
    }
    await db.courses.bulkPut(data.courses ?? []);
    await db.projects.bulkPut(data.projects ?? []);
    await db.boards.bulkPut(data.boards ?? []);
    await db.folders.bulkPut(data.folders ?? []);
    await db.files.bulkPut(data.files ?? []);
    await db.contents.bulkPut(data.contents ?? []);
    await db.cards.bulkPut(data.cards ?? []);
  });
}

export async function exportSingleFile(id: string) {
  return {
    app: "plumbws-file",
    version: 1,
    meta: await db.files.get(id),
    content: await db.contents.get(id),
  };
}

export async function importSingleFile(data: any, folderId: string | null) {
  if (!data || (data.app !== "plumbws-file" && data.app !== "chalk-file")) throw new Error("This is not a PlumbWS file.");
  return createFile({
    title: data.meta?.title ?? "Imported",
    folderId,
    doc: data.content?.doc,
    canvas: data.content?.canvas,
    diagrams: data.content?.diagrams,
    layout: data.meta?.layout,
  });
}
