import { db, uid, type Version } from "./db";
import { docToText } from "./markdown";

const AUTO_EVERY = 10 * 60 * 1000; // at most one automatic snapshot per 10 minutes
const KEEP = 60; // automatic snapshots kept per file (named ones are always kept)

export async function snapshot(fileId: string, label?: string): Promise<Version | null> {
  const [meta, content] = await Promise.all([db.files.get(fileId), db.contents.get(fileId)]);
  if (!meta || !content) return null;
  const v: Version = {
    id: uid(),
    fileId,
    createdAt: Date.now(),
    label,
    title: meta.title,
    excerpt: docToText(content.doc).slice(0, 300),
    doc: structuredClone(content.doc),
    canvas: structuredClone(content.canvas),
    diagrams: structuredClone(content.diagrams),
  };
  await db.versions.add(v);
  // prune old automatic snapshots
  const all = await db.versions.where("fileId").equals(fileId).sortBy("createdAt");
  const auto = all.filter((x) => !x.label);
  if (auto.length > KEEP) await db.versions.bulkDelete(auto.slice(0, auto.length - KEEP).map((x) => x.id));
  return v;
}

/** Takes a snapshot if the last one is older than 10 minutes. Called after saving. */
export async function autoSnapshot(fileId: string) {
  const last = await db.versions.where("fileId").equals(fileId).reverse().sortBy("createdAt");
  if (last[0] && Date.now() - last[0].createdAt < AUTO_EVERY) return;
  await snapshot(fileId);
}

/** Restores a version (after saving the current state as a version, so it can be undone). */
export async function restoreVersion(v: Version) {
  await snapshot(v.fileId, "Before restoring " + new Date(v.createdAt).toLocaleString());
  await db.transaction("rw", db.contents, db.files, async () => {
    await db.contents.update(v.fileId, { doc: v.doc, canvas: v.canvas, diagrams: v.diagrams });
    await db.files.update(v.fileId, { title: v.title, excerpt: v.excerpt, updatedAt: Date.now() });
  });
}
