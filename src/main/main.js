const { app, BrowserWindow, Tray, Menu, ipcMain, screen, nativeImage } = require("electron");
const path = require("path");
const fs = require("fs");
const { pathToFileURL } = require("url");
const L = require("./pet-logic");

const ICON_PATH = path.join(__dirname, "..", "..", "assets", "icon.png");
const PET_ASSET_DIR = path.join(__dirname, "..", "..", "assets", "pet");
const CONFIG_PATH = path.join(app.getPath("userData"), "config.json");

const DEFAULT_CONFIG = {
  dailyGoalMl: 2500,
  presetAmounts: [250, 500],
  intervalMinutes: 60,
  workStart: "09:00",
  workEnd: "22:00",
  snoozeMinutes: 10,
  soundEnabled: true,
  autoLaunch: false,
  autoDismissSeconds: 20,
  petHidden: false,
  petPos: null,
};

let config = { ...DEFAULT_CONFIG };
let stats = { date: L.dateKey(new Date()), ml: 0 };
let history = [];

let tray = null;
let petWin = null;
let settingsWin = null;
let timer = null;
let nextFireAt = null;
let paused = false;
let savePosTimer = null;

/* ---------- 配置读写 + 迁移 ---------- */
function loadConfig() {
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8"));
    const isOld = raw.stats && raw.stats.count !== undefined && raw.stats.ml === undefined;
    config = { ...DEFAULT_CONFIG, ...(raw.config || {}) };
    history = Array.isArray(raw.history) ? raw.history : [];
    const today = L.dateKey(new Date());
    if (isOld) {
      // 旧版按杯计数：1 杯折 250ml
      const ml = (raw.stats.count || 0) * 250;
      stats = { date: today, ml: raw.stats.date === today ? ml : 0 };
      if (raw.stats.date === today) history = L.upsertHistory(history, today, ml, config.dailyGoalMl);
      delete config.dailyGoal; // 清掉旧字段
    } else if (raw.stats && raw.stats.date === today) {
      stats = { date: today, ml: raw.stats.ml || 0 };
    } else {
      stats = { date: today, ml: 0 };
    }
  } catch {
    config = { ...DEFAULT_CONFIG };
    stats = { date: L.dateKey(new Date()), ml: 0 };
    history = [];
  }
  // 确保今日有历史条目
  history = L.upsertHistory(history, stats.date, stats.ml, config.dailyGoalMl);
  delete config.shownStage; // 旧版进化字段，单形态版不再使用
}

function saveConfig() {
  try {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify({ config, stats, history }, null, 2), "utf-8");
  } catch (e) {
    console.error("保存配置失败", e);
  }
}

function rollDateIfNeeded() {
  const today = L.dateKey(new Date());
  if (stats.date !== today) {
    stats = { date: today, ml: 0 };
    history = L.upsertHistory(history, today, 0, config.dailyGoalMl);
    saveConfig();
    broadcastPetState();
    pushSettings();
  }
}

/* ---------- 喝水 ---------- */
function recordDrink(ml) {
  rollDateIfNeeded();
  const amt = Math.max(0, Math.round(ml || 0));
  if (!amt) return { todayMl: stats.ml, goalMl: config.dailyGoalMl, reachedGoal: stats.ml >= config.dailyGoalMl };
  stats.ml += amt;
  history = L.upsertHistory(history, stats.date, stats.ml, config.dailyGoalMl);
  saveConfig();
  refreshTray();
  pushSettings();
  return { todayMl: stats.ml, goalMl: config.dailyGoalMl, reachedGoal: stats.ml >= config.dailyGoalMl };
}

/* ---------- 时间 / 调度 ---------- */
function parseHM(s) {
  const [h, m] = String(s).split(":").map(Number);
  return { h: h || 0, m: m || 0 };
}
function withinWorkHours(d = new Date()) {
  const s = parseHM(config.workStart), e = parseHM(config.workEnd);
  const cur = d.getHours() * 60 + d.getMinutes();
  const sm = s.h * 60 + s.m, em = e.h * 60 + e.m;
  return sm <= em ? cur >= sm && cur <= em : cur >= sm || cur <= em;
}
function computeNextFire(fromMs) {
  let t = fromMs + config.intervalMinutes * 60 * 1000;
  if (withinWorkHours(new Date(t))) return t;
  const s = parseHM(config.workStart);
  const c = new Date(t);
  c.setHours(s.h, s.m, 0, 0);
  if (c.getTime() <= t) c.setDate(c.getDate() + 1);
  return c.getTime();
}
function scheduleNext(fromMs = Date.now()) {
  if (timer) clearTimeout(timer);
  if (paused) { nextFireAt = null; refreshTray(); return; }
  nextFireAt = computeNextFire(fromMs);
  timer = setTimeout(() => { rollDateIfNeeded(); triggerReminder(); scheduleNext(Date.now()); },
    Math.max(1000, nextFireAt - Date.now()));
  refreshTray();
}
function snooze() {
  if (timer) clearTimeout(timer);
  nextFireAt = Date.now() + config.snoozeMinutes * 60 * 1000;
  timer = setTimeout(() => { rollDateIfNeeded(); triggerReminder(); scheduleNext(Date.now()); },
    Math.max(1000, nextFireAt - Date.now()));
  refreshTray();
}

