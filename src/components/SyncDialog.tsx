import { useState } from "react";
import { Cloud, CloudOff, FolderSync, RefreshCw, Save, Unplug, AlertTriangle } from "lucide-react";
import { chooseFolder, disconnect, isDesktop, openFolder, pullIfNewer, reconnect, saveNow, syncSupported, useSync } from "../lib/sync";
import { FolderOpen } from "lucide-react";
import { timeAgo } from "../lib/util";
import { Modal, confirm, toast } from "./ui";

export function SyncDialog({ onClose }: { onClose: () => void }) {
  const s = useSync();
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<any>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e: any) {
      toast(e?.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={
        <span className="row">
          <FolderSync size={18} color="var(--accent)" /> Sync folder
        </span>
      }
      onClose={onClose}
    >
      <div className="modal-body">
        {isDesktop ? (
          <>
            <div className={`sync-box ${s.status === "error" ? "warn" : "ok"}`}>
              {s.status === "error" ? <CloudOff size={18} /> : <Cloud size={18} />}
              <div>
                <div>Your work is saved as files in</div>
                <b style={{ wordBreak: "break-all" }}>{s.folderName}</b>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  {s.status === "saving" ? "Saving…" : s.status === "error" ? `Could not save: ${s.error}` : s.lastSaved ? `Last saved ${timeAgo(s.lastSaved)}` : "Ready"}
                  {s.lastLoaded ? ` · updated from the folder ${timeAgo(s.lastLoaded)}` : ""}
                </div>
              </div>
            </div>
            <div className="row" style={{ flexWrap: "wrap", marginTop: 14 }}>
              <button className="btn primary" disabled={busy} onClick={() => run(async () => (await saveNow(), toast("Saved")))}>
                <Save size={15} /> Save now
              </button>
              <button className="btn" onClick={() => openFolder()}>
                <FolderOpen size={15} /> Open folder
              </button>
              <button
                className="btn"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const r = await chooseFolder();
                    if (r === "loaded") toast("Found existing work in that folder and merged it");
                    else if (r === "new") toast("PlumbWS now saves to the new folder");
                  })
                }
              >
                <FolderSync size={15} /> Change folder…
              </button>
              <button className="btn" disabled={busy} onClick={() => run(async () => toast((await pullIfNewer()) ? "Merged newer work from the folder" : "Already up to date"))}>
                <RefreshCw size={15} /> Check for changes
              </button>
            </div>
            <p className="faint" style={{ fontSize: 12, marginBottom: 0 }}>
              Inside: <code>PlumbWS-workspace.json</code> (everything), a readable <code>.md</code> copy of every document in{" "}
              <code>Notes (Markdown copies)</code>, and one backup per day for the last 7 days. To use your work on other computers, choose a folder that Google Drive,
              Dropbox or OneDrive syncs, and pick the same folder in PlumbWS on the other computer.
            </p>
          </>
        ) : !syncSupported ? (
          <div className="sync-box warn">
            <AlertTriangle size={18} />
            <div>
              This browser can't write to folders. Open PlumbWS in <b>Chrome</b>, <b>Edge</b> or <b>Brave</b> to use a sync folder.
              Until then, use <b>Backup &amp; import</b> to save a backup file by hand.
            </div>
          </div>
        ) : s.status === "off" ? (
          <>
            <p style={{ marginTop: 0 }}>
              PlumbWS will keep a copy of all your work in a folder you choose, and update it automatically a few seconds after every change.
            </p>
            <ol className="muted sync-steps">
              <li>
                Pick a folder that is synced to the cloud — for example a folder inside <b>Google Drive</b>, Dropbox or OneDrive.
              </li>
              <li>On your other computer, open PlumbWS and pick the <b>same</b> folder. Your work is merged in.</li>
              <li>After that, each computer picks up the other's changes when you switch back to the PlumbWS window.</li>
            </ol>
            <button className="btn primary" disabled={busy} onClick={() => run(async () => {
              const r = await chooseFolder();
              if (r === "loaded") toast("Found existing work in that folder and merged it");
              else if (r === "new") toast("Sync folder connected");
            })}>
              <FolderSync size={15} /> Choose sync folder…
            </button>
          </>
        ) : (
          <>
            <div className={`sync-box ${s.status === "error" || s.status === "needs-permission" ? "warn" : "ok"}`}>
              {s.status === "error" || s.status === "needs-permission" ? <CloudOff size={18} /> : <Cloud size={18} />}
              <div>
                <div>
                  Folder: <b>{s.folderName}</b>
                </div>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  {s.status === "needs-permission"
                    ? "The browser needs your OK again to use this folder."
                    : s.status === "saving"
                    ? "Saving…"
                    : s.status === "error"
                    ? `Could not save: ${s.error}`
                    : s.lastSaved
                    ? `Last saved ${timeAgo(s.lastSaved)}`
                    : "Connected"}
                  {s.lastLoaded ? ` · last updated from the folder ${timeAgo(s.lastLoaded)}` : ""}
                </div>
              </div>
            </div>
            <div className="row" style={{ flexWrap: "wrap", marginTop: 14 }}>
              {s.status === "needs-permission" ? (
                <button className="btn primary" disabled={busy} onClick={() => run(reconnect)}>
                  <RefreshCw size={15} /> Reconnect folder
                </button>
              ) : (
                <>
                  <button className="btn primary" disabled={busy} onClick={() => run(async () => (await saveNow(), toast("Saved to folder")))}>
                    <Save size={15} /> Save now
                  </button>
                  <button
                    className="btn"
                    disabled={busy}
                    onClick={() => run(async () => toast((await pullIfNewer()) ? "Merged newer work from the folder" : "Already up to date"))}
                  >
                    <RefreshCw size={15} /> Check for changes
                  </button>
                </>
              )}
              <span className="spacer" />
              <button
                className="btn ghost danger"
                onClick={async () =>
                  (await confirm("Stop syncing?", "Your work stays in this browser and in the folder; PlumbWS just stops updating the folder.", { ok: "Stop syncing" })) &&
                  disconnect()
                }
              >
                <Unplug size={15} /> Disconnect
              </button>
            </div>
            <p className="faint" style={{ fontSize: 12, marginBottom: 0 }}>
              Files saved: <code>PlumbWS-workspace.json</code> plus one copy per day (last 7 days) in <code>PlumbWS-daily-backups</code>. When the same file was
              changed on two computers, the most recently edited version wins. Deleting a file on one computer does not delete it on the other.
            </p>
          </>
        )}
      </div>
    </Modal>
  );
}

