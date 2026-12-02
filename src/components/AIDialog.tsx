import { useEffect, useState } from "react";
import { Sparkles, Settings2, Loader2, CheckCircle2 } from "lucide-react";
import { DIAGRAM_TYPES, renderDiagram } from "../dsl";
import type { DiagramType } from "../lib/db";
import { CLAUDE_MODELS, DOC_ACTIONS, aiDiagram, aiDocAction, aiReady, loadAI, ollamaModels, saveAI, type AISettings, type DocAction } from "../lib/ai";
import { Modal, toast } from "./ui";

export function AISettingsPanel({ onDone }: { onDone?: () => void }) {
  const [s, setS] = useState<AISettings>(loadAI);
  const [models, setModels] = useState<string[] | null>(null);
  const [err, setErr] = useState("");
  const up = (p: Partial<AISettings>) => setS({ ...s, ...p });

  const check = async () => {
    setErr("");
    try {
      const m = await ollamaModels(s.ollamaUrl);
      setModels(m);
      if (m.length && !m.includes(s.ollamaModel)) up({ ollamaModel: m[0] });
      if (!m.length) setErr("Ollama is running but has no models. In a terminal run: ollama pull llama3.2");
    } catch {
      setModels(null);
      setErr("Could not reach Ollama at that address. Install it from ollama.com, then run: ollama serve");
    }
  };
  useEffect(() => {
    if (s.provider === "ollama") check();
  }, [s.provider]);

  return (
    <div className="form">
      <div className="seg" style={{ marginBottom: 14 }}>
        {(["off", "ollama", "claude"] as const).map((p) => (
          <button key={p} className={s.provider === p ? "on" : ""} onClick={() => up({ provider: p })}>
            {p === "off" ? "Off" : p === "ollama" ? "Ollama (offline, free)" : "Claude (online, API key)"}
          </button>
        ))}
      </div>
      {s.provider === "off" && <p className="muted">AI features are off. Everything else in PlumbWS works without AI.</p>}
      {s.provider === "ollama" && (
        <>
          <p className="muted" style={{ marginTop: 0 }}>
            Ollama runs AI models on this computer — free, private and offline. Install it from <b>ollama.com</b>, then download a model, e.g.
            <code> ollama pull llama3.2</code>.
          </p>
          <label>
            Ollama address
            <div className="row">
              <input className="input" value={s.ollamaUrl} onChange={(e) => up({ ollamaUrl: e.target.value })} />
              <button className="btn" onClick={check}>Check</button>
            </div>
          </label>
          <label>
            Model
            {models && models.length ? (
              <select className="input" value={s.ollamaModel} onChange={(e) => up({ ollamaModel: e.target.value })}>
                {models.map((m) => <option key={m}>{m}</option>)}
              </select>
            ) : (
              <input className="input" placeholder="e.g. llama3.2" value={s.ollamaModel} onChange={(e) => up({ ollamaModel: e.target.value })} />
            )}
          </label>
          {models && models.length > 0 && <div className="row" style={{ color: "#10b981", fontSize: 13 }}><CheckCircle2 size={15} /> Ollama is running</div>}
        </>
      )}
      {s.provider === "claude" && (
        <>
          <p className="muted" style={{ marginTop: 0 }}>
            Uses Anthropic's Claude with your own API key (create one at <b>console.anthropic.com</b>). Text you send to AI goes to Anthropic; each request costs a
            little. The key is stored only on this computer.
          </p>
          <label>
            API key
            <input className="input" type="password" autoComplete="off" placeholder="sk-ant-…" value={s.claudeKey} onChange={(e) => up({ claudeKey: e.target.value.trim() })} />
          </label>
          <label>
            Model
            <select className="input" value={s.claudeModel} onChange={(e) => up({ claudeModel: e.target.value })}>
              {CLAUDE_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </label>
        </>
      )}
      {err && <p style={{ color: "var(--danger)", fontSize: 13 }}>{err}</p>}
      <div className="row" style={{ justifyContent: "flex-end", marginTop: 8 }}>
        <button className="btn primary" onClick={() => (saveAI(s), toast("AI settings saved"), onDone?.())}>Save</button>
      </div>
    </div>
  );
}

export function AISettingsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal title={<span className="row"><Settings2 size={17} color="var(--accent)" /> AI settings</span>} onClose={onClose}>
      <div className="modal-body"><AISettingsPanel onDone={onClose} /></div>
    </Modal>
  );
}

