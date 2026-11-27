(() => {
'use strict';
const P = window.PLAN;
const KEY = 'liftplan.v1';
const VERSION = '1.0';
const SEQ = ['A', 'B', 'C', 'D', 'E'];
const DAY = Object.fromEntries(P.DAYS.map(d => [d.code, d]));
const SHORT = { A: '上A', B: '下A', C: '上B', D: '下B', E: '上C' };
const DIET = [['b', '早餐：舒化奶 + 2 蛋'], ['l', '午餐：加饭 + 加蛋/肉'], ['ban', '路上一根香蕉'],
  ['whey', '练后蛋白粉 + 肌酸'], ['d', '晚餐：加饭 + 加蛋/肉'], ['n', '睡前舒化奶 / 酸奶']];
const MUSCLES = ['胸', '背', '肩中束', '股四头', '腘绳', '三头', '二头', '小腿'];
const MISSED = [
  ['这周只去了 3 次', '接着顺序做，没做完的排到下周。每个部位每周仍能练到约 1.5 次'],
  ['这周只去了 2 次', '按顺序做下两个。训练量减到 1/3 也能基本保住肌肉（Bickel 2011）'],
  ['去了但状态很差', '只做前 3 个动作，大约 30 分钟'],
  ['停了 1–2 周', '不会掉肌肉，回来重量先减 10%。每练 6 周停 3 周，半年后增肌和不停的人差不多（Ogasawara 2013）'],
  ['不要补练', '漏了不要隔天连练两次，接着顺序往下做'],
];

// ---------- 工具 ----------
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const today = () => ymd(new Date());
const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const mondayOf = s => { const d = parseYmd(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return ymd(d); };
const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 86400000);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const imgSrc = (name, i) => `img/${name}_${i || 0}.jpg`;
const fmtW = w => (w === '' || w == null || isNaN(+w)) ? '—' : String(Math.round(+w * 100) / 100);
const last = a => a[a.length - 1];
const sign = x => (x >= 0 ? '+' : '') + x.toFixed(2);
const WD = ['日', '一', '二', '三', '四', '五', '六'];
const cn = s => { const d = parseYmd(s); return `${d.getMonth() + 1}月${d.getDate()}日 周${WD[d.getDay()]}`; };

// ---------- 数据 ----------
function fresh() {
  return { v: 1, sessions: [], weights: {}, diet: {}, current: null, timer: null,
    settings: { lastBackup: null, firstUse: today(), forceDeload: false } };
}
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v === 1) return s; } catch (e) { /* ignore */ }
  return fresh();
}
let S = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('保存失败：手机存储空间不足'); }
}
const ui = { tab: S.current ? 'workout' : 'home', calMonth: today().slice(0, 7), calTab: 'train', strength: 'bench|顶组', volWeek: 0 };

function finished() {
  return S.sessions.filter(s => s.finishedAt).sort((a, b) => (a.date + a.finishedAt).localeCompare(b.date + b.finishedAt));
}
function phaseFor(k) {
  const cyc = Math.floor((k - 1) / 48), pos = ((k - 1) % 48) + 1;
  if (cyc === 0 && pos <= 8) return { id: 'adapt', name: '适应期', pos };
  if (pos >= 25 && pos <= 28) return { id: 'deload', name: '减载周', pos };
  if (pos >= 45) return { id: 'deload', name: '减载 + 测试', pos, test: true };
  return { id: 'prog', name: '递进期', pos };
}
function nextPhase() {
  const k = finished().length + 1;
  const ph = phaseFor(k);
  if (S.settings.forceDeload && ph.id !== 'deload') return { id: 'deload', name: '减载（手动）', pos: ph.pos, forced: true };
  return ph;
}
function nextCode() {
  const f = finished();
  if (!f.length) return 'A';
  return SEQ[(SEQ.indexOf(last(f).code) + 1) % SEQ.length];
}
function planSets(item, ph) {
  let n = item.sets, rir = item.rir;
  if (ph.id === 'adapt') { n = Math.max(1, n - 1); rir = '2–3'; }
  if (ph.id === 'deload') { n = Math.max(1, Math.ceil(n / 2)); rir = '4+'; }
  return { n, rir };
}
function lastEntry(hist, excludeId) {
  const f = finished();
  for (let i = f.length - 1; i >= 0; i--) {
    if (f[i].id === excludeId) continue;
    const e = f[i].entries.find(x => x.hist === hist && x.sets.some(st => st.done));
    if (e) return { s: f[i], e };
  }
  return null;
}
function doneSets(e) { return e.sets.filter(x => x.done && +x.r > 0); }
function compact(sets) {
  const out = [];
  sets.forEach(x => {
    const w = fmtW(x.w);
    if (out.length && last(out).w === w) last(out).r.push(x.r); else out.push({ w, r: [x.r] });
  });
  return out.map(g => `${g.w}kg×${g.r.join(',')}`).join(' ');
}
function roundTo(x, step) { return Math.round(x / step) * step; }
function suggest(item, ph) {
  const ex = P.EX[item.key];
  const L = lastEntry(item.hist);
  const hi = item.range[1];
  if (!L) {
    return { w: item.startW, up: false,
      text: item.start ? `第一次：建议起始 ${item.start}，以“做完还能再做 2 次”为准微调` : '第一次：选一个能做到次数下限、还剩 2 次力气的重量' };
  }
  const ds = doneSets(L.e);
  if (!ds.length) return { w: item.startW, up: false, text: '' };
  const maxW = Math.max(...ds.map(x => +x.w || 0));
  const prev = `上次 ${compact(ds)}`;
  if (ph.id === 'deload') {
    const w = ex.inc ? roundTo(maxW * 0.9, 2.5) : maxW;
    return { w: maxW, up: false, text: `减载：${prev}。重量不变或减 10%（约 ${fmtW(w)} kg），轻松做完` };
  }
  const planned = L.e.planned || ds.length;
  const allTop = ds.length >= planned && ds.every(x => (+x.w || 0) >= maxW && +x.r >= hi);
  if (allTop) {
    if (ex.inc) return { w: maxW + ex.inc, up: true, text: `${prev}，全部做满 ${hi} 次 → 这次加 ${ex.inc} kg` };
    return { w: maxW, up: true, text: `${prev}，全部做满 ${hi} 次 → 这次加一档重量` };
  }
  return { w: maxW, up: false, text: `${prev} → 同样重量，争取多做 1 次（目标每组 ${hi} 次）` };
}

