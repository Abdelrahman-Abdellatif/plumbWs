import { db, uid, type Card } from "./db";

/* ------------------------------------------------------------------ */
/* Cards from documents: any line "question :: answer"                 */
/* ------------------------------------------------------------------ */

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

export function extractCards(doc: any): { front: string; back: string }[] {
  const out: { front: string; back: string }[] = [];
  const textOf = (n: any): string => {
    if (n.type === "text") return n.text ?? "";
    if (n.type === "hardBreak") return "\n";
    if (n.type === "wikilink") return n.attrs?.title ?? "";
    return (n.content ?? []).map(textOf).join("");
  };
  const walk = (n: any) => {
    if (["paragraph", "heading"].includes(n.type)) {
      for (const line of textOf(n).split("\n")) {
        const i = line.indexOf("::");
        if (i > 0) {
          const front = line.slice(0, i).trim();
          const back = line.slice(i + 2).trim();
          if (front && back) out.push({ front, back });
        }
      }
      return;
    }
    (n.content ?? []).forEach(walk);
  };
  if (doc) walk(doc);
  return out;
}

/** Keeps the deck of a file in sync with its document, keeping review progress. */
export async function syncCardsFromDoc(fileId: string, doc: any) {
  const found = extractCards(doc);
  await db.transaction("rw", db.cards, async () => {
    const existing = await db.cards.where("fileId").equals(fileId).toArray();
    const docCards = new Map(existing.filter((c) => c.source === "doc").map((c) => [c.key, c]));
    const seen = new Set<string>();
    for (const f of found) {
      const key = norm(f.front);
      if (seen.has(key)) continue;
      seen.add(key);
      const c = docCards.get(key);
      if (c) {
        if (c.back !== f.back || c.front !== f.front) await db.cards.update(c.id, { back: f.back, front: f.front });
      } else await db.cards.add(newCard(fileId, f.front, f.back, "doc"));
    }
    const gone = [...docCards.values()].filter((c) => !seen.has(c.key)).map((c) => c.id);
    if (gone.length) await db.cards.bulkDelete(gone);
  });
}

export function newCard(fileId: string, front: string, back: string, source: Card["source"]): Card {
  return { id: uid(), fileId, front, back, source, key: norm(front), createdAt: Date.now(), due: Date.now(), interval: 0, ease: 2.5, reps: 0, lapses: 0 };
}

/* ------------------------------------------------------------------ */
/* Spaced repetition (SM-2 style)                                       */
/* ------------------------------------------------------------------ */

export type Grade = "again" | "hard" | "good" | "easy";
const DAY = 86400000;

export function schedule(c: Card, g: Grade, now = Date.now()): Partial<Card> {
  let { interval, ease, reps, lapses } = c;
  if (g === "again") {
    return { reps: 0, interval: 0, lapses: lapses + 1, ease: Math.max(1.3, ease - 0.2), due: now + 60_000, lastReview: now };
  }
  const q = g === "hard" ? 3 : g === "good" ? 4 : 5;
  reps += 1;
  if (reps === 1) interval = g === "easy" ? 3 : 1;
  else if (reps === 2) interval = g === "hard" ? 3 : g === "good" ? 6 : 8;
  else interval = Math.round(interval * ease * (g === "hard" ? 0.8 : g === "easy" ? 1.3 : 1));
  interval = Math.max(1, interval);
  ease = Math.max(1.3, ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  return { reps, interval, ease, due: now + interval * DAY, lastReview: now };
}

export function nextLabel(c: Card, g: Grade) {
  const s = schedule(c, g);
  if (g === "again") return "1 min";
  const d = s.interval!;
  return d < 30 ? `${d} day${d > 1 ? "s" : ""}` : d < 365 ? `${Math.round(d / 30)} mo` : `${(d / 365).toFixed(1)} yr`;
}

/* ------------------------------------------------------------------ */
/* Daily stats (kept in this browser)                                   */
/* ------------------------------------------------------------------ */

const STATS_KEY = "plumb-stats";
export interface DayStats {
  reviews: number;
  correct: number;
  focusMin: number;
  quizzes: number;
}
export const today = () => new Date().toISOString().slice(0, 10);

export function loadStats(): Record<string, DayStats> {
  try {
    return JSON.parse(localStorage.getItem(STATS_KEY) || "{}");
  } catch {
    return {};
  }
}
export function addStat(patch: Partial<DayStats>) {
  const all = loadStats();
  const d = all[today()] ?? { reviews: 0, correct: 0, focusMin: 0, quizzes: 0 };
  for (const [k, v] of Object.entries(patch)) (d as any)[k] = ((d as any)[k] ?? 0) + (v as number);
  all[today()] = d;
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(all));
  } catch {}
  window.dispatchEvent(new Event("plumb:stats"));
}
/** Number of days in a row (ending today or yesterday) with any study activity. */
export function streak(): number {
  const all = loadStats();
  let n = 0;
  const d = new Date();
  if (!active(all[d.toISOString().slice(0, 10)])) d.setDate(d.getDate() - 1);
  while (active(all[d.toISOString().slice(0, 10)])) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
const active = (s?: DayStats) => !!s && (s.reviews > 0 || s.focusMin > 0 || s.quizzes > 0);
