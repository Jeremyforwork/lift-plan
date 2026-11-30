'use strict';
// 饮食页
function viewDiet() {
  const d = ui.dietDate, t = today(), y = addDays(d, -1);
  const tt = dietTotals(d), items = dietItems(d), yItems = dietItems(y);
  let h = `<div class="cal-head"><div class="ym"><button class="arrow" data-act="diet-prev">‹</button><div><div class="y">饮食</div><div class="m" style="font-size:20px">${d === t ? '今天' : cn(d)}</div></div><button class="arrow" data-act="diet-next" ${d >= t ? 'disabled style="opacity:.3"' : ''}>›</button></div>
    ${d !== t ? '<button class="btn sm gray" data-act="diet-today">回到今天</button>' : ''}</div>`;
  h += `<div class="card">${progress('热量', tt.kcal, S.settings.kcal, 'kcal')}${progress('蛋白质', tt.p, S.settings.protein, 'g', [120, 150])}`;
  const hr = new Date().getHours();
  if (d === t && hr >= 21 && tt.p < 120 && items.length) {
    const gap = 120 - tt.p;
    h += `<div class="banner">蛋白质还差约 ${gap} g。睡前可以来${gap > 20 ? '一勺蛋白粉（24 g）+ 一盒舒化奶（8 g）' : '一盒希腊酸奶 200 g（16 g）或一勺蛋白粉（24 g）'}。</div>`;
  }
  if (d === t && hr >= 21 && tt.kcal < S.settings.kcal - 400 && items.length) {
    h += `<div class="banner">热量还差约 ${S.settings.kcal - tt.kcal} kcal。睡前加一份：坚果 + 香蕉 + 舒化奶 ≈ 390 kcal。</div>`;
  }
  h += `<div class="sub">外卖按常见一人份估算，不同店家可能差 300 kcal 以上，蛋白质相对准。最终以体重变化为准。</div></div>`;
  if (!items.length && yItems.length) h += `<button class="btn gray block" data-act="copy-day" data-from="${y}" data-to="${d}">📋 复制前一天的全部饮食（${yItems.length} 项）</button>`;
  P.MEAL_NAMES.forEach(m => {
    const mi = items.map((it, i) => ({ it, i })).filter(x => x.it.meal === m);
    const mt = dietTotals(d, m), ym = yItems.filter(x => x.meal === m);
    h += `<div class="card meal"><div class="row between"><b>${m}</b><span class="sub">${mi.length ? `${mt.kcal} kcal · ${mt.p} g` : ''}</span></div>
      ${mi.map(({ it, i }) => `<div class="food-row" data-act="edit-item" data-i="${i}"><div class="grow"><div>${esc(it.name)}</div><div class="sub">${fmtQ(it.qty)} × ${esc(it.unit)}</div></div>
        <div class="fr-n"><b>${Math.round(it.kcal * it.qty)}</b><span class="sub"> kcal</span><br><span class="sub">${Math.round(it.p * it.qty * 10) / 10} g</span></div></div>`).join('')}
      <div class="row" style="margin-top:6px"><button class="btn sm" data-act="food-pick" data-meal="${m}">＋ 添加</button>
      ${!mi.length && ym.length ? `<button class="btn sm gray" data-act="copy-day" data-from="${y}" data-to="${d}" data-meal="${m}">复制前一天的${m}</button>` : ''}</div></div>`;
  });
  const r = S.diet[d] || { checks: {} };
  h += sec(`懒得记？快速打卡（${checkCount(d)}/6）`, `<div class="check-grid" id="quick-checks">${CHECKS.map(([k, n]) =>
    `<button class="check ${r.checks[k] ? 'on' : ''}" data-act="check" data-d="${d}" data-k="${k}"><span class="box">${r.checks[k] ? '✓' : ''}</span>${esc(n)}</button>`).join('')}</div>`);
  return h;
}