// ---------- 训练流程 ----------
function startWorkout(code, date) {
  if (S.current) { ui.tab = 'workout'; render(); return; }
  const ph = nextPhase();
  const d = DAY[code];
  S.current = {
    id: uid(), code, date: date || today(), startedAt: Date.now(), phase: { id: ph.id, name: ph.name },
    entries: d.items.map(it => {
      const { n, rir } = planSets(it, ph);
      const sg = suggest(it, ph);
      return { hist: it.hist, key: it.key, part: it.part, planned: n, rir, reps: it.reps, range: it.range, restSec: it.restSec,
        hint: sg.text, up: sg.up, sets: Array.from({ length: n }, () => ({ w: sg.w == null ? '' : sg.w, r: '', done: false })) };
    }),
  };
  save(); keepAwake(true);
  ui.tab = 'workout'; closeSheet(); render(); window.scrollTo(0, 0);
}
function finishWorkout() {
  const c = S.current; if (!c) return;
  const n = c.entries.reduce((a, e) => a + doneSets(e).length, 0);
  if (!n) { if (confirm('还没有打勾的组。要放弃这次训练吗？')) discardWorkout(); return; }
  if (!confirm(`完成训练？共 ${n} 组。没打勾的组不会记录。`)) return;
  c.finishedAt = Date.now();
  S.sessions.push(c);
  if (c.phase.id === 'deload' && S.settings.forceDeload) S.settings.forceDeload = false;
  S.current = null; S.timer = null; save(); keepAwake(false);
  ui.tab = 'home'; render(); toast('训练已保存 💪 记得练后蛋白粉 + 肌酸');
}
function discardWorkout() {
  S.current = null; S.timer = null; save(); keepAwake(false); ui.tab = 'home'; render();
}

// ---------- 休息计时 ----------
let audioCtx = null;
document.addEventListener('touchstart', () => { if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* ignore */ } } }, { once: true, passive: true });
function beep() {
  if (!audioCtx) return;
  try {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    [0, 0.25, 0.5].forEach(t => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(audioCtx.destination);
      g.gain.setValueAtTime(0.25, audioCtx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + t + 0.18);
      o.start(audioCtx.currentTime + t); o.stop(audioCtx.currentTime + t + 0.2);
    });
  } catch (e) { /* ignore */ }
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
}
function startTimer(sec, label) {
  S.timer = { end: Date.now() + sec * 1000, total: sec, label, beeped: false }; save(); tickTimer();
}
function tickTimer() {
  const el = $('#timer');
  const t = S.timer;
  document.body.classList.toggle('has-timer', !!t);
  if (!t) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  const left = Math.round((t.end - Date.now()) / 1000);
  const over = left <= 0;
  if (over && !t.beeped) { t.beeped = true; save(); if (document.visibilityState === 'visible') beep(); }
  const shown = Math.abs(left);
  const mm = Math.floor(shown / 60), ss = shown % 60;
  el.classList.toggle('over', over);
  const pct = Math.max(0, Math.min(100, (1 - left / t.total) * 100));
  el.innerHTML = `<div class="t">${over ? '+' : ''}${mm}:${pad(ss)}</div>
    <div class="lab">${over ? '休息结束，开始下一组' : '组间休息'}<br>${esc(t.label)}</div>
    <button data-act="t-minus">−15s</button><button data-act="t-plus">+30s</button><button data-act="t-skip">${over ? '关闭' : '跳过'}</button>
    <div class="bar" style="width:${pct}%"></div>`;
  if (over && left < -600) { S.timer = null; save(); el.classList.add('hidden'); }
}
setInterval(() => { if (S.timer) tickTimer(); }, 500);

let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { /* 不支持就算了 */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { if (S.current) keepAwake(true); tickTimer(); }
});

// ---------- 体重与饮食 ----------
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
  if (d1 < 0.1 && d2 < 0.1) return { level: 'up', text: `连续 2 周涨不到 0.1 kg（${sign(d2)}、${sign(d1)}）→ 每天加 150–200 kcal：多一盒舒化奶，或每餐多半碗饭，或下午加一个面包` };
  if (d1 > 0.5 && d2 > 0.5) return { level: 'down', text: `连续 2 周涨超过 0.5 kg（${sign(d2)}、${sign(d1)}）→ 每天减 150–200 kcal` };
  return { level: 'ok', text: `最近两周 ${sign(d2)}、${sign(d1)} kg → 保持现在的吃法（目标每周 +0.15–0.3 kg）` };
}
function dietCount(d) { const r = S.diet[d]; return r ? DIET.filter(([k]) => r[k]).length : 0; }

