import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

export function Modal(props: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  className?: string;
}) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === "Escape" && props.onClose();
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [props.onClose]);
  return createPortal(
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && props.onClose()}>
      <div className={`modal ${props.wide ? "wide" : ""} ${props.className ?? ""}`}>
        {props.title !== null && (
          <div className="modal-head">
            {props.title}
            <span className="spacer" />
            <button className="btn ghost icon" onClick={props.onClose} aria-label="Close">
              <X size={16} />
            </button>
          </div>
        )}
        {props.children}
        {props.footer && <div className="modal-foot">{props.footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export interface MenuItem {
  label?: string;
  icon?: ReactNode;
  onClick?: () => void;
  danger?: boolean;
  sep?: boolean;
  heading?: string;
  disabled?: boolean;
}

export function Menu(props: { x: number; y: number; items: MenuItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: props.x, y: props.y });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos({
      x: Math.min(props.x, window.innerWidth - r.width - 8),
      y: props.y + r.height > window.innerHeight - 8 ? Math.max(8, props.y - r.height) : props.y,
    });
  }, [props.x, props.y]);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) props.onClose();
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && props.onClose();
    setTimeout(() => window.addEventListener("mousedown", close), 0);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", key);
    };
  }, []);
  return createPortal(
    <div className="menu" ref={ref} style={{ left: pos.x, top: pos.y }}>
      {props.items.map((it, i) =>
        it.sep ? (
          <div key={i} className="menu-sep" />
        ) : it.heading ? (
          <div key={i} className="menu-label">
            {it.heading}
          </div>
        ) : (
          <button
            key={i}
            className={`menu-item ${it.danger ? "danger" : ""}`}
            disabled={it.disabled}
            onClick={() => {
              props.onClose();
              it.onClick?.();
            }}
          >
            {it.icon}
            {it.label}
          </button>
        )
      )}
    </div>,
    document.body
  );
}

/** Small hook to open a menu at an element or mouse position. */
export function useMenu() {
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const open = (e: React.MouseEvent | { x: number; y: number }, items: MenuItem[]) => {
    if ("currentTarget" in e) {
      e.preventDefault();
      e.stopPropagation();
      if (e.type === "contextmenu") setMenu({ x: e.clientX, y: e.clientY, items });
      else {
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
        setMenu({ x: r.left, y: r.bottom + 4, items });
      }
    } else setMenu({ ...e, items });
  };
  const node = menu ? <Menu {...menu} onClose={() => setMenu(null)} /> : null;
  return { open, node };
}

/* ---------- prompt / confirm / toast (promise based) ---------- */

type DialogReq =
  | { kind: "prompt"; title: string; value: string; placeholder?: string; ok?: string; resolve: (v: string | null) => void }
  | { kind: "confirm"; title: string; message: string; ok?: string; danger?: boolean; resolve: (v: boolean) => void };

let pushDialog: ((d: DialogReq) => void) | null = null;
let pushToast: ((s: string) => void) | null = null;

export const prompt = (title: string, value = "", opts: { placeholder?: string; ok?: string } = {}) =>
  new Promise<string | null>((resolve) => pushDialog?.({ kind: "prompt", title, value, ...opts, resolve }));

export const confirm = (title: string, message: string, opts: { ok?: string; danger?: boolean } = {}) =>
  new Promise<boolean>((resolve) => pushDialog?.({ kind: "confirm", title, message, ...opts, resolve }));

export const toast = (s: string) => pushToast?.(s);

export function DialogHost() {
  const [d, setD] = useState<DialogReq | null>(null);
  const [val, setVal] = useState("");
  const [t, setT] = useState<string | null>(null);
  useEffect(() => {
    pushDialog = (r) => {
      setD(r);
      if (r.kind === "prompt") setVal(r.value);
    };
    let timer: any;
    pushToast = (s) => {
      setT(s);
      clearTimeout(timer);
      timer = setTimeout(() => setT(null), 2200);
    };
  }, []);
  const close = (v: any) => {
    if (!d) return;
    (d.resolve as any)(v);
    setD(null);
  };
  return (
    <>
      {d && (
        <Modal
          title={d.title}
          onClose={() => close(d.kind === "prompt" ? null : false)}
          footer={
            <>
              <button className="btn" onClick={() => close(d.kind === "prompt" ? null : false)}>
                Cancel
              </button>
              <button
                className={`btn primary`}
                style={d.kind === "confirm" && d.danger ? { background: "var(--danger)", borderColor: "var(--danger)" } : undefined}
                onClick={() => close(d.kind === "prompt" ? val : true)}
              >
                {d.ok ?? "OK"}
              </button>
            </>
          }
        >
          <div className="modal-body">
            {d.kind === "prompt" ? (
              <input
                className="input"
                autoFocus
                value={val}
                placeholder={d.placeholder}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => setVal(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && close(val)}
              />
            ) : (
              <p style={{ margin: 0 }} className="muted">
                {d.message}
              </p>
            )}
          </div>
        </Modal>
      )}
      {t && <div className="toast">{t}</div>}
    </>
  );
}
