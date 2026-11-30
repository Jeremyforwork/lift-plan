'use strict';
// 组间休息计时、屏幕常亮、备份
let audioCtx = null;
document.addEventListener('touchstart', () => {
  if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* ignore */ } }
}, { once: true, passive: true });
function beep() {
  if (audioCtx) {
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
  }
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
}
function startTimer(sec, label) { S.timer = { end: Date.now() + sec * 1000, total: sec, label, beeped: false }; save(); tickTimer(); }
function tickTimer() {
  const el = $('#timer'), t = S.timer;
  document.body.classList.toggle('has-timer', !!t);
  if (!t) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  const left = Math.round((t.end - Date.now()) / 1000), over = left <= 0;
  if (over && !t.beeped) { t.beeped = true; save(); if (document.visibilityState === 'visible') beep(); }
  const shown = Math.abs(left);
  el.classList.toggle('over', over);
  const pct = Math.max(0, Math.min(100, (1 - left / t.total) * 100));
  el.innerHTML = `<div class="t">${over ? '+' : ''}${Math.floor(shown / 60)}:${pad(shown % 60)}</div>
    <div class="lab">${over ? '休息结束，开始下一组' : '组间休息'}<br>${esc(t.label || '')}</div>
    <button data-act="t-minus">−15s</button><button data-act="t-plus">+30s</button><button data-act="t-skip">${over ? '关闭' : '跳过'}</button>
    <div class="bar" style="width:${pct}%"></div>`;
  if (over && left < -600) { S.timer = null; save(); tickTimer(); }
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

async function exportData() {
  const t = today();
  const blob = new Blob([JSON.stringify({ app: 'liftplan', version: VERSION, exportedAt: new Date().toISOString(), data: S }, null, 1)], { type: 'application/json' });
  const name = `增肌计划备份-${t}.json`;
  try {
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: name });
    else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
    S.settings.lastBackup = t; save(); render(); toast('备份已导出');
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    toast('导出失败：' + (e && e.message ? e.message : e));
  }
}
// 支持 1.0 和 2.0 的备份文件
function importData(file) {
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const j = JSON.parse(rd.result), d = j && j.data;
      if (!d || !Array.isArray(d.sessions) || (d.v !== 1 && d.v !== 2)) throw new Error('不是有效的备份文件');
      if (!confirm(`用这个备份覆盖当前数据？\n备份时间：${(j.exportedAt || '').slice(0, 10)}\n训练 ${d.sessions.filter(s => s.finishedAt).length} 次`)) return;
      try { localStorage.setItem(KEY + '.before-import', JSON.stringify(S)); } catch (e) { /* ignore */ }
      const m = migrate(JSON.parse(JSON.stringify(d)), null);
      if (!m) throw new Error('备份文件版本不支持');
      S = m; save(); ui.tab = 'home'; closeSheet(); render(); toast('已恢复');
    } catch (e) { toast('恢复失败：' + e.message); }
  };
  rd.readAsText(file);
}
