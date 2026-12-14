const test = require('node:test');
const assert = require('node:assert/strict');
const Novel = require('../pixiv-summary/novel.js');
global.Novel = Novel;
const AI = require('../pixiv-summary/ai.js');

test('Only Pixiv works; numeric hashes and page numbers are 1-based', () => {
  const u = 'https://www.pixiv.net/novel/show.php?id=42';
  assert.equal(Novel.idOf(u), '42');
  assert.equal(Novel.idOf('https://www.pixiv.net/en/novel/show/987/'), '987');
  assert.equal(Novel.idOf(u.replace('pixiv.net','example.org')), null);
  assert.equal(Novel.idOf(u.replace('42','xxx')), null);
  assert.equal(Novel.idOf('https://www.pixiv.net/novel/series/42'), null);
  assert.equal(Novel.urlPage(u+'#2', 4), 2);
  assert.equal(Novel.urlPage(u+'#page=2', 4), 2);
  assert.equal(Novel.urlPage(u+'&p=4', 3), null);
});
test('Page tags, chapter titles, images and ruby markup', () => {
  const text='[chapter:帰郷]\r\n[[rb:星空 > ほしぞら]][jump:3][newpage][uploadedimage:42][newpage][[jumpuri:灯台 > https://example.org/]][pixivimage:9]';
  assert.deepEqual(Novel.pagesOf(text), ['帰郷\n\n星空', '', '灯台']);
});
test('Rendered fragments locate pages even when punctuation differs', () => {
  const match=Novel.matcher(['远山下传来汽笛声。小船摇晃了一下。','远山下传来汽笛声。直到太阳落山，他们才点亮了灯塔。']);
  assert.equal(match('远山下传来汽笛声'), null);
  assert.equal(match('直到太阳落山\n他们才点亮了灯塔！'), 2);
  assert.equal(match('和正文无关的描述'), null);
});
test('Offline highlights are bounded and in plot order', () => {
  const text='宁宁在海边发现了一张地图。\n她突然决定回到小时候住过的灯塔。\n推开那扇门，海风吹开了窗。\n黑猫从角落冲了出来。\n她终于看见了灯塔里等候的父亲。\n他们决定一起守护海岸。';
  const h=Novel.highlights(text,false);
  assert.equal(h.length,3);
  assert.ok(h.every((s,i)=>text.includes(s) && (!i || text.indexOf(s)>text.indexOf(h[i-1]))));
  assert.ok(Novel.highlights(text,true).length>h.length);
  assert.deepEqual(Novel.highlights(''),[]);
});
test('Long texts split without omissions, including emojis', async () => {
  const text='灯'.repeat(3599)+'🌊'+'海风吹过灯塔。\n'.repeat(5000)+'末尾';
  const parts=Novel.split(text);
  assert.equal(parts.join(''), text);
  assert.ok(parts.every(p=>p.length<=3600 && p.isWellFormed()));
  const sent=[];
  const result=await AI.summarize(text,'whole',async(t,k)=>{sent.push([t,k]);return k==='part'?'缩'.repeat(490):'本篇梗概';},()=>{});
  assert.equal(result,'本篇梗概');
  assert.equal(sent.slice(0,parts.length).map(m=>m[0]).join(''),text);
  assert.equal(sent.at(-1)[1],'whole');
  assert.ok(sent.every(([t])=>t.length<=3600));
});
test('Service URLs require HTTPS except for local inference', () => {
  assert.equal(AI.endpoint('http://127.0.0.1:11434/api/chat').ollama,true);
  assert.equal(AI.endpoint('https://models.example.org/v1/').url,'https://models.example.org/v1/chat/completions');
  assert.equal(AI.endpoint('https://models.example.org/v1').pattern,'https://models.example.org/*');
  for (const url of ['http://ex.org','https://*.ex.org','https://user@ex.org','file:///test','https://example.org/?key=123']) assert.throws(()=>AI.endpoint(url));
});

test('Ollama streaming response and split reasoning tags are handled locally', async t => {
  global.chrome={permissions:{contains:async()=>true}};
  t.mock.method(global,'fetch', async(url,init)=>{
    assert.equal(url,'http://127.0.0.1:11434/api/chat');
    assert.equal(init.credentials,'omit');
    assert.equal(JSON.parse(init.body).stream,true);
    return new Response(['<think>','内部文字</think>','主角找到了','灯塔。'].map((content,i)=>JSON.stringify({message:{content},done:i===3})).join('\n'));
  });
  const ans=await AI.ask({url:'http://127.0.0.1:11434/api/chat', model:'test'},'小满登上灯塔。','page');
  assert.equal(ans,'主角找到了灯塔。');
});
