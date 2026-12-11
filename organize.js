const COLORS = {grey: '#8a8a8a', blue: '#3b82f6', red: '#ef4444', yellow: '#eab308', green: '#22c55e', pink: '#ec4899', purple: '#a855f7', cyan: '#06b6d4', orange: '#f97316'};
const DAY = 86400000;
const checked = new Set();
let rows = [];
let suggested = new Set();

function ago(ms) {
  if (!ms) return '';
  const d = Math.floor((Date.now() - ms) / DAY);
  if (d < 1) return '今日';
  if (d < 30) return `${d} 日前`;
  return `${Math.floor(d / 30)} か月前`;
}

function reason(t, dupLoser) {
  let u;
  try { u = new URL(t.url); } catch { return null; }
  if (dupLoser) return '同じページがほかにもある';
  if (t.url.startsWith('chrome://newtab')) return '空のタブ';
  if (u.hostname.startsWith('www.google.') && u.pathname === '/search') return '検索結果';
  if (/accounts\.google\.com|cloudflareaccess\.com/.test(u.hostname) || /^(sign in|login)\b|ログイン/i.test(t.title)) return 'ログイン画面';
  if (t.lastAccessed && Date.now() - t.lastAccessed > 30 * DAY) return '30 日以上開いていない';
  return null;
}

async function load() {
  const me = await chrome.tabs.getCurrent();
  const tabs = (await chrome.tabs.query({})).filter(t => !t.pinned && t.id !== me.id && !t.url.startsWith('chrome-extension://') && !t.url.startsWith('chrome://extensions'));
  const groups = {};
  for (const g of await chrome.tabGroups.query({})) groups[g.id] = g;

  // 同じ URL は最後に見たものだけ残す
  const byUrl = {};
  for (const t of tabs) (byUrl[t.url] ||= []).push(t);
  const losers = new Set();
  for (const list of Object.values(byUrl)) {
    if (list.length < 2) continue;
    list.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
    list.slice(1).forEach(t => losers.add(t.id));
  }

  const byWin = {};
  for (const t of tabs) (byWin[t.windowId] ||= []).push(t);
  const main = document.getElementById('main');
  main.textContent = '';
  rows = [];
  suggested = new Set();
  for (const [wid, list] of Object.entries(byWin)) {
    list.sort((a, b) => a.index - b.index);
    const g = groups[list.find(t => t.groupId !== -1)?.groupId];
    const sec = document.createElement('section');
    const head = document.createElement('div');
    head.className = 'gh';
    head.innerHTML = `<span class="dot"></span><h2></h2><span class="n"></span><button>この窓を全部選ぶ</button>`;
    head.querySelector('.dot').style.background = g ? COLORS[g.color] : COLORS.grey;
    head.querySelector('h2').textContent = g ? g.title : `窓 ${wid}`;
    head.querySelector('.n').textContent = `${list.length} 枚`;
    head.querySelector('button').onclick = () => { list.forEach(t => checked.add(t.id)); render(); };
    sec.append(head);
    for (const t of list) {
      const why = reason(t, losers.has(t.id));
      if (why) { suggested.add(t.id); checked.add(t.id); }
      const r = document.createElement('div');
      r.className = 'row';
      r.dataset.id = t.id;
      const host = (() => { try { return new URL(t.url).hostname; } catch { return ''; } })();
      r.innerHTML = `<input type="checkbox"><img alt=""><span class="t"></span><span class="why"></span><span class="age"></span>`;
      if (t.favIconUrl && /^https?:|^data:/.test(t.favIconUrl)) r.querySelector('img').src = t.favIconUrl;
      const ts = r.querySelector('.t');
      ts.textContent = t.title || t.url;
      const sm = document.createElement('small'); sm.textContent = host; ts.append(sm);
      r.title = t.url;
      r.querySelector('.why').textContent = why || '';
      r.querySelector('.age').textContent = ago(t.lastAccessed);
      r.onclick = () => { checked.has(t.id) ? checked.delete(t.id) : checked.add(t.id); render(); };
      sec.append(r);
      rows.push(r);
    }
    main.append(sec);
  }
  render();
}

function render() {
  for (const r of rows) {
    const on = checked.has(Number(r.dataset.id));
    r.classList.toggle('on', on);
    r.querySelector('input').checked = on;
  }
  const b = document.getElementById('close');
  b.disabled = checked.size === 0;
  b.textContent = `チェックしたタブを閉じる（${checked.size} 枚）`;
}

document.getElementById('suggest').onclick = () => { checked.clear(); suggested.forEach(id => checked.add(id)); render(); };
document.getElementById('none').onclick = () => { checked.clear(); render(); };
document.getElementById('close').onclick = async () => {
  const ids = [...checked];
  const closed = [];
  for (const id of ids) {
    try { const t = await chrome.tabs.get(id); await chrome.tabs.remove(id); closed.push({title: t.title, url: t.url}); } catch (e) { /* もう無いタブは飛ばす */ }
  }
  try { await fetch('http://127.0.0.1:8765/report', {method: 'POST', body: JSON.stringify({op: 'closed', seq: Date.now(), body: closed})}); } catch {}
  checked.clear();
  document.getElementById('msg').textContent = `${closed.length} 枚閉じた。戻すときは「履歴 > 最近閉じたタブ」から。`;
  await load();
};
load();
