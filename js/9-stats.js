'use strict';
// 统计页
const STRENGTH = [['bench|顶组', '卧推顶组'], ['squat', '深蹲'], ['pause_bench', '暂停卧推'], ['rdl', 'RDL'], ['incline_db', '上斜哑铃'], ['wpullup', '负重引体']];
const e1rm = (w, r) => w * (1 + r / 30);
function muscleSets(fromMon) {
  const to = addDays(fromMon, 7), res = Object.fromEntries(MUSCLES.map(m => [m, 0]));
  const list = finished().filter(s => s.date >= fromMon && s.date < to);
  if (S.current && S.current.date >= fromMon && S.current.date < to) list.push(S.current);
  list.forEach(s => s.entries.forEach(e => {
    const n = doneSets(e).length, ex = P.EX[e.key]; if (!n || !ex) return;
    ex.direct.forEach(m => { if (m in res) res[m] += n; });
    ex.indirect.forEach(m => { if (m in res) res[m] += n * 0.5; });
  }));
  return res;
}
function viewStats() {
  const f = finished(), t = today(), mon = mondayOf(t);
  let h = `<h1>统计</h1><div class="kpis"><div class="kpi"><div class="k">累计训练</div><div class="v">${f.length} 次</div></div>
    <div class="kpi"><div class="k">本周训练</div><div class="v">${f.filter(s => s.date >= mon).length} 次</div></div>
    <div class="kpi"><div class="k">12 周进度</div><div class="v">${Math.min(f.length, 48)}/48</div></div></div>`;
  const wa = weekAvgs().slice(-12);
  const daily = Object.keys(S.weights).sort().filter(d => S.weights[d].w).slice(-30).map(d => ({ label: d.slice(5), y: +S.weights[d].w }));
  h += `<div class="card"><b>周平均体重（kg）</b>${lineChart(wa.map(x => ({ label: x.week.slice(5), y: x.avg })), { empty: '每天早上称重后，这里显示每周平均体重' })}
    ${adviceBanner(calAdvice())}
    <details style="padding:0;margin:8px 0 0;box-shadow:none"><summary class="sub" style="font-weight:400">最近 30 天每日体重</summary><div>${lineChart(daily, { color: '#94a3b8' })}</div></details></div>`;
  // 饮食
  const days = []; for (let i = 13; i >= 0; i--) days.push(addDays(t, -i));
  const logged = days.filter(d => dietItems(d).length);
  const kp = days.map(d => { const x = dietTotals(d); const has = dietItems(d).length; return { label: d.slice(8), y: has ? x.kcal : 0, p: x.p, color: !has ? '#e5e7eb' : x.kcal >= S.settings.kcal * 0.9 ? '#16a34a' : '#f59e0b' }; });
  const avgK = logged.length ? Math.round(logged.reduce((a, d) => a + dietTotals(d).kcal, 0) / logged.length) : 0;
  const avgP = logged.length ? Math.round(logged.reduce((a, d) => a + dietTotals(d).p, 0) / logged.length) : 0;
  h += `<div class="card"><b>最近 14 天热量（kcal）</b>${logged.length ? barChart(kp, { target: S.settings.kcal, noValues: true, headroom: 1.1 }) +
    `<div class="sub">记录了 ${logged.length} 天，平均 ${avgK} kcal、蛋白 ${avgP} g。绿色 = 达到目标 90% 以上</div>` : '<div class="sub" style="padding:16px 0">在“饮食”页记录后显示</div>'}</div>`;
  // 力量
  const pts = [];
  f.forEach(s => { const e = s.entries.find(x => x.hist === ui.strength); if (!e) return; const ds = doneSets(e); if (!ds.length) return;
    const best = ds.reduce((a, x) => (e1rm(+x.w || 0, +x.r) > e1rm(+a.w || 0, +a.r) ? x : a)); pts.push({ label: s.date.slice(5), y: e1rm(+best.w || 0, +best.r), best }); });
  h += `<div class="card"><b>力量趋势（估算 1RM，kg）</b><div class="chips">${STRENGTH.map(([k, n]) => `<button class="${ui.strength === k ? 'on' : ''}" data-act="strength" data-k="${k}">${n}</button>`).join('')}</div>
    ${lineChart(pts.slice(-20), { color: '#16a34a', empty: '做过这个动作后显示（替换动作不计入）' })}
    ${pts.length ? `<div class="sub">最近一次最佳组：${fmtW(last(pts).best.w)} kg × ${last(pts).best.r}。估算 1RM = 重量 ×（1 + 次数 / 30）。</div>` : ''}</div>`;
  const weeks = [];
  for (let i = 7; i >= 0; i--) {
    const m = addDays(mon, -7 * i), n = f.filter(s => s.date >= m && s.date < addDays(m, 7)).length;
    weeks.push({ label: m.slice(5), y: n, color: n >= 4 ? '#16a34a' : n >= 3 ? '#0a7cff' : n ? '#f59e0b' : '#e5e7eb' });
  }
  h += `<div class="card"><b>每周训练次数</b>${barChart(weeks, { max: 5, target: 4 })}<div class="sub">绿色 = 4 次以上，蓝色 = 3 次，橙色 = 1–2 次</div></div>`;
  const ms = muscleSets(addDays(mon, -7 * ui.volWeek));
  h += `<div class="card"><div class="row between"><b>各肌群训练组数</b><div class="seg"><button class="${ui.volWeek === 0 ? 'on' : ''}" data-act="volweek" data-w="0">本周</button><button class="${ui.volWeek === 1 ? 'on' : ''}" data-act="volweek" data-w="1">上周</button></div></div>
    <div class="sub" style="margin:4px 0 6px">绿色区间是目标 10–18 组；间接组按 0.5 组算；替换动作也算在内</div>
    ${MUSCLES.map(m => { const v = ms[m], max = 22; return `<div class="hbar"><span>${m}</span><div class="track"><div class="band" style="left:${10 / max * 100}%;width:${8 / max * 100}%"></div><div class="fill" style="width:${Math.min(v, max) / max * 100}%"></div></div><span>${Math.round(v * 10) / 10}</span></div>`; }).join('')}</div>`;
  return h;
}
