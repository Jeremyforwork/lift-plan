'use strict';
// 首页
function nextWorkoutCard(t) {
  const f = finished(), k = f.length + 1, ph = nextPhase(), code = nextCode(), d = DAY[code], prefs = swapPrefs();
  const cls = ph.id === 'deload' ? 'yellow' : ph.id === 'adapt' ? 'blue' : 'green';
  let h = `<div class="card"><div class="row between"><span class="sub">下一次训练 · 第 ${k} 次</span><span class="pill ${cls}">${esc(ph.name)}</span></div>
    <div class="next-title">${esc(d.name)}</div><div class="sub">${esc(d.sub)} · ${esc(d.time)}</div>`;
  if (ph.id === 'adapt') h += `<div class="banner blue">适应期（前 8 次）：每个动作少做 1 组，RIR 2–3，先把动作做标准、找到合适重量。</div>`;
  if (ph.id === 'deload') h += `<div class="banner">减载：组数减半，重量不变或减 10%，RIR 4 以上。${ph.test ? '这几次里找一天测卧推和深蹲 5RM。' : ''}</div>`;
  if (f.length) {
    const gap = daysBetween(last(f).date, t);
    if (gap >= 8) h += `<div class="banner">已经 ${gap} 天没练了。重量先减 10%，一两次就能恢复，接着顺序往下练就行。</div>`;
  }
  if (code === 'E') h += `<div class="sub" style="margin:6px 0">上肢 C 是可选的，不想练可以点“换一个”选上肢 A。</div>`;
  const seen = {};
  h += `<div style="margin-top:6px">` + d.items.filter(it => (seen[it.key] ? false : (seen[it.key] = true))).map(it => {
    const key = defaultKey(it, prefs);
    const rx = d.items.filter(x => x.key === it.key).map(x => `${x.part ? x.part + ' ' : ''}${planSets(x, ph).n} 组 × ${x.reps} 次`).join(' + ');
    return exMini(key, esc(rx) + (key !== it.key ? ` <span class="pill purple">常用替换</span>` : ''), `data-act="ex-info" data-key="${key}" data-code="${code}"`);
  }).join('') + `</div>
    <div class="row" style="margin-top:12px"><button class="btn grow" data-act="start" data-code="${code}">开始训练</button><button class="btn gray" data-act="pick-day">换一个</button></div>
    <div class="row" style="margin-top:8px"><button class="btn gray grow" data-act="rest" data-d="${t}">😴 今天休息</button></div>
    ${ph.id !== 'deload' ? `<div style="text-align:center;margin-top:8px"><button class="sub" data-act="force-deload">感觉很累？下次改成减载</button></div>`
      : (ph.forced ? `<div style="text-align:center;margin-top:8px"><button class="sub" data-act="cancel-deload">取消手动减载</button></div>` : '')}</div>`;
  return h;
}
function restCard(t) {
  const d = DAY[nextCode()];
  return `<div class="card rest-card"><div class="row between"><div><div class="sub">今天</div><div class="next-title">😴 休息日</div></div>
    <button class="btn sm gray" data-act="rest" data-d="${t}">撤销</button></div>
    <ul class="restlist"><li>饭照样吃够约 ${S.settings.kcal} kcal，肌肉是在休息时长的</li><li>肌酸照常吃 5 g，蛋白粉下午或睡前喝</li><li>可以散步，每天 6000–8000 步</li></ul>
    <div class="sub">下次训练：<b>${esc(d.name)}</b> · ${esc(d.sub)}</div>
    <div style="text-align:center;margin-top:8px"><button class="sub" data-act="start" data-code="${d.code}">还是想练？开始训练</button></div></div>`;
}
function viewHome() {
  const t = today(), f = finished();
  let h = `<div class="row between"><h1>今天</h1><span class="sub">${cn(t)}</span></div>`;
  const lb = S.settings.lastBackup;
  if ((f.length >= 3 && !lb) || (lb && daysBetween(lb, t) >= 7)) {
    h += `<div class="banner">📦 ${lb ? `上次备份是 ${daysBetween(lb, t)} 天前` : '还没备份过'}。数据只存在这台手机里，建议每周备份一次。<button class="btn sm" data-act="export" style="margin-left:6px">立即备份</button></div>`;
  }
  const doneToday = f.filter(s => s.date === t);
  if (S.current) {
    const c = S.current, done = c.entries.reduce((a, e) => a + e.sets.filter(x => x.done).length, 0), all = c.entries.reduce((a, e) => a + e.sets.length, 0);
    h += `<div class="card"><div class="sub">训练进行中</div><div class="next-title">${esc(DAY[c.code].name)}</div><div class="sub">已完成 ${done} / ${all} 组</div>
      <div style="margin-top:10px"><button class="btn block" data-act="go-workout">继续训练</button></div></div>`;
  } else if (S.rest[t]) {
    h += restCard(t);
  } else if (doneToday.length) {
    h += suppLeft(t).length ? suppCard(t, true) : '';
    h += `<div class="card"><div class="sub">今天已完成</div><div class="next-title">✅ ${doneToday.map(s => esc(DAY[s.code].name)).join('、')}</div>
      <div class="sub">下次：${esc(DAY[nextCode()].name)}</div></div>`;
  } else {
    h += nextWorkoutCard(t);
  }
  if (!(doneToday.length && suppLeft(t).length)) h += suppCard(t, false);
  // 体重
  const w = S.weights[t] || {}, wa = weekAvgs(), thisMon = mondayOf(t);
  const cur = wa.find(x => x.week === thisMon), prev = wa.filter(x => x.week < thisMon).pop();
  const adv = calAdvice();
  h += `<div class="card"><div class="row between"><b>今日晨重</b><span class="sub">起床、上完厕所、吃东西前</span></div>
    <div class="row" style="margin-top:8px"><input class="num-input grow" id="w-today" inputmode="decimal" placeholder="kg" value="${w.w || ''}"><button class="btn" data-act="save-w">保存</button></div>
    <div class="kpis" style="margin-top:10px"><div class="kpi"><div class="k">本周平均</div><div class="v">${cur ? cur.avg.toFixed(1) : '—'}</div></div>
    <div class="kpi"><div class="k">上周平均</div><div class="v">${prev ? prev.avg.toFixed(1) : '—'}</div></div>
    <div class="kpi"><div class="k">比上周</div><div class="v">${cur && prev ? sign(cur.avg - prev.avg) : '—'}</div></div></div>
    ${adviceBanner(adv)}</div>`;
  // 饮食摘要
  const tt = dietTotals(t);
  h += `<div class="card"><div class="row between"><b>今日饮食</b><button class="btn sm" data-act="go-diet" data-d="${t}">＋ 记录</button></div>
    ${progress('热量', tt.kcal, S.settings.kcal, 'kcal')}${progress('蛋白质', tt.p, S.settings.protein, 'g', [120, 150])}
    ${dietItems(t).length ? '' : `<div class="sub">还没记录。${checkCount(t) ? `快速打卡 ${checkCount(t)}/6。` : ''}</div>`}</div>`;
  return h;
}
function adviceBanner(adv) {
  const cls = adv.level === 'ok' ? 'green' : adv.level === 'wait' ? 'blue' : '';
  const btn = adv.to ? `<div style="margin-top:6px"><button class="btn sm" data-act="set-kcal" data-v="${adv.to}">把每日目标改成 ${adv.to} kcal</button></div>` : '';
  return `<div class="banner ${cls}" style="margin-bottom:0">${esc(adv.text)}${btn}</div>`;
}
function pickDay(date) {
  const nx = nextCode();
  openSheet(`<h2 style="margin-top:0">${date && date !== today() ? `补记 ${cn(date)} 的训练` : '选择这次练什么'}</h2>
    ${(!date || date === today()) && finished().some(s => s.date === today()) ? `<div class="banner">今天已经练过 ${finished().filter(s => s.date === today()).map(s => esc(DAY[s.code].name)).join('、')}。不是要再练一次的话，点右上角 ✕ 关掉就行。</div>` : ''}
    <div class="sub" style="margin-bottom:8px">按顺序下一个是 <b>${esc(DAY[nx].name)}</b></div>
    ${P.DAYS.map(d => `<button class="card row" style="width:100%;text-align:left;margin:8px 0;border:${d.code === nx ? '2px solid #0a7cff' : '1px solid #e5e7eb'}" data-act="start" data-code="${d.code}" ${date ? `data-date="${date}"` : ''}>
      <span class="tag ${d.code}" style="width:42px;text-align:center;font-size:13px;padding:4px 0">${SHORT[d.code]}</span><span class="grow"><b>${esc(d.name)}</b><br><span class="sub">${esc(d.sub)}</span></span></button>`).join('')}`);
}