// ---------- 视图：训练首页 ----------
function viewHome() {
  const t = today();
  const f = finished();
  let h = `<div class="row between"><h1>今天</h1><span class="sub">${cn(t)}</span></div>`;
  const lb = S.settings.lastBackup;
  if ((f.length >= 3 && !lb) || (lb && daysBetween(lb, t) >= 7)) {
    h += `<div class="banner">📦 ${lb ? `上次备份是 ${daysBetween(lb, t)} 天前` : '还没备份过'}。数据只存在这台手机里，建议每周备份一次。<button class="btn sm" data-act="export" style="margin-left:6px">立即备份</button></div>`;
  }
  if (S.current) {
    const c = S.current, done = c.entries.reduce((a, e) => a + e.sets.filter(x => x.done).length, 0), all = c.entries.reduce((a, e) => a + e.sets.length, 0);
    h += `<div class="card"><div class="sub">训练进行中</div><div class="next-title">${esc(DAY[c.code].name)}</div><div class="sub">已完成 ${done} / ${all} 组</div>
      <div style="margin-top:10px"><button class="btn block" data-act="go-workout">继续训练</button></div></div>`;
  } else {
    const k = f.length + 1, ph = nextPhase(), code = nextCode(), d = DAY[code];
    const cls = ph.id === 'deload' ? 'yellow' : ph.id === 'adapt' ? 'blue' : 'green';
    h += `<div class="card"><div class="row between"><span class="sub">下一次训练 · 第 ${k} 次</span><span class="pill ${cls}">${esc(ph.name)}</span></div>
      <div class="next-title">${esc(d.name)}</div><div class="sub">${esc(d.sub)} · ${esc(d.time)}</div>`;
    if (ph.id === 'adapt') h += `<div class="banner blue">适应期（前 8 次）：每个动作少做 1 组，RIR 2–3，先把动作做标准、找到合适重量。</div>`;
    if (ph.id === 'deload') h += `<div class="banner">减载：组数减半，重量不变或减 10%，RIR 4 以上，让疲劳消退。${ph.test ? '这几次里找一天测卧推和深蹲 5RM。' : ''}</div>`;
    if (f.length) {
      const gap = daysBetween(last(f).date, t);
      if (gap >= 8) h += `<div class="banner">已经 ${gap} 天没练了。重量先减 10%，一两次就能恢复，接着顺序往下练就行。</div>`;
    }
    if (code === 'E') h += `<div class="sub" style="margin:6px 0">上肢 C 是可选的，不想练可以点“换一个”选上肢 A。</div>`;
    h += `<div style="margin-top:6px">` + uniqueItems(d).map(it => {
      const ex = P.EX[it.key];
      const rx = d.items.filter(x => x.key === it.key).map(x => `${x.part ? x.part + ' ' : ''}${planSets(x, ph).n} 组 × ${x.reps} 次`).join(' + ');
      return `<div class="ex-mini" data-act="ex-info" data-key="${it.key}" data-code="${code}"><img src="${imgSrc(ex.img, 1)}" loading="lazy" alt=""><div class="grow"><div class="nm">${esc(ex.name)}</div><div class="sub">${esc(rx)}</div></div><span class="sub">›</span></div>`;
    }).join('') + `</div>
      <div class="row" style="margin-top:12px"><button class="btn grow" data-act="start" data-code="${code}">开始训练</button><button class="btn gray" data-act="pick-day">换一个</button></div>
      ${ph.id !== 'deload' ? `<div style="text-align:center;margin-top:8px"><button class="sub" data-act="force-deload">感觉很累？这次改成减载</button></div>` : (ph.forced ? `<div style="text-align:center;margin-top:8px"><button class="sub" data-act="cancel-deload">取消手动减载</button></div>` : '')}
      </div>`;
  }
  // 体重
  const w = S.weights[t] || {};
  const wa = weekAvgs(), thisMon = mondayOf(t);
  const cur = wa.find(x => x.week === thisMon), prev = wa.filter(x => x.week < thisMon).pop();
  const adv = calAdvice();
  h += `<div class="card"><div class="row between"><b>今日晨重</b><span class="sub">起床、上完厕所、吃东西前</span></div>
    <div class="row" style="margin-top:8px"><input class="num-input grow" id="w-today" inputmode="decimal" placeholder="kg" value="${w.w || ''}"><button class="btn" data-act="save-w">保存</button></div>
    <div class="kpis" style="margin-top:10px"><div class="kpi"><div class="k">本周平均</div><div class="v">${cur ? cur.avg.toFixed(1) : '—'}</div></div>
    <div class="kpi"><div class="k">上周平均</div><div class="v">${prev ? prev.avg.toFixed(1) : '—'}</div></div>
    <div class="kpi"><div class="k">比上周</div><div class="v">${cur && prev ? sign(cur.avg - prev.avg) : '—'}</div></div></div>
    <div class="banner ${adv.level === 'ok' ? 'green' : adv.level === 'wait' ? 'blue' : ''}" style="margin-bottom:0">${esc(adv.text)}</div></div>`;
  // 饮食
  h += `<div class="card"><div class="row between"><b>今日饮食打卡</b><span class="sub">${dietCount(t)} / 6</span></div><div class="check-grid" style="margin-top:8px">${dietButtons(t)}</div>
    ${!S.sessions.some(s => s.date === t) && !S.current ? '<div class="sub" style="margin-top:8px">今天不练也要吃够约 2800 kcal，蛋白粉和肌酸照常吃。</div>' : ''}</div>`;
  return h;
}
function dietButtons(d) {
  const r = S.diet[d] || {};
  return DIET.map(([k, n]) => `<button class="check ${r[k] ? 'on' : ''}" data-act="diet" data-d="${d}" data-k="${k}"><span class="box">${r[k] ? '✓' : ''}</span>${esc(n)}</button>`).join('');
}
function uniqueItems(d) { const seen = {}; return d.items.filter(it => (seen[it.key] ? false : (seen[it.key] = true))); }

// ---------- 视图：训练中 ----------
function viewWorkout() {
  const c = S.current;
  if (!c) { ui.tab = 'home'; return viewHome(); }
  const d = DAY[c.code];
  let h = `<div class="wk-head"><div class="row between"><div><div class="sub">${esc(c.phase.name)} · <input type="date" value="${c.date}" data-bind="cur-date" style="padding:2px 6px"></div><div class="next-title">${esc(d.name)}</div></div>
    <button class="btn" data-act="finish">完成</button></div></div>`;
  c.entries.forEach((e, ei) => {
    const ex = P.EX[e.key];
    const allDone = e.sets.length && e.sets.every(x => x.done);
    const item = d.items.find(it => it.hist === e.hist) || {};
    h += `<div class="exc ${allDone ? 'done' : ''}"><div class="top" data-act="ex-info" data-key="${e.key}" data-code="${c.code}">
      <img src="${imgSrc(ex.img, 1)}" alt=""><div class="grow"><div class="nm">${ei + 1}. ${esc(ex.name)}${e.part ? ` <span class="pill">${esc(e.part)}</span>` : ''}</div>
      <div class="sub">${e.planned} 组 × ${esc(e.reps)} 次 · RIR ${esc(e.rir)} · 休息 ${Math.round(e.restSec / 60 * 10) / 10} 分钟</div>
      ${item.note ? `<div class="sub">📝 ${esc(item.note)}</div>` : ''}</div><span class="sub">要点 ›</span></div>
      ${e.hint ? `<div class="hint ${e.up ? 'up' : ''}">${e.up ? '⬆️ ' : ''}${esc(e.hint)}</div>` : ''}
      <div class="sets"><div class="set-head"><span>组</span><span>${e.key === 'wpullup' ? '附加重量 kg' : '重量 kg'}</span><span>次数</span><span></span></div>
      ${e.sets.map((st, si) => `<div class="set ${st.done ? 'done' : ''}"><span class="idx">${si + 1}</span>
        <input inputmode="decimal" data-bind="w" data-e="${ei}" data-s="${si}" value="${st.w === '' ? '' : st.w}" placeholder="kg">
        <input inputmode="numeric" data-bind="r" data-e="${ei}" data-s="${si}" value="${st.r}" placeholder="${esc(e.reps.replace(/（.*）/, ''))}">
        <button class="ok" data-act="set-done" data-e="${ei}" data-s="${si}">✓</button></div>`).join('')}</div>
      <div class="mini-btns"><button class="btn sm gray" data-act="add-set" data-e="${ei}">＋ 加一组</button>${e.sets.length > 1 ? `<button class="btn sm gray" data-act="del-set" data-e="${ei}">− 删一组</button>` : ''}</div></div>`;
  });
  h += `<button class="btn block" data-act="finish" style="margin-top:14px">完成训练</button>
    <div style="text-align:center;margin-top:12px"><button class="sub" data-act="discard">放弃这次训练</button></div>
    <div style="height:70px"></div>`;
  return h;
}

