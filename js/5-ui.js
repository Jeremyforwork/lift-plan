'use strict';
// 通用界面组件
function openSheet(html) {
  $('#sheet').innerHTML = `<div class="grab"></div><button class="sheet-x" data-act="close-sheet">✕</button>${html}`;
  $('#sheet').classList.remove('hidden'); $('#sheet-mask').classList.remove('hidden'); $('#sheet').scrollTop = 0;
}
function closeSheet() { $('#sheet').classList.add('hidden'); $('#sheet-mask').classList.add('hidden'); }
const sheetOpen = () => !$('#sheet').classList.contains('hidden');
let toastT = null;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.remove('hidden');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.add('hidden'), 2400);
}
function tbl(head, rows) {
  return `<table><tr>${head.map(x => `<th>${esc(x)}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`;
}
function sec(title, body, open) { return `<details ${open ? 'open' : ''}><summary>${esc(title)}</summary><div>${body}</div></details>`; }
function progress(label, v, target, unit, band) {
  const max = Math.max(target * 1.25, v, 1);
  const pct = Math.min(100, v / max * 100);
  const ok = band ? v >= band[0] : v >= target * 0.9;
  return `<div class="prog"><div class="row between"><span>${esc(label)}</span><span><b>${v}</b> / ${target} ${unit}</span></div>
    <div class="ptrack">${band ? `<div class="pband" style="left:${band[0] / max * 100}%;width:${(band[1] - band[0]) / max * 100}%"></div>` : ''}
    <div class="ptarget" style="left:${target / max * 100}%"></div><div class="pfill ${ok ? 'ok' : ''}" style="width:${pct}%"></div></div></div>`;
}
function exMini(key, sub, attrs) {
  const ex = P.EX[key];
  return `<div class="ex-mini" ${attrs}><img src="${imgSrc(ex.img, 1)}" loading="lazy" alt=""><div class="grow"><div class="nm">${esc(ex.name)}</div><div class="sub">${sub}</div></div><span class="sub">›</span></div>`;
}

function lineChart(points, opt) {
  opt = opt || {};
  const W = 600, H = 210, L = 40, R = 12, T = 14, B = 28;
  if (!points.length) return `<div class="sub" style="padding:24px 0;text-align:center">${esc(opt.empty || '还没有数据')}</div>`;
  const ys = points.map(p => p.y);
  let mn = Math.min(...ys), mx = Math.max(...ys);
  if (mx - mn < 1) { mn -= 0.5; mx += 0.5; }
  const py = (mx - mn) * 0.15; mn -= py; mx += py;
  const dec = opt.dec == null ? 1 : opt.dec, col = opt.color || '#0a7cff';
  const X = i => L + (points.length === 1 ? (W - L - R) / 2 : i * (W - L - R) / (points.length - 1));
  const Y = v => T + (H - T - B) * (1 - (v - mn) / (mx - mn));
  let g = '';
  for (let i = 0; i <= 4; i++) {
    const v = mn + (mx - mn) * i / 4, y = Y(v);
    g += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="#eef0f3"/><text x="${L - 6}" y="${y + 4}" font-size="11" text-anchor="end" fill="#9ca3af">${v.toFixed(dec)}</text>`;
  }
  const step = Math.ceil(points.length / 6);
  points.forEach((p, i) => { if (i % step === 0 || i === points.length - 1) g += `<text x="${X(i)}" y="${H - 8}" font-size="11" text-anchor="middle" fill="#9ca3af">${esc(p.label)}</text>`; });
  g += `<polyline points="${points.map((p, i) => `${X(i)},${Y(p.y)}`).join(' ')}" fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round"/>`;
  points.forEach((p, i) => { g += `<circle cx="${X(i)}" cy="${Y(p.y)}" r="3.5" fill="#fff" stroke="${col}" stroke-width="2"/>`; });
  const lp = last(points);
  g += `<text x="${X(points.length - 1)}" y="${Y(lp.y) - 9}" font-size="12" font-weight="700" text-anchor="end" fill="${col}">${lp.y.toFixed(dec)}</text>`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
function barChart(points, opt) {
  opt = opt || {};
  const W = 600, H = 170, L = 26, R = 8, T = 16, B = 26;
  const mx = Math.max(opt.max || 0, ...points.map(p => p.y), 1) * (opt.headroom || 1);
  const bw = (W - L - R) / points.length;
  let g = '';
  if (opt.target) {
    const y = T + (H - T - B) * (1 - opt.target / mx);
    g += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="#16a34a" stroke-dasharray="5 4"/><text x="${W - R}" y="${y - 4}" font-size="11" text-anchor="end" fill="#16a34a">目标 ${opt.target}</text>`;
  }
  points.forEach((p, i) => {
    const h = (H - T - B) * p.y / mx, x = L + i * bw + bw * 0.2, y = H - B - h;
    g += `<rect x="${x}" y="${y}" width="${bw * 0.6}" height="${h}" rx="4" fill="${p.color || '#0a7cff'}"/>`;
    if (p.y && !opt.noValues) g += `<text x="${x + bw * 0.3}" y="${y - 4}" font-size="11" text-anchor="middle" fill="#374151">${p.y}</text>`;
    if (p.label) g += `<text x="${x + bw * 0.3}" y="${H - 8}" font-size="11" text-anchor="middle" fill="#9ca3af">${esc(p.label)}</text>`;
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
