const el = id => document.getElementById(id);
const form = document.querySelector('form');
const localURL = 'http://127.0.0.1:11434/api/chat';
let saved;

function status(text, error = false) {
  el('message').classList.toggle('error', error);
  el('message').textContent = text;
}
function showMode() {
  const mode = form.elements.mode.value;
  const offline = mode === 'offline', local = mode === 'ollama';
  el('offline').hidden = !offline;
  el('ai').hidden = el('test').hidden = offline;
  el('localHelp').hidden = !local;
  el('credentials').hidden = local;
  el('url').readOnly = local;
  el('url').value = local ? localURL : saved?.mode === mode ? saved.url : '';
  el('model').value = saved?.mode === mode ? saved.model : local ? 'qwen2.5:3b' : '';
  el('key').value = saved?.mode === mode ? saved.key : '';
  el('auto').checked = saved?.autoWhole ?? true;
  el('privacy').textContent = (local ? '保存后，小说正文将发给本机的 Ollama。请选用本地模型。' :
    '保存后，小说正文会自动发送至你指定的接口，服务商可能记录内容或收费。只使用可信接口。密钥保存在本机扩展存储中，未经加密。') +
    '长文会分多次请求；测试连接只发送固定测试语句。';
  status('');
}
function values() {
  const mode = form.elements.mode.value;
  if (mode === 'offline') return null;
  const {url} = AI.endpoint(el('url').value.trim());
  const model = el('model').value.trim();
  if (!model) throw Error('请填写模型名称。');
  return {mode, model, url, key:mode === 'custom' ? el('key').value.trim() : '', autoWhole:el('auto').checked};
}
async function permission(op, pattern) {
  if (chrome.runtime.getManifest().host_permissions.includes(pattern)) return true;
  if (chrome.permissions) return chrome.permissions[op]({origins:[pattern]});
  const result = await chrome.runtime.sendMessage({type:'permission', op, pattern});
  if (result?.error) throw Error(result.error);
  return result?.ok;
}
async function run(test) {
  const oldPattern = saved ? AI.endpoint(saved.url).pattern : null;
  let pattern, granted = false, committed = false;
  try {
    el('save').disabled = el('test').disabled = true;
    const cfg = values();
    if (cfg) {
      pattern = AI.endpoint(cfg.url).pattern;
      status('如果浏览器显示授权请求，请确认接口域名。');
      granted = await permission('request', pattern);
      if (!granted) throw Error('未获得接口访问权限，未更改设置。');
    }
    if (test) {
      status('连接测试中…');
      await AI.ask(cfg, '你好', 'test');
      status('连接成功。请保存设置以启用。');
    } else {
      const {ok} = await chrome.runtime.sendMessage({type:'saveConfig', config:cfg});
      if (!ok) throw Error('无法保存，请重新加载扩展。');
      saved = cfg;
      committed = true;
      if (oldPattern && pattern !== oldPattern) await permission('remove', oldPattern);
      showMode();
      status('已保存。已打开的小说页会自动更新。');
    }
  } catch (err) { status(err.message, true); }
  finally {
    if (granted && !committed && pattern !== oldPattern) await permission('remove', pattern).catch(() => {});
    el('save').disabled = el('test').disabled = false;
  }
}
el('origin').textContent = location.origin;
for (const input of form.elements.mode) input.onchange = showMode;
// Never carry credentials across an edit to the service address.
el('url').oninput = () => { el('key').value = ''; };
form.onsubmit = e => { e.preventDefault(); run(false); };
el('test').onclick = () => run(true);
chrome.runtime.sendMessage({type:'getConfig'}).then(({config}) => {
  saved = config;
  form.elements.mode.value = saved?.mode || 'offline';
  showMode();
});
