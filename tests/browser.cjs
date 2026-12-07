/* End-to-end checks, using an already installed Chromium/Chrome/Edge and Node 22.
 * All files are loaded via file://. No npm packages, http server, or remote site.
 * Set CHROMIUM to a browser executable if auto-discovery is not suitable.
 */
'use strict';
const fs=require('node:fs'), path=require('node:path');
const {spawn}=require('node:child_process');const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const root=fs.realpathSync(path.join(__dirname,'..')), page=pathToFileURL(path.join(root,'git-cmd.html')).href;
const pfiles=process.env.ProgramFiles||'', pfiles86=process.env['ProgramFiles(x86)']||'';
const candidates=[process.env.CHROMIUM,path.join(pfiles,'Google/Chrome/Application/chrome.exe'),path.join(pfiles86,'Microsoft/Edge/Application/msedge.exe'),'/usr/bin/chromium','/usr/bin/google-chrome','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
const exe=candidates.find(x=>x&&fs.existsSync(x));if(!exe)throw Error('No installed Chromium found. Set CHROMIUM; the tests do not install anything.');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function waitFor(fn, reason, ms=8000){const till=Date.now()+ms;while(Date.now()<till){const res=await fn();if(res)return res;await sleep(55);}throw Error('Timeout: '+reason);}

async function main(){
 const profile=fs.mkdtempSync(path.join(root,'.atlas-browser-'));let child,ws;
 const pending=new Map(),errors=[],requests=[];let id=0,exited=false,exitCode=null;
 try{
  child=spawn(exe,['--headless=new','--disable-gpu','--disable-extensions','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync','--disable-default-apps','--disable-crash-reporter','--disable-breakpad','--disable-features=OptimizationHints,MediaRouter','--user-data-dir='+profile,'--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','about:blank'],{stdio:'ignore',windowsHide:true});
  child.once('error',err=>{errors.push(err.message);exited=true;});child.once('exit',code=>{exitCode=code;exited=true;});
  const portPath=path.join(profile,'DevToolsActivePort');
  const port=await waitFor(()=>{if(exited)throw Error('Browser exited: '+exitCode+' '+errors.join(', '));try{return Number(fs.readFileSync(portPath,'utf8').split(/\r?\n/)[0]);}catch{return 0;}},'browser startup',15000);
  const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();const target=tabs.find(t=>t.type==='page');assert.ok(target,'No Chromium page');
  ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
  ws.addEventListener('message',ev=>{const m=JSON.parse(String(ev.data));if(m.id){const job=pending.get(m.id);if(job){pending.delete(m.id); clearTimeout(job.timer);m.error?job.reject(Error(m.error.message)):job.resolve(m.result);}}else if(m.method==='Runtime.exceptionThrown'){errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);}else if(m.method==='Network.requestWillBeSent'){requests.push(m.params.request.url);} });
  const send=(method,params={})=>new Promise((resolve,reject)=>{const i=++id;const timer=setTimeout(()=>{pending.delete(i);reject(Error('CDP timeout: '+method));},8000);pending.set(i,{resolve,reject,timer});ws.send(JSON.stringify({id:i,method,params}));});
  async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;}
  const has=expr=>waitFor(()=>evaluate(expr),expr);
  const navigate=async hash=>{await evaluate(`location.hash=${JSON.stringify(hash)}`);await has(`location.hash===new URL(${JSON.stringify(page+hash)}).hash && document.getElementById('suggest-panel').hidden`);};
  const query=async text=>{await evaluate(`(()=>{const q=document.getElementById('search');q.focus();q.value=${JSON.stringify(text)};q.dispatchEvent(new Event('input',{bubbles:true}));})()`);};
  async function press(key,code,number){for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:number,nativeVirtualKeyCode:number});}
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Emulation.setDeviceMetricsOverride',{width:1280,height:860,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:page});await has("!!document.querySelector('.command-card') && document.readyState==='complete'");
  assert.equal(await evaluate("document.querySelectorAll('.side-nav-link').length"),8);assert.match(await evaluate('document.title'),/开始使用/);
  await query('取消 git add');await has("document.querySelector('#option-0 code')?.textContent==='git restore --staged'");await press('ArrowDown','ArrowDown',40);assert.equal(await evaluate("document.getElementById('search').getAttribute('aria-activedescendant')"),'option-0');await press('Enter','Enter',13);
  await has("location.hash.startsWith('#card/') && document.querySelector('#content h3')?.textContent==='git restore --staged'");
  assert.equal(await evaluate("document.querySelector('.snippet code').textContent"),'git restore --staged -- README.md');
  await query('git diff --sta');await press('Tab','Tab',9);assert.equal(await evaluate("document.getElementById('search').value"),'git diff --staged');await press('Escape','Escape',27);assert.equal(await evaluate("document.getElementById('search').getAttribute('aria-expanded')"),'false');
  await query('撤销提交');assert.deepEqual(await evaluate("[...document.querySelectorAll('#suggestions li code')].slice(0,2).map(x=>x.textContent)"),['git revert','git reset --soft']);
  assert.match(await evaluate("document.querySelector('#option-0 .suggest-desc').textContent"),/已推送/);await evaluate("document.querySelector('.search-go').click()");await has("location.hash.startsWith('#search/') && document.querySelector('#content h2')?.textContent.includes('撤销提交')");
  await query('git reset --hard');await evaluate("document.getElementById('option-0').click()");await has("document.querySelector('#content h3')?.textContent==='git reset --hard'");
  assert.ok(await evaluate("!!document.querySelector('.copy-btn')?.getAttribute('aria-describedby') && !!document.querySelector('.risk')?.textContent.trim()"));
  // Verify both branches without writing to the user's real OS clipboard.
  await evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{window.__copied=t}}}); document.querySelector('.copy-btn').click()");await has("window.__copied===document.querySelector('.snippet code').textContent && document.querySelector('.copy-btn').textContent==='已复制'");
  await evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:null});document.execCommand=(op)=>{window.__fallback=[op,document.activeElement.value];return true};document.querySelector('.copy-btn').click()");assert.deepEqual(await evaluate('window.__fallback'),['copy',await evaluate("document.querySelector('.snippet code').textContent")]);
  await evaluate("document.execCommand=()=>false;document.querySelector('.copy-btn').click()");assert.equal(await evaluate('getSelection().toString()'),await evaluate("document.querySelector('.snippet code').textContent"));
  await navigate('#index');await has("document.querySelectorAll('.index-row').length===JSON.parse(document.getElementById('atlas-data').textContent).official.commands.length");
  await evaluate("const filter=document.getElementById('group-filter');filter.value='read';filter.dispatchEvent(new Event('change',{bubbles:true}))");await has("location.hash==='#index/read' && document.querySelectorAll('.index-row').length>1 && document.querySelectorAll('.index-row').length<100");
  await evaluate("document.querySelector('[data-command=\"cat-file\"]').click()");await has("document.querySelector('#content h2')?.textContent==='git cat-file'");assert.equal(await evaluate("document.querySelector('.doc-actions .doc-link').href"),'https://git-scm.com/docs/git-cat-file');
  await evaluate("document.querySelector('details').open=true");assert.ok(await evaluate("document.querySelectorAll('.flags a').length")>0);
  await evaluate('history.back()');await has("location.hash==='#index/read' && document.getElementById('group-filter')?.value==='read'");
  await navigate('#search/__proto__');await has("!!document.querySelector('.empty-state')");await navigate('#search/'+encodeURIComponent('<img src=x onerror="throw 1">'));await has("document.querySelector('.empty-state') && document.querySelector('#content h2').textContent.includes('<img')");assert.equal(await evaluate("document.querySelectorAll('#content img').length"),0);
  await send('Emulation.setDeviceMetricsOverride',{width:360,height:740,mobile:true,deviceScaleFactor:1});await navigate('#learn/undo');await has("document.querySelector('.section-head h2')?.textContent==='撤销与恢复'");
  assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,'Mobile overflow');assert.equal(await evaluate("getComputedStyle(document.querySelector('.card-grid')).gridTemplateColumns.split(' ').length"),1);
  await navigate('#manual/unknown-command');await has("document.querySelector('#content h2')?.textContent==='没有这个条目'");
  assert.deepEqual(errors,[]);assert.ok(!requests.some(u=>/^https?:/.test(u)),requests.join('\n'));
  console.log('PASS: file:// offline startup, 8 chapters, Chinese/flag suggestions, keyboard completion and selection, search results, risk placement, copy and denial fallback, all commands and filtering, reference links, history, invalid inputs, and mobile layout. No HTTP resources.');
  if(process.env.ATLAS_SHOT){const out=path.resolve(process.env.ATLAS_SHOT);if(path.dirname(out)!==root)throw Error('Screenshot target must be in the project root.');await send('Emulation.setDeviceMetricsOverride',{width:1280,height:860,mobile:false,deviceScaleFactor:1});await send('Page.navigate',{url:page});await has("document.querySelector('#content h2')?.textContent==='开始使用' && document.readyState==='complete' && document.getElementById('toast').hidden");await evaluate('new Promise(r=>requestAnimationFrame(()=>{window.scrollTo(0,0);requestAnimationFrame(r)}))');const image=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});fs.writeFileSync(out,Buffer.from(image.data,'base64'));}
  ws.send(JSON.stringify({id:++id,method:'Browser.close'}));await waitFor(()=>exited,'browser close',5000);
 }finally{
  if(ws)ws.close();if(child&&!exited){child.kill();await waitFor(()=>exited,'browser stop',5000).catch(()=>{});}
  const checked=fs.realpathSync(profile);if(path.dirname(checked)!==root || !/^\.atlas-browser-[A-Za-z0-9]+$/.test(path.basename(checked)))throw Error('Refusing to remove unexpected profile path: '+checked);
  fs.rmSync(checked,{recursive:true,force:true,maxRetries:4,retryDelay:120});
 }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
