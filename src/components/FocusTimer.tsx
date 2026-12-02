import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Pause, Play, RotateCcw, Timer, SkipForward } from "lucide-react";
import { addStat, loadStats, today } from "../lib/study";

/* ------------------------------------------------------------------ */
/* Timer store (survives page changes and reloads)                      */
/* ------------------------------------------------------------------ */

type Mode = "focus" | "short" | "long";
interface TimerState {
  mode: Mode;
  running: boolean;
  endsAt: number; // when running
  left: number; // ms left when paused
  rounds: number; // finished focus rounds in this cycle
  mins: Record<Mode, number>;
}
const KEY = "plumb-timer";
const LABEL: Record<Mode, string> = { focus: "Focus", short: "Short break", long: "Long break" };

function load(): TimerState {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null");
    if (s?.mins) return s;
  } catch {}
  return { mode: "focus", running: false, endsAt: 0, left: 25 * 60000, rounds: 0, mins: { focus: 25, short: 5, long: 15 } };
}
let state = load();
const subs = new Set<() => void>();
function set(p: Partial<TimerState>) {
  state = { ...state, ...p };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {}
  subs.forEach((s) => s());
}
const remaining = () => (state.running ? Math.max(0, state.endsAt - Date.now()) : state.left);

export const timer = {
  start: () => !state.running && set({ running: true, endsAt: Date.now() + state.left }),
  pause: () => state.running && set({ running: false, left: remaining() }),
  reset: () => set({ running: false, left: state.mins[state.mode] * 60000 }),
  setMode: (m: Mode) => set({ mode: m, running: false, left: state.mins[m] * 60000 }),
  setMins: (m: Mode, v: number) => {
    const mins = { ...state.mins, [m]: Math.max(1, Math.min(180, v)) };
    set({ mins, ...(state.mode === m && !state.running ? { left: mins[m] * 60000 } : {}) });
  },
  skip: () => finish(false),
};

function beep() {
  try {
    const ctx = new AudioContext();
    [0, 0.25, 0.5].forEach((t, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = i === 2 ? 880 : 660;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.22);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.25);
    });
  } catch {}
}

function finish(completed = true) {
  if (state.mode === "focus") {
    if (completed) addStat({ focusMin: state.mins.focus });
    const rounds = state.rounds + 1;
    const next: Mode = rounds % 4 === 0 ? "long" : "short";
    set({ mode: next, running: completed, endsAt: Date.now() + state.mins[next] * 60000, left: state.mins[next] * 60000, rounds });
  } else set({ mode: "focus", running: false, left: state.mins.focus * 60000 });
  if (completed) beep();
}

// one global ticker
setInterval(() => {
  if (state.running && remaining() <= 0) finish(true);
  if (state.running) {
    state = { ...state }; // new snapshot so the UI re-renders every second
    subs.forEach((s) => s());
    const r = remaining();
    document.title = `${fmt(r)} · ${LABEL[state.mode]} — PlumbWS`;
  } else if (document.title.includes("· Focus") || document.title.includes("break —")) document.title = "PlumbWS";
}, 1000);

const fmt = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function useTimer() {
  return useSyncExternalStore(
    (cb) => (subs.add(cb), () => void subs.delete(cb)),
    () => state
  );
}

/* ------------------------------------------------------------------ */
/* UI: a pill button + popover                                         */
/* ------------------------------------------------------------------ */

export function FocusTimerButton() {
  const s = useTimer();
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const r = remaining();
  const active = s.running || r !== s.mins[s.mode] * 60000;
  return (
    <>
      <button
        ref={btn}
        className={`btn timer-pill ${s.running ? "running " + s.mode : ""}`}
        onClick={() => setOpen(!open)}
        title="Focus timer (Pomodoro)"
      >
        <Timer size={15} />
        {active ? fmt(r) : "Focus"}
      </button>
      {open && <TimerPopover anchor={btn.current!} onClose={() => setOpen(false)} />}
    </>
  );
}

function TimerPopover({ anchor, onClose }: { anchor: HTMLElement; onClose: () => void }) {
  const s = useTimer();
  const ref = useRef<HTMLDivElement>(null);
  const rect = anchor.getBoundingClientRect();
  useEffect(() => {
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && !anchor.contains(e.target as Node) && onClose();
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, []);
  const total = s.mins[s.mode] * 60000;
  const r = remaining();
  const pct = 1 - r / total;
  const focusToday = Math.round(loadStats()[today()]?.focusMin ?? 0);
  const R = 52,
    C = 2 * Math.PI * R;
  return createPortal(
    <div className="menu timer-pop" ref={ref} style={{ top: rect.bottom + 6, left: Math.max(8, Math.min(rect.left, window.innerWidth - 312)) }}>
      <div className="seg" style={{ width: "100%", marginBottom: 12 }}>
        {(["focus", "short", "long"] as Mode[]).map((m) => (
          <button key={m} className={s.mode === m ? "on" : ""} style={{ flex: 1, justifyContent: "center" }} onClick={() => timer.setMode(m)}>
            {m === "focus" ? "Focus" : m === "short" ? "Short break" : "Long break"}
          </button>
        ))}
      </div>
      <div className="timer-ring">
        <svg width="130" height="130" viewBox="0 0 130 130">
          <circle cx="65" cy="65" r={R} fill="none" stroke="var(--bg-3)" strokeWidth="9" />
          <circle
            cx="65"
            cy="65"
            r={R}
            fill="none"
            stroke={s.mode === "focus" ? "var(--accent)" : "#10b981"}
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - pct)}
            transform="rotate(-90 65 65)"
          />
        </svg>
        <div className="timer-time">{fmt(r)}</div>
      </div>
      <div className="row" style={{ justifyContent: "center", marginTop: 10 }}>
        <button className="btn icon" title="Reset" onClick={timer.reset}>
          <RotateCcw size={15} />
        </button>
        {s.running ? (
          <button className="btn primary" style={{ width: 96, justifyContent: "center" }} onClick={timer.pause}>
            <Pause size={15} /> Pause
          </button>
        ) : (
          <button className="btn primary" style={{ width: 96, justifyContent: "center" }} onClick={timer.start}>
            <Play size={15} /> Start
          </button>
        )}
        <button className="btn icon" title="Skip to next" onClick={timer.skip}>
          <SkipForward size={15} />
        </button>
      </div>
      <div className="timer-settings">
        {(["focus", "short", "long"] as Mode[]).map((m) => (
          <label key={m}>
            {LABEL[m]}
            <input type="number" min={1} max={180} value={s.mins[m]} onChange={(e) => timer.setMins(m, Number(e.target.value) || 1)} /> min
          </label>
        ))}
      </div>
      <div className="faint" style={{ fontSize: 12, textAlign: "center", marginTop: 8 }}>
        Round {(s.rounds % 4) + 1} of 4 · {focusToday} focus min today
      </div>
    </div>,
    document.body
  );
}
