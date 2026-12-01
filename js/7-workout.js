'use strict';
// 训练中
function startWorkout(code, date) {
  if (S.current) { ui.tab = 'workout'; render(); return; }
  const ph = nextPhase(), d = DAY[code], prefs = swapPrefs();
  S.current = { id: uid(), code, date: date || today(), startedAt: Date.now(), phase: { id: ph.id, name: ph.name },
    entries: d.items.map(it => makeEntry(it, defaultKey(it, prefs), ph)) };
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
  delete S.rest[c.date];
  if (c.phase.id === 'deload' && S.settings.forceDeload) S.settings.forceDeload = false;
  S.current = null; S.timer = null; save(); keepAwake(false);
  ui.tab = 'home'; render(); window.scrollTo(0, 0);
  const mins = Math.round((c.finishedAt - c.startedAt) / 60000);
  if (c.date === today() && suppLeft(c.date).length) {
    openSheet(`<div class="done-head"><div class="dh-big">💪 训练完成</div><div class="sub">${esc(DAY[c.code].name)} · ${n} 组${mins > 0 && mins < 300 ? ` · ${mins} 分钟` : ''}</div></div>
      <div id="supp-sheet">${suppCard(c.date, true)}</div><div class="sub" style="text-align:center">现在没空吃也没关系，首页会一直提醒，直到你点掉</div>`);
    beep();
  } else toast('训练已保存 💪');
}
function discardWorkout() { S.current = null; S.timer = null; save(); keepAwake(false); ui.tab = 'home'; render(); }
function curPhase() { return S.current ? S.current.phase : nextPhase(); }

function viewWorkout() {
  const c = S.current;
  if (!c) { ui.tab = 'home'; return viewHome(); }
  const d = DAY[c.code];
  const doneN = c.entries.reduce((a, e) => a + e.sets.filter(x => x.done).length, 0);
  let h = `<div class="wk-head"><div class="row between" style="margin-bottom:4px"><button class="btn sm gray" data-act="back-home">‹ 返回</button>
    <button class="btn sm ${doneN ? 'gray' : 'red'}" data-act="cancel-workout">${doneN ? '取消训练' : '点错了，取消'}</button></div><div class="row between"><div><div class="sub">${esc(c.phase.name)} · <input type="date" value="${c.date}" data-bind="cur-date" style="padding:2px 6px"></div>
    <div class="next-title">${esc(d.name)}</div></div><button class="btn" data-act="finish">完成</button></div>
    <div class="sub">可以按任意顺序做，器械被占就点“换”</div></div>`;
  c.entries.forEach((e, ei) => {
    const ex = P.EX[e.key];
    const allDone = e.sets.length && e.sets.every(x => x.done);
    const swapped = e.slotKey && e.key !== e.slotKey;
    h += `<div class="exc ${allDone ? 'done' : ''}"><div class="top">
      <img src="${imgSrc(ex.img, 1)}" alt="" data-act="ex-info" data-key="${e.key}" data-code="${c.code}">
      <div class="grow" data-act="ex-info" data-key="${e.key}" data-code="${c.code}"><div class="nm">${ei + 1}. ${esc(ex.name)}${e.part ? ` <span class="pill">${esc(e.part)}</span>` : ''}${!e.slot ? ' <span class="pill green">加练</span>' : ''}</div>
      <div class="sub">${e.planned} 组 × ${esc(e.reps)} 次 · RIR ${esc(e.rir)} · 休息 ${Math.round(e.restSec / 6) / 10} 分钟</div>
      ${swapped ? `<div class="sub">🔁 原计划：${esc(P.EX[e.slotKey].name)}</div>` : ''}
      ${e.note ? `<div class="sub">📝 ${esc(e.note)}</div>` : ''}</div>
      <button class="btn sm gray swapbtn" data-act="swap" data-e="${ei}">换</button></div>
      ${e.hint ? `<div class="hint ${e.up ? 'up' : ''}">${e.up ? '⬆️ ' : ''}${esc(e.hint)}</div>` : ''}
      <div class="sets"><div class="set-head"><span>组</span><span>${/pullup|chinup/.test(e.key) && e.key !== 'assist_pullup' ? '附加重量 kg' : '重量 kg'}</span><span>次数</span><span></span></div>
      ${e.opt ? `<div class="sub" style="margin:2px 0 4px">最后一组看状态：${esc(P.AUTOREG_RULE)}</div>` : ''}
      ${e.sets.map((st, si) => `<div class="set ${st.done ? 'done' : ''} ${e.opt && si === e.sets.length - 1 ? 'optset' : ''}"><span class="idx">${e.opt && si === e.sets.length - 1 ? '看<br>状态' : si + 1}</span>
        <input inputmode="decimal" data-bind="w" data-e="${ei}" data-s="${si}" value="${st.w === '' ? '' : st.w}" placeholder="kg">
        <input inputmode="numeric" data-bind="r" data-e="${ei}" data-s="${si}" value="${st.r}" placeholder="${esc(e.reps.replace(/（.*）/, ''))}">
        <button class="ok" data-act="set-done" data-e="${ei}" data-s="${si}">✓</button></div>`).join('')}</div>
      <div class="mini-btns"><button class="btn sm gray" data-act="add-set" data-e="${ei}">＋ 加一组</button>${e.sets.length > 1 ? `<button class="btn sm gray" data-act="del-set" data-e="${ei}">− 删一组</button>` : ''}</div></div>`;
  });
  h += `<button class="btn gray block" data-act="add-ex" style="margin-top:6px">＋ 加一个动作</button>
    <button class="btn block" data-act="finish" style="margin-top:10px">完成训练</button>
    <div style="text-align:center;margin-top:12px"><button class="sub" data-act="discard">放弃这次训练</button></div><div style="height:70px"></div>`;
  return h;
}
// 下一个还没做完的动作（优先往后找）
function nextOpenLabel(ei, si) {
  const c = S.current, e = c.entries[ei];
  if (si + 1 < e.sets.length && !e.sets[si + 1].done) return `${exName(e.key, e.part)} 第 ${si + 2} 组`;
  const order = c.entries.map((_, i) => i).filter(i => i > ei).concat(c.entries.map((_, i) => i).filter(i => i < ei));
  const j = order.find(i => c.entries[i].sets.some(x => !x.done));
  if (j === undefined) return e.sets.some(x => !x.done) ? exName(e.key, e.part) : null;
  return `下一个：${exName(c.entries[j].key, c.entries[j].part)}`;
}

