const S = 'http://127.0.0.1:8765';
const log = (m) => { document.getElementById('log').textContent += m + '\n'; };
let self = null;
chrome.tabs.getCurrent(t => { self = t; });

async function dump() {
  const tabs = await chrome.tabs.query({});
  const wins = await chrome.windows.getAll();
  return {
    self: self && self.id,
    windows: wins.map(w => ({windowId: w.id, type: w.type, state: w.state, focused: w.focused})),
    tabs: tabs.map(t => ({tabId: t.id, windowId: t.windowId, index: t.index, pinned: t.pinned,
      url: t.url, title: t.title, groupId: t.groupId, discarded: t.discarded}))
  };
}

async function apply(moves) {
  const results = [];
  for (const m of moves) {
    try {
      const t = await chrome.tabs.get(m.tabId);
      if (t.url !== m.expectUrl) { results.push({tabId: m.tabId, status: 'skip', why: 'url changed', url: t.url}); continue; }
      if (t.pinned) { results.push({tabId: m.tabId, status: 'skip', why: 'pinned'}); continue; }
      if (t.windowId === m.toWindowId) { results.push({tabId: m.tabId, status: 'skip', why: 'already there'}); continue; }
      const r = await chrome.tabs.move(m.tabId, {windowId: m.toWindowId, index: -1});
      const after = await chrome.tabs.get(m.tabId);
      results.push({tabId: m.tabId, status: after.windowId === m.toWindowId && after.url === m.expectUrl ? 'ok' : 'check', windowId: after.windowId, url: after.url});
    } catch (e) {
      results.push({tabId: m.tabId, status: 'error', why: String(e)});
    }
  }
  return results;
}

async function label(labels) {
  // labels: [{windowId, title, color}]。窓内の固定でないタブを 1 つのタブグループにまとめる
  const out = [];
  for (const l of labels) {
    try {
      const tabs = (await chrome.tabs.query({windowId: l.windowId})).filter(t => !t.pinned && t.id !== (self && self.id));
      if (!tabs.length) { out.push({windowId: l.windowId, status: 'skip', why: 'no tabs'}); continue; }
      const gid = await chrome.tabs.group({tabIds: tabs.map(t => t.id), createProperties: {windowId: l.windowId}});
      await chrome.tabGroups.update(gid, {title: l.title, color: l.color, collapsed: false});
      out.push({windowId: l.windowId, status: 'ok', groupId: gid, count: tabs.length});
    } catch (e) { out.push({windowId: l.windowId, status: 'error', why: String(e)}); }
  }
  return out;
}

async function poll() {
  try {
    const r = await fetch(S + '/cmd');
    const cmd = await r.json();
    if (cmd && cmd.op) {
      document.title = 'Tab Sorter: ' + cmd.op;
      log('cmd ' + cmd.op);
      let body;
      if (cmd.op === 'dump') body = await dump();
      else if (cmd.op === 'apply') body = {results: await apply(cmd.moves), after: await dump()};
      else if (cmd.op === 'label') body = {results: await label(cmd.labels), after: await dump()};
      else if (cmd.op === 'open_organize') { await chrome.tabs.create({url: chrome.runtime.getURL('organize.html'), windowId: cmd.windowId, active: true}); body = {ok: true}; }
      else if (cmd.op === 'reload') { await fetch(S + '/report', {method: 'POST', body: JSON.stringify({op: 'reload', seq: cmd.seq, body: {ok: true}})}); chrome.runtime.reload(); return; }
      await fetch(S + '/report', {method: 'POST', body: JSON.stringify({op: cmd.op, seq: cmd.seq, body})});
      document.title = 'Tab Sorter: 完了 ' + cmd.op;
      log('done ' + cmd.op);
    }
  } catch (e) { log('err ' + e); }
  setTimeout(poll, 2000);
}
poll();
