// PWA integration QA: real Chromium, temporary distributions and an owned port 0
// server. Never stops the user's 5173/5181 server or opens a normal Chrome profile.
import {chromium} from '../.qa/node_modules/playwright/index.mjs';
import {mkdtemp,mkdir,cp,readFile,writeFile,appendFile} from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createGameServer} from './server.mjs';
import {MAPS} from '../public/village-world.js';

const supplemental=process.env.PWA_QA_MODE==='concurrency';
const output=process.env.QA_OUTPUT||`evidence/landscape-only/pwa-${supplemental?'concurrency-':''}${Date.now()}`;
await mkdir(output,{recursive:true});await mkdir('.qa',{recursive:true});
const temporary=await mkdtemp(path.resolve('.qa/pwa-integration-'));
const results=[],errors=[],network=[],expectedNetworkFailures=[],orientationChecks=[];
let context,page,stage='prepare',fault=null,server,origin,rootBuild,repoBuild,rootManifest,repoManifest;
const roots=new Map(),handlers=new Map();
const storyContent=JSON.parse(await readFile('public/data/village-content.json','utf8'));
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const cmd=(name,attrs='')=>page.locator(`[data-cmd="${name}"]${attrs}`).first();
const click=(name,attrs='')=>cmd(name,attrs).click();
const shot=name=>page.screenshot({path:`${output}/${name}.png`});
const slot=hero=>page.evaluate(id=>JSON.parse(localStorage.getItem('moon-station:story:v3:'+id)),hero);
const ready=()=>page.locator('#world[data-ready="true"]').waitFor();
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const manifestFrom=async dir=>{const sandbox={self:{}};vm.runInNewContext(await readFile(path.join(dir,'offline-manifest.js'),'utf8'),sandbox);return JSON.parse(JSON.stringify(sandbox.self.MOON_OFFLINE));};