// 换动作弹层。target: {ei} 训练中；{sid, ei} 改历史记录
function showSwap(target) {
  const isHist = !!target.sid;
  const s = isHist ? S.sessions.find(x => x.id === target.sid) : S.current;
  const e = s.entries[target.ei];
  const base = e.slotKey || e.key;
  const list = [base].concat(altsFor(base)).filter((k, i, a) => a.indexOf(k) === i);
  const note = P.SWAP_NOTES[base];
  const rows = list.map(k => {
    const L = lastEntry(histOf(k, e.part), isHist ? s.id : null);
    const tags = (k === e.key ? ' <span class="pill blue">当前</span>' : '') + (k === e.slotKey ? ' <span class="pill">原计划</span>' : '');
    return exMini(k, (L ? `上次 ${esc(L.s.date.slice(5))}：${esc(compact(doneSets(L.e)))}` : esc(P.EX[k].muscle)) + tags,
      `data-act="do-swap" data-k="${k}" data-e="${target.ei}" ${isHist ? `data-sid="${s.id}"` : ''}`);
  }).join('');
  openSheet(`<h2 style="margin-top:0">${isHist ? '这次实际做的是哪个动作？' : '换成其他动作'}</h2>
    <div class="sub">${isHist ? '改了以后，加重提示和统计都按实际动作算' : '练同一部位、动作模式相近。已填的组数会一起转过去'}</div>
    ${note ? `<div class="tip">💡 ${esc(note)}</div>` : ''}<div class="card" style="padding:4px 14px">${rows}</div>
    ${isHist ? '' : `<button class="btn red block" data-act="drop-ex" data-e="${target.ei}">今天不做这个动作</button>`}`);
}
function doSwap(el) {
  const k = el.dataset.k, ei = +el.dataset.e;
  if (el.dataset.sid) {
    const s = S.sessions.find(x => x.id === el.dataset.sid), e = s.entries[ei];
    e.key = k; e.hist = histOf(k, e.part);
    save(); closeSheet(); render(); toast(`已改成「${P.EX[k].name}」`);
    if (ui.dayOpen) showDay(ui.dayOpen);
    return;
  }
  swapEntry(S.current.entries[ei], k, S.current.phase);
  save(); closeSheet(); render(); toast(`已换成「${P.EX[k].name}」`);
}
function showAddEx() {
  openSheet(`<h2 style="margin-top:0">加一个动作</h2><div class="sub">按部位分组，点一下加到最后</div>` +
    P.GROUPS.map(([g, keys]) => sec(g, keys.map(k => exMini(k, esc(P.EX[k].muscle), `data-act="do-add-ex" data-k="${k}"`)).join(''))).join(''));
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
    ${altsFor(key).length ? `<div class="sub">可替换：${altsFor(key).map(k => esc(P.EX[k].name)).join('、')}</div>` : ''}
    <h3>历史记录</h3>${recs.length ? `<table>${recs.map(r => `<tr><td style="white-space:nowrap">${r.s.date.slice(5)}</td><td>${esc(r.e.part || '')} ${esc(compact(doneSets(r.e)))}</td></tr>`).join('')}</table>` : '<div class="sub">还没有记录</div>'}`);
}
