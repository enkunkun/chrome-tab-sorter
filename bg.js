// ツールバーのアイコンで片付けページを開く。開いていればそのタブに切り替える
chrome.action.onClicked.addListener(async (tab) => {
  const url = chrome.runtime.getURL('organize.html');
  const [open] = await chrome.tabs.query({url});
  if (open) {
    await chrome.tabs.update(open.id, {active: true});
    await chrome.windows.update(open.windowId, {focused: true});
    await chrome.tabs.reload(open.id);
    return;
  }
  await chrome.tabs.create({url, windowId: tab.windowId});
});
