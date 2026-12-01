importScripts('providers.js');

let historyWrites = Promise.resolve();

async function settings() {
  return makeSettings(await chrome.storage.local.get());
}

chrome.runtime.onInstalled.addListener(({ reason }) => {
  chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => {});
  if (reason === 'install') chrome.runtime.openOptionsPage();
});
chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => {});

chrome.action.onClicked.addListener(async tab => {
  const c = await settings();
  const ready = c.models[c.method] && (
    (c.method === 'gemini' && c.geminiKey) ||
    (c.method === 'groq' && c.groqKey) ||
    (c.method === 'proxy' && c.proxyUrl)
  );
  if (!ready) return chrome.runtime.openOptionsPage();

  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
  } catch {
    chrome.action.setBadgeBackgroundColor({ color: '#a53835', tabId: tab.id }).catch(() => {});
    chrome.action.setBadgeText({ text: '!', tabId: tab.id }).catch(() => {});
    setTimeout(() => chrome.action.setBadgeText({ text: '', tabId: tab.id }).catch(() => {}), 2500);
  }
});

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!sender.tab?.id || sender.frameId !== 0) return;
  if (msg.type === 'style') {
    settings().then(c => reply({ cueStyle: c.cueStyle }), () => reply({ cueStyle: 'dot' }));
    return true;
  }
  if (msg.type === 'ask') {
    runAsk(msg).then(
      result => reply({ ok: true, ...result }),
      e => reply({ ok: false, error: providerMessage(e) })
    );
    return true;
  }
  if (msg.type === 'capture') {
    capture(sender.tab).then(dataUrl => reply({ dataUrl }), () => reply({ dataUrl: null }));
    return true;
  }
});

async function capture(tab) {
  if (!(await chrome.tabs.get(tab.id)).active) return null;
  const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 85 });
  return (await chrome.tabs.get(tab.id)).active ? dataUrl : null;
}

async function runAsk({ prompt, image, meta }) {
  const c = await settings();
  const parsed = parseReply(await generate(c, prompt, image, { fallback: true }));
  if (parsed.answer && meta?.q) {
    historyWrites = historyWrites.catch(() => {}).then(async () => {
      const { history = [] } = await chrome.storage.local.get('history');
      history.unshift({
        q: meta.q.slice(0, 240),
        answer: parsed.answer.slice(0, 240),
        why: parsed.why.slice(0, 240)
      });
      await chrome.storage.local.set({ history: history.slice(0, 200) });
    });
    await historyWrites.catch(() => {});
  }
  return { ...parsed, cueStyle: c.cueStyle };
}