function triggerReminder() {
  showPet();
  if (petWin && !petWin.isDestroyed()) petWin.webContents.send("pet-reminder", petInitPayload());
}

/* ---------- 宠物素材（单形态，扫描扁平目录） ---------- */
function buildPetAssets() {
  const states = ["idle", "idle2", "idle3", "sleep", "drink", "call"];
  const exts = ["webp", "gif", "apng", "png"];
  const m = {};
  for (const st of states) {
    let found = null;
    for (const e of exts) {
      const p = path.join(PET_ASSET_DIR, `${st}.${e}`);
      if (fs.existsSync(p)) { found = pathToFileURL(p).href; break; }
    }
    m[st] = found;
  }
  return m;
}

function petInitPayload() {
  return {
    todayMl: stats.ml,
    goalMl: config.dailyGoalMl,
    presets: config.presetAmounts,
    sound: config.soundEnabled,
    autoDismiss: config.autoDismissSeconds,
    assets: buildPetAssets(),
  };
}

function broadcastPetState() {
  if (petWin && !petWin.isDestroyed()) petWin.webContents.send("pet-state", petInitPayload());
}

/* ---------- 宠物窗口 ---------- */
function defaultPetPos(W, H) {
  const d = screen.getPrimaryDisplay();
  return { x: d.workArea.x + d.workArea.width - W - 24, y: d.workArea.y + d.workArea.height - H - 12 };
}

function createPet() {
  const W = 300, H = 440;
  let pos = config.petPos;
  if (!pos || typeof pos.x !== "number") pos = defaultPetPos(W, H);
  else {
    // 钳制到工作区内（窗口尺寸变化后旧坐标可能超出屏幕）
    const wa = screen.getPrimaryDisplay().workArea;
    pos = {
      x: Math.min(Math.max(pos.x, wa.x), wa.x + wa.width - W),
      y: Math.min(Math.max(pos.y, wa.y), wa.y + wa.height - H),
    };
  }
  petWin = new BrowserWindow({
    width: W, height: H, x: pos.x, y: pos.y,
    frame: false, transparent: true, resizable: false,
    skipTaskbar: true, alwaysOnTop: true, hasShadow: false,
    show: !config.petHidden,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true, nodeIntegration: false,
    },
  });
  petWin.setAlwaysOnTop(true, "floating");
  petWin.loadFile(path.join(__dirname, "..", "pet", "pet.html"));
  petWin.once("ready-to-show", () => {
    petWin.webContents.send("pet-init", petInitPayload());
  });
  petWin.on("moved", () => {
    if (savePosTimer) clearTimeout(savePosTimer);
    savePosTimer = setTimeout(() => {
      const b = petWin.getBounds();
      config.petPos = { x: b.x, y: b.y };
      saveConfig();
    }, 400);
  });
  petWin.on("closed", () => { petWin = null; });
}

function showPet() {
  config.petHidden = false;
  if (!petWin || petWin.isDestroyed()) createPet();
  else petWin.show();
  saveConfig();
  refreshTray();
}
function hidePet() {
  config.petHidden = true;
  if (petWin && !petWin.isDestroyed()) petWin.hide();
  saveConfig();
  refreshTray();
}

/* ---------- 设置窗口 ---------- */
function openSettings() {
  if (settingsWin && !settingsWin.isDestroyed()) { settingsWin.show(); settingsWin.focus(); return; }
  settingsWin = new BrowserWindow({
    width: 480, height: 720, frame: false, transparent: true, resizable: false,
    skipTaskbar: false, title: "普罗特爱喝水 · 设置", backgroundColor: "#00000000",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true, nodeIntegration: false,
    },
  });
  settingsWin.loadFile(path.join(__dirname, "..", "settings", "settings.html"));
  settingsWin.once("ready-to-show", () => pushSettings());
  settingsWin.on("closed", () => { settingsWin = null; });
}

function settingsPayload() {
  return {
    config,
    stats,
    days: L.recentDays(history, 30, config.dailyGoalMl),
  };
}
function pushSettings() {
  if (settingsWin && !settingsWin.isDestroyed()) settingsWin.webContents.send("settings-data", settingsPayload());
}

