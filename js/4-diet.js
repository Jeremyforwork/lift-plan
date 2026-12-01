'use strict';
// 饮食与体重逻辑
const SUPP_LIST = [['whey', '🥤', '蛋白粉', '1 勺，水冲小口慢喝'], ['creatine', '⚪', '肌酸', '5 g，可以放进蛋白粉里'], ['multi', '💊', '多维生素', '1 片，随餐吃']];
function suppRec(d) { return S.supps[d] || {}; }
function suppLeft(d) { const r = suppRec(d); return SUPP_LIST.filter(([k]) => !r[k]); }
function suppButtons(d) {
  const r = suppRec(d);
  return SUPP_LIST.map(([k, ic, n, tip]) => `<button class="supp-btn ${r[k] ? 'on' : ''}" data-act="supp" data-d="${d}" data-k="${k}">
    <span class="si">${r[k] ? '✅' : ic}</span><span class="grow"><b>${n}</b><br><span class="st">${r[k] ? '已吃' : tip}</span></span></button>`).join('');
}
function suppCard(d, big) {
  const left = suppLeft(d);
  if (!left.length) return `<div class="card supp-done">✅ 今天的蛋白粉、肌酸、多维生素都吃了</div>`;
  return `<div class="card supp-card ${big ? 'big' : ''}"><div class="row between"><b>${big ? '🔔 练完了，现在吃这些' : '今日补剂'}</b><span>${SUPP_LIST.length - left.length} / ${SUPP_LIST.length}</span></div>
    <div class="supp-grid">${suppButtons(d)}</div>
    <button class="btn block supp-all" data-act="supp-all" data-d="${d}">全部吃了 ✓</button></div>`;
}
function ensureDiet(d) {
  if (!S.diet[d]) S.diet[d] = { checks: {}, items: [] };
  return S.diet[d];
}
function cleanDiet(d) {
  const r = S.diet[d];
  if (r && !r.items.length && !Object.values(r.checks).some(Boolean)) delete S.diet[d];
}
function dietItems(d) { return (S.diet[d] && S.diet[d].items) || []; }
function dietTotals(d, meal) {
  let k = 0, p = 0;
  dietItems(d).forEach(it => { if (!meal || it.meal === meal) { k += it.kcal * it.qty; p += it.p * it.qty; } });
  return { kcal: Math.round(k), p: Math.round(p) };
}
function checkCount(d) { const r = S.diet[d]; return r ? CHECKS.filter(([k]) => r.checks[k]).length : 0; }
// 日历上的饮食标记：记了食物就按热量和蛋白判断，否则看打卡
function dietStatus(d) {
  if (dietItems(d).length) {
    const t = dietTotals(d);
    const ok = t.kcal >= S.settings.kcal * 0.9 && t.p >= 120;
    return { ok, label: `${(t.kcal / 1000).toFixed(1)}k`, long: `${t.kcal} kcal · 蛋白 ${t.p} g` };
  }
  const c = checkCount(d);
  if (!c) return null;
  return { ok: c >= 5, label: `${c}/6`, long: `打卡 ${c}/6` };
}
function foodById(id) { return FOOD[id] || S.foods.find(f => f.id === id); }
function addFood(d, meal, f, qty) {
  ensureDiet(d).items.push({ id: uid(), foodId: f.id, name: f.name, unit: f.unit, kcal: f.kcal, p: f.p, qty, meal });
}
function recentFoods() {
  const cnt = {}, t = today();
  for (let i = 0; i < 21; i++) dietItems(addDays(t, -i)).forEach(it => { if (it.foodId) cnt[it.foodId] = (cnt[it.foodId] || 0) + 1; });
  return Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]).map(foodById).filter(Boolean).slice(0, 15);
}
function defaultMeal() {
  const n = new Date(), h = n.getHours() + n.getMinutes() / 60;
  return h < 10.5 ? '早餐' : h < 16 ? '午餐' : h < 20 ? '加餐' : h < 22.5 ? '晚餐' : '睡前';
}
function copyDay(from, to, meal) {
  const src = dietItems(from).filter(it => !meal || it.meal === meal);
  src.forEach(it => ensureDiet(to).items.push(Object.assign({}, it, { id: uid() })));
  return src.length;
}

function weekAvgs() {
  const m = {};
  Object.keys(S.weights).forEach(d => { const v = S.weights[d]; if (v && v.w) { const k = mondayOf(d); (m[k] = m[k] || []).push(+v.w); } });
  return Object.keys(m).sort().map(k => ({ week: k, avg: m[k].reduce((a, b) => a + b, 0) / m[k].length, n: m[k].length }));
}
function calAdvice() {
  const thisMon = mondayOf(today());
  const full = weekAvgs().filter(x => x.week < thisMon);
  if (full.length < 3) return { level: 'wait', text: `需要 3 个完整周的体重数据才能判断（前 2 周不调整）。已有 ${full.length} 周，坚持每天早上称。` };
  const a = full[full.length - 1], b = full[full.length - 2], c = full[full.length - 3];
  const d1 = a.avg - b.avg, d2 = b.avg - c.avg;
  const k = S.settings.kcal;
  if (d1 < 0.1 && d2 < 0.1) return { level: 'up', to: k + 200, text: `连续 2 周涨不到 0.1 kg（${sign(d2)}、${sign(d1)}）→ 每天加 150–200 kcal：多一盒舒化奶，或每餐多半碗饭` };
  if (d1 > 0.5 && d2 > 0.5) return { level: 'down', to: k - 200, text: `连续 2 周涨超过 0.5 kg（${sign(d2)}、${sign(d1)}）→ 每天减 150–200 kcal` };
  return { level: 'ok', text: `最近两周 ${sign(d2)}、${sign(d1)} kg → 保持现在的吃法（目标每周 +0.15–0.3 kg）` };
}
