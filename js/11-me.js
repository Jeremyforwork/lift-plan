'use strict';
// 我的
function viewLibInner() {
  return P.DAYS.map(d => {
    const seen = {};
    return `<div class="lib-day">${esc(d.name)} · ${esc(d.sub)}</div>` + d.items.filter(it => (seen[it.key] ? false : (seen[it.key] = true)))
      .map(it => exMini(it.key, esc(P.EX[it.key].muscle) + (altsFor(it.key).length ? ` · 可替换 ${altsFor(it.key).length} 个` : ''), `data-act="ex-info" data-key="${it.key}" data-code="${d.code}"`)).join('');
  }).join('') + `<div class="lib-day">全部替换动作（按部位）</div>` +
    P.GROUPS.map(([g, keys]) => sec(g, keys.map(k => exMini(k, esc(P.EX[k].muscle), `data-act="ex-info" data-key="${k}"`)).join(''))).join('');
}
function viewMe() {
  const lb = S.settings.lastBackup;
  let h = `<h1>我的</h1>`;
  h += `<div class="card"><b>数据与备份</b><div class="sub" style="margin:4px 0 10px">数据只存在这台手机的这个 App 里。删除主屏幕图标会一起删除数据，换手机前先备份。上次备份：${lb || '从未'}${S.settings.persisted ? ' · 已开启持久存储' : ''}</div>
    <div class="row"><button class="btn grow" data-act="export">导出备份</button><button class="btn gray grow" data-act="import">从备份恢复</button></div>
    <input type="file" id="import-file" accept=".json,application/json" class="hidden">
    <div class="sub" style="margin-top:8px">导出后选“存储到文件”→ iCloud 云盘。共 ${finished().length} 次训练、${Object.keys(S.weights).length} 天体重、${Object.keys(S.diet).length} 天饮食记录。</div></div>`;
  h += `<div class="card"><b>每日目标</b><div class="sub" style="margin:4px 0 8px">按体重趋势调整热量：连续 2 周涨不到 0.1 kg 就加 150–200</div>
    <div class="row"><label class="fl grow">热量 kcal<input id="set-kcal" inputmode="numeric" value="${S.settings.kcal}"></label><label class="fl grow">蛋白质 g<input id="set-p" inputmode="numeric" value="${S.settings.protein}"></label></div>
    <button class="btn block" data-act="save-targets" style="margin-top:8px">保存目标</button></div>`;
  h += sec('动作库', viewLibInner());
  h += sec(`自定义食物（${S.foods.length}）`, S.foods.length ? S.foods.map(f => `<div class="food-row"><div class="grow"><div>${esc(f.name)}</div><div class="sub">${esc(f.unit)} · ${f.kcal} kcal · ${f.p} g</div></div><button class="btn sm red" data-act="cf-del" data-id="${f.id}">删除</button></div>`).join('') : '<div class="sub">在饮食页添加食物时可以新建</div>');
  h += sec('核心数字', tbl(['项目', '目标', '说明'], P.KEY_NUMBERS) + tbl(['指标', '现在', '12 周目标'], P.GOALS_12W));
  h += sec('训练规则', `<div class="tip">RIR = 这组做完还能再做几次。RIR 2 = 还剩 2 次的力气。动作速度明显变慢、开始费劲，通常就是还剩 1–2 次。</div>` + tbl(['规则', '怎么做', '依据'], P.RULES));
  h += sec('漏练了怎么办', `<div class="tip">计划是一个顺序：上A → 下A → 上B → 下B →（上C）→ 上A。哪天没去，下次接着做下一个。</div>` + tbl(['情况', '怎么办'], MISSED) + tbl(['情况', '怎么调'], P.TRAIN_ADJ));
  h += sec('换动作的规则', `<ul><li>训练中点动作右边的“换”，列出练同一部位、动作相近的替代动作</li><li>连续 2 次都换成同一个动作，下次默认用它；连续 2 次换回原动作，就恢复原计划</li><li>加重提示按实际做的动作分别计算</li><li>可以按任意顺序做，也可以加动作或今天不做某个动作</li></ul>`);
  h += sec('卧推瓶颈突破', tbl(['原因', '说明', '做法'], P.BENCH_WHY));
  h += sec('参考吃法', tbl(['时间', '餐次', '吃什么', 'kcal', '蛋白'], P.MEALS) + tbl(['营养素', '目标', '说明'], P.MACROS) + tbl(['要点', '说明'], P.TIMING_NOTES));
  h += sec('外卖怎么点', tbl(['推荐', '怎么点', '蛋白质'], P.TAKEOUT) + `<div class="sub">${esc(P.TAKEOUT_AVOID)}</div>`);
  h += sec('胀气怎么办', tbl(['换成', '说明'], P.DAIRY) + `<h3>蛋白粉</h3><ol>${P.WHEY_TIPS.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`);
  h += sec('补剂', tbl(['补剂', '建议', '怎么吃', '依据'], P.SUPPS));
  h += sec('热量调整规则', tbl(['周均体重变化', '怎么调'], P.CAL_ADJ) + `<ul>${P.CAL_NOTES.map(x => `<li class="sub">${esc(x)}</li>`).join('')}</ul>`);
  h += sec('常见问题', tbl(['问题', '回答'], P.FAQ));
  h += sec('参考文献', P.REFS.map(([c, items]) => `<h3>${esc(c)}</h3><ol>${items.map(([tt, u, n]) => `<li style="font-size:13px;margin:4px 0">${esc(tt)}${n ? `<br><span class="sub">→ ${esc(n)}</span>` : ''}<br><a href="${esc(u)}" target="_blank" rel="noopener" style="font-size:12px;word-break:break-all">${esc(u)}</a></li>`).join('')}</ol>`).join(''));
  h += `<div class="card"><b>危险操作</b><div class="sub" style="margin:4px 0 8px">清空后无法恢复，除非你有备份文件。</div><button class="btn red block" data-act="wipe">清空所有数据</button></div>
    <div class="sub" style="text-align:center;margin:16px 0">版本 ${VERSION} · 动作图片来自 free-exercise-db（公共领域授权）<br>本计划用于健康成年人的一般健身指导，不替代医疗建议</div>`;
  return h;
}
