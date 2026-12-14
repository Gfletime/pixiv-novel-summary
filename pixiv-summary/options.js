const el = id => document.getElementById(id);
const form = document.querySelector('form');
const localURL = 'http://127.0.0.1:11434/api/chat';
// Run the same prompt and parser as a reading page without using anyone's novel.
const example = '灯塔已经熄灭了十年。小满每到傍晚都会去码头看船，却从未见到父亲归航。暴雨过后，她在一艘搁浅的木船上找到一封落款是父亲的信。信里说，每当海面起雾，山顶的旧灯塔就要有人值守。那天夜里，小满沿着石阶爬到塔顶，发现父亲正在修补最后一盏灯。父女俩约好，天亮后一起回家。';
let saved;

function status(text, error = false) {
  el('message').classList.toggle('error', error);
  el('message').textContent = text;
}
function outputOptions() {
  const read = id => el(id).value === '' ? undefined : el(id).valueAsNumber;
  const autoRetry = el('autoRetry').checked;
  return {maxTokens:read('maxTokens'), retryTokens:autoRetry ? read('retryTokens') : undefined, autoRetry};
}
function refreshLimits() {
  let ollama = false;
  try { ollama = AI.endpoint(el('url').value.trim()).ollama; } catch { /* Still typing the URL. */ }
  const limits = AI.tokenLimits({model:el('model').value.trim(), ...outputOptions()}, ollama);
  for (const id of ['maxTokens', 'retryTokens']) {
    el(id).min = limits.min;
    el(id).max = limits.max;
  }
  el('maxTokens').placeholder = limits.first;
  el('retryTokens').placeholder = limits.retry;
  el('retryTokens').disabled = !limits.autoRetry;
  el('limitHelp').classList.toggle('error', !!limits.error);
  const retry = limits.autoRetry ? `重试 ${limits.retry}` : '不自动重试';
  el('limitHelp').textContent = limits.error ||
    `每段首次 ${limits.first}，${retry}。可填 ${limits.min}–${limits.max}，留空使用提示值。上限不是目标字数，实际可用额度取决于模型和服务商。`;
  return limits;
}
function loadLimits(cfg) {
  el('maxTokens').value = cfg?.maxTokens ?? '';
  el('retryTokens').value = cfg?.retryTokens ?? '';
  el('autoRetry').checked = cfg?.autoRetry ?? true;
  refreshLimits();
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
  el('limits').disabled = offline;
  loadLimits(saved?.mode === mode ? saved : null);
  el('privacy').textContent = (local ? '保存后，小说正文将发给本机的 Ollama。请选用本地模型。' :
    '保存后，小说正文会自动发送至你指定的接口，服务商可能记录内容或收费。只使用可信接口。密钥保存在本机扩展存储中，未经加密。') +
    '长文会分段请求，重试可能增加用量。测试只发送自编示例，不读取正在浏览的小说。';
  status('');
}
function values() {
  const mode = form.elements.mode.value;
  if (mode === 'offline') return null;
  const {url} = AI.endpoint(el('url').value.trim());
  const model = el('model').value.trim();
  if (!model) throw Error('请填写模型名称。');
  const {error} = refreshLimits();
  if (error) throw Error(error);
  return {mode, model, url, ...outputOptions(), key:mode === 'custom' ? el('key').value.trim() : '', autoWhole:el('auto').checked};
}
async function permission(op, pattern) {
  if (chrome.runtime.getManifest().host_permissions.includes(pattern)) return true;
  if (chrome.permissions) return chrome.permissions[op]({origins:[pattern]});
  const result = await chrome.runtime.sendMessage({type:'permission', op, pattern});
  if (result?.error) throw Error(result.error);
  return result?.ok;
}
async function run(test) {
  if (!form.reportValidity()) return;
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
      status('正在概括自编示例…');
      const summary = await AI.ask(cfg, example, 'page', undefined, text => status(text));
      if (summary === example || /^连接成功[。！!]?$/u.test(summary)) {
        throw Error('接口可达，但没有生成示例梗概。请检查所选模型。');
      }
      status(`示例梗概：${summary.slice(0,150)}${summary.length > 150 ? '…' : ''}（请保存设置以启用）`);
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
el('url').oninput = () => { el('key').value = ''; refreshLimits(); };
for (const id of ['model','maxTokens','retryTokens','autoRetry']) el(id).oninput = refreshLimits;
el('resetLimits').onclick = () => { loadLimits(null); status('已恢复默认值，保存后生效。'); };
form.onsubmit = e => { e.preventDefault(); run(false); };
el('test').onclick = () => run(true);
chrome.runtime.sendMessage({type:'getConfig'}).then(({config}) => {
  saved = config;
  form.elements.mode.value = saved?.mode || 'offline';
  showMode();
});
