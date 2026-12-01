'use strict';
// 基础：常量、工具函数
const P = window.PLAN;
const KEY = 'liftplan.v1';               // 存储位置不变，旧数据原地升级
const BAK_V1 = 'liftplan.v1.bak-before-v2'; // 升级前的原始数据留底
const VERSION = '2.2';
const SEQ = ['A', 'B', 'C', 'D', 'E'];
const DAY = Object.fromEntries(P.DAYS.map(d => [d.code, d]));
const SHORT = { A: '上A', B: '下A', C: '上B', D: '下B', E: '上C' };
const CHECKS = [['b', '早餐：舒化奶 + 2 蛋'], ['l', '午餐：加饭 + 加蛋/肉'], ['ban', '路上一根香蕉'],
  ['whey', '练后蛋白粉 + 肌酸'], ['d', '晚餐：加饭 + 加蛋/肉'], ['n', '睡前舒化奶 / 酸奶']];
const MUSCLES = ['胸', '背', '肩中束', '后束', '股四头', '腘绳', '三头', '二头', '小腿'];
const MISSED = [
  ['这周只去了 3 次', '接着顺序做，没做完的排到下周。每个部位每周仍能练到约 1.5 次'],
  ['这周只去了 2 次', '按顺序做下两个。训练量减到 1/3 也能基本保住肌肉（Bickel 2011）'],
  ['去了但状态很差', '只做前 3 个动作，大约 30 分钟'],
  ['停了 1–2 周', '不会掉肌肉，回来重量先减 10%。每练 6 周停 3 周，半年后增肌和不停的人差不多（Ogasawara 2013）'],
  ['不要补练', '漏了不要隔天连练两次，接着顺序往下做'],
];
const COMPOUND_GROUPS = ['平板推胸', '上斜推胸', '推胸 + 三头（双杠类）', '垂直拉（引体 / 下拉）', '划船', '推肩', '深蹲类', '单腿蹲', '髋铰链'];
const FOOD = Object.fromEntries(P.FOODS.map(f => [f.id, f]));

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
const fmtQ = q => String(Math.round(q * 100) / 100);
const last = a => a[a.length - 1];
const sign = x => (x >= 0 ? '+' : '') + x.toFixed(2);
const WD = ['日', '一', '二', '三', '四', '五', '六'];
const cn = s => { const d = parseYmd(s); return `${d.getMonth() + 1}月${d.getDate()}日 周${WD[d.getDay()]}`; };
const histOf = (key, part) => key + (part ? '|' + part : '');
const exName = (key, part) => (P.EX[key] ? P.EX[key].name : key) + (part ? `（${part}）` : '');

// 动作分组：用于“换动作”
const GROUP_OF = {};
P.GROUPS.forEach(([, keys], i) => keys.forEach(k => { (GROUP_OF[k] = GROUP_OF[k] || []).push(i); }));
function altsFor(key) {
  const set = new Set();
  (GROUP_OF[key] || []).forEach(i => P.GROUPS[i][1].forEach(k => set.add(k)));
  set.delete(key);
  return [...set];
}
function isCompound(key) {
  return (GROUP_OF[key] || []).some(i => COMPOUND_GROUPS.includes(P.GROUPS[i][0]));
}
