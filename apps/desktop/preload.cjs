const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("swarm", {
  state: () => ipcRenderer.invoke("state"),
  action: (name, value) => ipcRenderer.invoke("action", { name, value }),
});
