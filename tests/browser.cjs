// Run with playwright-core in NODE_PATH. No real work, account or AI endpoint is used.
const {chromium}=require('playwright-core');
const path=require('node:path');
const os=require('node:os');
const http=require('node:http');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const app=path.resolve(__dirname,'../pixiv-summary');
const browser=process.env.BROWSER_PATH || path.join(process.env.LOCALAPPDATA,'360Chrome/Chrome/Application/360chrome.exe');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'yejian-test-'));
const ext=path.join(dir,'ext');
fs.mkdirSync(ext);for(const file of fs.readdirSync(app))fs.writeFileSync(path.join(ext,file),fs.readFileSync(path.join(app,file)));
// Pre-grant just the loopback test host in this temporary copy (headless has no permission UI).
const manifest=JSON.parse(fs.readFileSync(path.join(ext,'manifest.json')));
manifest.host_permissions.push('http://127.0.0.1/*');
fs.writeFileSync(path.join(ext,'manifest.json'),JSON.stringify(manifest));
const pages=[
  '一场暴雨过后，小满发现了海边搁浅的木船。船舱里藏着一封信，信封上写着父亲的名字。\n十年前的夏夜，父亲离开了这座小岛。小满决定沿着信中的路线寻找他。',
  '小满来到灯塔门前，雨停了。老人递给她一枚铜钥匙。\n她终于明白，父亲一直在守护这座灯塔。天亮时，小满和父亲一起登上了返航的船。'];
