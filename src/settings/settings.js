const $ = (id) => document.getElementById(id);
const RING_R = 38;
const RING_C = 2 * Math.PI * RING_R;

let current = { config: {}, stats: {}, days: [] };

function renderRing(ml, goal) {
  const pct = goal > 0 ? Math.min(1, ml / goal) : 0;
  const bar = $("rbar");
  bar.style.strokeDasharray = RING_C;
  bar.style.strokeDashoffset = RING_C * (1 - pct);
  $("ringMl").textContent = ml;
  $("ringOf").textContent = `/ ${goal}ml`;
}

function renderToday(ml, goal) {
  $("todayMl").textContent = ml;
  const sub = $("todaySub");
  const remain = goal - ml;
  if (remain <= 0) {
    sub.textContent = `今日目标 ${goal}ml · 已达标 🎉`;
    sub.classList.add("done");
  } else {
    sub.textContent = `今日目标 ${goal}ml · 还差 ${remain}ml`;
    sub.classList.remove("done");
  }
}

// 按"每日完成率"画：完成率 = 当天 ml ÷ 当天目标，目标取记录里的当天值。
function renderChart(days) {
  const svg = $("chart");
  const W = 400, H = 96, n = days.length || 30;
  const slot = W / n;
  const bw = slot * 0.62;
  const maxPct = Math.max(1.1, ...days.map((d) => d.pct || 0));
  const scale = maxPct * 1.05;
  const y = (p) => H - (Math.min(p, scale) / scale) * (H - 8);
  let html = "";
  const gy = y(1); // 100% 目标线
  html += `<line x1="0" y1="${gy.toFixed(1)}" x2="${W}" y2="${gy.toFixed(1)}" stroke="var(--color-accent)" stroke-width="1" stroke-dasharray="4 4" opacity="0.6"/>`;
  days.forEach((d, i) => {
    const h = Math.max(2, H - y(d.pct || 0));
    const x = i * slot + (slot - bw) / 2;
    const fill = d.goalMet ? "var(--color-accent)" : "var(--color-bg-tertiary)";
    const pctTxt = Math.round((d.pct || 0) * 100);
    html += `<rect x="${x.toFixed(1)}" y="${(H - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${fill}"><title>${d.date} · ${d.ml}/${d.goal}ml (${pctTxt}%)</title></rect>`;
  });
  svg.innerHTML = html;
}

function fillForm(c) {
  $("goal").value = c.dailyGoalMl;
  const p = c.presetAmounts || [250, 500];
  $("p1").value = p[0]; $("p2").value = p[1];
  $("interval").value = c.intervalMinutes;
  $("workStart").value = c.workStart;
  $("workEnd").value = c.workEnd;
  $("snooze").value = c.snoozeMinutes;
  $("autoDismiss").value = c.autoDismissSeconds;
  $("sound").checked = !!c.soundEnabled;
  $("autoLaunch").checked = !!c.autoLaunch;
}

function clampNum(v, min, max, dflt) {
  let n = parseInt(v, 10);
  if (isNaN(n)) n = dflt;
  return Math.max(min, Math.min(max, n));
}

function readForm() {
  return {
    dailyGoalMl: clampNum($("goal").value, 200, 8000, 2500),
    presetAmounts: [clampNum($("p1").value, 50, 2000, 250), clampNum($("p2").value, 50, 2000, 500)],
    intervalMinutes: clampNum($("interval").value, 1, 600, 60),
    workStart: $("workStart").value || "09:00",
    workEnd: $("workEnd").value || "22:00",
    snoozeMinutes: clampNum($("snooze").value, 1, 120, 10),
    autoDismissSeconds: clampNum($("autoDismiss").value, 5, 120, 20),
    soundEnabled: $("sound").checked,
    autoLaunch: $("autoLaunch").checked,
  };
}

function renderAll(d) {
  current = d;
  const ml = d.stats.ml || 0, goal = d.config.dailyGoalMl;
  renderRing(ml, goal);
  renderToday(ml, goal);
  renderChart(d.days || []);
}

window.api.onSettingsData((d) => { renderAll(d); fillForm(d.config); });
window.api.getSettings().then((d) => { renderAll(d); fillForm(d.config); });

$("saveBtn").addEventListener("click", () => {
  const cfg = readForm();
  window.api.saveSettings(cfg);
  current.config = { ...current.config, ...cfg };
  const ml = current.stats.ml || 0;
  renderRing(ml, cfg.dailyGoalMl);
  renderToday(ml, cfg.dailyGoalMl);
  renderChart(current.days || []);
  const tip = $("savedTip");
  tip.classList.add("show");
  setTimeout(() => tip.classList.remove("show"), 1800);
});

// 目标实时预览
$("goal").addEventListener("input", () => {
  const ml = current.stats.ml || 0, goal = clampNum($("goal").value, 200, 8000, 2500);
  renderRing(ml, goal);
  renderToday(ml, goal);
});

$("resetToday").addEventListener("click", () => window.api.resetToday());
$("resetPos").addEventListener("click", () => window.api.resetPetPos());
$("closeBtn").addEventListener("click", () => window.api.closeSettings());
