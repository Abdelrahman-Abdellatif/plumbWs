import { useEffect, useState } from "react";
import { HardDriveUpload, FolderSync } from "lucide-react";
import { db, importWorkspace } from "../lib/db";
import { chooseFolder, isDesktop } from "../lib/sync";
import { pickFile } from "../lib/util";
import { Logo } from "./Logo";
import { Modal, toast } from "./ui";

/** First start of the desktop app with no files: offer to bring work over from the browser version. */
export function DesktopWelcome() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!isDesktop) return;
    (async () => {
      // give the folder a moment to load existing work first
      await new Promise((r) => setTimeout(r, 1200));
      const seen = (await db.kv.get("desktopWelcomed"))?.value;
      if (!seen && (await db.files.count()) === 0) setShow(true);
    })();
  }, []);
  if (!show) return null;
  const done = () => (db.kv.put({ key: "desktopWelcomed", value: true }), setShow(false));
  return (
    <Modal title={<span className="row"><Logo size={22} /> Welcome to PlumbWS for desktop</span>} onClose={done}>
      <div className="modal-body">
        <p style={{ marginTop: 0 }}>Your work is now saved as real files on this computer (in <b>Documents/PlumbWS</b>, you can change this later).</p>
        <p className="muted">Used PlumbWS in the browser before? Bring your work over:</p>
        <ol className="muted sync-steps">
          <li>In the browser version, click <b>Backup &amp; import → Back up everything</b>.</li>
          <li>Click <b>Import backup file</b> below and pick the downloaded <code>plumbws-backup-….json</code>.</li>
        </ol>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <button
            className="btn primary"
            onClick={async () => {
              const f = await pickFile(".json,application/json");
              if (!f) return;
              try {
                await importWorkspace(JSON.parse(await f.text()), "merge");
                toast("Your work was imported");
                done();
              } catch (e: any) {
                toast(e.message);
              }
            }}
          >
            <HardDriveUpload size={15} /> Import backup file
          </button>
          <button className="btn" onClick={async () => (await chooseFolder()) !== "cancelled" && done()}>
            <FolderSync size={15} /> Use an existing sync folder…
          </button>
          <span className="spacer" />
          <button className="btn ghost" onClick={done}>Start fresh</button>
        </div>
      </div>
    </Modal>
  );
}