function foodList() {
  const q = ui.foodQ.trim().toLowerCase();
  let list;
  if (q) list = S.foods.concat(P.FOODS).filter(f => f.name.toLowerCase().includes(q));
  else if (ui.foodCat === '常吃') list = S.foods.slice().reverse().concat(recentFoods().filter(f => !f.custom)).filter((f, i, a) => a.findIndex(x => x.id === f.id) === i);
  else list = P.FOODS.filter(f => f.cat === ui.foodCat);
  if (!list.length) return `<div class="sub" style="padding:16px 0;text-align:center">${q ? '没找到，可以点下面“自定义食物”添加' : '还没有常吃的。记过的食物和自定义食物会出现在这里'}</div>`;
  return list.map(f => `<div class="food-row" data-act="food-sel" data-id="${f.id}"><div class="grow"><div>${esc(f.name)}${f.custom ? ' <span class="pill purple">自定义</span>' : ''}</div><div class="sub">${esc(f.unit)}</div></div>
    <div class="fr-n"><b>${f.kcal}</b><span class="sub"> kcal</span><br><span class="sub">${f.p} g 蛋白</span></div></div>`).join('');
}
function showFoodPicker(meal) {
  ui.pickMeal = meal;
  const cats = ['常吃'].concat(P.FOOD_CATS);
  openSheet(`<h2 style="margin-top:0">添加到${esc(meal)}</h2>
    <input id="food-q" class="search" placeholder="搜索：黄焖鸡、鸡蛋、舒化奶…" value="${esc(ui.foodQ)}" autocomplete="off">
    <div class="chips">${cats.map(c => `<button class="${!ui.foodQ && ui.foodCat === c ? 'on' : ''}" data-act="food-cat" data-c="${c}">${c}</button>`).join('')}</div>
    <div id="food-list">${foodList()}</div>
    <button class="btn gray block" data-act="custom-food" style="margin-top:10px">＋ 自定义食物（照包装营养表填）</button>`);
}
function showQty(opts) {
  // opts: {f, meal} 新增；或 {i} 编辑已有
  const d = ui.dietDate, it = opts.i != null ? dietItems(d)[opts.i] : null;
  const f = it || opts.f, q = it ? it.qty : 1;
  ui.qty = q; ui.qtyCtx = opts;
  openSheet(`<h2 style="margin-top:0">${esc(f.name)}</h2><div class="sub">每 ${esc(f.unit)}：${f.kcal} kcal · 蛋白 ${f.p} g</div>
    <div class="qty"><button class="qbtn" data-act="qty" data-dq="-0.5">−</button><div><div id="qty-v" class="qv">${fmtQ(q)}</div><div class="sub">× ${esc(f.unit)}</div></div><button class="qbtn" data-act="qty" data-dq="0.5">＋</button></div>
    <div class="chips" style="justify-content:center">${[0.5, 1, 1.5, 2, 3].map(x => `<button data-act="qty-set" data-q="${x}">${x}</button>`).join('')}</div>
    <div id="qty-sum" class="sub" style="text-align:center;margin:6px 0">${Math.round(f.kcal * q)} kcal · ${Math.round(f.p * q * 10) / 10} g 蛋白</div>
    ${it ? `<div class="row"><select id="qty-meal">${P.MEAL_NAMES.map(m => `<option ${m === it.meal ? 'selected' : ''}>${m}</option>`).join('')}</select></div>` : ''}
    <button class="btn block" data-act="qty-ok" style="margin-top:10px">${it ? '保存' : `加到${esc(opts.meal)}`}</button>
    ${it ? `<button class="btn red block" data-act="item-del" style="margin-top:8px">删除</button>` : ''}`);
}
function showCustomFood() {
  openSheet(`<h2 style="margin-top:0">自定义食物</h2><div class="sub">包装食品照营养成分表填最准。外卖可以按自己常点的店估一个数，保存后在“常吃”里一键添加。</div>
    <label class="fl">名称<input id="cf-name" placeholder="例：楼下黄焖鸡（大份）"></label>
    <label class="fl">单位<input id="cf-unit" placeholder="例：1 份、100 g、1 瓶" value="1 份"></label>
    <div class="row"><label class="fl grow">热量 kcal<input id="cf-kcal" inputmode="decimal"></label><label class="fl grow">蛋白质 g<input id="cf-p" inputmode="decimal"></label></div>
    <button class="btn block" data-act="cf-save" style="margin-top:10px">保存并添加到${esc(ui.pickMeal || defaultMeal())}</button>`);
}
