'use strict';
// 历史日历
function viewHistory() {
  const [y, m] = ui.calMonth.split('-').map(Number);
  const start = mondayOf(`${y}-${pad(m)}-01`), t = today();
  const byDate = {};
  S.sessions.filter(s => s.finishedAt).forEach(s => { (byDate[s.date] = byDate[s.date] || []).push(s); });
  let h = `<div class="cal-head"><div class="ym"><button class="arrow" data-act="cal-prev">‹</button><div><div class="y">${y}</div><div class="m">${m}月</div></div><button class="arrow" data-act="cal-next">›</button></div>
    <div class="seg">${[['train', '训练'], ['weight', '体重'], ['diet', '饮食']].map(([k, n]) => `<button class="${ui.calTab === k ? 'on' : ''}" data-act="caltab" data-t="${k}">${n}</button>`).join('')}</div></div>`;
  h += `<div class="cal">${['一', '二', '三', '四', '五', '六', '日'].map(x => `<div class="wd">${x}</div>`).join('')}`;
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i);
    if (i === 35 && d.slice(0, 7) !== ui.calMonth) break;
    let tags = '';
    const ds = dietStatus(d);
    if (ui.calTab === 'train') {
      (byDate[d] || []).forEach(s => { tags += `<span class="tag ${s.code} ${s.phase && s.phase.id === 'deload' ? 'deload' : ''}">${SHORT[s.code]}</span>`; });
      if (S.rest[d]) tags += `<span class="tag rest">休息</span>`;
      if (ds) tags += `<span class="tag ${ds.ok ? 'ok' : 'miss'}">${ds.ok ? '👏' : '✗'} 饮食</span>`;
    } else if (ui.calTab === 'weight') {
      const w = S.weights[d]; if (w && w.w) tags += `<span class="tag w">${fmtW(w.w)}</span>`;
    } else if (ds) tags += `<span class="tag ${ds.ok ? 'ok' : 'miss'}">${ds.label}</span>`;
    h += `<div class="d ${d.slice(0, 7) !== ui.calMonth ? 'other' : ''} ${d === t ? 'today' : ''}" data-act="day" data-d="${d}"><span class="n">${parseYmd(d).getDate()}</span>${tags}</div>`;
  }
  h += `</div><div class="legend"><span><i style="background:#1f2937"></i>上肢 A/B</span><span><i style="background:#0f766e"></i>下肢 A/B</span><span><i style="background:#9333ea"></i>上肢 C</span><span><i style="background:#5b7f3a"></i>休息</span><span><i style="background:#f59e0b"></i>饮食达标</span><span><i style="background:#ec4899"></i>饮食没达标</span><span><i style="outline:2px solid #fbbf24;background:#fff"></i>减载</span></div>
    <div class="sub">空白 = 没有记录。点某一天可以标记休息、补记训练、改动作或补记饮食。${ui.calTab === 'diet' ? '饮食标签：记了食物显示热量（千卡），只打卡显示完成项数。' : ''}</div>`;
  return h;
}
function showDay(d) {
  ui.dayOpen = d;
  const ss = S.sessions.filter(s => s.finishedAt && s.date === d);
  const w = S.weights[d] || {}, t = today();
  let h = `<h2 style="margin-top:0">${cn(d)}</h2>`;
  ss.forEach(s => {
    const mins = s.startedAt ? Math.round((s.finishedAt - s.startedAt) / 60000) : null;
    h += `<div class="card" style="background:#f7f8fa"><div class="row between"><b>${esc(DAY[s.code].name)}</b><span class="sub">${esc(s.phase ? s.phase.name : '')}${mins && mins < 300 ? ` · ${mins} 分钟` : ''}</span></div>
      <div class="sub">点动作可以改成实际做的替换动作</div>
      <table>${s.entries.map((e, ei) => ({ e, ei })).filter(x => doneSets(x.e).length).map(({ e, ei }) => `<tr data-act="relabel" data-sid="${s.id}" data-e="${ei}"><td>${esc(exName(e.key, e.part))}${e.slotKey && e.key !== e.slotKey ? ' 🔁' : ''} <span class="sub">›</span></td><td>${esc(compact(doneSets(e)))}</td></tr>`).join('')}</table>
      <div style="text-align:right;margin-top:6px"><button class="btn sm red" data-act="del-session" data-id="${s.id}">删除这次训练</button></div></div>`;
  });
  if (!ss.length) {
    if (d <= t) h += `<div class="row" style="margin:6px 0"><button class="btn sm ${S.rest[d] ? '' : 'gray'}" data-act="rest" data-d="${d}">${S.rest[d] ? '✓ 已标记休息（点击取消）' : '😴 标记为休息日'}</button>
      ${!S.current ? `<button class="btn sm gray" data-act="pick-day" data-date="${d}">＋ 补记训练</button>` : ''}</div>`;
    else h += `<div class="sub">还没到这一天。</div>`;
  }
  const ds = dietStatus(d);
  h += `<h3>饮食</h3><div class="row between"><span class="sub">${ds ? esc(ds.long) : '没有记录'}</span><button class="btn sm" data-act="go-diet" data-d="${d}">${dietItems(d).length ? '查看 / 修改' : '去记录'}</button></div>
    <h3>体重与围度</h3><div class="row"><input class="num-input grow" id="dw-w" inputmode="decimal" placeholder="晨重 kg" value="${w.w || ''}" style="font-size:17px"><input class="num-input grow" id="dw-waist" inputmode="decimal" placeholder="腰围 cm" value="${w.waist || ''}" style="font-size:17px"><input class="num-input grow" id="dw-arm" inputmode="decimal" placeholder="臂围 cm" value="${w.arm || ''}" style="font-size:17px"></div>
    <button class="btn block" data-act="save-dw" data-d="${d}" style="margin-top:8px">保存体重 / 围度</button>`;
  openSheet(h);
}
