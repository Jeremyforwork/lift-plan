'use strict';
// 数据：读取、升级旧版本、保存
function fresh() {
  return { v: 2, sessions: [], rest: {}, weights: {}, diet: {}, foods: [], supps: {}, current: null, timer: null,
    settings: { lastBackup: null, firstUse: today(), forceDeload: false, kcal: 2800, protein: 130 } };
}

// v1 → v2：训练和体重原样保留；饮食打卡移到 diet[d].checks；记录每个动作原计划是哪个
function migrate(s, raw) {
  if (!s || typeof s !== 'object') return null;
  if (s.v === 1) {
    try { if (raw && !localStorage.getItem(BAK_V1)) localStorage.setItem(BAK_V1, raw); } catch (e) { /* 空间不足也继续 */ }
    const fix = x => (x.entries || []).forEach(e => {
      if (e.slot === undefined) e.slot = e.hist;
      if (e.slotKey === undefined) e.slotKey = e.key;
    });
    (s.sessions || []).forEach(fix);
    if (s.current) fix(s.current);
    const diet = {};
    Object.keys(s.diet || {}).forEach(d => { diet[d] = { checks: s.diet[d] || {}, items: [] }; });
    s.diet = diet;
    s.rest = {};
    s.foods = [];
    s.v = 2;
  }
  if (s.v !== 2) return null;
  const f = fresh();
  ['sessions', 'rest', 'weights', 'diet', 'foods', 'supps'].forEach(k => { if (s[k] == null) s[k] = f[k]; });
  s.settings = Object.assign(f.settings, s.settings || {});
  Object.keys(s.diet).forEach(d => { const r = s.diet[d]; if (!r.items) r.items = []; if (!r.checks) r.checks = {}; });
  return s;
}

function load() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
    const s = migrate(JSON.parse(raw), raw);
    if (s) { localStorage.setItem(KEY, JSON.stringify(s)); return s; }
  } catch (e) { /* 读不出来就走下面 */ }
  if (raw) { try { localStorage.setItem(KEY + '.unreadable-' + Date.now(), raw); } catch (e) { /* ignore */ } }
  return fresh();
}

let S = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('保存失败：手机存储空间不足'); }
}

const ui = {
  tab: S.current ? 'workout' : 'home', calMonth: today().slice(0, 7), calTab: 'train',
  strength: 'bench|顶组', volWeek: 0, dietDate: today(), foodCat: '常吃', foodQ: '',
};