function routeFor(url){const pathname=new URL(url,'http://localhost').pathname;return [...roots.keys()].sort((a,b)=>b.length-a.length).find(prefix=>pathname.startsWith(prefix));}
async function serve(){
 server=http.createServer(async(req,res)=>{
  const prefix=routeFor(req.url),pathname=new URL(req.url,'http://localhost').pathname;
  network.push({stage,path:pathname,range:req.headers.range||null});
  if(!prefix){res.writeHead(404);res.end();return;}
  if(fault&&pathname===fault.path){
   fault.hits++;if(fault.delay)await delay(fault.delay);
   if(res.destroyed)return;
   if(fault?.status){res.writeHead(fault.status,{'Content-Type':'text/plain','Cache-Control':'no-store'});res.end('Deliberate isolated QA network failure');return;}
  }
  const directory=roots.get(prefix);let handler=handlers.get(directory);if(!handler){handler=createGameServer({publicDir:directory});handlers.set(directory,handler);}
  req.url='/'+req.url.slice(prefix.length);handler.emit('request',req,res);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin=`http://127.0.0.1:${server.address().port}`;
}
function watch(p){
 p.on('pageerror',e=>errors.push({stage,type:'pageerror',message:e.message}));
 p.on('requestfailed',r=>{const record={stage,type:'requestfailed',url:r.url(),message:r.failure()?.errorText};if(fault||stage.includes('incomplete')||stage.includes('expected')||record.message==='net::ERR_ABORTED')expectedNetworkFailures.push(record);else errors.push(record);});
}
async function launch(profile,viewport={width:1365,height:768},{offline=false}={}){
 context=await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,viewport,deviceScaleFactor:viewport.width>1000?1:2,isMobile:viewport.width<1000,hasTouch:viewport.width<1000,serviceWorkers:'allow'});
 await context.setOffline(offline);for(const existing of context.pages())await existing.close();await newPage();
}
async function newPage(){page=await context.newPage();page.setDefaultTimeout(25000);watch(page);return page;}
async function enter(base){
 await page.goto(origin+base,{waitUntil:'domcontentloaded'});const entryViewport=page.viewportSize();
 if(entryViewport.width<entryViewport.height){
  await page.locator('#orientation-gate').waitFor();await page.waitForFunction(()=>document.querySelector('#app')?.dataset.orientation==='portrait');assert.equal(await page.locator('.village-shell:visible,#world:visible,#opening-movie:visible,[data-cmd]:visible').count(),0,'portrait PWA shows only the rotation gate');assert.ok(await page.locator('.village-shell').evaluate(el=>el.inert));
  await shot(stage+'-portrait-gate');await page.setViewportSize({width:entryViewport.height,height:entryViewport.width});
  await page.locator('#orientation-gate').waitFor({state:'hidden'});await page.waitForFunction(()=>document.querySelector('#app')?.dataset.orientation==='landscape');orientationChecks.push({stage,entryViewport,playViewport:page.viewportSize(),gateOnly:true,gameplayInert:true});
 }
 await page.locator('#character-kiri').waitFor();await page.evaluate(()=>document.fonts.ready);
}
async function offlinePanel(){if(!await page.locator('#offline-state').count()){await click('settings');await click('settings-page','[data-page="offline"]');await page.locator('#offline-state').waitFor();}await page.waitForFunction(()=>document.querySelector('#offline-state')?.dataset.phase!=='checking');}
async function closeSettings(){await click('close-settings');}
async function status(which='preferred'){
 return page.evaluate(async which=>{
  const registration=await navigator.serviceWorker.getRegistration(location.href),worker=which==='active'?registration?.active:which==='waiting'?registration?.waiting:registration?.waiting||registration?.active;
  if(!worker)return {registered:!!registration,ready:false,servingReady:false,downloading:false,doneFiles:0,doneBytes:0};
  return new Promise((resolve,reject)=>{const requestId='qa-status-'+crypto.randomUUID(),channel=new MessageChannel(),timer=setTimeout(()=>reject(Error('STATUS timeout')),20000);channel.port1.onmessage=event=>{if(event.data.requestId!==requestId||event.data.type==='progress')return;clearTimeout(timer);channel.port1.close();resolve(event.data);};worker.postMessage({type:'STATUS',requestId},[channel.port2]);});
 },which);
}
async function waitStatus(predicate,label,timeout=120000){const started=Date.now();while(Date.now()-started<timeout){const value=await status();if(predicate(value))return value;await delay(200);}throw Error('Timed out: '+label+' '+JSON.stringify(await status()));}
async function download(label){
 await offlinePanel();const before=await status();await shot(label+'-before-download');await click('offline-download');
 const after=await waitStatus(s=>s.ready&&!s.downloading,label+' download');
 await page.locator('#offline-state[data-ready="true"]').waitFor();assert.equal(after.doneFiles,after.totalFiles);assert.equal(after.doneBytes,after.totalBytes);await shot(label+'-download-complete');await closeSettings();return{before,after};
}
async function cachesSnapshot(){return page.evaluate(async()=>{const result=[];for(const name of await caches.keys()){const c=await caches.open(name);result.push({name,urls:(await c.keys()).map(r=>r.url)});}return result;});}
async function byteRanges(manifest,base,label){
 const media=[manifest.files.find(f=>f.url.endsWith('opening-kiri.mp4')),manifest.files.find(f=>f.url.endsWith('audio/bgm/opening.mp3'))];assert.ok(media.every(Boolean),'manifest retains current opening movie and music');const checks=[];
 for(const file of media){
  for(const range of ['bytes=0-127','bytes=1024-','bytes=-97',`bytes=${file.size}-`]){
   const response=await page.evaluate(async({url,range})=>{const r=await fetch(url,{headers:{Range:range},cache:'no-store'});const bytes=await r.arrayBuffer();return {status:r.status,contentRange:r.headers.get('Content-Range'),contentType:r.headers.get('Content-Type'),length:bytes.byteLength,sha256:[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('')};},{url:origin+base+file.url.replace(/^\.\//,''),range});
   const invalid=range===`bytes=${file.size}-`;assert.equal(response.status,invalid?416:206,label+' '+range);if(invalid)assert.equal(response.contentRange,`bytes */${file.size}`);else{
    const raw=await readFile(path.join(roots.get(base),file.url.replace(/^\.\//,''))),expected=range==='bytes=0-127'?raw.subarray(0,128):range==='bytes=-97'?raw.subarray(-97):raw.subarray(1024);assert.equal(response.length,expected.length);assert.equal(response.sha256,digest(expected));
   }checks.push({file:file.url,range,...response});
  }
 }return checks;
}
async function verifyEveryAsset(manifest,base){
 const checks=await page.evaluate(async({files,base})=>{
  const failures=[];let bytes=0;for(const file of files){try{const r=await fetch(new URL(file.url,base),{cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);if(r.headers.get('X-Moon-Offline-Sha256')!==file.sha256)throw Error('not the verified SW cache response');const buffer=await r.arrayBuffer();const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))].map(n=>n.toString(16).padStart(2,'0')).join('');if(buffer.byteLength!==file.size||hash!==file.sha256)throw Error('size/hash mismatch');bytes+=buffer.byteLength;}catch(error){failures.push({url:file.url,error:error.message});}}return {files:files.length,bytes,failures};
 },{files:manifest.files,base:origin+base});assert.deepEqual(checks.failures,[]);assert.equal(checks.bytes,manifest.totalBytes);return checks;
}
async function useTarget(id){await ready();const details=page.locator('.travel-assist');if(!await details.evaluate(el=>el.open))await details.locator('summary').click();await click('walk-to',`[data-target="${id}"]`);await page.waitForFunction(id=>document.querySelector('#field-interact')?.dataset.target===id&&document.querySelector('#world')?.dataset.moving==='false',id,{timeout:25000});await click('interact');}
async function bellOffline(label){
 await useTarget('npc-chiyo');const conversation=storyContent.dialogue.conversations.chiyo;
 for(let n=0;!(await slot('kiri')).accepted.includes('bell');n++){assert.ok(n<9);const p=(await slot('kiri')).dialogueProgress.chiyo;if(p.reply){await click('dialogue-next');continue;}const node=conversation.nodes[p.node||conversation.entry.initial],choice=node.choices.find(c=>c.effects.some(e=>e==='heard:bell'||e==='accept:bell'))||node.choices.find(c=>c.effects.length&&c.next);assert.ok(choice);await click('question',`[data-choice="${choice.id}"]`);}
 await shot(label+'-offline-conversation');await click('close-talk');await useTarget('to-hall');await useTarget('desk-bell');await click('select','[data-item="bell_a"]');assert.equal(await page.locator('.clue-buttons button').count(),0);await click('observe','[data-action="flip"]');await click('pin','[data-clue-id="bare_loop"]');await click('place');await shot(label+'-offline-appraisal');await click('stamp');await ready();assert.ok((await slot('kiri')).readyReturns.includes('bell'));await useTarget('to-waiting');await useTarget('npc-chiyo');await click('deliver','[data-case="bell"]');assert.deepEqual((await slot('kiri')).resolved,['bell']);await shot(label+'-offline-returned');await click('field');await ready();
}
async function playAndSaveOffline(label,{appraisal=false}={}){
 await page.locator('#character-kiri').click();await click('start');await page.locator('#opening-movie').waitFor();await page.waitForFunction(()=>document.querySelector('#opening-movie')?.currentTime>.4&&moonAudioDiagnostics().currentTime>.2);
 const media=await page.locator('#opening-movie').evaluate(v=>({src:v.currentSrc,width:v.videoWidth,height:v.videoHeight,duration:v.duration,error:v.error?.code||null}));assert.equal(media.error,null);assert.ok(media.width>media.height);assert.ok(media.src.endsWith('/opening-kiri.mp4'));
 await page.locator('#opening-movie').evaluate(v=>v.currentTime=25);await page.waitForFunction(()=>document.querySelector('#opening-movie').currentTime>25.2);await shot(label+'-offline-opening-seek');await click('begin');await ready();
 await page.locator('#world').focus();await page.keyboard.down('ArrowLeft');await delay(220);await page.keyboard.up('ArrowLeft');if(appraisal)await bellOffline(label);await click('save');const kiri=await slot('kiri');assert.ok(kiri.manualSavedAt);await shot(label+'-offline-saved-field');await click('title');await page.locator('#character-asa').click();await click('start');await page.locator('#opening-movie').waitFor();await click('begin');await ready();await click('save');const asa=await slot('asa');assert.ok(asa.manualSavedAt);assert.deepEqual((await slot('kiri')).position,kiri.position);assert.equal((await slot('kiri')).manualSavedAt,kiri.manualSavedAt);return {media,kiri,asa};
}
async function allChapterScenes(base,label){
 const capture=JSON.parse(await readFile('evidence/story/kiri-A-browser.json','utf8')),source=JSON.parse(capture.origins[0].localStorage.find(s=>s.name==='moon-station:story:v3:kiri').value),existing=await page.evaluate(()=>localStorage.getItem('moon-station:story:v3:kiri')),scenes=[];
 for(const [chapter,mapId]of [[1,'waiting-room'],[2,'chapter2'],[3,'chapter3'],[4,'chapter4'],[5,'chapter5'],[6,'chapter6']]){
  const fixture=structuredClone(source);fixture.mode='field';fixture.ending=null;fixture.chapter=chapter;fixture.position={mapId,...MAPS[mapId].spawn};
  await page.evaluate(value=>localStorage.setItem('moon-station:story:v3:kiri',value),JSON.stringify(fixture));await page.reload({waitUntil:'domcontentloaded'});await page.locator('#character-kiri').click();await click('start');await ready();assert.equal(await page.locator('#world').getAttribute('data-map'),mapId);const actors=await page.locator('#world').evaluate(c=>JSON.parse(c.dataset.sprites));assert.ok(actors.some(actor=>actor.id===fixture.playerId),'protagonist is drawn; later residents now live indoors');await shot(label+'-offline-chapter-'+chapter);scenes.push({chapter,mapId,actors:actors.map(a=>a.id)});
 }
 await page.evaluate(value=>localStorage.setItem('moon-station:story:v3:kiri',value),existing);await enter(base);return {fixture:'Real completed kiri-A browser capture, explicitly relocated only to inspect offline scene assets; original QA save restored',scenes};
}

async function concurrentAndCancel(sourceRoot,createPwaBuild){
 const viewport={width:1365,height:768},slow=rootManifest.files.find(f=>f.url.endsWith('places/chapter6.png'));assert.ok(slow);
 stage='concurrent-two-downloaders';await launch(path.join(temporary,'profile-concurrent'),viewport);await enter('/');await offlinePanel();const first=page;await newPage();await enter('/');await offlinePanel();const second=page;
 fault={path:'/'+slow.url.slice(2),delay:5000,hits:0};page=first;await click('offline-download');page=second;await click('offline-download');
 await first.locator('#offline-state[data-ready="true"][data-phase="ready"]').waitFor({timeout:120000});await second.locator('#offline-state[data-ready="true"][data-phase="ready"]').waitFor({timeout:120000});assert.equal(fault.hits,1,'parallel callers share a single asset request');
 page=first;const one=await status();await shot('concurrent-first-complete');page=second;const two=await status();await shot('concurrent-second-complete');for(const result of [one,two]){assert.equal(result.ready,true);assert.equal(result.downloading,false);}fault=null;
 results.push({scenario:'concurrent-download-callers',passed:true,first:one,second:two,slowAssetRequests:1});console.log('PASS simultaneous DOWNLOAD callers');

 stage='unregistered-status-reset';assert.equal(await page.locator('#offline-state').getAttribute('data-ready'),'true');assert.equal(await page.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration();return reg.unregister();}),true);await click('offline-check');await page.locator('#offline-state[data-ready="false"][data-serving-ready="false"]').waitFor();const checkReset=await page.locator('#offline-state').evaluate(el=>({phase:el.dataset.phase,ready:el.dataset.ready,servingReady:el.dataset.servingReady,text:el.textContent}));await shot('unregistered-check-clears-ready');
 // Re-register from the existing verified cache to independently exercise inspect.
 await click('offline-download');await page.locator('#offline-state[data-ready="true"]').waitFor({timeout:120000});assert.equal(await page.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration();return reg.unregister();}),true);await closeSettings();await offlinePanel();await page.locator('#offline-state[data-ready="false"][data-serving-ready="false"]').waitFor();const inspectReset=await page.locator('#offline-state').evaluate(el=>({phase:el.dataset.phase,ready:el.dataset.ready,servingReady:el.dataset.servingReady,text:el.textContent}));await shot('unregistered-inspect-clears-ready');results.push({scenario:'missing-registration-clears-ready',passed:true,checkReset,inspectReset});await context.close();context=null;console.log('PASS unregister status/check reset');

 stage='cancel-worker-race-prepare';await launch(path.join(temporary,'profile-cancel-race'),viewport);await enter('/');await page.locator('#character-kiri').click();await click('start');await page.locator('#opening-movie').waitFor();await click('begin');await ready();await click('save');await click('title');const beforeSave=await page.evaluate(()=>localStorage.getItem('moon-station:story:v3:kiri'));await offlinePanel();const downloadingPage=page;
 fault={path:'/'+slow.url.slice(2),delay:20000,hits:0};await click('offline-download');await waitStatus(s=>s.downloading&&s.doneFiles>0&&fault.hits>0,'old worker paused on slow asset');
 await appendFile(path.join(sourceRoot,'public/landscape.css'),'\n/* isolated concurrent cancellation next release */\n');const updated=path.join(temporary,'root-race-v2');await createPwaBuild({root:sourceRoot,outputDir:updated,base:'/'});const next=await manifestFrom(updated);assert.notEqual(next.version,rootManifest.version);roots.set('/',updated);
 await newPage();await enter('/');await page.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration();await reg.update();});await page.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting,null,{timeout:30000});const updatingPage=page;
 page=downloadingPage;const activeBefore=await status('active'),waitingBefore=await status('waiting');assert.equal(activeBefore.version,rootManifest.version);assert.equal(activeBefore.downloading,true);assert.equal(waitingBefore.version,next.version);assert.equal(waitingBefore.downloading,false);
 stage='cancel-active-worker-with-new-waiting';await click('offline-cancel');await page.locator('#offline-state[data-phase="partial"]').waitFor({timeout:15000});const activeAfter=await status('active'),waitingAfter=await status('waiting');assert.equal(activeAfter.downloading,false);assert.equal(activeAfter.errorCode,'cancelled');assert.equal(activeAfter.ready,false);assert.ok(activeAfter.doneFiles>0);assert.equal(waitingAfter.doneFiles,0);assert.equal(waitingAfter.ready,false);assert.equal(await page.evaluate(()=>localStorage.getItem('moon-station:story:v3:kiri')),beforeSave);await shot('cancel-targets-original-downloader');fault=null;results.push({scenario:'cancel-original-worker-after-update-waits',passed:true,activeBefore,waitingBefore,activeAfter,waitingAfter,saveBytesPreserved:true});await updatingPage.close();console.log('PASS cancellation targets actual downloading worker');
}

