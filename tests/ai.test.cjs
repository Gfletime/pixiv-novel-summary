const test = require('node:test');
const assert = require('node:assert/strict');
global.Novel = require('../pixiv-summary/novel.js');
global.chrome = {permissions:{contains:async()=>true}};
const AI = require('../pixiv-summary/ai.js');
const relay = {url:'https://relay.example/v1/chat/completions', model:'gemini-4-hydrogen'};
const chat = (content, finish_reason='stop', extra={}) => ({choices:[{finish_reason,message:{content, ...extra}}]});
const story = '暴雨停了。小满收到父亲的信。';
function fake(t, ...responses) {
  const calls=[];
  t.mock.method(global, 'fetch', async (url, init) => {
    assert.equal(url,relay.url);
    calls.push(JSON.parse(init.body));
    assert.ok(responses.length,'unexpected extra request');
    const data=responses.shift();
    return data instanceof Response ? data : Response.json(data);
  });
  return calls;
}

test('Hydrogen uses low effort and a larger allowance; capped retry on length',async t=>{
  const calls=fake(t,chat('','length'),chat('小满收到来信。'));
  const status=[];
  assert.equal(await AI.ask(relay,story,'page',undefined,s=>status.push(s)),'小满收到来信。');
  assert.deepEqual(calls.map(c=>c.max_tokens),[8192,16384]);
  assert.ok(calls.every(c=>c.reasoning_effort==='low' && c.messages[1].content===story));
  assert.equal(status.length,1);
});

test('Relay rejects optional reasoning parameter: drop only that field and retry once',async t=>{
  const calls=fake(t,new Response('Unsupported parameter: reasoning_effort',{status:400}),chat('成功概括。'));
  assert.equal(await AI.ask(relay,story,'whole'),'成功概括。');
  assert.equal(calls[0].reasoning_effort,'low');
  assert.equal('reasoning_effort' in calls[1],false);
  assert.deepEqual(calls[0].messages,calls[1].messages);
});

test('Reasoning-only output is never displayed as text or included in the error',async t=>{
  const calls=fake(t,chat(null,'stop',{reasoning_content:'private'}),chat('<think>private</think>'));
  await assert.rejects(AI.ask(relay,story,'part'),e=>/reasoning_only/.test(e.message) && !e.message.includes('private'));
  assert.equal(calls.length,2);
});

test('Structured answer and split thought tags: only human-readable final answer is shown',async t=>{
  fake(t,chat([{type:'reasoning',text:'private'},{type:'text',text:'<think>internal'},{type:'text',text:'</think>小满'},{type:'output_text',text:'收到来信。'}]));
  assert.equal(await AI.ask(relay,story,'page'),'小满收到来信。');
});

test('Native Gemini MAX_TOKENS and parts, including thought filtering',async t=>{
  fake(t,{candidates:[{finishReason:'MAX_TOKENS'}]}, {candidates:[{finishReason:'STOP',content:{parts:[{thought:true,text:'private'},{text:'父女重逢。'}]}}]});
  assert.equal(await AI.ask(relay,story,'whole'),'父女重逢。');
});

test('Stop on an uninformative empty message after one retry',async t=>{
  const calls=fake(t,chat(''),chat(null));
  await assert.rejects(AI.ask(relay,story,'page'),/empty_content/);
  assert.equal(calls.length,2);
});

test('Never retry filtered, refused or invalid replies or HTTP errors',async t=>{
  const cases=[
    [chat(null,'content_filter'),/content_filter/],
    [chat(null,'stop',{refusal:'blocked'}),/content_filter/],
    [{promptFeedback:{blockReason:'SAFETY'}},/content_filter/],
    [{candidates:[{finishReason:'SAFETY'}]},/content_filter/],
    [{choices:[]},/no_choices/],
    [new Response('quota',{status:429}),/429/],
    [new Response('denied',{status:401}),/401/],
    [new Response('context too long',{status:400}),/400/]
  ];
  const calls=fake(t,...cases.map(([r])=>r));
  for(const [,pattern] of cases) await assert.rejects(AI.ask(relay,story,'page'),pattern);
  assert.equal(calls.length,cases.length);
});

