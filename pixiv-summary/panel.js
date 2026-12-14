function createPanel(total, onAction) {
  const host = document.createElement('aside');
  host.id = 'yejian-novel';
  const root = host.attachShadow({mode:'open'});
  const icons = {
    book:'<path fill="currentColor" stroke="none" d="M2 4q4-1 9 1.5V21Q7 18.5 2 19zm11 1.5Q18 3 22 4v15q-5-.5-9 2z"/><path d="M16 2h3v9l-1.5-1L16 11Z" fill="#ffb667" stroke="none"/>',
    settings:'<circle cx="12" cy="12" r="3"/><path d="m10 2-.7 2.5-2 .9L5 4.5 2.5 9 4 11v2l-1.5 2L5 19.5l2.3-.9 2 .9L10 22h4l.7-2.5 2-.9 2.3.9 2.5-4.5-1.5-2v-2l1.5-2L19 4.5l-2.3.9-2-.9L14 2Z"/>',
    fold:'<path d="M5 12h14"/>',
    copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v9a1 1 0 0 0 1 1h1"/>',
    retry:'<path d="M20 10a8 8 0 1 0 0 5M20 4v6h-6"/>',
    arrow:'<path d="m6 9 6 6 6-6"/>',
    check:'<path d="m4 12 5 5L20 6"/>'
  };
  const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
  const logo = `<b>${icon('book')}</b>`;
  // Only static markup and our own icons. Novel titles and AI responses use textContent.
  root.innerHTML = `
    <style>
      :host { all:initial!important; position:fixed!important; z-index:2147483600!important; top:clamp(10px,15vh,145px)!important; right:clamp(8px,2vw,32px)!important; color-scheme:light dark!important; }
      * { box-sizing:border-box }
      [hidden] { display:none!important }
      #wrap { --bg:#fff; --ink:#182e30; --muted:#637579; --accent:#12695c; --tint:#e7f5f0; --light:#f3f6f6; --line:#e2eaea; --warn:#99521e; color:var(--ink); font:14px/1.6 "Microsoft YaHei UI","PingFang SC",system-ui,sans-serif; text-align:left; writing-mode:horizontal-tb; direction:ltr; }
      @media(prefers-color-scheme:dark){ #wrap {--bg:#1e292c;--ink:#e6efee;--muted:#a7bcbb;--accent:#81dfbf;--tint:#203e38;--light:#293639;--line:#384849;--warn:#ffbf82} }
      button,select { font:inherit; color:inherit; background:none; border:0; cursor:pointer; border-radius:8px; margin:0; padding:0 }
      button,b,header,footer,nav,label,#meta { display:flex; align-items:center; gap:6px }
      button,b { justify-content:center }
      button { height:30px; min-width:30px; color:var(--muted); font-size:13px }
      button:hover, label:hover { background:var(--light); color:var(--accent) }
      :focus-visible { outline:2px solid var(--accent); outline-offset:1px }
      svg { width:17px; height:17px }
      b { color:white; background:#11665c; width:30px; height:30px; border-radius:9px }
      b svg { width:21px; height:21px }
      #open,section { background:var(--bg); border:1px solid var(--line); box-shadow:0 10px 44px #12313220,0 2px 7px #1231320b }
      #open { height:44px; padding:6px 14px 6px 6px; border-radius:15px; font-weight:600; color:var(--accent); gap:9px }
      section { width:min(344px,94vw); max-height:80vh; display:flex; flex-direction:column; border-radius:19px; overflow:auto }
      header { padding:17px 17px 0 20px; gap:4px }
      strong { margin:0 auto 0 6px; font-size:17px; letter-spacing:.05em }
      #title { margin:13px 21px; color:var(--muted); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:13px; min-height:21px }
      nav { padding:4px; margin:0 18px; gap:3px; background:var(--light); border-radius:11px }
      nav button { flex:1; height:32px; font-size:14px }
      [aria-pressed=true] { background:var(--bg); color:var(--accent); font-weight:600; box-shadow:0 1px 5px #132e2b1a }
      #meta { padding:14px 21px 0; color:var(--muted); font-size:12px; justify-content:space-between; gap:3px }
      label { gap:0; border-radius:5px; color:var(--accent); position:relative; font-weight:600; white-space:nowrap }
      label:focus-within { outline:1px solid var(--accent) }
      select { opacity:0; position:absolute; inset:0; width:100%; height:100% }
      option { background:var(--bg); color:var(--ink) }
      #kind { margin-left:auto }
      #body { padding:12px 22px 18px; overflow:auto; min-height:70px; max-height:42vh; scrollbar-width:thin; overscroll-behavior:contain; word-break:break-word; line-height:1.9; font-size:15px; white-space:pre-line }
      p { margin:0 }
      p+p { margin-top:10px }
      .quote { border-left:3px solid var(--tint); padding-left:11px }
      #note { margin:0 20px 14px; color:var(--warn); line-height:1.65; font-size:12px }
      #note.busy { color:var(--accent) }
      footer { border-top:1px solid var(--line); padding:9px 14px; gap:6px }
      #mode { margin-right:auto; color:var(--accent); padding:0 7px; font-size:12px; background:var(--tint); height:27px }
      #copy { padding:0 6px }
      @media(max-height:480px){ :host{top:6px!important} section{max-height:96vh} }
    </style>
    <div id="wrap" lang="zh-CN">
      <button id="open" aria-label="展开小说梗概" hidden>${logo}梗概</button>
      <section aria-label="页笺 · 小说梗概">
        <header>${logo}<strong>页笺</strong>
          <button id="options" title="设置" aria-label="设置">${icon('settings')}</button>
          <button id="fold" title="收起" aria-label="收起">${icon('fold')}</button>
        </header>
        <div id="title"></div>
        <nav><button id="page">本页梗概</button><button id="whole">整篇总结</button></nav>
        <div id="meta"><span id="position"></span><label hidden><span></span>${icon('arrow')}<select aria-label="选择预览页"></select></label><span id="kind"></span></div>
        <div id="body" aria-live="polite"></div><div id="note" role="status" hidden></div>
        <footer><button id="mode"></button><button id="retry" aria-label="重新生成" title="重新生成">${icon('retry')}</button>
          <button id="copy">${icon('copy')}复制</button></footer>
      </section>
    </div>`;
  const el = s => root.querySelector(s);
  const picker = el('select');
  picker.add(new Option('跟随阅读页', '0'));
  for (let n = 1; n <= total; n++) picker.add(new Option(`第 ${n} 页`, n));
  picker.onchange = e => { if (e.isTrusted) onAction('pick', Number(picker.value)); };
  let copyText = '', reset;
  root.addEventListener('click', async e => {
    const btn = e.target.closest('button');
    if (!btn || !e.isTrusted) return;
    if (btn.id !== 'copy') return onAction(btn.id);
    try {
      await navigator.clipboard.writeText(copyText);
      btn.innerHTML = `${icon('check')}已复制`;
    } catch { btn.textContent = '请手动选择复制'; }
    clearTimeout(reset);
    reset = setTimeout(() => { btn.innerHTML = `${icon('copy')}复制`; }, 1600);
  });
  document.documentElement.append(host);
  function render({title, folded, scope, page, manual, lines, ai, enabled, note, busy, mode, noText}) {
    el('section').hidden = folded;
    el('#open').hidden = !folded;
    el('#title').textContent = el('#title').title = title;
    for (const id of ['page','whole']) el('#'+id).setAttribute('aria-pressed', String(scope === id));
    el('nav').hidden = !total;
    el('#meta').hidden = !total;
    const multi = total > 1 && scope === 'page';
    el('label').hidden = !multi;
    el('label span').textContent = `${manual ? '预览' : '第'} ${page} / ${total} 页`;
    picker.value = String(manual);
    el('#position').hidden = multi;
    el('#position').textContent = scope === 'whole' ? `整篇 · 共 ${total} 页` : '单页作品';
    el('#kind').textContent = noText ? '' : ai ? '中文梗概' : '原文关键句';
    const body = el('#body');
    const nextText = lines.join('\n\n');
    if (nextText !== copyText || body.dataset.scope !== scope) {
      copyText = nextText;
      body.dataset.scope = scope;
      body.replaceChildren(...lines.map(line => {
        const p = document.createElement('p');
        p.textContent = line;
        if (!ai && !noText) p.className = 'quote';
        return p;
      }));
      body.scrollTop = 0;
    }
    el('#note').hidden = !note;
    el('#note').textContent = note || '';
    el('#note').className = busy ? 'busy' : '';
    el('#mode').textContent = mode || (enabled ? 'AI 已启用' : '启用 AI 总结');
    el('#copy').hidden = !!noText;
    el('#retry').hidden = busy || (total && (!enabled || noText));
  }
  return {render, remove:() => host.remove()};
}