// ---------- 视图：统计 ----------
function lineChart(points, opt) {
  opt = opt || {};
  const W = 600, H = 210, L = 40, R = 12, T = 14, B = 28;
  if (points.length < 1) return `<div class="sub" style="padding:24px 0;text-align:center">${esc(opt.empty || '还没有数据')}</div>`;
  const ys = points.map(p => p.y).concat(opt.extraY || []);
  let mn = Math.min(...ys), mx = Math.max(...ys);
  if (mx - mn < 1) { mn -= 0.5; mx += 0.5; }
  const padY = (mx - mn) * 0.15; mn -= padY; mx += padY;
  const X = i => L + (points.length === 1 ? (W - L - R) / 2 : i * (W - L - R) / (points.length - 1));
  const Y = v => T + (H - T - B) * (1 - (v - mn) / (mx - mn));
  let g = '';
  for (let i = 0; i <= 4; i++) {
    const v = mn + (mx - mn) * i / 4, y = Y(v);
    g += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="#eef0f3"/><text x="${L - 6}" y="${y + 4}" font-size="11" text-anchor="end" fill="#9ca3af">${v.toFixed(opt.dec == null ? 1 : opt.dec)}</text>`;
  }
  const step = Math.ceil(points.length / 6);
  points.forEach((p, i) => { if (i % step === 0 || i === points.length - 1) g += `<text x="${X(i)}" y="${H - 8}" font-size="11" text-anchor="middle" fill="#9ca3af">${esc(p.label)}</text>`; });
  const path = points.map((p, i) => `${X(i)},${Y(p.y)}`).join(' ');
  g += `<polyline points="${path}" fill="none" stroke="${opt.color || '#0a7cff'}" stroke-width="2.5" stroke-linejoin="round"/>`;
  points.forEach((p, i) => { g += `<circle cx="${X(i)}" cy="${Y(p.y)}" r="3.5" fill="#fff" stroke="${opt.color || '#0a7cff'}" stroke-width="2"/>`; });
  const lp = last(points);
  g += `<text x="${X(points.length - 1)}" y="${Y(lp.y) - 9}" font-size="12" font-weight="700" text-anchor="end" fill="${opt.color || '#0a7cff'}">${lp.y.toFixed(opt.dec == null ? 1 : opt.dec)}</text>`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
function barChart(points, opt) {
  opt = opt || {};
  const W = 600, H = 170, L = 26, R = 8, T = 14, B = 26;
  const mx = Math.max(opt.max || 0, ...points.map(p => p.y), 1);
  const bw = (W - L - R) / points.length;
  let g = '';
  if (opt.target) { const y = T + (H - T - B) * (1 - opt.target / mx); g += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="#16a34a" stroke-dasharray="5 4"/><text x="${W - R}" y="${y - 4}" font-size="11" text-anchor="end" fill="#16a34a">目标 ${opt.target}</text>`; }
  points.forEach((p, i) => {
    const h = (H - T - B) * p.y / mx, x = L + i * bw + bw * 0.2, y = H - B - h;
    g += `<rect x="${x}" y="${y}" width="${bw * 0.6}" height="${h}" rx="5" fill="${p.color || '#0a7cff'}"/>`;
    if (p.y) g += `<text x="${x + bw * 0.3}" y="${y - 4}" font-size="11" text-anchor="middle" fill="#374151">${p.y}</text>`;
    g += `<text x="${x + bw * 0.3}" y="${H - 8}" font-size="11" text-anchor="middle" fill="#9ca3af">${esc(p.label)}</text>`;
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
const STRENGTH = [['bench|顶组', '卧推顶组'], ['squat', '深蹲'], ['pause_bench', '暂停卧推'], ['rdl', 'RDL'], ['incline_db', '上斜哑铃'], ['wpullup', '负重引体']];
function e1rm(w, r) { return w * (1 + r / 30); }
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
  const thisWeek = f.filter(s => s.date >= mon).length;
  const k = f.length;
  let h = `<h1>统计</h1><div class="kpis"><div class="kpi"><div class="k">累计训练</div><div class="v">${k} 次</div></div>
    <div class="kpi"><div class="k">本周训练</div><div class="v">${thisWeek} 次</div></div>
    <div class="kpi"><div class="k">12 周进度</div><div class="v">${Math.min(k, 48)}/48</div></div></div>`;
  // 体重
  const wa = weekAvgs().slice(-12);
  const daily = Object.keys(S.weights).sort().filter(d => S.weights[d].w).slice(-30).map(d => ({ label: d.slice(5), y: +S.weights[d].w }));
  const adv = calAdvice();
  h += `<div class="card"><b>周平均体重（kg）</b>${lineChart(wa.map(x => ({ label: x.week.slice(5), y: x.avg })), { empty: '每天早上称重后，这里显示每周平均体重' })}
    <div class="banner ${adv.level === 'ok' ? 'green' : adv.level === 'wait' ? 'blue' : ''}">${esc(adv.text)}</div>
    <details style="padding:0;margin:0;box-shadow:none"><summary class="sub" style="font-weight:400">最近 30 天每日体重</summary><div>${lineChart(daily, { color: '#94a3b8' })}</div></details></div>`;
  // 力量
  const pts = [];
  f.forEach(s => { const e = s.entries.find(x => x.hist === ui.strength); if (!e) return; const ds = doneSets(e); if (!ds.length) return;
    const best = ds.reduce((a, x) => (e1rm(+x.w || 0, +x.r) > e1rm(+a.w || 0, +a.r) ? x : a)); pts.push({ label: s.date.slice(5), y: e1rm(+best.w || 0, +best.r), best }); });
  h += `<div class="card"><b>力量趋势（估算 1RM，kg）</b><div class="chips">${STRENGTH.map(([k2, n]) => `<button class="${ui.strength === k2 ? 'on' : ''}" data-act="strength" data-k="${k2}">${n}</button>`).join('')}</div>
    ${lineChart(pts.slice(-20), { color: '#16a34a', empty: '做过这个动作后显示' })}
    ${pts.length ? `<div class="sub">最近一次最佳组：${fmtW(last(pts).best.w)} kg × ${last(pts).best.r}。估算 1RM 用 Epley 公式：重量 ×（1 + 次数 / 30）。</div>` : ''}</div>`;
  // 每周次数
  const weeks = [];
  for (let i = 7; i >= 0; i--) { const m = addDays(mon, -7 * i); const n = f.filter(s => s.date >= m && s.date < addDays(m, 7)).length; weeks.push({ label: m.slice(5), y: n, color: n >= 4 ? '#16a34a' : n >= 3 ? '#0a7cff' : n ? '#f59e0b' : '#e5e7eb' }); }
  h += `<div class="card"><b>每周训练次数</b>${barChart(weeks, { max: 5, target: 4 })}<div class="sub">绿色 = 4 次以上，蓝色 = 3 次，橙色 = 1–2 次</div></div>`;
  // 肌群组数
  const wkMon = addDays(mon, -7 * ui.volWeek), ms = muscleSets(wkMon);
  h += `<div class="card"><div class="row between"><b>各肌群训练组数</b><div class="seg"><button class="${ui.volWeek === 0 ? 'on' : ''}" data-act="volweek" data-w="0">本周</button><button class="${ui.volWeek === 1 ? 'on' : ''}" data-act="volweek" data-w="1">上周</button></div></div>
    <div class="sub" style="margin:4px 0 6px">绿色区间是目标 10–18 组；间接组按 0.5 组算</div>
    ${MUSCLES.map(m => { const v = ms[m], max = 22; return `<div class="hbar"><span>${m}</span><div class="track"><div class="band" style="left:${10 / max * 100}%;width:${8 / max * 100}%"></div><div class="fill" style="width:${Math.min(v, max) / max * 100}%"></div></div><span>${Math.round(v * 10) / 10}</span></div>`; }).join('')}</div>`;
  return h;
}

// ---------- 视图：动作库 ----------
function viewLib() {
  let h = `<h1>动作</h1><div class="sub">点开看动作图、要点和你的历史记录</div>`;
  P.DAYS.forEach(d => {
    h += `<div class="lib-day">${esc(d.name)} · ${esc(d.sub)}</div><div class="card" style="padding:4px 14px">` + uniqueItems(d).map(it => {
      const ex = P.EX[it.key];
      return `<div class="ex-mini" data-act="ex-info" data-key="${it.key}" data-code="${d.code}"><img src="${imgSrc(ex.img, 1)}" loading="lazy" alt=""><div class="grow"><div class="nm">${esc(ex.name)}</div><div class="sub">${esc(ex.muscle)}</div></div><span class="sub">›</span></div>`;
    }).join('') + `</div>`;
  });
  return h;
}
function showExInfo(key, code) {
  const ex = P.EX[key], d = DAY[code];
  const items = d ? d.items.filter(it => it.key === key) : [];
  const recs = [];
  finished().slice().reverse().forEach(s => s.entries.forEach(e => { if (e.key === key && doneSets(e).length && recs.length < 6) recs.push({ s, e }); }));
  openSheet(`<h2 style="margin-top:0">${esc(ex.name)}</h2><div class="sub" style="margin-bottom:8px">目标肌群：${esc(ex.muscle)}</div>
    <div class="imgs2"><figure><img src="${imgSrc(ex.img, 0)}" alt=""><figcaption>起始姿势</figcaption></figure><figure><img src="${imgSrc(ex.img, 1)}" alt=""><figcaption>结束姿势</figcaption></figure></div>
    ${items.map(it => `<div class="row wrap" style="margin-top:8px">${it.part ? `<b>${esc(it.part)}</b>` : ''}<span class="pill blue">${it.sets} 组 × ${esc(it.reps)} 次</span><span class="pill blue">RIR ${esc(it.rir)}</span><span class="pill blue">休息 ${esc(it.rest)}</span>${it.start ? `<span class="pill yellow">起始 ${esc(it.start)}</span>` : ''}</div>`).join('')}
    <div class="good"><b>✓ 动作要点</b><ul>${ex.cues.map(c => `<li>${esc(c)}</li>`).join('')}</ul></div>
    <div class="bad"><b>✗ 常见错误</b><ul>${ex.bad.map(c => `<li>${esc(c)}</li>`).join('')}</ul></div>
    ${ex.note ? `<div class="tip">💡 ${esc(ex.note)}</div>` : ''}
    <h3>历史记录</h3>${recs.length ? `<table>${recs.map(r => `<tr><td style="white-space:nowrap">${r.s.date.slice(5)}</td><td>${esc(r.e.part || '')} ${esc(compact(doneSets(r.e)))}</td></tr>`).join('')}</table>` : '<div class="sub">还没有记录</div>'}`);
}

// ---------- 视图：历史日历 ----------
function viewHistory() {
  const [y, m] = ui.calMonth.split('-').map(Number);
  const first = `${y}-${pad(m)}-01`;
  const start = mondayOf(first);
  const t = today();
  const byDate = {};
  S.sessions.filter(s => s.finishedAt).forEach(s => { (byDate[s.date] = byDate[s.date] || []).push(s); });
  const firstUse = S.settings.firstUse || t;
  let h = `<div class="cal-head"><div class="ym"><button class="arrow" data-act="cal-prev">‹</button><div><div class="y">${y}</div><div class="m">${m}月</div></div><button class="arrow" data-act="cal-next">›</button></div>
    <div class="seg"><button class="${ui.calTab === 'train' ? 'on' : ''}" data-act="caltab" data-t="train">训练</button><button class="${ui.calTab === 'weight' ? 'on' : ''}" data-act="caltab" data-t="weight">体重</button><button class="${ui.calTab === 'diet' ? 'on' : ''}" data-act="caltab" data-t="diet">饮食</button></div></div>`;
  h += `<div class="cal">${['一', '二', '三', '四', '五', '六', '日'].map(x => `<div class="wd">${x}</div>`).join('')}`;
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i);
    if (i === 35 && d.slice(0, 7) !== ui.calMonth) break;
    const other = d.slice(0, 7) !== ui.calMonth;
    let tags = '';
    if (ui.calTab === 'train') {
      const ss = byDate[d] || [];
      ss.forEach(s => { tags += `<span class="tag ${s.code} ${s.phase && s.phase.id === 'deload' ? 'deload' : ''}">${SHORT[s.code]}</span>`; });
      if (!ss.length && d < t && d >= firstUse) tags += `<span class="tag rest">休息</span>`;
      const dc = dietCount(d);
      if (S.diet[d] && dc) tags += `<span class="tag ${dc >= 5 ? 'ok' : 'miss'}">${dc >= 5 ? '👏' : '✗'} 饮食</span>`;
    } else if (ui.calTab === 'weight') {
      const w = S.weights[d]; if (w && w.w) tags += `<span class="tag w">${fmtW(w.w)}</span>`;
    } else {
      const dc = dietCount(d); if (S.diet[d] && dc) tags += `<span class="tag ${dc >= 5 ? 'ok' : 'miss'}">${dc}/6</span>`;
    }
    h += `<div class="d ${other ? 'other' : ''} ${d === t ? 'today' : ''}" data-act="day" data-d="${d}"><span class="n">${parseYmd(d).getDate()}</span>${tags}</div>`;
  }
  h += `</div><div class="legend"><span><i style="background:#1f2937"></i>上肢 A/B</span><span><i style="background:#0f766e"></i>下肢 A/B</span><span><i style="background:#9333ea"></i>上肢 C</span><span><i style="background:#5b7f3a"></i>休息</span><span><i style="background:#f59e0b"></i>饮食 ≥5 项</span><span><i style="background:#ec4899"></i>饮食 &lt;5 项</span><span><i style="outline:2px solid #fbbf24;background:#fff"></i>减载</span></div>
    <div class="sub">点某一天可以查看、修改或补记。</div>`;
  return h;
}
function showDay(d) {
  const ss = S.sessions.filter(s => s.finishedAt && s.date === d);
  const w = S.weights[d] || {};
  let h = `<h2 style="margin-top:0">${cn(d)}</h2>`;
  if (ss.length) {
    ss.forEach(s => {
      const mins = s.finishedAt && s.startedAt ? Math.round((s.finishedAt - s.startedAt) / 60000) : null;
      h += `<div class="card" style="background:#f7f8fa"><div class="row between"><b>${esc(DAY[s.code].name)}</b><span class="sub">${esc(s.phase ? s.phase.name : '')}${mins && mins < 300 ? ` · ${mins} 分钟` : ''}</span></div>
        <table>${s.entries.filter(e => doneSets(e).length).map(e => `<tr><td>${esc(P.EX[e.key].name)}${e.part ? `（${esc(e.part)}）` : ''}</td><td>${esc(compact(doneSets(e)))}</td></tr>`).join('')}</table>
        <div style="text-align:right;margin-top:6px"><button class="btn sm red" data-act="del-session" data-id="${s.id}">删除这次训练</button></div></div>`;
    });
  } else h += `<div class="sub">这天没有训练记录。</div>`;
  if (!S.current && d <= today()) h += `<button class="btn sm gray" data-act="pick-day" data-date="${d}" style="margin:6px 0">＋ 补记这天的训练</button>`;
  h += `<h3>体重与围度</h3><div class="row"><input class="num-input grow" id="dw-w" inputmode="decimal" placeholder="晨重 kg" value="${w.w || ''}" style="font-size:17px"><input class="num-input grow" id="dw-waist" inputmode="decimal" placeholder="腰围 cm" value="${w.waist || ''}" style="font-size:17px"><input class="num-input grow" id="dw-arm" inputmode="decimal" placeholder="臂围 cm" value="${w.arm || ''}" style="font-size:17px"></div>
    <button class="btn block" data-act="save-dw" data-d="${d}" style="margin-top:8px">保存体重 / 围度</button>
    <h3>饮食打卡（${dietCount(d)}/6）</h3><div class="check-grid" id="day-diet">${dietButtons(d)}</div>`;
  openSheet(h);
}

