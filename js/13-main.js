'use strict';
// 渲染与事件
function render() {
  const views = { home: viewHome, workout: viewWorkout, diet: viewDiet, stats: viewStats, history: viewHistory, me: viewMe };
  $('#view').innerHTML = (views[ui.tab] || viewHome)();
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === ui.tab || (ui.tab === 'workout' && b.dataset.tab === 'home')));
  $('#fab').textContent = S.current ? '继续' : '训练';
  tickTimer();
}
function qtyRefresh() {
  const c = ui.qtyCtx, f = c.i != null ? dietItems(ui.dietDate)[c.i] : c.f;
  $('#qty-v').textContent = fmtQ(ui.qty);
  $('#qty-sum').textContent = `${Math.round(f.kcal * ui.qty)} kcal · ${Math.round(f.p * ui.qty * 10) / 10} g 蛋白`;
}
const num = id => parseFloat(($(id) && $(id).value || '').replace(',', '.'));

const ACT = {
  'start': el => startWorkout(el.dataset.code, el.dataset.date),
  'pick-day': el => pickDay(el.dataset.date),
  'go-workout': () => { ui.tab = 'workout'; render(); },
  'force-deload': () => { S.settings.forceDeload = true; save(); render(); toast('下一次训练改为减载'); },
  'cancel-deload': () => { S.settings.forceDeload = false; save(); render(); },
  'rest': el => {
    const d = el.dataset.d;
    if (S.rest[d]) delete S.rest[d]; else S.rest[d] = true;
    save(); render(); if (sheetOpen() && ui.dayOpen === d) showDay(d);
    toast(S.rest[d] ? '已记为休息日' : '已取消休息');
  },
  'ex-info': el => showExInfo(el.dataset.key, el.dataset.code),
  'finish': () => finishWorkout(),
  'discard': () => { if (confirm('放弃这次训练？记录会被删除。')) discardWorkout(); },
  'back-home': () => { ui.tab = 'home'; render(); window.scrollTo(0, 0); toast('训练还在进行中，点“继续”回来'); },
  'cancel-workout': () => {
    const done = S.current.entries.reduce((a, e) => a + e.sets.filter(x => x.done).length, 0);
    if (done && !confirm(`已经打勾了 ${done} 组，取消后这些组不会保存。确定取消？`)) return;
    discardWorkout(); toast('已取消，这次不会记录');
  },
  'set-done': el => {
    const c = S.current, ei = +el.dataset.e, si = +el.dataset.s, e = c.entries[ei], st = e.sets[si];
    if (!st.done) {
      if (!(+st.r > 0)) {
        toast('先填这组做了几次');
        const inp = document.querySelector(`input[data-bind="r"][data-e="${ei}"][data-s="${si}"]`); if (inp) inp.focus();
        return;
      }
      st.done = true;
      const nx = e.sets[si + 1];
      if (nx && nx.w === '' && st.w !== '') nx.w = st.w;
      const label = nextOpenLabel(ei, si);
      if (label) startTimer(e.restSec, label);
    } else st.done = false;
    save(); render();
  },
  'add-set': el => { const e = S.current.entries[+el.dataset.e]; e.sets.push({ w: e.sets.length ? last(e.sets).w : '', r: '', done: false }); save(); render(); },
  'del-set': el => { const e = S.current.entries[+el.dataset.e]; if (e.sets.length > 1) e.sets.pop(); save(); render(); },
  'swap': el => showSwap({ ei: +el.dataset.e }),
  'relabel': el => showSwap({ sid: el.dataset.sid, ei: +el.dataset.e }),
  'do-swap': el => doSwap(el),
  'drop-ex': el => {
    const ei = +el.dataset.e, e = S.current.entries[ei];
    if (e.sets.some(x => x.done) && !confirm('这个动作已经做了几组，删掉后这些组不会记录。确定？')) return;
    S.current.entries.splice(ei, 1); save(); closeSheet(); render();
  },
  'add-ex': () => showAddEx(),
  'do-add-ex': el => { S.current.entries.push(makeExtraEntry(el.dataset.k, S.current.phase)); save(); closeSheet(); render(); toast(`已加上「${P.EX[el.dataset.k].name}」`); },
  't-plus': () => { if (S.timer) { S.timer.end = Math.max(S.timer.end, Date.now()) + 30000; S.timer.total += 30; S.timer.beeped = false; save(); tickTimer(); } },
  't-minus': () => { if (S.timer) { S.timer.end -= 15000; save(); tickTimer(); } },
  't-skip': () => { S.timer = null; save(); tickTimer(); },
  'save-w': () => {
    const v = num('#w-today');
    if (!(v > 20 && v < 300)) { toast('请输入正确的体重（kg）'); return; }
    const t = today(); S.weights[t] = Object.assign(S.weights[t] || {}, { w: v }); save(); render(); toast('已保存');
  },
  'save-dw': el => {
    const d = el.dataset.d, v = num('#dw-w'), wa = num('#dw-waist'), ar = num('#dw-arm');
    const rec = Object.assign({}, S.weights[d] || {});
    if (v > 20 && v < 300) rec.w = v; else delete rec.w;
    if (wa > 30 && wa < 200) rec.waist = wa; else delete rec.waist;
    if (ar > 10 && ar < 80) rec.arm = ar; else delete rec.arm;
    if (Object.keys(rec).length) S.weights[d] = rec; else delete S.weights[d];
    save(); render(); toast('已保存');
  },
  'close-sheet': () => closeSheet(),
  'supp': el => { const d = el.dataset.d, k = el.dataset.k; S.supps[d] = Object.assign({}, S.supps[d]); S.supps[d][k] = !S.supps[d][k]; afterSupp(d); },
  'supp-all': el => { const d = el.dataset.d; S.supps[d] = Object.fromEntries(SUPP_LIST.map(([k]) => [k, true])); afterSupp(d); toast('👍 都吃了'); },
  'day': el => showDay(el.dataset.d),
  'del-session': el => { if (confirm('删除这次训练记录？')) { S.sessions = S.sessions.filter(s => s.id !== el.dataset.id); save(); closeSheet(); render(); } },
  'cal-prev': () => shiftMonth(-1), 'cal-next': () => shiftMonth(1),
  'caltab': el => { ui.calTab = el.dataset.t; render(); },
  'strength': el => { ui.strength = el.dataset.k; render(); },
  'volweek': el => { ui.volWeek = +el.dataset.w; render(); },
  'export': () => exportData(),
  'import': () => $('#import-file').click(),
  'wipe': () => { if (confirm('确定清空所有训练、体重和饮食记录？') && confirm('再确认一次：清空后无法恢复。')) { S = fresh(); save(); ui.tab = 'home'; render(); toast('已清空'); } },
  'go-diet': el => { ui.dietDate = el.dataset.d || today(); ui.tab = 'diet'; closeSheet(); render(); window.scrollTo(0, 0); },
  'set-kcal': el => { S.settings.kcal = +el.dataset.v; save(); render(); toast(`每日热量目标改为 ${S.settings.kcal} kcal`); },
  'save-targets': () => {
    const k = num('#set-kcal'), p = num('#set-p');
    if (!(k >= 1500 && k <= 5000) || !(p >= 60 && p <= 300)) { toast('热量 1500–5000，蛋白质 60–300'); return; }
    S.settings.kcal = Math.round(k); S.settings.protein = Math.round(p); save(); render(); toast('目标已保存');
  },
  'diet-prev': () => { ui.dietDate = addDays(ui.dietDate, -1); render(); },
  'diet-next': () => { if (ui.dietDate < today()) { ui.dietDate = addDays(ui.dietDate, 1); render(); } },
  'diet-today': () => { ui.dietDate = today(); render(); },
  'copy-day': el => { const n = copyDay(el.dataset.from, el.dataset.to, el.dataset.meal); save(); render(); toast(`已复制 ${n} 项，有不一样的点一下修改`); },
  'food-pick': el => { ui.foodQ = ''; ui.foodCat = '常吃'; showFoodPicker(el.dataset.meal); },
  'food-cat': el => { ui.foodCat = el.dataset.c; ui.foodQ = ''; showFoodPicker(ui.pickMeal); },
  'food-sel': el => { const f = foodById(el.dataset.id); if (f) showQty({ f, meal: ui.pickMeal }); },
  'edit-item': el => showQty({ i: +el.dataset.i }),
  'qty': el => { ui.qty = Math.max(0.5, Math.round((ui.qty + +el.dataset.dq) * 2) / 2); qtyRefresh(); },
  'qty-set': el => { ui.qty = +el.dataset.q; qtyRefresh(); },
  'qty-ok': () => {
    const c = ui.qtyCtx, d = ui.dietDate;
    if (c.i != null) { const it = dietItems(d)[c.i]; it.qty = ui.qty; if ($('#qty-meal')) it.meal = $('#qty-meal').value; }
    else addFood(d, c.meal, c.f, ui.qty);
    save(); closeSheet(); render(); toast(c.i != null ? '已保存' : `已加到${c.meal}`);
  },
  'item-del': () => { const d = ui.dietDate; S.diet[d].items.splice(ui.qtyCtx.i, 1); cleanDiet(d); save(); closeSheet(); render(); },
  'custom-food': () => showCustomFood(),
  'cf-save': () => {
    const name = ($('#cf-name').value || '').trim(), unit = ($('#cf-unit').value || '').trim() || '1 份';
    const kcal = num('#cf-kcal'), p = num('#cf-p');
    if (!name) { toast('填一下名称'); return; }
    if (!(kcal >= 0 && kcal < 5000) || !(p >= 0 && p < 300)) { toast('热量和蛋白质填数字'); return; }
    const f = { id: 'c_' + uid(), name, unit, kcal: Math.round(kcal), p: Math.round(p * 10) / 10, cat: '常吃', custom: true };
    S.foods.push(f);
    const meal = ui.pickMeal || defaultMeal();
    addFood(ui.dietDate, meal, f, 1); save(); closeSheet(); render(); toast(`已保存到常吃，并加到${meal}`);
  },
  'cf-del': el => { if (confirm('删除这个自定义食物？已记录的不受影响。')) { S.foods = S.foods.filter(f => f.id !== el.dataset.id); save(); render(); } },
  'check': el => {
    const d = el.dataset.d, k = el.dataset.k, r = ensureDiet(d);
    r.checks[k] = !r.checks[k]; const on = r.checks[k]; cleanDiet(d); save();
    el.classList.toggle('on', on); el.querySelector('.box').textContent = on ? '✓' : '';
    const sm = el.closest('details') && el.closest('details').querySelector('summary');
    if (sm) sm.textContent = `懒得记？快速打卡（${checkCount(d)}/6）`;
  },
};
function afterSupp(d) {
  if (!Object.values(S.supps[d] || {}).some(Boolean)) delete S.supps[d];
  save();
  const box = $('#supp-sheet');
  if (box) { if (suppLeft(d).length) box.innerHTML = suppCard(d, true); else { closeSheet(); } }
  render();
}
function shiftMonth(n) {
  const [y, m] = ui.calMonth.split('-').map(Number), dt = new Date(y, m - 1 + n, 1);
  ui.calMonth = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}`; render();
}

document.addEventListener('click', ev => {
  const tabBtn = ev.target.closest('[data-tab]');
  if (tabBtn) { ui.tab = tabBtn.dataset.tab; if (ui.tab === 'diet') ui.dietDate = today(); closeSheet(); render(); window.scrollTo(0, 0); return; }
  if (ev.target.id === 'sheet-mask') { closeSheet(); return; }
  if (ev.target.id === 'fab') { if (S.current) { ui.tab = 'workout'; closeSheet(); render(); } else pickDay(); return; }
  const el = ev.target.closest('[data-act]');
  if (el && ACT[el.dataset.act]) ACT[el.dataset.act](el);
});
document.addEventListener('input', ev => {
  const el = ev.target;
  if (el.id === 'food-q') {
    ui.foodQ = el.value; $('#food-list').innerHTML = foodList();
    document.querySelectorAll('#sheet .chips button').forEach(b => b.classList.toggle('on', !ui.foodQ && b.dataset.c === ui.foodCat));
    return;
  }
  const b = el.dataset && el.dataset.bind; if (!b || !S.current) return;
  if (b === 'w' || b === 'r') {
    const st = S.current.entries[+el.dataset.e].sets[+el.dataset.s];
    const v = el.value.trim().replace(',', '.');
    st[b] = v === '' ? '' : (b === 'r' ? parseInt(v, 10) || '' : (isNaN(parseFloat(v)) ? '' : parseFloat(v)));
    save();
  }
  if (b === 'cur-date' && el.value) { S.current.date = el.value; save(); }
});
document.addEventListener('change', ev => { if (ev.target.id === 'import-file' && ev.target.files[0]) { importData(ev.target.files[0]); ev.target.value = ''; } });

if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persisted().then(p => p || navigator.storage.persist()).then(p => { if (p !== S.settings.persisted) { S.settings.persisted = !!p; save(); } }).catch(() => {});
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
if (S.current) keepAwake(true);
render();
window.__app = { get S() { return S; }, render, ui };
