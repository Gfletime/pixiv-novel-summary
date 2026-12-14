const byId = id => document.getElementById(id);
const pages = [
  { story: byId('story').textContent, summary: byId('summary').textContent },
  { story: '小满来到灯塔门前，雨停了。老人递给她一枚铜钥匙。推开门，她终于见到了守塔的父亲。天亮时，他们一起登上返航的船。',
    summary: '小满在灯塔与守塔的父亲重逢。天亮后，两人一起乘船回家。' }
];
let index = 0;
let whole = false;
function render() {
  byId('prev').disabled = index === 0;
  byId('next').disabled = index === pages.length - 1;
  byId('story').textContent = pages[index].story;
  byId('num').textContent = `${index + 1} / ${pages.length}`;
  byId('current').setAttribute('aria-pressed', String(!whole));
  byId('whole').setAttribute('aria-pressed', String(whole));
  byId('scope').textContent = whole ? '整篇 · 共 2 页' : `第 ${index + 1} / 2 页`;
  byId('summary').textContent = whole
    ? '暴雨把父亲的来信带回小岛。小满循着信里的线索来到灯塔，找到离家十年的父亲，最终与他一起返航。'
    : pages[index].summary;
}
byId('prev').onclick = () => { index = 0; render(); };
byId('next').onclick = () => { index = 1; render(); };
byId('whole').onclick = () => { whole = true; render(); };
byId('current').onclick = () => { whole = false; render(); };
const copy = byId('copy');
let restore;
copy.onclick = async () => {
  try {
    await navigator.clipboard.writeText('chrome://extensions/');
    copy.textContent = '已复制';
  } catch {
    getSelection().selectAllChildren(copy.previousElementSibling);
    copy.textContent = '请复制';
  }
  clearTimeout(restore);
  restore = setTimeout(() => { copy.textContent = '复制'; }, 2200);
};
