'use strict';
// 训练逻辑：顺序、阶段、加重提示、换动作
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
  const ph = phaseFor(finished().length + 1);
  if (S.settings.forceDeload && ph.id !== 'deload') return { id: 'deload', name: '减载（手动）', pos: ph.pos, forced: true };
  return ph;
}
function nextCode() {
  const f = finished();
  return f.length ? SEQ[(SEQ.indexOf(last(f).code) + 1) % SEQ.length] : 'A';
}
function planSets(item, ph) {
  let n = item.sets, rir = item.rir;
  if (ph.id === 'adapt') { n = Math.max(1, n - 1); rir = '2–3'; }
  if (ph.id === 'deload') { n = Math.max(1, Math.ceil(n / 2)); rir = '4+'; }
  return { n, rir };
}
function doneSets(e) { return e.sets.filter(x => x.done && +x.r > 0); }
function lastEntry(hist, excludeId) {
  const f = finished();
  for (let i = f.length - 1; i >= 0; i--) {
    if (f[i].id === excludeId) continue;
    const e = f[i].entries.find(x => x.hist === hist && doneSets(x).length);
    if (e) return { s: f[i], e };
  }
  return null;
}
function compact(sets) {
  const out = [];
  sets.forEach(x => {
    const w = fmtW(x.w);
    if (out.length && last(out).w === w) last(out).r.push(x.r); else out.push({ w, r: [x.r] });
  });
  return out.map(g => `${g.w}kg×${g.r.join(',')}`).join(' ');
}
const roundTo = (x, step) => Math.round(x / step) * step;

// 加重提示。item 提供次数区间；key 是实际做的动作
function suggestFor(key, part, item, ph) {
  const ex = P.EX[key];
  const hist = histOf(key, part);
  const L = lastEntry(hist);
  const lo = item.range[0], hi = item.range[1];
  const original = key === item.key;
  if (!L) {
    if (original && item.start) return { w: item.startW, up: false, text: `第一次：建议起始 ${item.start}，以“做完还能再做 2 次”为准微调` };
    return { w: '', up: false, text: `第一次做${original ? '' : '「' + ex.name + '」'}：选一个能做 ${lo} 次、还剩 2 次力气的重量` };
  }
  const ds = doneSets(L.e);
  const maxW = Math.max(...ds.map(x => +x.w || 0));
  const prev = `上次 ${compact(ds)}`;
  if (ph.id === 'deload') {
    const w = ex.inc ? roundTo(maxW * 0.9, 2.5) : maxW;
    return { w: maxW, up: false, text: `减载：${prev}。重量不变或减 10%（约 ${fmtW(w)} kg），轻松做完` };
  }
  const planned = (L.e.planned || ds.length) - (L.e.opt || 0);
  const allTop = ds.length >= planned && ds.every(x => (+x.w || 0) >= maxW && +x.r >= hi);
  if (allTop) {
    if (ex.inc) return { w: maxW + ex.inc, up: true, text: `${prev}，全部做满 ${hi} 次 → 这次加 ${ex.inc} kg` };
    return { w: maxW, up: true, text: `${prev}，全部做满 ${hi} 次 → 这次加一档重量` };
  }
  return { w: maxW, up: false, text: `${prev} → 同样重量，争取多做 1 次（目标每组 ${hi} 次）` };
}

// 连续 2 次都用同一个替代动作 → 默认用它；连续 2 次换回原动作 → 恢复原计划
function swapPrefs() {
  const m = {};
  finished().forEach(s => s.entries.forEach(e => {
    if (!e.slot || !doneSets(e).length) return;
    const p = m[e.slot] || (m[e.slot] = { def: null, last: null, streak: 0 });
    if (p.last === e.key) p.streak++; else { p.last = e.key; p.streak = 1; }
    if (p.streak >= 2) p.def = e.key === e.slotKey ? null : e.key;
  }));
  return m;
}
function defaultKey(item, prefs) {
  const p = (prefs || swapPrefs())[item.hist];
  return p && p.def && P.EX[p.def] ? p.def : item.key;
}

function makeEntry(item, key, ph) {
  const { n, rir } = planSets(item, ph);
  const sg = suggestFor(key, item.part, item, ph);
  return { slot: item.hist, slotKey: item.key, key, part: item.part, hist: histOf(key, item.part),
    opt: item.autoreg && n >= 3 && ph.id !== 'deload' ? 1 : 0, planned: n, rir, reps: item.reps, range: item.range, restSec: item.restSec, note: item.note,
    hint: sg.text, up: sg.up, sets: Array.from({ length: n }, () => ({ w: sg.w == null ? '' : sg.w, r: '', done: false })) };
}
// 计划外加的动作
function extraItem(key) {
  const c = isCompound(key);
  return { key, part: '', hist: key, sets: 3, reps: c ? '8–12' : '10–15', range: c ? [8, 12] : [10, 15],
    rir: c ? '1–2' : '0–1', restSec: c ? 120 : 75, start: '', startW: null, note: '' };
}
function makeExtraEntry(key, ph) {
  const e = makeEntry(extraItem(key), key, ph);
  e.slot = null; e.slotKey = null;
  return e;
}
// 换动作：已做的组保留数值，改记到新动作
function swapEntry(e, key, ph) {
  const item = e.slot ? (Object.values(DAY).flatMap(d => d.items).find(it => it.hist === e.slot) || extraItem(key)) : extraItem(key);
  const sg = suggestFor(key, e.part, item, ph);
  e.key = key; e.hist = histOf(key, e.part); e.hint = sg.text; e.up = sg.up;
  if (!e.sets.some(x => x.done)) e.sets.forEach(x => { x.w = sg.w == null ? '' : sg.w; });
}
