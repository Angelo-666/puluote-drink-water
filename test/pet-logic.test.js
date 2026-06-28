// 历史核心逻辑测试，无框架，node 直接跑：node test/pet-logic.test.js
const assert = require("assert");
const L = require("../src/main/pet-logic");

let pass = 0;
function t(name, fn) { fn(); pass++; console.log("  ✓", name); }

t("dateKey 补零", () => {
  assert.equal(L.dateKey(new Date(2026, 5, 3)), "2026-06-03");
});

t("upsertHistory 覆盖同日、按日期排序", () => {
  let h = [{ date: "2026-06-20", ml: 500 }];
  h = L.upsertHistory(h, "2026-06-20", 1200);
  assert.equal(h.length, 1);
  assert.equal(h[0].ml, 1200);
});

t("upsertHistory 新增并保持升序", () => {
  let h = [{ date: "2026-06-20", ml: 500 }];
  h = L.upsertHistory(h, "2026-06-19", 800);
  assert.equal(h[0].date, "2026-06-19");
  assert.equal(h[1].date, "2026-06-20");
});

t("upsertHistory 裁掉超过 40 天的旧记录", () => {
  const old = L.dateKey(new Date(Date.now() - 60 * 86400000));
  const today = L.dateKey(new Date());
  let h = [{ date: old, ml: 999 }];
  h = L.upsertHistory(h, today, 100);
  assert.ok(!h.some((x) => x.date === old), "旧记录应被裁掉");
  assert.ok(h.some((x) => x.date === today));
});

t("recentDays 返回 n 天且空缺补 0", () => {
  const days = L.recentDays([{ date: L.dateKey(new Date()), ml: 2600 }], 30, 2500);
  assert.equal(days.length, 30);
  assert.equal(days[29].ml, 2600);
  assert.equal(days[29].goalMet, true);
  assert.equal(days[0].ml, 0);
  assert.equal(days[0].goalMet, false);
});

t("recentDays 用每天记录的目标算完成率，不受当前目标影响", () => {
  const today = L.dateKey(new Date());
  const days = L.recentDays([{ date: today, ml: 1500, goal: 3000 }], 30, 2500);
  const td = days[29];
  assert.equal(td.goal, 3000);
  assert.equal(td.goalMet, false);
  assert.ok(Math.abs(td.pct - 0.5) < 1e-9);
});

t("recentDays 缺当天目标时回落 fallback", () => {
  const today = L.dateKey(new Date());
  const days = L.recentDays([{ date: today, ml: 2600 }], 30, 2500);
  assert.equal(days[29].goal, 2500);
  assert.equal(days[29].goalMet, true);
});

console.log(`\n全部通过：${pass} 项`);
