// PlumbWS desktop app (Electron main process).
// Serves the built app from ./dist over a private app:// address and gives the
// page a small, safe API to read/write files inside the user's data folder.
const { app, BrowserWindow, protocol, net, ipcMain, dialog, shell, Menu } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");

const DIST = path.join(__dirname, "..", "dist");
const SETTINGS = () => path.join(app.getPath("userData"), "desktop-settings.json");

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

if (!app.requestSingleInstanceLock()) app.quit();

/* ---------------- data folder ---------------- */
function readSettings() {
  try {
    return JSON.parse(fs.readFileSync(SETTINGS(), "utf8"));
  } catch {
    return {};
  }
}
function writeSettings(s) {
  fs.mkdirSync(path.dirname(SETTINGS()), { recursive: true });
  fs.writeFileSync(SETTINGS(), JSON.stringify(s, null, 2));
}
function dataDir() {
  const s = readSettings();
  const dir = s.dataDir || path.join(app.getPath("documents"), "PlumbWS");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
/** Resolves a relative path inside the data folder; refuses anything outside it. */
function inData(rel) {
  const base = path.resolve(dataDir());
  const full = path.resolve(base, String(rel));
  if (full !== base && !full.startsWith(base + path.sep)) throw new Error("Path outside the data folder");
  return full;
}

ipcMain.handle("data:getDir", () => dataDir());
ipcMain.handle("data:chooseDir", async (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showOpenDialog(win, {
    title: "Choose where PlumbWS keeps your files",
    defaultPath: dataDir(),
    properties: ["openDirectory", "createDirectory"],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  writeSettings({ ...readSettings(), dataDir: r.filePaths[0] });
  return dataDir();
});
ipcMain.handle("data:open", () => shell.openPath(dataDir()));
ipcMain.handle("fs:write", (_e, rel, text) => {
  const full = inData(rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  const tmp = full + ".tmp";
  fs.writeFileSync(tmp, text, "utf8");
  fs.renameSync(tmp, full); // atomic replace: never leaves a half-written file
  return true;
});
ipcMain.handle("fs:read", (_e, rel) => {
  try {
    const full = inData(rel);
    return { text: fs.readFileSync(full, "utf8"), modified: fs.statSync(full).mtimeMs };
  } catch {
    return null;
  }
});
ipcMain.handle("fs:stat", (_e, rel) => {
  try {
    return fs.statSync(inData(rel)).mtimeMs;
  } catch {
    return null;
  }
});
ipcMain.handle("fs:list", (_e, rel) => {
  try {
    return fs.readdirSync(inData(rel));
  } catch {
    return [];
  }
});
ipcMain.handle("fs:remove", (_e, rel) => {
  try {
    fs.rmSync(inData(rel), { force: true });
  } catch {}
  return true;
});

/* ---------------- window ---------------- */
function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 800,
    minHeight: 560,
    title: "PlumbWS",
    icon: path.join(__dirname, "..", "build", "icon.png"),
    backgroundColor: "#161616",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: true,
    },
  });
  // Open web links in the normal browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith("app://")) {
      e.preventDefault();
      if (/^https?:\/\//.test(url)) shell.openExternal(url);
    }
  });
  // Ask where to save exported files.
  win.webContents.session.on("will-download", (_e, item) => {
    item.setSaveDialogOptions({ defaultPath: path.join(app.getPath("downloads"), item.getFilename()) });
  });
  win.loadURL("app://plumbws/index.html");
  return win;
}

app.on("second-instance", () => {
  const w = BrowserWindow.getAllWindows()[0];
  if (w) {
    if (w.isMinimized()) w.restore();
    w.focus();
  }
});

app.whenReady().then(() => {
  protocol.handle("app", (req) => {
    const { pathname } = new URL(req.url);
    let file = path.join(DIST, decodeURIComponent(pathname));
    if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, "index.html");
    return net.fetch(pathToFileURL(file).toString());
  });
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { label: "File", submenu: [{ label: "Open data folder", click: () => shell.openPath(dataDir()) }, { type: "separator" }, { role: "quit" }] },
      { label: "Edit", submenu: [{ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }] },
      { label: "View", submenu: [{ role: "reload" }, { role: "toggleDevTools" }, { type: "separator" }, { role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" }, { type: "separator" }, { role: "togglefullscreen" }] },
    ])
  );
  createWindow();
});

app.on("window-all-closed", () => app.quit());
