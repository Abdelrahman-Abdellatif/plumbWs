import { useState } from "react";
import { History, RotateCcw, Save, Trash2 } from "lucide-react";
import { db, type Version } from "../lib/db";
import { useLive } from "../lib/live";
import { restoreVersion, snapshot } from "../lib/versions";
import { timeAgo } from "../lib/util";
import { Modal, confirm, prompt, toast } from "./ui";

export function HistoryDialog(props: { fileId: string; beforeChange: () => Promise<void>; onRestored: () => void; onClose: () => void }) {
  const versions = useLive(() => db.versions.where("fileId").equals(props.fileId).reverse().sortBy("createdAt"), [props.fileId], [] as Version[]);
  const [sel, setSel] = useState<string | null>(null);
  const v = versions.find((x) => x.id === sel) ?? versions[0];

  return (
    <Modal title={<span className="row"><History size={17} color="var(--accent)" /> Version history</span>} wide onClose={props.onClose}>
      <div className="modal-body">
        <div className="row" style={{ marginBottom: 12 }}>
          <span className="muted" style={{ fontSize: 13 }}>PlumbWS saves a version automatically every 10 minutes while you work. Save a named version before big changes.</span>
          <span className="spacer" />
          <button
            className="btn primary"
            onClick={async () => {
              const label = await prompt("Name this version", "", { placeholder: "e.g. Before rewriting chapter 2", ok: "Save version" });
              if (label === null) return;
              await props.beforeChange();
              await snapshot(props.fileId, label.trim() || "Saved version");
              toast("Version saved");
            }}
          >
            <Save size={14} /> Save version now
          </button>
        </div>
        {!versions.length ? (
          <p className="faint">No versions yet. They appear as you edit this file.</p>
        ) : (
          <div className="history">
            <div className="history-list">
              {versions.map((x) => (
                <button key={x.id} className={`history-item ${v?.id === x.id ? "on" : ""}`} onClick={() => setSel(x.id)}>
                  <b>{x.label || "Automatic save"}</b>
                  <span>{new Date(x.createdAt).toLocaleString()} · {timeAgo(x.createdAt)}</span>
                </button>
              ))}
            </div>
            {v && (
              <div className="history-preview">
                <div className="row">
                  <b>{v.title}</b>
                  <span className="spacer" />
                  <button className="btn ghost icon" title="Delete this version" onClick={() => db.versions.delete(v.id)}>
                    <Trash2 size={14} />
                  </button>
                  <button
                    className="btn primary"
                    onClick={async () => {
                      if (!(await confirm("Restore this version?", "The file will go back to this version. Your current state is saved as a version first, so you can undo this.", { ok: "Restore" })))
                        return;
                      await props.beforeChange();
                      await restoreVersion(v);
                      toast("Version restored");
                      props.onRestored();
                    }}
                  >
                    <RotateCcw size={14} /> Restore
                  </button>
                </div>
                <div className="faint" style={{ fontSize: 12, margin: "6px 0 10px" }}>
                  {v.canvas.elements.length} canvas items · {v.diagrams.length} diagrams
                </div>
                <div className="history-text">{v.excerpt || <i className="faint">Empty document</i>}</div>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