/* ---------- 托盘 ---------- */
function refreshTray() {
  if (!tray) return;
  const next = paused ? "已暂停" : nextFireAt
    ? new Date(nextFireAt).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" }) : "—";
  tray.setToolTip(`普罗特爱喝水\n今日 ${stats.ml}/${config.dailyGoalMl} ml · 下次 ${next}`);
  buildTrayMenu();
}
function buildTrayMenu() {
  const menu = Menu.buildFromTemplate([
    { label: `今日 ${stats.ml} / ${config.dailyGoalMl} ml`, enabled: false },
    { type: "separator" },
    { label: "现在喝水", click: () => { showPet(); if (petWin) petWin.webContents.send("pet-open-drink"); } },
    { label: config.petHidden ? "显示宠物" : "隐藏宠物", click: () => { config.petHidden ? showPet() : hidePet(); } },
    { label: paused ? "继续提醒" : "暂停提醒", click: () => { paused = !paused; paused ? (timer && clearTimeout(timer)) : scheduleNext(Date.now()); refreshTray(); } },
    { type: "separator" },
    { label: "设置…", click: () => openSettings() },
    { label: "退出", click: () => { app.isQuitting = true; app.quit(); } },
  ]);
  tray.setContextMenu(menu);
}

/* ---------- IPC ---------- */
ipcMain.handle("pet-drink", (_e, ml) => recordDrink(ml));
ipcMain.on("pet-snooze", () => snooze());
ipcMain.on("pet-hide", () => hidePet());
ipcMain.on("pet-context-menu", () => { if (tray) tray.popUpContextMenu(); });
ipcMain.on("pet-move", (_e, p) => {
  if (!petWin || petWin.isDestroyed() || !p) return;
  petWin.setPosition(Math.round(p.x), Math.round(p.y));
  if (savePosTimer) clearTimeout(savePosTimer);
  savePosTimer = setTimeout(() => {
    const b = petWin.getBounds();
    config.petPos = { x: b.x, y: b.y };
    saveConfig();
  }, 400);
});
ipcMain.on("open-settings", () => openSettings());

ipcMain.handle("get-settings", () => settingsPayload());
ipcMain.on("save-settings", (_e, cfg) => {
  config = { ...config, ...cfg };
  applyAutoLaunch();
  saveConfig();
  scheduleNext(Date.now());
  refreshTray();
  broadcastPetState();
  pushSettings();
});
ipcMain.on("reset-today", () => {
  stats.ml = 0;
  history = L.upsertHistory(history, stats.date, 0, config.dailyGoalMl);
  saveConfig();
  refreshTray();
  broadcastPetState();
  pushSettings();
});
ipcMain.on("reset-pet-pos", () => {
  config.petPos = null;
  saveConfig();
  if (petWin && !petWin.isDestroyed()) {
    const b = petWin.getBounds();
    const p = defaultPetPos(b.width, b.height);
    petWin.setPosition(p.x, p.y);
  }
});
ipcMain.on("close-settings", () => { if (settingsWin && !settingsWin.isDestroyed()) settingsWin.close(); });

function applyAutoLaunch() {
  try { app.setLoginItemSettings({ openAtLogin: !!config.autoLaunch }); }
  catch (e) { console.error("设置开机自启失败", e); }
}

/* ---------- 生命周期 ---------- */
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => { showPet(); openSettings(); });

  app.whenReady().then(() => {
    loadConfig();
    const img = nativeImage.createFromPath(ICON_PATH).resize({ width: 18, height: 18 });
    tray = new Tray(img);
    tray.on("double-click", () => openSettings());
    refreshTray();
    applyAutoLaunch();
    createPet();
    scheduleNext(Date.now());
    setInterval(rollDateIfNeeded, 5 * 60 * 1000);

    if (process.env.WR_DEBUG === "1") {
      // 调试：构造数据 + 截图
      stats.ml = 1500;
      history = L.upsertHistory(history, stats.date, stats.ml, config.dailyGoalMl);
      setTimeout(() => { broadcastPetState(); openSettings(); if (petWin) petWin.webContents.send("pet-open-drink"); }, 700);
      setTimeout(async () => {
        try {
          const dir = path.join(__dirname, "..", "..", ".debug");
          fs.mkdirSync(dir, { recursive: true });
          if (petWin && !petWin.isDestroyed()) fs.writeFileSync(path.join(dir, "pet.png"), (await petWin.webContents.capturePage()).toPNG());
          if (settingsWin && !settingsWin.isDestroyed()) {
            settingsWin.show(); settingsWin.focus();
            await new Promise((r) => setTimeout(r, 400));
            const img = await settingsWin.webContents.capturePage();
            fs.writeFileSync(path.join(dir, "settings.png"), img.toPNG());
          }
          console.log("DEBUG_CAPTURE_DONE");
        } catch (e) { console.error("capture failed", e); }
      }, 3000);
    }
  });

  app.on("window-all-closed", () => {});
}
