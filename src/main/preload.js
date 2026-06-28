const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("api", {
  // 宠物窗口
  onPetInit: (cb) => ipcRenderer.on("pet-init", (_e, d) => cb(d)),
  onPetState: (cb) => ipcRenderer.on("pet-state", (_e, d) => cb(d)),
  onPetReminder: (cb) => ipcRenderer.on("pet-reminder", (_e, d) => cb(d)),
  onPetOpenDrink: (cb) => ipcRenderer.on("pet-open-drink", () => cb()),
  drink: (ml) => ipcRenderer.invoke("pet-drink", ml),
  snooze: () => ipcRenderer.send("pet-snooze"),
  hidePet: () => ipcRenderer.send("pet-hide"),
  petContextMenu: () => ipcRenderer.send("pet-context-menu"),
  petMove: (x, y) => ipcRenderer.send("pet-move", { x, y }),
  openSettings: () => ipcRenderer.send("open-settings"),

  // 设置窗口
  onSettingsData: (cb) => ipcRenderer.on("settings-data", (_e, d) => cb(d)),
  getSettings: () => ipcRenderer.invoke("get-settings"),
  saveSettings: (cfg) => ipcRenderer.send("save-settings", cfg),
  resetToday: () => ipcRenderer.send("reset-today"),
  resetPetPos: () => ipcRenderer.send("reset-pet-pos"),
  closeSettings: () => ipcRenderer.send("close-settings"),
});
