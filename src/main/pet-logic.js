// 历史记录的纯函数，不碰 fs / electron，便于单测。

function pad(n) {
  return String(n).padStart(2, "0");
}

function dateKey(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseDate(s) {
  if (!s) return null;
  const parts = String(s).split("-").map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

// 把今日记录写入/更新历史，并裁掉超过 keepDays 天的旧记录。返回新数组（不改原数组）。
// 每条记录存当天的 ml 与当天目标 goal，使历史不受日后改目标影响。
function upsertHistory(history, todayKey, ml, goalMl, keepDays = 40) {
  const list = (history || []).filter((h) => h && h.date);
  const idx = list.findIndex((h) => h.date === todayKey);
  if (idx >= 0) list[idx] = { date: todayKey, ml, goal: goalMl };
  else list.push({ date: todayKey, ml, goal: goalMl });
  list.sort((a, b) => (a.date < b.date ? -1 : 1));
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - keepDays);
  const cutKey = dateKey(cutoff);
  return list.filter((h) => h.date >= cutKey);
}

// 取最近 n 天（含空缺补 0），用于完成率图表。
// 完成率按"当天 ml ÷ 当天目标"算，目标取记录里的当天值，缺失回落 fallbackGoal。
// 返回 [{date, ml, goal, pct, goalMet}] 升序。
function recentDays(history, n, fallbackGoal, refDate = new Date()) {
  const map = new Map((history || []).map((h) => [h.date, h]));
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(refDate);
    d.setDate(d.getDate() - i);
    const key = dateKey(d);
    const rec = map.get(key);
    const ml = rec ? rec.ml || 0 : 0;
    const goal = (rec && rec.goal) || fallbackGoal || 1;
    const pct = goal > 0 ? ml / goal : 0;
    out.push({ date: key, ml, goal, pct, goalMet: ml >= goal });
  }
  return out;
}

module.exports = { dateKey, parseDate, upsertHistory, recentDays };