test('Other chat models do not receive provider-specific reasoning knobs',async t=>{
  const calls=fake(t,chat('答案。'));
  assert.equal(await AI.ask({...relay,model:'ordinary-chat'},story,'page'),'答案。');
  assert.equal(calls[0].max_tokens,800);
  assert.equal('reasoning_effort' in calls[0],false);
});

test('No duplicate request after the reader cancelled an in-flight job',async t=>{
  const controller=new AbortController();
  const calls=fake(t,chat(null,'length'));
  await assert.rejects(AI.ask(relay,story,'page',controller.signal,()=>controller.abort()),/取消/);
  assert.equal(calls.length,1);
});

test('Errors during long works identify the failing segment without exposing the text',async()=>{
  let n=0;
  await assert.rejects(AI.summarize('甲'.repeat(6200),'whole',async()=>{
    if(++n===2) throw Error('empty_content');
    return '第一段。';
  },()=>{}), /第 2 \/ 2 段：empty_content/);
});


test('Custom limits apply to each scope and a single generation retry',async t=>{
  const responses=['page','part','whole'].flatMap(()=>[chat('','length'),chat('完成')]);
  const calls=fake(t,...responses);
  const cfg={...relay,maxTokens:6400,retryTokens:12500};
  for(const kind of ['page','part','whole']) assert.equal(await AI.ask(cfg,story,kind),'完成');
  assert.deepEqual(calls.map(p=>p.max_tokens),[6400,12500,6400,12500,6400,12500]);
});

test('Leaving the retry field blank doubles the manual initial value, capped at the allowed maximum',()=>{
  assert.equal(AI.tokenLimits({...relay,maxTokens:12000},false).retry,24000);
  assert.equal(AI.tokenLimits({...relay,maxTokens:45000},false).retry,65536);
  assert.equal(AI.tokenLimits({maxTokens:3000},true).retry,4096);
  assert.equal(AI.tokenLimits(relay,false).first,8192);
  assert.equal(AI.tokenLimits(relay,false).retry,16384);
});

test('No request for invalid limits, including reversed values',async t=>{
  const calls=fake(t);
  for(const invalid of [{maxTokens:0},{maxTokens:42},{maxTokens:555.3},{retryTokens:65537},{maxTokens:4096,retryTokens:2048}]) {
    await assert.rejects(AI.ask({...relay,...invalid},story,'page'),/上限/);
  }
  assert.equal(calls.length,0);
});

test('Disabling retries prevents all extra requests, including compatibility retries',async t=>{
  const calls=fake(t,chat('','length'),chat(null),chat('<think>internal</think>'),new Response('Unsupported reasoning_effort',{status:400}));
  const cfg={...relay,autoRetry:false,maxTokens:5555};
  for (const message of [/length.*5555/,/empty_content/,/reasoning_only/,/reasoning_effort/]) {
    await assert.rejects(AI.ask(cfg,story,'page'),message);
  }
  assert.equal(calls.length,4);
});

test('Ollama maps the same custom limits to num_predict, not the context window',async t=>{
  const bodies=[];
  t.mock.method(global,'fetch', async(url,init)=>{
    bodies.push(JSON.parse(init.body));
    return Response.json({done:true,done_reason:bodies.length===1?'length':'stop',message:{content:'梗概'}});
  });
  const cfg={url:'http://127.0.0.1:11434/api/chat',model:'local',maxTokens:700,retryTokens:1800};
  assert.equal(await AI.ask(cfg,story,'page'),'梗概');
  assert.deepEqual(bodies.map(p=>p.options.num_predict),[700,1800]);
  assert.ok(bodies.every(p=>p.options.num_ctx===8192 && !('max_tokens' in p)));
});
