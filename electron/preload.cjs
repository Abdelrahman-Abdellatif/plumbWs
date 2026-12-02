// Exposes a tiny, safe API to the page. Every path is relative to the data folder.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("plumbDesktop", {
  isDesktop: true,
  getDataDir: () => ipcRenderer.invoke("data:getDir"),
  chooseDataDir: () => ipcRenderer.invoke("data:chooseDir"),
  openDataDir: () => ipcRenderer.invoke("data:open"),
  write: (rel, text) => ipcRenderer.invoke("fs:write", rel, text),
  read: (rel) => ipcRenderer.invoke("fs:read", rel),
  list: (rel) => ipcRenderer.invoke("fs:list", rel),
  remove: (rel) => ipcRenderer.invoke("fs:remove", rel),
  stat: (rel) => ipcRenderer.invoke("fs:stat", rel),
});
