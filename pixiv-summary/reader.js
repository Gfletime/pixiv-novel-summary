(() => {
  let current, lastURL;
  const send = msg => chrome.runtime.sendMessage(msg);
  const valid = (b, id) => (!b?.id || String(b.id) === id) && typeof b?.content === 'string' && b.content.trim();

  async function read(id, signal) {
    // Direct navigation often includes the full work already. Only accept this exact ID.
    const meta = document.getElementById('meta-preload-data');
    if (meta) {
      try {
        const embedded = JSON.parse(meta.content)?.novel?.[id];
        if (valid(embedded, id)) return embedded;
      } catch { /* A client-side navigation can replace the initial data. */ }
    }
    let data;
    try {
      const res = await fetch(`/ajax/novel/${id}`, {signal, credentials:'same-origin', redirect:'error'});
      if (res.ok) data = await res.json();
    } catch { /* Show a short message without exposing the server response. */ }
    if (data?.error || !valid(data?.body, id)) {
      throw Error('未能读取这篇小说。请确认 Pixiv 正文可以正常打开，登录后再重试。');
    }
    return data.body;
  }

  // Read a few visible paragraphs for page identification only. No DOM samples,
  // comments, author details, URL or browser data are sent to a model.
  function visiblePage(match) {
    const seen = new Set();
    for (const x of [0.43, 0.29, 0.58, 0.73]) {
      for (const y of [0.44, 0.62, 0.3, 0.78]) {
        const range = document.caretRangeFromPoint(innerWidth*x, innerHeight*y);
        const node = range?.startContainer;
        if (node?.nodeType !== Node.TEXT_NODE || seen.has(node)) continue;
        seen.add(node);
        const offset = range.startOffset;
        let sample = node.data.slice(Math.max(0, offset-80), offset+80);
        if (sample.trim().length < 12) {
          const parent = node.parentElement?.closest('p,div,li');
          if (parent && parent.clientHeight < innerHeight) sample = parent.innerText.slice(0, 180);
        }
        const n = match(sample);
        if (n) return n;
      }
    }
    return null;
  }

  function nativePage(total) {
    // The Pixiv reader exposes the current page on a numbered button within nav.
    for (const btn of document.querySelectorAll('nav button[aria-current="true"],nav [aria-current="page"]')) {
      const n = Number(btn.textContent.trim());
      if (Number.isInteger(n) && n > 0 && n <= total && btn.closest('nav').querySelectorAll('button,a').length > 1) return n;
    }
    return null;
  }

  function createReader(id) {
    const controller = new AbortController();
    const {signal} = controller;
    let title = 'Pixiv 小说', pages = [], page = 1, manual = 0, scope = 'page';
    let prefs = {}, panel, match, issue, detecting, delay, lastAnchor, detected = false;
    const cache = new Map();
    const jobs = new Map();
    const keyOf = which => which === 'whole' && pages.length > 1 ? 0 : manual || page;
    const textOf = key => key ? pages[key-1] : pages.join('\n\n').trim();

    function entry(key) {
      if (!cache.has(key)) cache.set(key, {lines:Novel.highlights(textOf(key), !key)});
      return cache.get(key);
    }
    function render() {
      if (!panel || signal.aborted) return;
      const base = {title, scope, manual, page, ...prefs};
      if (issue) return panel.render({...base, lines:[issue], noText:true, mode:'设置'});
      const key = keyOf(scope);
      const {ai, lines, error} = entry(key);
      const progress = jobs.get(key)?.progress;
      const noText = !lines.length && !ai;
      const mode = prefs.enabled && !ai && !progress && !noText ? '生成中文梗概' : '';
      const note = progress || error || (!detected && pages.length > 1 && scope === 'page' && !manual
        ? '暂按第 1 页显示。可点页码选择要概括的页。' : '');
      panel.render({...base, ai, mode, noText, busy:!!progress, note,
        lines: ai ? [ai] : noText ? ['这一页没有可概括的文字，可能只包含插图。'] : lines});
    }

    function cancel(key) {
      const job = jobs.get(key);
      if (!job) return;
      jobs.delete(key);
      clearInterval(job.beat);
      job.port.disconnect();
    }
    function startAI(key, force = false) {
      if (!prefs.enabled || signal.aborted || jobs.has(key) || !entry(key).lines.length) return;
      const result = entry(key);
      if (!force && (result.ai || result.error)) return;
      const port = chrome.runtime.connect({name:'summary'});
      const job = {port, progress:'正在生成中文梗概…'};
      jobs.set(key, job);
      result.error = '';
      // Keep the MV3 worker available while waiting for slow local inference.
      job.beat = setInterval(() => port.postMessage({type:'ping'}), 15000);
      function finish({result:answer, error}) {
        if (jobs.get(key) !== job) return;
        cancel(key);
        if (answer) result.ai = answer;
        else result.error = error || 'AI 连接中断，请重试。';
        render();
      }
      port.onMessage.addListener(msg => {
        if (!msg.progress) return finish(msg);
        job.progress = msg.progress;
        if (keyOf(scope) === key) render();
      });
      port.onDisconnect.addListener(() => { void chrome.runtime.lastError; finish({}); });
      port.postMessage({type:'start', text:textOf(key), kind:key && pages.length > 1 ? 'page' : 'whole'});
      render();
    }
    function schedule() {
      clearTimeout(delay);
      for (const key of jobs.keys()) if (key && key !== keyOf('page')) cancel(key);
      render();
      if (!prefs.enabled) return;
      // Debounce page changes. Reuse a single result for single-page works.
      delay = setTimeout(() => {
        if (document.hidden) return;
        startAI(keyOf('page'));
        if (prefs.autoWhole || scope === 'whole') startAI(keyOf('whole'));
      }, 750);
    }
    function action(which, value) {
      if (which === 'mode') {
        if (!issue && prefs.enabled && !entry(keyOf(scope)).ai) startAI(keyOf(scope), true);
        else send({type:'options'});
      } else if (which === 'options') send({type:'options'});
      else if (which === 'retry') {
        if (issue) navigate(true);
        else startAI(keyOf(scope), true);
      } else if (which === 'open' || which === 'fold') {
        prefs.folded = which === 'fold';
        send({type:'fold', folded:prefs.folded});
        render();
      } else if (which === 'pick') {
        manual = value;
        schedule();
      } else if (which === 'page' || which === 'whole') {
        scope = which;
        schedule();
      }
    }
    function detect() {
      if (signal.aborted || !match || document.hidden) return;
      const anchor = Novel.urlPage(location.href, pages.length);
      const next = nativePage(pages.length) || (anchor && anchor !== lastAnchor ? anchor : visiblePage(match)) || anchor;
      lastAnchor = anchor;
      if (!next) return;
      const changed = page !== next;
      if (!detected || changed) {
        detected = true;
        page = next;
        if (changed) manual = 0;
        schedule();
      }
    }
    function checkSoon() {
      clearTimeout(detecting);
      detecting = setTimeout(detect, 240);
    }
    async function load() {
      try {
        prefs = await send({type:'prefs'});
        const novel = await read(id, signal);
        if (signal.aborted) return;
        title = novel.title || document.title;
        pages = Novel.pagesOf(novel.content);
      } catch (err) {
        if (signal.aborted) return;
        issue = err.message;
      }
      panel = createPanel(pages.length, action);
      if (issue) return render();
      if (pages.length > 1) {
        match = Novel.matcher(pages);
        detect();
        window.addEventListener('scroll', checkSoon, {capture:true, passive:true, signal});
        window.addEventListener('resize', checkSoon, {signal});
        // Covers in-place page turns where neither the URL nor scroll position changes.
        const observer = new MutationObserver(records => records.some(r => r.attributeName === 'aria-current') ? detect() : checkSoon());
        observer.observe(document.body, {childList:true, characterData:true, attributeFilter:['aria-current'], subtree:true});
        signal.addEventListener('abort', () => observer.disconnect());
      }
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) { detect(); schedule(); }
      }, {signal});
      schedule();
    }
    load();
    return {id, detect, destroy() {
      controller.abort();
      clearTimeout(detecting);
      clearTimeout(delay);
      for (const key of jobs.keys()) cancel(key);
      panel?.remove();
    }};
  }

  function navigate(force = false) {
    if (lastURL === location.href && !force) return;
    lastURL = location.href;
    const id = Novel.idOf(lastURL);
    if (id && current?.id === id && !force) return current.detect();
    current?.destroy();
    current = id ? createReader(id) : null;
  }
  chrome.runtime.onMessage.addListener(msg => { if (msg.type === 'reloadPrefs') navigate(true); });
  // URL polling also covers pushState in a different JS world on older Chromium forks.
  const tick = setInterval(() => {
    if (!chrome.runtime?.id) { clearInterval(tick); current?.destroy(); return; }
    navigate();
  }, 500);
  window.addEventListener('hashchange', () => navigate());
  navigate();
})();