try{
 const {createPwaBuild}=await import('./build-pwa.mjs');
 const sourceRoot=path.join(temporary,'source');await mkdir(sourceRoot);await writeFile(path.join(sourceRoot,'package.json'),'{"type":"module"}\n');await cp('public',path.join(sourceRoot,'public'),{recursive:true});await cp('station01.json',path.join(sourceRoot,'station01.json'));
 rootBuild=path.join(temporary,'root-v1');repoBuild=path.join(temporary,'repo-v1');await createPwaBuild({root:sourceRoot,outputDir:rootBuild,base:'/'});await createPwaBuild({root:sourceRoot,outputDir:repoBuild,base:'/repo/'});
 rootManifest=await manifestFrom(rootBuild);repoManifest=await manifestFrom(repoBuild);roots.set('/',rootBuild);roots.set('/repo/',repoBuild);await serve();
 await writeFile(`${output}/source-snapshot.json`,JSON.stringify({temporary,version:rootManifest.version,files:Object.fromEntries(await Promise.all(['village-app.js','offline-client.js','sw.js','offline-cache.js','index.html'].map(async name=>[name,digest(await readFile(path.join(rootBuild,name)))])))},null,2));
 if(supplemental){await concurrentAndCancel(sourceRoot,createPwaBuild);}else{
 const rootProfile=path.join(temporary,'profile-root'),viewport={width:1365,height:768};stage='root-explicit-download';await launch(rootProfile,viewport);await enter('/');
 assert.equal(await page.evaluate(async()=>(await navigator.serviceWorker.getRegistrations()).length),0,'no automatic worker registration before explicit download');assert.equal(await page.evaluate(async()=>(await caches.keys()).length),0,'no implicit full game cache');
 const rootDownload=await download('root-pc');const initialCaches=await cachesSnapshot();assert.ok(initialCaches.some(c=>c.urls.some(u=>u.endsWith('/__moon_offline__/ready'))));await context.close();context=null;
 stage='root-offline-new-process';await launch(rootProfile,viewport,{offline:true});await enter('/');assert.equal((await status()).servingVersion,rootManifest.version);const assets=await verifyEveryAsset(rootManifest,'/'),ranges=await byteRanges(rootManifest,'/','root offline'),saved=await playAndSaveOffline('root-pc',{appraisal:true});
 const chapters=await allChapterScenes('/','root-pc');await context.close();context=null;await launch(rootProfile,viewport,{offline:true});await enter('/');await page.locator('#character-kiri').click();await click('start');await ready();assert.equal((await slot('kiri')).manualSavedAt,saved.kiri.manualSavedAt);assert.deepEqual((await slot('kiri')).events,saved.kiri.events);assert.equal((await slot('asa')).manualSavedAt,saved.asa.manualSavedAt);
 results.push({scenario:'root-pc-complete-offline',passed:true,base:'/',viewport,download:rootDownload,assets,ranges,chapters,saves:{kiriManualSavedAt:saved.kiri.manualSavedAt,asaManualSavedAt:saved.asa.manualSavedAt,kiriReturns:saved.kiri.resolved},freshProcessOffline:true,bellConversationAppraisalReturn:true});console.log('PASS root PC complete download/offline/new process/all chapters');await writeFile(`${output}/progress.json`,JSON.stringify({results,errors},null,2));

 stage='update-waiting-worker';await context.setOffline(false);await appendFile(path.join(sourceRoot,'public/landscape.css'),'\n/* isolated PWA QA next release */\n');const updateBuild=path.join(temporary,'root-v2');await createPwaBuild({root:sourceRoot,outputDir:updateBuild,base:'/'});const nextManifest=await manifestFrom(updateBuild);assert.notEqual(nextManifest.version,rootManifest.version);roots.set('/',updateBuild);
 await offlinePanel();await click('offline-check');await page.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting,{timeout:30000});const waiting=await waitStatus(s=>s.version===nextManifest.version,'waiting v2');assert.equal(waiting.servingVersion,rootManifest.version);assert.equal(waiting.servingReady,true);assert.equal(waiting.ready,false);await shot('update-waiting-old-ready');for(const p of context.pages())await p.close();await delay(300);await newPage();await enter('/');assert.equal((await status()).version,nextManifest.version);assert.equal((await status()).servingVersion,rootManifest.version);
 stage='update-expected-download-failure';fault={path:'/landscape.css',status:503,hits:0};await offlinePanel();await click('offline-download');const failedUpdate=await waitStatus(s=>!s.downloading&&s.error&&s.version===nextManifest.version,'failed v2');assert.equal(failedUpdate.ready,false);assert.equal(failedUpdate.servingReady,true);assert.ok(fault.hits>0);await page.locator('#offline-error').filter({hasText:/./}).waitFor();await shot('update-failure-old-ready');const oldCacheName=initialCaches.find(c=>c.name.endsWith('release:'+rootManifest.version)).name;assert.ok((await cachesSnapshot()).some(c=>c.name===oldCacheName&&c.urls.some(u=>u.endsWith('/ready'))));
 stage='update-failure-offline-old-cache';await context.setOffline(true);for(const p of context.pages())await p.close();await newPage();await enter('/');const fallback=await status();assert.equal(fallback.servingVersion,rootManifest.version);assert.equal(fallback.servingReady,true);assert.equal(fallback.ready,false);const oldCss=await page.evaluate(()=>fetch('landscape.css').then(r=>r.text()));assert.ok(!oldCss.includes('isolated PWA QA next release'));await offlinePanel();await shot('update-offline-old-complete');
 stage='update-retry-success';await context.setOffline(false);fault=null;const updateRetry=await download('update-retry');assert.equal(updateRetry.after.version,nextManifest.version);assert.equal((await status()).servingVersion,rootManifest.version,'open page retains old complete version');assert.ok(!(await page.evaluate(()=>fetch('landscape.css').then(r=>r.text()))).includes('isolated PWA QA next release'));
 for(const p of context.pages())await p.close();await newPage();await enter('/');const promoted=await status();assert.equal(promoted.servingVersion,nextManifest.version);assert.ok((await page.evaluate(()=>fetch('landscape.css').then(r=>r.text()))).includes('isolated PWA QA next release'));assert.ok((await cachesSnapshot()).some(c=>c.name===oldCacheName));assert.equal((await slot('kiri')).manualSavedAt,saved.kiri.manualSavedAt);assert.equal((await slot('asa')).manualSavedAt,saved.asa.manualSavedAt);await offlinePanel();await shot('update-promoted-after-all-tabs-closed');results.push({scenario:'update-safe-failure-retry-promotion',passed:true,oldVersion:rootManifest.version,newVersion:nextManifest.version,waiting,failedUpdate,fallback,updateRetry,promoted,oldCacheStillPresent:true,savesPreserved:true});console.log('PASS update failure/retry/old-cache/promotion');await context.close();context=null;

 for(const [width,height,kind]of [[844,390,'failure'],[390,844,'cancel']]){
  const label=`repo-${width}x${height}`,profile=path.join(temporary,'profile-'+kind);stage=label+'-'+kind;await launch(profile,{width,height});await enter('/repo/');assert.equal(await page.evaluate(async()=>(await navigator.serviceWorker.getRegistrations()).length),0);
  const delayedFile=repoManifest.files.find(f=>f.url.endsWith('places/chapter6.png'));assert.ok(delayedFile);fault={path:'/repo/'+delayedFile.url.slice(2),...(kind==='failure'?{status:503}:{delay:12000}),hits:0};await offlinePanel();await click('offline-download');
  let incomplete;
  if(kind==='failure'){incomplete=await waitStatus(s=>!!s.error&&!s.downloading,'intentional first-download failure');assert.ok(fault.hits>0);}
  else{await waitStatus(s=>s.downloading&&s.doneFiles>0&&fault.hits>0,'cancellable partial download');await click('offline-cancel');incomplete=await waitStatus(s=>!s.downloading&&!s.ready&&s.doneFiles>0,'cancelled partial download');}
  assert.equal(incomplete.ready,false);assert.equal(incomplete.servingReady,false);assert.ok(incomplete.doneFiles>0&&incomplete.doneFiles<incomplete.totalFiles);await shot(label+'-'+kind+'-partial');const partialCaches=await cachesSnapshot();assert.ok(!partialCaches.some(c=>c.urls.some(u=>u.endsWith('/__moon_offline__/ready'))));
  let incompleteNavigation;
  if(kind==='cancel'){
   stage=label+'-incomplete-offline';await context.setOffline(true);for(const p of context.pages())await p.close();await newPage();try{await enter('/repo/');incompleteNavigation={loaded:true};}catch(error){incompleteNavigation={loaded:false,message:error.message.slice(0,240)};}if(incompleteNavigation.loaded){incompleteNavigation.status=await status();assert.equal(incompleteNavigation.status.ready,false);}await context.setOffline(false);await enter('/repo/');
  }
  fault=null;stage=label+'-retry';const retry=await download(label+'-retry');assert.ok(retry.before.doneFiles>=incomplete.doneFiles);await context.close();context=null;stage=label+'-offline-new-process';await launch(profile,{width,height},{offline:true});await enter('/repo/');const offlineStatus=await status();assert.equal(offlineStatus.servingVersion,repoManifest.version);assert.equal(offlineStatus.ready,true);assert.equal((await page.evaluate(()=>navigator.serviceWorker.controller.scriptURL)).startsWith(origin+'/repo/'),true);
  const repoRanges=await byteRanges(repoManifest,'/repo/',label),records=await playAndSaveOffline(label);await page.reload({waitUntil:'domcontentloaded'});await page.locator('#character-kiri').click();await click('start');await ready();assert.equal((await slot('kiri')).manualSavedAt,records.kiri.manualSavedAt);assert.equal((await slot('asa')).manualSavedAt,records.asa.manualSavedAt);await offlinePanel();await shot(label+'-offline-ready-settings');results.push({scenario:'subpath-'+kind+'-retry-offline',passed:true,base:'/repo/',entryViewport:{width,height},playViewport:page.viewportSize(),incomplete,incompleteNavigation,retry,offlineStatus,ranges:repoRanges,freshProcessOffline:true,saveResume:true,independentProtagonists:true});console.log('PASS '+label+' '+kind+'/retry/offline');await context.close();context=null;
 }
 }
 assert.deepEqual(errors,[]);assert.deepEqual(network.filter(record=>record.stage.startsWith('repo-')&&!record.path.startsWith('/repo/')),[],'subpath package does not escape to origin-root resources');await writeFile(`${output}/results.json`,JSON.stringify({passed:true,temporary,origin,builds:{root:rootManifest,repo:repoManifest},results,orientationChecks,errors,expectedNetworkFailures,scope:'Isolated Chromium profiles and an owned loopback port 0 server. Portrait launches show only the gate and rotate to landscape before input. Explicit UI download and real offline new-browser-process launches. Completed chapter fixture is explicitly identified in scene results.',notVerified:['Physical iPhone','Safari/WebKit behavior','Add to Home Screen installation','iOS storage eviction or storage-pressure persistence','Public HTTPS deployment']},null,2));await writeFile(`${output}/network.json`,JSON.stringify(network,null,2));console.log('PASS PWA integration: '+results.length+' scenarios');
}catch(error){await page?.screenshot({path:`${output}/failure.png`}).catch(()=>{});await writeFile(`${output}/results.json`,JSON.stringify({passed:false,stage,error:String(error.stack||error).slice(0,18000),temporary,origin,results,errors,expectedNetworkFailures},null,2));console.error(String(error.stack||error).slice(0,5000));process.exitCode=1;}finally{await context?.close();if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}}