let requests=[],fail=false,limited=false;
const payloads=[];
const server=http.createServer(async(req,res)=>{
  let raw='';for await(const chunk of req)raw+=chunk;
  const body=JSON.parse(raw);
  const text=body.messages[1].content;
  requests.push(text);
  payloads.push(body);
  if (!limited && text===pages[0]) {
    limited=true;
    res.writeHead(200,{'Content-Type':'application/json'});
    res.end(JSON.stringify({choices:[{finish_reason:'length',message:{content:''}}]}));
    return;
  }
  const content=text===pages[0]?'AI｜木船':text===pages[1]?'AI｜灯塔':text===pages.join('\n\n')?'AI｜整篇':'小满在灯塔与父亲重逢。';
  res.writeHead(fail?429:200,{'Content-Type':'application/json'});
  res.end(JSON.stringify({choices:[{message:{content}}]}));
});
(async()=>{
  let ctx;
  try {
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    ctx=await chromium.launchPersistentContext('',{executablePath:browser,ignoreDefaultArgs:['--disable-extensions'],
      args:['--headless=new','--no-first-run','--disable-extensions-except='+ext,'--load-extension='+ext],headless:true,
      viewport:{width:1350,height:900},timeout:16000});
    ctx.setDefaultTimeout(8500);
    const worker=ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
    console.log('Chromium',ctx.browser().version());
    const tab=ctx.pages()[0];
    tab.on('pageerror',e=>console.error('Page error',e.message));
    await tab.route('https://www.pixiv.net/**',r=>{
      const url=r.request().url();
      if(url.includes('/ajax/novel/')) return r.fulfill({json:{error:false,body:{title:'海岸来信 · 第二章',content:pages.join('[newpage]')}}});
      r.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="UTF-8"><style>body{background:#f0f4f5}main{margin:90px auto;width:480px;padding:44px;background:white;font:18px/2.1 sans-serif}</style>
        <main><h2>海岸来信</h2><p>${pages[0]}</p><nav><button aria-current="true">1</button><button>2</button></nav></main>`});
    });
    const pane=tab.locator('#yejian-novel');
    const content=pane.locator('#body');
    const waitText=async(str)=>{await content.filter({hasText:str}).waitFor()};
    await tab.goto('https://www.pixiv.net/novel/show.php?id=123');
    await waitText('木船');assert.ok(!(await content.innerText()).includes('灯塔'));
    await pane.locator('section').screenshot({path:path.join(dir,'panel.png')});
    await pane.locator('#whole').click();await waitText('灯塔');
    await pane.locator('#page').click();await pane.locator('#fold').click();await pane.locator('#open').click();
    assert.equal(requests.length,0);
    const upcoming=ctx.waitForEvent('page');
    await pane.locator('#options').click();
    const opts=await upcoming;
    await opts.waitForURL(worker.url().replace('worker.js','options.html'));
    await opts.locator('input[value=custom]').check();
    await opts.fill('#url',`http://127.0.0.1:${server.address().port}/v1`);
    await opts.fill('#model','gemini-4-hydrogen');
    assert.equal(await opts.getAttribute('#maxTokens','placeholder'),'8192');
    assert.equal(await opts.getAttribute('#retryTokens','placeholder'),'16384');
    await opts.fill('#maxTokens','10000');
    assert.equal(await opts.getAttribute('#retryTokens','placeholder'),'20000');
    await opts.fill('#retryTokens','9000');
    await opts.locator('#test').click();
    await opts.getByText('重试上限不能小于首次输出上限。',{exact:true}).first().waitFor();
    assert.equal(requests.length,0);
    await opts.locator('#autoRetry').uncheck();
    assert.ok(await opts.locator('#retryTokens').isDisabled());
    await opts.locator('#resetLimits').click();
    assert.equal(await opts.inputValue('#maxTokens'),'');
    assert.ok(await opts.locator('#autoRetry').isChecked());
    await opts.fill('#maxTokens','10000');
    await opts.fill('#retryTokens','18000');
    await opts.locator('#test').click();
    await opts.getByText('示例梗概：小满在灯塔与父亲重逢。',{exact:false}).waitFor();
    assert.ok(requests[0].includes('灯塔已经熄灭了十年'));
    assert.equal(requests.length,1);
    assert.equal(payloads[0].max_tokens,10000);
    await opts.locator('#save').click();
    await opts.getByText('已保存。',{exact:false}).waitFor();
    await opts.reload();
    await opts.locator('#maxTokens').waitFor();
    assert.equal(await opts.inputValue('#maxTokens'),'10000');
    assert.equal(await opts.inputValue('#retryTokens'),'18000');
    await opts.locator('main').screenshot({path:path.join(dir,'settings.png')});
    await opts.close();await tab.bringToFront();await waitText('AI｜木船');
    await pane.locator('#whole').click();await waitText('AI｜整篇');
    await pane.locator('#page').click();
    await tab.evaluate(()=>{
      const [one,two]=document.querySelectorAll('nav button');one.removeAttribute('aria-current');two.setAttribute('aria-current','true');
    });
    await waitText('AI｜灯塔');
    assert.deepEqual(requests.slice(1).sort(),[pages[0],...pages,pages.join('\n\n')].sort());
    const firstPage=payloads.filter(p=>p.messages[1].content===pages[0]);
    assert.equal(firstPage[0].messages[0].content,payloads[0].messages[0].content);
    assert.deepEqual(firstPage.map(p=>p.max_tokens),[10000,18000]);
    assert.ok(payloads.every(p=>p.reasoning_effort==='low'));
    fail=true;await pane.locator('#retry').click();await pane.locator('#note').filter({hasText:'429'}).waitFor();
    await tab.evaluate(()=>history.pushState({},'','/novel/series/11'));
    await pane.waitFor({state:'detached'});
    console.log('PASS: offline, scope, fold, settings, token limits, validation, persistence, API test, AI auto, page change, error, SPA. Screenshots:',dir);
  }catch(e){
    console.error(e.message);
    if(ctx)for(const p of ctx.pages())console.error('State',await p.evaluate(()=>[document.querySelector('#message')?.innerText,document.querySelector('#yejian-novel')?.shadowRoot.querySelector('#wrap').innerText]));
    process.exitCode=1;
  }finally{await ctx?.close();server.close();}
})();