/** The AI helper inside a file: make diagrams from text, and work on the document. */
export function AIDialog(props: {
  onClose: () => void;
  getText: () => { text: string; fromSelection: boolean };
  onInsertText: (text: string) => void;
  onCreateDiagram: (type: DiagramType, code: string) => void;
}) {
  const [tab, setTab] = useState<"diagram" | "doc" | "settings">(aiReady() ? "diagram" : "settings");
  const [type, setType] = useState<DiagramType>("flowchart");
  const [desc, setDesc] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const src = props.getText();

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setErr("");
    try {
      await fn();
    } catch (e: any) {
      setErr(e?.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={<span className="row"><Sparkles size={17} color="var(--accent)" /> AI helper</span>} wide onClose={props.onClose}>
      <div className="modal-body">
        <div className="seg" style={{ marginBottom: 14 }}>
          <button className={tab === "diagram" ? "on" : ""} onClick={() => setTab("diagram")}>Diagram from text</button>
          <button className={tab === "doc" ? "on" : ""} onClick={() => setTab("doc")}>Work on my notes</button>
          <button className={tab === "settings" ? "on" : ""} onClick={() => setTab("settings")}><Settings2 size={13} /> Settings</button>
        </div>

        {tab === "settings" && <AISettingsPanel onDone={() => setTab("diagram")} />}

        {tab === "diagram" && (
          <div className="form">
            <label>
              Diagram type
              <select className="input" value={type} onChange={(e) => setType(e.target.value as DiagramType)}>
                {DIAGRAM_TYPES.map((t) => <option key={t.type} value={t.type}>{t.label} — {t.desc}</option>)}
              </select>
            </label>
            <label>
              Describe what to draw
              <textarea
                className="input"
                rows={4}
                style={{ height: "auto", padding: 8 }}
                placeholder="e.g. How a student registers for a course: login, choose course, pay, confirmation email…"
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
              />
            </label>
            {result && !renderDiagram(type, result).error && (
              <div className="export-preview" dangerouslySetInnerHTML={{ __html: renderDiagram(type, result).svg }} />
            )}
            <div className="row" style={{ justifyContent: "flex-end" }}>
              {result && (
                <button className="btn primary" onClick={() => (props.onCreateDiagram(type, result), props.onClose())}>
                  Add to canvas
                </button>
              )}
              <button className={`btn ${result ? "" : "primary"}`} disabled={busy || !desc.trim() || !aiReady()} onClick={() => run(async () => setResult(await aiDiagram(type, desc)))}>
                {busy ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />} {result ? "Try again" : "Generate"}
              </button>
            </div>
          </div>
        )}

        {tab === "doc" && (
          <div>
            <p className="muted" style={{ marginTop: 0 }}>
              Using {src.fromSelection ? "the text you selected" : "the whole document"} ({src.text.length.toLocaleString()} characters).
              {!src.fromSelection && " Select some text first to work on just that part."}
            </p>
            <div className="ai-actions">
              {DOC_ACTIONS.map((a) => (
                <button
                  key={a.id}
                  className="tpl"
                  disabled={busy || !src.text.trim() || !aiReady()}
                  onClick={() => run(async () => setResult(await aiDocAction(a.id as DocAction, src.text)))}
                >
                  <div><b>{a.label}</b><span>{a.hint}</span></div>
                </button>
              ))}
            </div>
            {busy && <div className="row muted" style={{ marginTop: 12 }}><Loader2 size={15} className="spin" /> Thinking…</div>}
            {result && !busy && (
              <>
                <pre className="ai-result">{result}</pre>
                <div className="row" style={{ justifyContent: "flex-end" }}>
                  <button className="btn" onClick={() => (navigator.clipboard.writeText(result), toast("Copied"))}>Copy</button>
                  <button className="btn primary" onClick={() => (props.onInsertText(result), props.onClose())}>Insert into document</button>
                </div>
              </>
            )}
          </div>
        )}
        {!aiReady() && tab !== "settings" && <p className="muted">Set up AI first in the <b>Settings</b> tab.</p>}
        {err && <p style={{ color: "var(--danger)", fontSize: 13 }}>{err}</p>}
      </div>
    </Modal>
  );
}
