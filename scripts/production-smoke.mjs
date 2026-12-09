// Fresh, anonymous UI checks against exactly the files served to friends.
// With no GAME_URL, build an owned temporary subpath package on a private port.
// GAME_URL=https://.../repo/ runs the same checks against an already published site.
import {chromium} from '../.qa/node_modules/playwright/index.mjs';
import {createPwaBuild} from './build-pwa.mjs';
import {verifyPagesBuild} from './verify-pages-build.mjs';
import {createGameServer} from './server.mjs';
import {mkdir,mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import http from 'node:http';
import path from 'node:path';
import assert from 'node:assert/strict';

const root=fileURLToPath(new URL('../',import.meta.url));
const output=path.resolve(process.env.QA_OUTPUT||path.join(root,'evidence/playtest-release/static-smoke'));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const results=[],errors=[],cancelledMediaRequests=[],requests=new Set();
const gitHead=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
if(process.env.EXPECTED_GIT_SHA)assert.equal(gitHead,process.env.EXPECTED_GIT_SHA,'local checkout is the exact verified commit');
let base=process.env.GAME_URL,server,browser,context,page,temporary,audit,manifest,expectedManifest,workerDigest,stage='setup';
let sourceVersionAtEnd;
await mkdir(output,{recursive:true});
const command=(id,extra='')=>page.locator(`[data-cmd="${id}"]${extra}`).first();
let touchEnabled=false;
const activate=async locator=>touchEnabled?locator.tap():locator.click();
const cmd=(id,extra='')=>activate(command(id,extra));
const ready=()=>page.locator('#world[data-ready="true"]').waitFor();
const snapshot=hero=>page.evaluate(id=>JSON.parse(localStorage.getItem('moon-station:story:v3:'+id)),hero);
const foot=()=>page.locator('#world').evaluate(el=>({map:el.dataset.map,x:Number(el.dataset.x),y:Number(el.dataset.y),moving:el.dataset.moving}));
async function shot(name){
 // SVG conversation portraits have no HTMLImageElement.complete flag. Decode
 // their referenced raster explicitly, then allow the SVG paint to settle.
 await page.evaluate(async()=>{
  await document.fonts.ready;
  const urls=new Set([...document.querySelectorAll('img,svg image')].map(el=>el.tagName.toLowerCase()==='img'?el.currentSrc||el.src:el.getAttribute('href')||el.getAttribute('xlink:href')).filter(Boolean));
  await Promise.all([...urls].map(async url=>{const image=new Image();image.src=url;await image.decode();}));
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 });
 return page.screenshot({path:path.join(output,name+'.png')});
}
async function layout(label){
 const v=await page.evaluate(()=>({width:innerWidth,height:innerHeight,documentWidth:document.documentElement.scrollWidth,font:document.fonts.check('16px MoonPOP')}));
 assert.ok(v.documentWidth<=v.width+1,label+' has no horizontal overflow: '+JSON.stringify(v));assert.ok(v.font,label+' local font loaded');return v;
}
async function decoded(locator){await locator.waitFor();await locator.evaluate(img=>img.decode());return locator.evaluate(img=>({src:img.currentSrc,width:img.naturalWidth,height:img.naturalHeight}));}
async function walk(target){
 await ready();const assist=page.locator('.travel-assist');if(!await assist.evaluate(el=>el.open))await activate(assist.locator('summary'));
 await cmd('walk-to',`[data-target="${target}"]`);
 await page.waitForFunction(id=>document.querySelector('#field-interact')?.dataset.target===id&&document.querySelector('#world')?.dataset.moving==='false',target,{timeout:35000});
 await activate(page.locator('#field-interact'));
}
async function auditLiveAssets(){
 const response=await fetch(new URL('offline-manifest.js',base));assert.equal(response.status,200,'public offline manifest');
 const text=await response.text(),match=/self\.MOON_OFFLINE\s*=\s*([\s\S]*);\s*$/.exec(text);assert.ok(match,'offline manifest contains JSON');
 manifest=JSON.parse(match[1]);assert.equal(manifest.version,audit.version,'published version equals the audited local exact-source build');assert.deepEqual(manifest,expectedManifest,'complete published inventory matches the exact-source build');
 const worker=await fetch(new URL('sw.js',base));assert.equal(worker.status,200);assert.equal(hash(Buffer.from(await worker.arrayBuffer())),workerDigest,'published worker matches the exact-source build');
 const actual=[],queue=[...manifest.files];
 await Promise.all(Array.from({length:4},async()=>{for(let entry;entry=queue.shift();){
  const url=new URL(entry.url,base);assert.ok(url.href.startsWith(base),'asset remains inside game scope');
  const r=await fetch(url);assert.equal(r.status,200,'asset HTTP '+entry.url);
  const bytes=Buffer.from(await r.arrayBuffer());assert.equal(bytes.length,entry.size,entry.url+' actual size');assert.equal(hash(bytes),entry.sha256,entry.url+' SHA');
  const mime=r.headers.get('content-type')||'';
  const expected=entry.url.endsWith('.mp3')?'audio/mpeg':entry.url.endsWith('.mp4')?'video/mp4':entry.url.endsWith('.webp')?'image/webp':entry.url.endsWith('.png')?'image/png':entry.url.endsWith('.js')?'javascript':null;
  // Pages serves MP3 as audio/mp3; the local server uses audio/mpeg.
  // Both still require the exact binary hash and native media playback below.
  if(entry.url.endsWith('.mp3'))assert.match(mime,/^audio\/(?:mpeg|mp3)(?:;|$)/,entry.url+' MIME '+mime);
  else if(expected)assert.ok(mime.includes(expected),entry.url+' MIME '+mime);
  actual.push({url:entry.url,size:bytes.length,sha256:entry.sha256,mime});
  if(actual.length%25===0)console.log('HTTP assets checked: '+actual.length+'/'+manifest.files.length);
 }}));
 const ranges=[];
 for(const name of ['audio/bgm/title.mp3','media/opening-kiri.mp4','media/opening-asa.mp4']){
  const r=await fetch(new URL(name,base),{headers:{Range:'bytes=0-63'}});assert.equal(r.status,206,name+' partial media support');const data=Buffer.from(await r.arrayBuffer());assert.equal(data.length,64);assert.match(r.headers.get('content-range')||'',/^bytes 0-63\/\d+$/);ranges.push({file:name,status:r.status,contentRange:r.headers.get('content-range')});
 }
 await writeFile(path.join(output,'assets.json'),JSON.stringify({passed:true,base,version:manifest.version,totalBytes:manifest.totalBytes,files:actual.sort((a,b)=>a.url.localeCompare(b.url)),ranges},null,2)+'\n');
 console.log('PASS actual HTTP content hashes: '+actual.length+' files');
}
async function scenario(hero,width,height){
 const startsPortrait=height>width,initialViewport={width,height};
 stage=hero+'-'+width+'x'+height+(startsPortrait?'-to-844x390':'');touchEnabled=width<1000;
 context=await browser.newContext({viewport:{width,height},hasTouch:touchEnabled,isMobile:touchEnabled,deviceScaleFactor:touchEnabled?2:1});
 page=await context.newPage();page.setDefaultTimeout(25000);
 page.on('pageerror',e=>errors.push({stage,type:'pageerror',message:e.message}));
 page.on('request',r=>{if(/^https?:/.test(r.url())){requests.add(r.url());if(!r.url().startsWith(base))errors.push({stage,type:'outside-game-scope',url:r.url()});}});
 page.on('response',r=>{if(r.status()>=400)errors.push({stage,type:'response',status:r.status(),url:r.url()});});
 page.on('requestfailed',r=>{const error={stage,type:'requestfailed',url:r.url(),message:r.failure()?.errorText};if(error.message==='net::ERR_ABORTED'&&/\.(?:mp3|mp4)(?:[?#]|$)/.test(error.url))cancelledMediaRequests.push(error);else errors.push(error);});
 await page.goto(base,{waitUntil:'networkidle'});
 let orientation;
 if(startsPortrait){
  const gate=page.locator('#orientation-gate');await gate.waitFor();await layout(stage+' rotation notice');
  const text=await gate.innerText();assert.match(text,/横/,'portrait view explains rotating to landscape');
  assert.equal(await page.locator('#character-'+hero).isVisible(),false,'portrait view does not expose protagonist selection');
  assert.equal(await page.locator('#opening-movie').isVisible(),false,'portrait view does not expose the movie');
  assert.equal(await page.locator('#world').isVisible(),false,'portrait view does not expose the field');
  assert.equal(await snapshot(hero),null,'rotation notice does not begin a game');await shot(stage+'-rotation-notice');
  await page.setViewportSize({width:844,height:390});await gate.waitFor({state:'hidden'});
  orientation={initial:initialViewport,resumed:{width:844,height:390},notice:text,portraitGameControlsHidden:true};
 }
 await page.locator('#character-'+hero).waitFor();
 assert.deepEqual(await context.cookies(),[],'anonymous context has no cookies');assert.equal(await snapshot(hero),null,'fresh game has no seeded state');
 await activate(page.locator('#character-'+hero));await layout(stage+' title');await shot(stage+'-title');await cmd('start');
 await page.waitForFunction(()=>document.querySelector('#opening-movie')?.currentTime>.4&&window.moonAudioDiagnostics?.().currentTime>.1);
 const video=await page.locator('#opening-movie').evaluate(v=>({src:v.currentSrc,width:v.videoWidth,height:v.videoHeight,duration:v.duration,currentTime:v.currentTime,error:v.error?.code||null}));
 assert.equal(video.src,new URL(`media/opening-${hero}.mp4`,base).href);assert.ok(video.width>video.height,'all protagonists use the landscape movie');assert.ok(video.duration>=60&&video.duration<75);assert.equal(video.error,null);
 if(startsPortrait){
  const before=await page.locator('#opening-movie').evaluate(v=>v.currentTime);
  await page.setViewportSize(initialViewport);await page.locator('#orientation-gate').waitFor();await page.waitForTimeout(200);
  assert.equal(await page.locator('#opening-movie').isVisible(),false,'rotation hides the running movie');
  const stopped=await page.locator('#opening-movie').evaluate(v=>({time:v.currentTime,paused:v.paused}));assert.equal(stopped.paused,true);
  await page.waitForTimeout(200);assert.ok(Math.abs(await page.locator('#opening-movie').evaluate(v=>v.currentTime)-stopped.time)<.05,'portrait rotation holds the movie clock');
  assert.ok((await page.evaluate(()=>window.moonAudioDiagnostics())).decks.every(d=>d.paused),'portrait rotation pauses music');await shot(stage+'-opening-rotation-notice');
  await page.setViewportSize({width:844,height:390});await page.locator('#orientation-gate').waitFor({state:'hidden'});
  await page.waitForFunction(time=>document.querySelector('#opening-movie')?.currentTime>time+.1,stopped.time);
  const resumed=await page.locator('#opening-movie').evaluate(v=>({src:v.currentSrc,time:v.currentTime}));assert.equal(resumed.src,video.src);assert.ok(resumed.time>=before,'rotation resumes the same landscape movie');
  orientation.opening={before,stopped,resumed,musicPaused:true};
 }
 await shot(stage+'-opening');await cmd('pause-opening');const paused=await page.locator('#opening-movie').evaluate(v=>({time:v.currentTime,paused:v.paused}));assert.equal(paused.paused,true);await page.waitForTimeout(250);assert.ok(Math.abs(await page.locator('#opening-movie').evaluate(v=>v.currentTime)-paused.time)<.05);assert.ok((await page.evaluate(()=>window.moonAudioDiagnostics())).decks.every(d=>d.paused));
 await cmd('pause-opening');await page.waitForFunction(time=>document.querySelector('#opening-movie')?.currentTime>time+.1,paused.time);
 await cmd('full-opening');assert.equal(await page.locator('#opening-scroll p').count(),7);assert.equal(await page.locator('#opening-movie').count(),0);await layout(stage+' transcript');await shot(stage+'-transcript');await cmd('movie-opening');await page.waitForFunction(()=>document.querySelector('#opening-movie')?.currentTime>.1);await cmd('begin');await ready();
 const chapterArt=await decoded(page.locator('.chapter-arrival [data-chapter-art="1"] img'));assert.ok(chapterArt.src.endsWith('/assets/village/chapter-art/chapter-01.webp'));await layout(stage+' arrival');await shot(stage+'-arrival');
 const before=await foot();
 if(touchEnabled){
  const stick=page.locator('#joystick');await stick.scrollIntoViewIfNeeded();const r=await stick.boundingBox(),cdp=await context.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2-24,y:r.y+r.height/2,id:1}]});await page.waitForTimeout(300);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 }else{await page.locator('#world').focus();await page.keyboard.down('ArrowLeft');await page.waitForTimeout(300);await page.keyboard.up('ArrowLeft');}
 await page.waitForTimeout(150);const after=await foot();assert.ok(after.x<before.x-20,'normal input moves player');await page.waitForTimeout(180);assert.deepEqual(await foot(),after,'input release stops movement');
 if(startsPortrait){
  const savedPosition=(await snapshot(hero)).position;
  await page.setViewportSize(initialViewport);await page.locator('#orientation-gate').waitFor();assert.equal(await page.locator('#world').isVisible(),false);
  await page.keyboard.down('ArrowLeft');await page.waitForTimeout(250);await page.keyboard.up('ArrowLeft');assert.deepEqual((await snapshot(hero)).position,savedPosition,'portrait rotation blocks field movement');
  assert.ok((await page.evaluate(()=>window.moonAudioDiagnostics())).decks.every(d=>d.paused),'portrait field pauses music');await shot(stage+'-field-rotation-notice');
  await page.setViewportSize({width:844,height:390});await page.locator('#orientation-gate').waitFor({state:'hidden'});await ready();
  assert.deepEqual(await foot(),after,'landscape restores the same field position');orientation.field={position:after,movementBlocked:true,musicPaused:true,restored:true};
 }
 await cmd('dismiss-arrival');await ready();await walk('npc-chiyo');await page.locator('.talk-panel').waitFor();await layout(stage+' first conversation');await shot(stage+'-conversation');
 const content=await (await fetch(new URL('data/village-content.json',base))).json(),conv=content.dialogue.conversations.chiyo;
 for(let n=0;!(await snapshot(hero)).heard.includes('bell');n++){
  assert.ok(n<8,'first conversation reaches the actual request');const progress=(await snapshot(hero)).dialogueProgress.chiyo;
  if(progress.reply){await cmd('dialogue-next');continue;}
  const node=conv.nodes[progress.node||conv.entry.initial],choice=node.choices.find(c=>c.effects.includes('heard:bell'))||node.choices.find(c=>c.effects.length&&c.next);assert.ok(choice);await cmd('question',`[data-choice="${choice.id}"]`);
 }
 const request=await page.locator('.talk-panel').innerText();assert.ok(request.includes('鈴'));await cmd('close-talk');await ready();
 await cmd('hint');const hinted=await snapshot(hero);assert.equal(hinted.hints.remaining,2);assert.ok((await page.evaluate(()=>window.moonAudioDiagnostics())).effects.some(e=>e.id==='hint'));
 await cmd('notebook');await page.locator('.notebook').waitFor();const notebookArt=await decoded(page.locator('.notebook [data-chapter-art="1"] img'));assert.equal(notebookArt.src,chapterArt.src);await shot(stage+'-notebook');
 await activate(page.locator('.notebook [data-cmd="field"]'));await ready();await cmd('save');const saved=await snapshot(hero);assert.ok(saved.manualSavedAt);const sound=await page.evaluate(()=>window.moonAudioDiagnostics());assert.ok(sound.effects.some(e=>e.id==='stamp'));assert.ok(sound.unlocked);assert.deepEqual(sound.errors,[]);assert.ok(sound.decks.some(d=>!d.paused&&d.currentTime>0));
 const other=hero==='kiri'?'asa':'kiri';assert.equal(await snapshot(other),null,'saving does not create the other protagonist slot');
 await page.reload({waitUntil:'networkidle'});await activate(page.locator('#character-'+hero));await cmd('start');await ready();const resumed=await snapshot(hero);
 assert.deepEqual(resumed.heard,saved.heard);assert.deepEqual(resumed.events,saved.events);assert.equal(resumed.manualSavedAt,saved.manualSavedAt);assert.deepEqual(resumed.position,saved.position);assert.deepEqual(resumed.hints,saved.hints);assert.equal(await snapshot(other),null);
 await shot(stage+'-resumed');await layout(stage+' resumed');
 results.push({passed:true,hero,initialViewport,viewport:page.viewportSize(),orientation,entry:'Fresh anonymous browser context; no save fixtures; actual UI movement/conversation',video,chapterArt,notebookArt,openingPauseResume:true,openingFullText:true,openingSkip:true,input:touchEnabled?'touch':'keyboard and mouse',movement:{before,after},heard:resumed.heard,hints:resumed.hints.remaining,manualSavedAt:resumed.manualSavedAt,saveReload:true,otherSlotUntouched:true,audio:sound});
 await context.close();context=null;page=null;console.log('PASS '+stage);
}
try{
 const scope=base?new URL(base).pathname:'/shijimiworks-game001/';assert.ok(scope.endsWith('/'),'GAME_URL must end in /');
 temporary=await mkdtemp(path.join(root,'.qa/production-smoke-'));const artifact=path.join(temporary,'dist');
 await createPwaBuild({root,outputDir:artifact,base:scope});audit=await verifyPagesBuild({root,outputDir:artifact,base:scope});
 expectedManifest=JSON.parse(/self\.MOON_OFFLINE\s*=\s*([\s\S]*);\s*$/.exec(await readFile(path.join(artifact,'offline-manifest.js'),'utf8'))[1]);workerDigest=hash(await readFile(path.join(artifact,'sw.js')));
 if(process.env.EXPECTED_PWA_VERSION)assert.equal(audit.version,process.env.EXPECTED_PWA_VERSION,'local source is the verified release version');
 if(!base){
  const handler=createGameServer({publicDir:artifact}).listeners('request')[0];
  server=http.createServer((req,res)=>{if(!req.url.startsWith(scope)){res.writeHead(404);res.end('Outside the game package');return;}req.url='/'+req.url.slice(scope.length);handler(req,res);});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));base=`http://127.0.0.1:${server.address().port}${scope}`;
 }
 await writeFile(path.join(output,'package-audit.json'),JSON.stringify({...audit,gitHead,source:'Current local game source; publication not performed by this script'},null,2)+'\n');
 await auditLiveAssets();
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 for(const [width,height]of [[1365,768],[390,844]])for(const hero of ['kiri','asa'])await scenario(hero,width,height);
 assert.ok([...requests].every(url=>!/-portrait\.mp4(?:[?#]|$)/.test(url)),'normal game never requests a portrait movie');
 assert.deepEqual(errors,[],'browser pages/resources have no unexpected errors');
 const end=await createPwaBuild({root,outputDir:path.join(temporary,'end'),base:scope,dryRun:true});sourceVersionAtEnd=end.version;assert.equal(end.version,audit.version,'source remained frozen throughout QA');
 await writeFile(path.join(output,'results.json'),JSON.stringify({passed:true,base,gitHead,version:audit.version,sourceVersionAtEnd,results,errors,requestedUrls:[...requests].sort(),cancelledMediaRequests,limitations:['Chromium device emulation; physical iPhone, Safari, Home Screen installation and speakers are not established','Audio checks observe real media playback and effect dispatch; physical loudness is not measured','This is a fresh-start publication smoke check; the independent six-route report establishes complete story progression']},null,2)+'\n');
 console.log('PASS production smoke: '+results.length+' anonymous fresh-start routes; version '+audit.version);
}catch(error){
 await page?.screenshot({path:path.join(output,'failure.png')}).catch(()=>{});
 await writeFile(path.join(output,'results.json'),JSON.stringify({passed:false,base,stage,gitHead,version:audit?.version,error:String(error.stack||error),results,errors,cancelledMediaRequests},null,2)+'\n');console.error(error);process.exitCode=1;
}finally{
 await browser?.close();if(server)await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
 if(temporary){assert.ok(path.dirname(temporary)===path.join(root,'.qa')&&path.basename(temporary).startsWith('production-smoke-'));await rm(temporary,{recursive:true,force:true});}
}