// ---------- 视图：我的 ----------
function tbl(head, rows) { return `<table><tr>${head.map(x => `<th>${esc(x)}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`; }
function viewMe() {
  const lb = S.settings.lastBackup;
  let h = `<h1>我的</h1>`;
  h += `<div class="card"><b>数据与备份</b><div class="sub" style="margin:4px 0 10px">数据只存在这台手机的这个 App 里。删除主屏幕图标会一起删除数据，换手机前先备份。上次备份：${lb ? lb : '从未'}${S.settings.persisted ? ' · 已开启持久存储' : ''}</div>
    <div class="row"><button class="btn grow" data-act="export">导出备份</button><button class="btn gray grow" data-act="import">从备份恢复</button></div>
    <input type="file" id="import-file" accept=".json,application/json" class="hidden">
    <div class="sub" style="margin-top:8px">导出后选“存储到文件”→ iCloud 云盘。共 ${finished().length} 次训练、${Object.keys(S.weights).length} 天体重记录。</div></div>`;
  h += sec('核心数字', tbl(['项目', '目标', '说明'], P.KEY_NUMBERS) + tbl(['指标', '现在', '12 周目标'], P.GOALS_12W), true);
  h += sec('训练规则', `<div class="tip">RIR = 这组做完还能再做几次。RIR 2 = 还剩 2 次的力气。动作速度明显变慢、开始费劲，通常就是还剩 1–2 次。</div>` + tbl(['规则', '怎么做', '依据'], P.RULES));
  h += sec('漏练了怎么办', `<div class="tip">计划是一个顺序：上A → 下A → 上B → 下B →（上C）→ 上A。哪天没去，下次接着做下一个。App 首页会自动排好。</div>` + tbl(['情况', '怎么办'], MISSED) + tbl(['情况', '怎么调'], P.TRAIN_ADJ));
  h += sec('卧推瓶颈突破', tbl(['原因', '说明', '做法'], P.BENCH_WHY));
  h += sec('一日吃法', tbl(['时间', '餐次', '吃什么', 'kcal', '蛋白'], P.MEALS) + `<div class="sub">合计约 2800 kcal，蛋白质约 150 g</div>` + tbl(['营养素', '目标', '说明'], P.MACROS) + tbl(['要点', '说明'], P.TIMING_NOTES));
  h += sec('外卖怎么点', `<div class="sub">每份正餐 = 一掌心以上的肉 + 1.5–2 份米饭 + 一份蔬菜</div>` + tbl(['推荐', '怎么点', '蛋白质'], P.TAKEOUT) + `<div class="sub">${esc(P.TAKEOUT_AVOID)}</div>`);
  h += sec('胀气怎么办', tbl(['换成', '说明'], P.DAIRY) + `<h3>蛋白粉</h3><ol>${P.WHEY_TIPS.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`);
  h += sec('补剂', tbl(['补剂', '建议', '怎么吃', '依据'], P.SUPPS));
  h += sec('热量调整规则', tbl(['周均体重变化', '怎么调'], P.CAL_ADJ) + `<ul>${P.CAL_NOTES.map(x => `<li class="sub">${esc(x)}</li>`).join('')}</ul>`);
  h += sec('常见问题', tbl(['问题', '回答'], P.FAQ));
  h += sec('参考文献', P.REFS.map(([c, items]) => `<h3>${esc(c)}</h3><ol>${items.map(([tt, u, n]) => `<li style="font-size:13px;margin:4px 0">${esc(tt)}${n ? `<br><span class="sub">→ ${esc(n)}</span>` : ''}<br><a href="${esc(u)}" target="_blank" rel="noopener" style="font-size:12px;word-break:break-all">${esc(u)}</a></li>`).join('')}</ol>`).join(''));
  h += `<div class="card"><b>危险操作</b><div class="sub" style="margin:4px 0 8px">清空后无法恢复，除非你有备份文件。</div><button class="btn red block" data-act="wipe">清空所有数据</button></div>
    <div class="sub" style="text-align:center;margin:16px 0">版本 ${VERSION} · 动作图片来自 free-exercise-db（公共领域授权）<br>本计划用于健康成年人的一般健身指导，不替代医疗建议</div>`;
  return h;
}
function sec(title, body, open) { return `<details ${open ? 'open' : ''}><summary>${esc(title)}</summary><div>${body}</div></details>`; }

// ---------- 弹层 / 提示 ----------
function openSheet(html) { $('#sheet').innerHTML = `<div class="grab"></div><button class="sheet-x" data-act="close-sheet">✕</button>${html}`; $('#sheet').classList.remove('hidden'); $('#sheet-mask').classList.remove('hidden'); $('#sheet').scrollTop = 0; }
function closeSheet() { $('#sheet').classList.add('hidden'); $('#sheet-mask').classList.add('hidden'); }
let toastT = null;
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.add('hidden'), 2400); }
function pickDay(date) {
  const nx = nextCode();
  openSheet(`<h2 style="margin-top:0">${date && date !== today() ? `补记 ${cn(date)} 的训练` : '选择这次练什么'}</h2>
    <div class="sub" style="margin-bottom:8px">建议按顺序：下一个是 <b>${esc(DAY[nx].name)}</b></div>
    ${P.DAYS.map(d => `<button class="card row" style="width:100%;text-align:left;margin:8px 0;border:${d.code === nx ? '2px solid #0a7cff' : '1px solid #e5e7eb'}" data-act="start" data-code="${d.code}" ${date ? `data-date="${date}"` : ''}>
      <span class="tag ${d.code}" style="width:42px;text-align:center;font-size:13px;padding:4px 0">${SHORT[d.code]}</span><span class="grow"><b>${esc(d.name)}</b><br><span class="sub">${esc(d.sub)}</span></span></button>`).join('')}`);
}

// ---------- 备份 ----------
async function exportData() {
  const t = today();
  const blob = new Blob([JSON.stringify({ app: 'liftplan', version: VERSION, exportedAt: new Date().toISOString(), data: S }, null, 1)], { type: 'application/json' });
  const name = `增肌计划备份-${t}.json`;
  try {
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
    } else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
    S.settings.lastBackup = t; save(); render(); toast('备份已导出');
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    toast('导出失败：' + (e && e.message ? e.message : e));
  }
}
function importData(file) {
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const j = JSON.parse(rd.result);
      const d = j && j.data;
      if (!d || d.v !== 1 || !Array.isArray(d.sessions)) throw new Error('不是有效的备份文件');
      if (!confirm(`用这个备份覆盖当前数据？\n备份时间：${(j.exportedAt || '').slice(0, 10)}\n训练 ${d.sessions.filter(s => s.finishedAt).length} 次`)) return;
      S = Object.assign(fresh(), d); S.settings = Object.assign(fresh().settings, d.settings || {}); save(); ui.tab = 'home'; render(); toast('已恢复');
    } catch (e) { toast('恢复失败：' + e.message); }
  };
  rd.readAsText(file);
}

// ---------- 渲染 ----------
function render() {
  const views = { home: viewHome, workout: viewWorkout, stats: viewStats, lib: viewLib, history: viewHistory, me: viewMe };
  $('#view').innerHTML = (views[ui.tab] || viewHome)();
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === ui.tab || (ui.tab === 'workout' && b.dataset.tab === 'home')));
  $('#fab').textContent = S.current ? '继续' : '训练';
  tickTimer();
}

// ---------- 事件 ----------
document.addEventListener('click', ev => {
  const tabBtn = ev.target.closest('[data-tab]');
  if (tabBtn) { ui.tab = tabBtn.dataset.tab; closeSheet(); render(); window.scrollTo(0, 0); return; }
  if (ev.target.id === 'sheet-mask') { closeSheet(); return; }
  if (ev.target.id === 'fab') { if (S.current) { ui.tab = 'workout'; render(); } else startWorkout(nextCode()); return; }
  const el = ev.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act, c = S.current;
  switch (a) {
    case 'start': startWorkout(el.dataset.code, el.dataset.date); break;
    case 'pick-day': pickDay(el.dataset.date); break;
    case 'go-workout': ui.tab = 'workout'; render(); break;
    case 'force-deload': S.settings.forceDeload = true; save(); render(); toast('下一次训练改为减载'); break;
    case 'cancel-deload': S.settings.forceDeload = false; save(); render(); break;
    case 'ex-info': showExInfo(el.dataset.key, el.dataset.code); break;
    case 'finish': finishWorkout(); break;
    case 'discard': if (confirm('放弃这次训练？记录会被删除。')) discardWorkout(); break;
    case 'set-done': {
      const e = c.entries[+el.dataset.e], st = e.sets[+el.dataset.s];
      if (!st.done) {
        if (!(+st.r > 0)) { toast('先填这组做了几次'); const inp = document.querySelector(`input[data-bind="r"][data-e="${el.dataset.e}"][data-s="${el.dataset.s}"]`); if (inp) inp.focus(); return; }
        st.done = true;
        const ei = +el.dataset.e, si = +el.dataset.s;
        const nextSet = e.sets[si + 1];
        if (nextSet && nextSet.w === '' && st.w !== '') nextSet.w = st.w;
        const isLastSet = si === e.sets.length - 1, isLastEx = ei === c.entries.length - 1;
        if (!(isLastSet && isLastEx)) {
          const ne = c.entries[ei + 1]; const nm = isLastSet ? `下一个：${P.EX[ne.key].name}${ne.part ? '（' + ne.part + '）' : ''}` : `${P.EX[e.key].name} 第 ${si + 2} 组`;
          startTimer(e.restSec, nm);
        }
      } else st.done = false;
      save(); render(); break;
    }
    case 'add-set': { const e = c.entries[+el.dataset.e]; const lw = e.sets.length ? last(e.sets).w : ''; e.sets.push({ w: lw, r: '', done: false }); save(); render(); break; }
    case 'del-set': { const e = c.entries[+el.dataset.e]; if (e.sets.length > 1) e.sets.pop(); save(); render(); break; }
    case 't-plus': if (S.timer) { S.timer.end = Math.max(S.timer.end, Date.now()) + 30000; S.timer.total += 30; S.timer.beeped = false; save(); tickTimer(); } break;
    case 't-minus': if (S.timer) { S.timer.end -= 15000; save(); tickTimer(); } break;
    case 't-skip': S.timer = null; save(); tickTimer(); break;
    case 'save-w': {
      const v = parseFloat($('#w-today').value);
      if (!(v > 20 && v < 300)) { toast('请输入正确的体重（kg）'); return; }
      const t = today(); S.weights[t] = Object.assign(S.weights[t] || {}, { w: v }); save(); render(); toast('已保存'); break;
    }
    case 'save-dw': {
      const d = el.dataset.d, v = parseFloat($('#dw-w').value), wa = parseFloat($('#dw-waist').value), ar = parseFloat($('#dw-arm').value);
      const rec = Object.assign({}, S.weights[d] || {});
      if (v > 20 && v < 300) rec.w = v; else delete rec.w;
      if (wa > 30 && wa < 200) rec.waist = wa; else delete rec.waist;
      if (ar > 10 && ar < 80) rec.arm = ar; else delete rec.arm;
      if (Object.keys(rec).length) S.weights[d] = rec; else delete S.weights[d];
      save(); render(); toast('已保存'); break;
    }
    case 'diet': {
      const d = el.dataset.d, k = el.dataset.k; S.diet[d] = S.diet[d] || {}; S.diet[d][k] = !S.diet[d][k];
      if (!Object.values(S.diet[d]).some(Boolean)) delete S.diet[d];
      save();
      if (!$('#sheet').classList.contains('hidden') && $('#day-diet')) { $('#day-diet').innerHTML = dietButtons(d); }
      render(); break;
    }
    case 'del-session': if (confirm('删除这次训练记录？')) { S.sessions = S.sessions.filter(s => s.id !== el.dataset.id); save(); closeSheet(); render(); } break;
    case 'day': showDay(el.dataset.d); break;
    case 'close-sheet': closeSheet(); break;
    case 'cal-prev': case 'cal-next': {
      const [y, m] = ui.calMonth.split('-').map(Number); const dt = new Date(y, m - 1 + (a === 'cal-next' ? 1 : -1), 1);
      ui.calMonth = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}`; render(); break;
    }
    case 'caltab': ui.calTab = el.dataset.t; render(); break;
    case 'strength': ui.strength = el.dataset.k; render(); break;
    case 'volweek': ui.volWeek = +el.dataset.w; render(); break;
    case 'export': exportData(); break;
    case 'import': $('#import-file').click(); break;
    case 'wipe': if (confirm('确定清空所有训练、体重和饮食记录？') && confirm('再确认一次：清空后无法恢复。')) { S = fresh(); save(); ui.tab = 'home'; render(); toast('已清空'); } break;
  }
});
document.addEventListener('input', ev => {
  const el = ev.target, b = el.dataset && el.dataset.bind; if (!b || !S.current) return;
  if (b === 'w' || b === 'r') {
    const st = S.current.entries[+el.dataset.e].sets[+el.dataset.s];
    const v = el.value.trim().replace(',', '.');
    st[b] = v === '' ? '' : (b === 'r' ? parseInt(v, 10) || '' : (isNaN(parseFloat(v)) ? '' : parseFloat(v)));
    save();
  }
  if (b === 'cur-date' && el.value) { S.current.date = el.value; save(); }
});
document.addEventListener('change', ev => { if (ev.target.id === 'import-file' && ev.target.files[0]) { importData(ev.target.files[0]); ev.target.value = ''; } });

// ---------- 启动 ----------
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persisted().then(p => p || navigator.storage.persist()).then(p => { if (p !== S.settings.persisted) { S.settings.persisted = !!p; save(); } }).catch(() => {});
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
if (S.current) keepAwake(true);
render();
window.__app = { get S() { return S; }, render };
})();
