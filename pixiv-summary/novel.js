// Shared by the reader and the worker. No DOM or network access here.
const Novel = (() => {
  function idOf(href) {
    const url = new URL(href);
    if (url.origin !== 'https://www.pixiv.net') return null;
    const match = url.pathname.match(/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?novel\/show(?:\.php|\/(\d+)\/?)$/i);
    const id = match && (match[1] || url.searchParams.get('id'));
    return /^\d+$/.test(id) ? id : null;
  }

  function urlPage(href, total) {
    const { hash, searchParams } = new URL(href);
    const anchor = hash.match(/^#(?:p(?:age)?[=_-]?)?(\d+)$/i);
    const n = Number(anchor?.[1] || searchParams.get('p') || searchParams.get('page'));
    return Number.isInteger(n) && n >= 1 && n <= total ? n : null;
  }

  function pagesOf(raw) {
    // Preserve empty/illustration-only pages so the original page numbering survives.
    return raw.replace(/\r\n?/g, '\n').split(/\[newpage\]/i).map(page => page
      .replace(/\[\[(?:rb|jumpuri):([^\]]*?)\s*>[^\]]*\]\]/gi, '$1')
      .replace(/\[(?:ruby|jumpuri):([^\]]*?)(?:\s*>[^\]]*)?\]/gi, '$1')
      .replace(/\[chapter:([^\]]*)\]/gi, '\n$1\n')
      .replace(/\[(?:jump|pixivimage|uploadedimage):[^\]]*\]/gi, '\n')
      .replace(/\n{3,}/g, '\n\n').trim());
  }

  // Look up distinctive text rather than relying on Pixiv's generated CSS class names.
  const compact = s => s.replace(/[\s\p{P}]/gu, '');
  function matcher(pages) {
    const texts = pages.map(compact);
    return sample => {
      const s = compact(sample);
      if (s.length < 6) return null;
      const scores = texts.map(t => {
        if (t.length < 6) return 0;
        if (s.includes(t) || t.includes(s)) return Math.min(s.length, t.length);
        let hits = 0;
        for (let i = 0; i + 12 <= s.length; i += 12) {
          if (t.includes(s.slice(i, i + 12))) hits += 12;
        }
        return hits;
      });
      const top = Math.max(...scores);
      return top && scores.indexOf(top) === scores.lastIndexOf(top) ? scores.indexOf(top) + 1 : null;
    };
  }

  // Extractive fallback: rank sentences in successive sections so that an ending
  // or a change of scene is not lost just because the introduction is dense.
  function highlights(text, whole) {
    const sentences = text.replace(/([。？！!?…]+[」』”’】)]*|\.["”']?(?=\s))/g, '$1\n')
      .split(/\n+/).map(s => s.trim()).filter(s => /[\p{L}\p{N}]/u.test(s));
    if (!sentences.length) return [];
    const terms = s => {
      const tokens = new Set(s.toLowerCase().match(/[a-z]{3,}/g) || []);
      for (const run of s.match(/[\p{Script=Han}\p{Script=Katakana}\p{Script=Hangul}]{2,}/gu) || []) {
        for (let i = 1; i < run.length; i++) tokens.add(run.slice(i - 1, i + 1));
      }
      return tokens;
    };
    const freq = new Map();
    for (const s of sentences) for (const t of terms(s)) freq.set(t, (freq.get(t) || 0) + 1);
    const count = Math.min(whole ? 5 : 3, sentences.length, Math.ceil(sentences.length / 2) + 1);
    const chosen = [], used = new Set();
    for (let part = 0; part < count; part++) {
      const from = Math.floor(part * sentences.length / count);
      const to = Math.floor((part + 1) * sentences.length / count);
      let best = '', high = -Infinity;
      for (let i = from; i < to; i++) {
        const s = sentences[i];
        if (chosen.includes(s)) continue;
        const words = terms(s);
        let score = 0;
        for (const w of words) score += used.has(w) ? -0.4 : Math.log(freq.get(w));
        score /= Math.sqrt(words.size + 1);
        if (s.length < 10) score -= 2;
        if (s.length > 115) score -= 1;
        if (/^[「『“”"]/.test(s)) score -= 1;
        if (/决定|发现|终于|原来|竟然|突然|しかし|ついに|気づ|決め|結局|finally|realiz/i.test(s)) score += 1;
        if (i === 0 || i === sentences.length - 1) score += 0.65;
        if (score > high) { best = s; high = score; }
      }
      if (best) {
        chosen.push(best);
        for (const w of terms(best)) used.add(w);
      }
    }
    return chosen.map(s => s.length > 135 ? s.slice(0, 132) + '…' : s);
  }

  // Lossless chunking, favouring paragraph boundaries and never splitting a surrogate pair.
  function split(text, limit = 3600) {
    const parts = [];
    while (text.length > limit) {
      const head = text.slice(0, limit);
      let end = Math.max(head.lastIndexOf('\n'), head.lastIndexOf('。'), head.lastIndexOf('. ')) + 1;
      if (end < limit * 0.6) end = limit;
      if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--;
      parts.push(text.slice(0, end));
      text = text.slice(end);
    }
    if (text) parts.push(text);
    return parts;
  }
  return { idOf, urlPage, pagesOf, matcher, highlights, split };
})();
if (typeof module !== 'undefined') module.exports = Novel;