/** Small status line for the sidebar. */
export function SyncStatusLabel() {
  const s = useSync();
  if (isDesktop) {
    const color = s.status === "error" ? "var(--danger)" : s.status === "saving" ? "var(--accent)" : "#10b981";
    return (
      <span className="row" style={{ gap: 6 }}>
        <span className="dot" style={{ background: color }} />
        {s.status === "error" ? "Files: error" : s.status === "saving" ? "Saving files…" : "Saved to folder"}
      </span>
    );
  }
  const map: Record<string, [string, string]> = {
    off: ["Sync: off", "var(--text-3)"],
    unsupported: ["Sync: not available", "var(--text-3)"],
    "needs-permission": ["Sync: click to reconnect", "#f59e0b"],
    saving: ["Sync: saving…", "var(--accent)"],
    saved: ["Sync: up to date", "#10b981"],
    error: ["Sync: error", "var(--danger)"],
  };
  const [label, color] = map[s.status];
  return (
    <span className="row" style={{ gap: 6 }}>
      <span className="dot" style={{ background: color }} />
      {label}
    </span>
  );
}

/** Banner shown when the browser needs permission again (after a restart). */
export function SyncReconnectBanner() {
  const s = useSync();
  if (s.status !== "needs-permission") return null;
  return (
    <div className="sync-banner">
      <CloudOff size={15} /> Sync folder “{s.folderName}” is paused until you allow access again.
      <button className="btn primary" onClick={() => reconnect()}>
        Reconnect
      </button>
    </div>
  );
}
