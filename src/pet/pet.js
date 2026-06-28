const petEl = document.getElementById("pet");
const bubble = document.getElementById("bubble");
const stageEl = document.getElementById("stage");
const panel = document.getElementById("panel");
const presetRow = document.getElementById("presetRow");
const customRow = document.getElementById("customRow");
const customInput = document.getElementById("customInput");
const snoozeRow = document.getElementById("snoozeRow");
const toolbar = document.getElementById("toolbar");

const S = { todayMl: 0, goalMl: 2500, presets: [250, 500], sound: true, autoDismiss: 20, assets: {} };
let baseIsImg = false;
let idleSrc = null;
let panelOpen = false;
let bubbleTimer = null;
let idleTimer = null;
let reminderActive = false;
let urgeTimer = null;

// 各状态动画播放时长（webp 无限循环，到点切回 idle）
const PLAY_MS = { drink: 6000, call: 6000, idle2: 4000, idle3: 2600, sleep: 4000 };
const CSS_MAP = { drink: "anim-drink", call: "anim-wiggle", bob: "anim-bob", wiggle: "anim-wiggle", hop: "anim-hop" };

let toolbarTimer = null;
function showToolbar() {
  toolbar.classList.remove("hidden");
  toolbar.classList.add("shown");
  clearTimeout(toolbarTimer);
  toolbarTimer = setTimeout(() => toolbar.classList.remove("shown"), 6000);
}
function hideToolbar() {
  toolbar.classList.remove("shown");
  clearTimeout(toolbarTimer);
}

/* ---------- 渲染 ---------- */
function renderIdle() {
  if (idleSrc) { baseIsImg = true; petEl.innerHTML = `<img class="sprite-img" src="${idleSrc}">`; }
  else { baseIsImg = false; petEl.innerHTML = window.PET_SVG; }
}

function setForm() {
  idleSrc = S.assets.idle || S.assets.idle2 || null;
  renderIdle();
}

function clearAnim() {
  petEl.classList.remove("anim-bob", "anim-wiggle", "anim-hop", "anim-drink");
}

function playState(state, cb) {
  const file = S.assets[state];
  if (baseIsImg && file) {
    petEl.innerHTML = `<img class="sprite-img" src="${file}">`;
    setTimeout(() => { renderIdle(); cb && cb(); }, PLAY_MS[state] || 1800);
  } else {
    clearAnim();
    void petEl.offsetWidth;
    petEl.classList.add(CSS_MAP[state] || "anim-wiggle");
    const dur = state === "drink" ? 900 : 1600;
    setTimeout(() => { clearAnim(); cb && cb(); }, dur);
  }
}

/* ---------- 台词气泡 ---------- */
function say(text) {
  if (!text) return;
  bubble.textContent = text;
  bubble.classList.add("show");
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => bubble.classList.remove("show"), 3200);
}

/* ---------- 待机引擎 ---------- */
function scheduleIdle() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (!panelOpen) {
      if (S.assets.idle2 && Math.random() < 0.5) playState("idle2");
      else { const acts = ["bob", "wiggle", "hop"]; playState(acts[Math.floor(Math.random() * acts.length)]); }
      if (Math.random() < 0.6) say(window.pickLine("idle"));
    }
    scheduleIdle();
  }, 18000 + Math.random() * 27000);
}

/* ---------- 喝水面板 ---------- */
function buildPresets() {
  presetRow.innerHTML = "";
  (S.presets || [250, 500]).forEach((ml) => {
    const b = document.createElement("button");
    b.className = "pbtn primary";
    b.textContent = `喝 ${ml}ml`;
    b.addEventListener("click", () => doDrink(ml));
    presetRow.appendChild(b);
  });
  const c = document.createElement("button");
  c.className = "pbtn";
  c.textContent = "自定义";
  c.addEventListener("click", () => {
    customRow.classList.toggle("show");
    if (customRow.classList.contains("show")) { customInput.value = ""; customInput.focus(); }
  });
  presetRow.appendChild(c);
}

function openPanel(reminderMode) {
  panelOpen = true;
  buildPresets();
  customRow.classList.remove("show");
  snoozeRow.style.display = reminderMode ? "flex" : "none";
  hideToolbar();
  toolbar.classList.add("hidden");
  panel.classList.add("show");
}
function closePanel() {
  panelOpen = false;
  panel.classList.remove("show");
  customRow.classList.remove("show");
  toolbar.classList.remove("hidden");
}

