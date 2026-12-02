import { useEffect, useMemo, useState } from "react";
import {
  Brain,
  CheckCircle2,
  Flame,
  Layers,
  ListChecks,
  Pencil,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
  Trophy,
  XCircle,
  FileText,
  Play,
} from "lucide-react";
import { db, type Card, type FileMeta } from "../lib/db";
import { useLive } from "../lib/live";
import { go } from "../lib/router";
import { colorFor } from "../lib/theme";
import { addStat, loadStats, nextLabel, newCard, schedule, streak, today, type Grade } from "../lib/study";
import { Modal, confirm, prompt, toast } from "../components/ui";

type Session = { kind: "review" | "quiz"; deck: string | null } | { kind: "browse"; deck: string };

export function StudyHome({ files }: { files: FileMeta[] }) {
  const cards = useLive(() => db.cards.toArray(), [], [] as Card[]);
  const [session, setSession] = useState<Session | null>(null);
  const [, setTick] = useState(0);
  useEffect(() => {
    const on = () => setTick((t) => t + 1);
    window.addEventListener("plumb:stats", on);
    return () => window.removeEventListener("plumb:stats", on);
  }, []);

  const now = Date.now();
  const fileMap = new Map(files.map((f) => [f.id, f]));
  const decks = useMemo(() => {
    const by = new Map<string, Card[]>();
    for (const c of cards) {
      const f = fileMap.get(c.fileId);
      if (!f || f.archived) continue;
      by.set(c.fileId, [...(by.get(c.fileId) ?? []), c]);
    }
    return [...by.entries()]
      .map(([id, cs]) => ({
        id,
        title: fileMap.get(id)!.title || "Untitled",
        total: cs.length,
        due: cs.filter((c) => c.due <= now).length,
        fresh: cs.filter((c) => c.reps === 0 && !c.lastReview).length,
        mastered: cs.filter((c) => c.interval >= 21).length,
      }))
      .sort((a, b) => b.due - a.due || a.title.localeCompare(b.title));
  }, [cards, files]);

  const stats = loadStats()[today()] ?? { reviews: 0, correct: 0, focusMin: 0, quizzes: 0 };
  const totalDue = decks.reduce((s, d) => s + d.due, 0);

  const addManual = async (deck: string) => {
    const front = await prompt("New card — question", "", { placeholder: "What is …?", ok: "Next" });
    if (!front?.trim()) return;
    const back = await prompt("Answer", "", { placeholder: "The answer", ok: "Add card" });
    if (!back?.trim()) return;
    await db.cards.add(newCard(deck, front.trim(), back.trim(), "manual"));
    toast("Card added");
  };

  return (
    <div className="study">
      <div className="stat-row">
        <Stat icon={<Layers size={18} />} color="#8b3fd9" label="Due now" value={totalDue} />
        <Stat icon={<CheckCircle2 size={18} />} color="#10b981" label="Reviewed today" value={stats.reviews} />
        <Stat icon={<Timer size={18} />} color="#f97316" label="Focus minutes today" value={Math.round(stats.focusMin)} />
        <Stat icon={<Flame size={18} />} color="#ef4444" label="Day streak" value={streak()} />
      </div>

      <div className="row" style={{ margin: "22px 0 12px" }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>Decks</h2>
        <span className="spacer" />
        <button className="btn" disabled={!cards.length} onClick={() => setSession({ kind: "quiz", deck: null })}>
          <ListChecks size={15} /> Quiz on everything
        </button>
        <button className="btn primary" disabled={!totalDue} onClick={() => setSession({ kind: "review", deck: null })}>
          <Play size={15} /> Review all due ({totalDue})
        </button>
      </div>

      {decks.length === 0 ? (
        <div className="empty" style={{ padding: "50px 20px" }}>
          <Brain size={40} color="var(--accent)" />
          <h2>No flashcards yet</h2>
          <p>
            In any document, write a line like <code>Capital of France :: Paris</code> (or type <code>/flashcard</code>).
            <br />
            Each file becomes a deck, and PlumbWS schedules reviews so you remember things for the long term.
          </p>
        </div>
      ) : (
        <div className="deck-grid">
          {decks.map((d) => (
            <div key={d.id} className="deck" style={{ ["--deck" as any]: colorFor(d.id) }}>
              <div className="row">
                <b className="card-title" style={{ flex: 1 }}>{d.title}</b>
                <button className="btn ghost icon" title="Open the document" onClick={() => go("/file/" + d.id)}>
                  <FileText size={15} />
                </button>
              </div>
              <div className="deck-nums">
                <span><b style={{ color: "var(--deck)" }}>{d.due}</b> due</span>
                <span><b>{d.fresh}</b> new</span>
                <span><b>{d.total}</b> cards</span>
              </div>
              <div className="progress"><div style={{ width: `${(d.mastered / d.total) * 100}%` }} /></div>
              <div className="faint" style={{ fontSize: 11.5, marginTop: 4 }}>{Math.round((d.mastered / d.total) * 100)}% mastered</div>
              <div className="row" style={{ marginTop: 10, flexWrap: "wrap" }}>
                <button className="btn primary" disabled={!d.due} onClick={() => setSession({ kind: "review", deck: d.id })}>
                  Review
                </button>
                <button className="btn" onClick={() => setSession({ kind: "quiz", deck: d.id })}>Quiz</button>
                <button className="btn" onClick={() => setSession({ kind: "browse", deck: d.id })}>Cards</button>
                <button className="btn ghost icon" title="Add a card" onClick={() => addManual(d.id)}>
                  <Plus size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {session?.kind === "review" && (
        <ReviewSession cards={cards.filter((c) => (!session.deck || c.fileId === session.deck) && c.due <= now && fileMap.has(c.fileId))} onClose={() => setSession(null)} />
      )}
      {session?.kind === "quiz" && (
        <QuizSession
          cards={cards.filter((c) => fileMap.has(c.fileId) && !fileMap.get(c.fileId)!.archived)}
          deck={session.deck}
          onClose={() => setSession(null)}
        />
      )}
      {session?.kind === "browse" && (
        <CardBrowser cards={cards.filter((c) => c.fileId === session.deck)} title={fileMap.get(session.deck)?.title ?? ""} onAdd={() => addManual(session.deck)} onClose={() => setSession(null)} />
      )}
    </div>
  );
}

function Stat(p: { icon: React.ReactNode; color: string; label: string; value: number }) {
  return (
    <div className="stat" style={{ ["--c" as any]: p.color }}>
      <div className="stat-icon">{p.icon}</div>
      <div>
        <div className="stat-value">{p.value}</div>
        <div className="faint" style={{ fontSize: 12 }}>{p.label}</div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function shuffle<T>(a: T[]) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

function ReviewSession({ cards, onClose }: { cards: Card[]; onClose: () => void }) {
  const [queue, setQueue] = useState(() => shuffle(cards).slice(0, 100));
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState(0);
  const [correct, setCorrect] = useState(0);
  const total = cards.length;
  const card = queue[0];

  const grade = async (g: Grade) => {
    if (!card) return;
    const upd = schedule(card, g);
    await db.cards.update(card.id, upd);
    addStat({ reviews: 1, correct: g === "again" ? 0 : 1 });
    setShown(false);
    if (g === "again") setQueue((q) => [...q.slice(1), { ...card, ...upd } as Card]);
    else {
      setQueue((q) => q.slice(1));
      setDone((d) => d + 1);
      setCorrect((c) => c + 1);
    }
  };

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!card) return;
      if (!shown && (e.key === " " || e.key === "Enter")) {
        e.preventDefault();
        setShown(true);
      } else if (shown && ["1", "2", "3", "4"].includes(e.key)) grade((["again", "hard", "good", "easy"] as Grade[])[Number(e.key) - 1]);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  });

  return (
    <Modal title={<span className="row"><Layers size={17} color="var(--accent)" /> Review</span>} wide onClose={onClose}>
      <div className="modal-body">
        <div className="progress" style={{ marginBottom: 16 }}>
          <div style={{ width: `${(done / Math.max(total, 1)) * 100}%` }} />
        </div>
        {!card ? (
          <div className="empty" style={{ padding: 30 }}>
            <Trophy size={40} color="#f59e0b" />
            <h2>All done!</h2>
            <p>You reviewed {done} card{done === 1 ? "" : "s"}. Come back later for the next ones.</p>
            <button className="btn primary" onClick={onClose}>Finish</button>
          </div>
        ) : (
          <>
            <div className="flash" onClick={() => setShown(true)}>
              <div className="flash-q">{card.front}</div>
              {shown ? <div className="flash-a">{card.back}</div> : <div className="faint" style={{ marginTop: 18 }}>Click or press Space to show the answer</div>}
            </div>
            {shown && (
              <div className="grades">
                {(["again", "hard", "good", "easy"] as Grade[]).map((g, i) => (
                  <button key={g} className={`grade g-${g}`} onClick={() => grade(g)}>
                    <b>{g[0].toUpperCase() + g.slice(1)}</b>
                    <small>{nextLabel(card, g)} · {i + 1}</small>
                  </button>
                ))}
              </div>
            )}
            <div className="faint" style={{ textAlign: "center", fontSize: 12, marginTop: 10 }}>
              {queue.length} left · {correct} remembered
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */

interface Question {
  card: Card;
  options: string[];
}

function QuizSession({ cards, deck, onClose }: { cards: Card[]; deck: string | null; onClose: () => void }) {
  const pool = deck ? cards.filter((c) => c.fileId === deck) : cards;
  const [questions] = useState<Question[]>(() =>
    shuffle(pool)
      .slice(0, 10)
      .map((card) => {
        const sameDeck = cards.filter((c) => c.fileId === card.fileId && c.back !== card.back);
        const others = cards.filter((c) => c.fileId !== card.fileId && c.back !== card.back);
        const wrong = [...shuffle(sameDeck), ...shuffle(others)]
          .map((c) => c.back)
          .filter((b, i, arr) => arr.indexOf(b) === i)
          .slice(0, 3);
        return { card, options: shuffle([card.back, ...wrong]) };
      })
  );
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [mistakes, setMistakes] = useState<Question[]>([]);
  const q = questions[i];
  const finished = i >= questions.length;

  useEffect(() => {
    if (finished && questions.length) addStat({ quizzes: 1 });
  }, [finished]);

  const pick = (o: string) => {
    if (picked) return;
    setPicked(o);
    if (o === q.card.back) setScore((s) => s + 1);
    else setMistakes((m) => [...m, q]);
  };

  return (
    <Modal title={<span className="row"><ListChecks size={17} color="var(--accent)" /> Quiz</span>} wide onClose={onClose}>
      <div className="modal-body">
        {questions.length < 2 ? (
          <p className="muted">You need at least 2 cards for a quiz. Add more <code>question :: answer</code> lines.</p>
        ) : finished ? (
          <div style={{ textAlign: "center" }}>
            <Trophy size={44} color={score / questions.length >= 0.7 ? "#f59e0b" : "var(--text-3)"} />
            <h2 style={{ margin: "8px 0" }}>
              {score} / {questions.length}
            </h2>
            <p className="muted">{score === questions.length ? "Perfect score!" : score / questions.length >= 0.7 ? "Great job!" : "Keep practising — you'll get there."}</p>
            {mistakes.length > 0 && (
              <div style={{ textAlign: "left", marginTop: 16 }}>
                <b>Review these:</b>
                {mistakes.map((m) => (
                  <div key={m.card.id} className="mistake">
                    <div>{m.card.front}</div>
                    <div style={{ color: "#10b981" }}>→ {m.card.back}</div>
                  </div>
                ))}
              </div>
            )}
            <button className="btn primary" style={{ marginTop: 16 }} onClick={onClose}>Done</button>
          </div>
        ) : (
          <>
            <div className="row faint" style={{ fontSize: 12.5, marginBottom: 8 }}>
              Question {i + 1} of {questions.length}
              <span className="spacer" />
              Score {score}
            </div>
            <div className="progress" style={{ marginBottom: 16 }}>
              <div style={{ width: `${(i / questions.length) * 100}%` }} />
            </div>
            <div className="flash-q" style={{ textAlign: "center", marginBottom: 18 }}>{q.card.front}</div>
            <div className="options">
              {q.options.map((o) => {
                const state = !picked ? "" : o === q.card.back ? "right" : o === picked ? "wrong" : "dim";
                return (
                  <button key={o} className={`option ${state}`} onClick={() => pick(o)}>
                    {state === "right" && <CheckCircle2 size={16} />}
                    {state === "wrong" && <XCircle size={16} />}
                    {o}
                  </button>
                );
              })}
            </div>
            {picked && (
              <div className="row" style={{ justifyContent: "flex-end", marginTop: 14 }}>
                <button className="btn primary" autoFocus onClick={() => (setI(i + 1), setPicked(null))}>
                  {i + 1 === questions.length ? "See results" : "Next"}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */

function CardBrowser({ cards, title, onAdd, onClose }: { cards: Card[]; title: string; onAdd: () => void; onClose: () => void }) {
  const edit = async (c: Card) => {
    const front = await prompt("Question", c.front);
    if (front === null) return;
    const back = await prompt("Answer", c.back);
    if (back === null) return;
    await db.cards.update(c.id, { front, back, key: front.trim().toLowerCase() });
  };
  return (
    <Modal title={`Cards — ${title}`} wide onClose={onClose}>
      <div className="modal-body">
        <div className="row" style={{ marginBottom: 10 }}>
          <span className="faint" style={{ fontSize: 12.5 }}>
            Cards from the document update automatically when you edit the <code>::</code> lines.
          </span>
          <span className="spacer" />
          <button className="btn" onClick={onAdd}>
            <Plus size={14} /> Add card
          </button>
        </div>
        <div className="list">
          {cards.map((c) => (
            <div key={c.id} className="card-row">
              <div style={{ minWidth: 0 }}>
                <div>{c.front}</div>
                <div className="muted">{c.back}</div>
              </div>
              <span className="faint" style={{ fontSize: 11.5 }}>
                {c.source === "doc" ? "from document" : "manual"} · {c.reps ? `every ${c.interval}d` : "new"}
              </span>
              <span className="row" style={{ gap: 2 }}>
                <button className="btn ghost icon" title="Reset progress" onClick={() => db.cards.update(c.id, { reps: 0, interval: 0, ease: 2.5, due: Date.now() })}>
                  <RotateCcw size={14} />
                </button>
                {c.source === "manual" && (
                  <>
                    <button className="btn ghost icon" title="Edit" onClick={() => edit(c)}>
                      <Pencil size={14} />
                    </button>
                    <button
                      className="btn ghost icon"
                      title="Delete"
                      onClick={async () => (await confirm("Delete card?", c.front, { ok: "Delete", danger: true })) && db.cards.delete(c.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </>
                )}
              </span>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}
