importScripts('novel.js', 'ai.js');

chrome.storage.local.setAccessLevel?.({accessLevel:'TRUSTED_CONTEXTS'});
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

async function preferences() {
  const {config, folded} = await chrome.storage.local.get(['config', 'folded']);
  return { enabled:!!config?.url, autoWhole:!!config?.autoWhole, folded:!!folded };
}

function isPixiv(sender) {
  return sender.id === chrome.runtime.id && sender.frameId === 0 && sender.origin === 'https://www.pixiv.net';
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  // Some 360 builds expose chrome.permissions in the worker, not in options tabs.
  if (sender.url === chrome.runtime.getURL('options.html')) {
    if (msg.type === 'getConfig') {
      chrome.storage.local.get('config').then(reply);
      return true;
    }
    if (msg.type === 'saveConfig') {
      chrome.storage.local.set({config:msg.config}).then(() => reply({ok:true}), () => reply({ok:false}));
      return true;
    }
    if (msg.type !== 'permission') return;
    if (!['request','remove'].includes(msg.op)) return;
    chrome.permissions[msg.op]({origins:[msg.pattern]}, ok => {
      reply({ok, error:chrome.runtime.lastError?.message});
    });
    return true;
  }
  if (!isPixiv(sender)) return;
  if (msg.type === 'options') chrome.runtime.openOptionsPage();
  if (msg.type === 'fold') chrome.storage.local.set({folded:!!msg.folded});
  if (msg.type === 'prefs') {
    preferences().then(reply);
    return true;
  }
});

// Stop pending work if settings change. Never pass keys or endpoint URLs to a page.
const pending = new Set();
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes.config) return;
  for (const controller of pending) controller.abort();
  chrome.tabs.query({url:'https://www.pixiv.net/*'}).then(tabs => {
    for (const tab of tabs) chrome.tabs.sendMessage(tab.id, {type:'reloadPrefs'}).catch(() => {});
  });
});

chrome.runtime.onConnect.addListener(port => {
  if (port.name !== 'summary' || !isPixiv(port.sender)) return port.disconnect();
  const controller = new AbortController();
  const send = msg => { if (!controller.signal.aborted) port.postMessage(msg); };
  let started = false;
  port.onDisconnect.addListener(() => controller.abort());
  port.onMessage.addListener(async msg => {
    if (started || msg.type !== 'start') return;
    started = true;
    pending.add(controller);
    try {
      const {config} = await chrome.storage.local.get('config');
      if (!config?.url) throw Error('请先启用 AI。');
      if (typeof msg.text !== 'string' || !msg.text.trim() || !['page','whole'].includes(msg.kind)) throw Error('正文为空。');
      const result = await AI.summarize(msg.text, msg.kind,
        (text, kind) => AI.ask(config, text, kind, controller.signal, progress => send({progress})),
        progress => send({progress}));
      send({result});
    } catch (err) {
      send({error:err.message});
    } finally {
      pending.delete(controller);
      port.disconnect();
    }
  });
});