/* ---------- 提醒模式：面板持久 + 循环招呼 + 催促台词，直到用户操作面板 ---------- */
function setCall() {
  if (S.assets.call) { baseIsImg = true; petEl.innerHTML = `<img class="sprite-img" src="${S.assets.call}">`; }
  else { clearAnim(); void petEl.offsetWidth; petEl.classList.add("anim-wiggle-loop"); }
}
function startReminder() {
  reminderActive = true;
  setCall();                 // 持续循环招呼动画
  say(window.pickLine("remind"));
  chimeSound();              // 提示音只响一次
  openPanel(true);           // 面板持久，不自动消失
  clearInterval(urgeTimer);
  urgeTimer = setInterval(() => { if (reminderActive) say(window.pickLine("urge")); }, 4500);
}
function stopReminder(revert) {
  reminderActive = false;
  clearInterval(urgeTimer); urgeTimer = null;
  petEl.classList.remove("anim-wiggle-loop");
  if (revert) renderIdle();
}

/* ---------- 喝水流程 ---------- */
async function doDrink(ml) {
  ml = Math.round(ml);
  if (!ml || ml <= 0) return;
  stopReminder(false); // 喝水动画接管画面，无需回到 idle
  closePanel();
  gulpSound();
  const res = await window.api.drink(ml);
  if (res) { S.todayMl = res.todayMl; S.goalMl = res.goalMl; }
  playState("drink", () => {
    say(window.pickLine("drink"));
    if (res && res.reachedGoal) setTimeout(() => say(window.pickLine("goal")), 1600);
  });
}

/* ---------- 合成音效 ---------- */
function withCtx(fn) {
  if (!S.sound) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    fn(ctx);
    setTimeout(() => ctx.close(), 1600);
  } catch {}
}
function chimeSound() {
  withCtx((ctx) => {
    [880, 1175].forEach((f, i) => tone(ctx, f, ctx.currentTime + i * 0.16, 0.35, 0.12, "sine"));
  });
}
function gulpSound() {
  withCtx((ctx) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine"; o.connect(g); g.connect(ctx.destination);
    const t = ctx.currentTime;
    o.frequency.setValueAtTime(420, t);
    o.frequency.exponentialRampToValueAtTime(160, t + 0.18);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.18, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.start(t); o.stop(t + 0.26);
  });
}
function tone(ctx, freq, t, dur, vol, type) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq; o.connect(g); g.connect(ctx.destination);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.start(t); o.stop(t + dur + 0.05);
}

/* ---------- 拖动 / 点击宠物 ---------- */
let dragging = false, dragMoved = false, startX = 0, startY = 0, winX = 0, winY = 0;
petEl.addEventListener("mousedown", (e) => {
  if (e.button !== 0) return;
  dragging = true; dragMoved = false;
  startX = e.screenX; startY = e.screenY;
  winX = window.screenX; winY = window.screenY;
});
window.addEventListener("mousemove", (e) => {
  if (!dragging) return;
  const dx = e.screenX - startX, dy = e.screenY - startY;
  if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragMoved = true;
  if (dragMoved) window.api.petMove(winX + dx, winY + dy);
});
window.addEventListener("mouseup", () => {
  if (!dragging) return;
  dragging = false;
  if (!dragMoved) onPetClick();
});
function onPetClick() {
  if (reminderActive) { say(window.pickLine("urge")); return; } // 提醒中点宠物不关面板，只催促
  if (panelOpen) { closePanel(); return; }
  playState("idle3");
  showToolbar();
}

/* ---------- 交互绑定 ---------- */
document.getElementById("tbDrink").addEventListener("click", () => openPanel(false));
document.getElementById("tbSettings").addEventListener("click", () => window.api.openSettings());
document.getElementById("tbHide").addEventListener("click", () => window.api.hidePet());
document.getElementById("snoozeBtn").addEventListener("click", () => { window.api.snooze(); stopReminder(true); closePanel(); say("好的，待会儿叫你"); });
document.getElementById("remCloseBtn").addEventListener("click", () => { stopReminder(true); closePanel(); });
document.getElementById("customOk").addEventListener("click", () => doDrink(parseInt(customInput.value, 10)));
customInput.addEventListener("keydown", (e) => { if (e.key === "Enter") doDrink(parseInt(customInput.value, 10)); });
stageEl.addEventListener("contextmenu", (e) => { e.preventDefault(); window.api.petContextMenu(); });

/* ---------- 主进程数据 ---------- */
function applyData(d) {
  if (!d) return;
  S.todayMl = d.todayMl ?? S.todayMl;
  S.goalMl = d.goalMl ?? S.goalMl;
  S.presets = d.presets ?? S.presets;
  S.sound = d.sound ?? S.sound;
  S.autoDismiss = d.autoDismiss ?? S.autoDismiss;
  if (d.assets) S.assets = d.assets;
}

window.api.onPetInit((d) => {
  applyData(d);
  setForm();
  buildPresets();
  scheduleIdle();
});
window.api.onPetState((d) => {
  applyData(d);
  if (d.assets && !panelOpen) setForm();
});
window.api.onPetReminder((d) => {
  applyData(d);
  startReminder();
});
window.api.onPetOpenDrink(() => openPanel(false));
