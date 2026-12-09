// Landscape-only UI checks in isolated native Chrome contexts. Media is real;
// the passive analyser observes production output without replacing Audio.
import {chromium} from '../.qa/node_modules/playwright/index.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {MAPS} from '../public/village-world.js';

const base=process.env.GAME_URL||'http://127.0.0.1:5173';
const output=process.env.QA_OUTPUT||'evidence/orientation';
const content=JSON.parse(await readFile('public/data/village-content.json','utf8'));
const bell=content.cases.find(c=>c.id==='bell');
const files=['public/village-app.js','public/landscape.css','public/village-field.js','public/opening-player.js','public/game-audio.js'];
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const sourceHashes=async()=>Object.fromEntries(await Promise.all(files.map(async f=>[f,sha(await readFile(f))])));
const sourceStart=await sourceHashes();
await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const results=[],errors=[],cancelled=[];let page,context,stage='start';
const cmd=(id,attrs='')=>page.locator(`[data-cmd="${id}"]${attrs}`).first();
const click=(id,attrs='')=>cmd(id,attrs).click();
const state=hero=>page.evaluate(id=>JSON.parse(localStorage.getItem('moon-station:story:v3:'+id)),hero);
const facts=s=>s&&Object.fromEntries(['playerId','mode','heard','accepted','resolved','events','hints','appraisalWork','proofs','puzzleWork','dialogueProgress','activeNpc','readyReturns','manualSavedAt'].map(k=>[k,s[k]]));
const ready=()=>page.locator('#world[data-ready="true"]').waitFor({state:'visible'});
const foot=()=>page.locator('#world').evaluate(c=>({mapId:c.dataset.map,x:Number(c.dataset.x),y:Number(c.dataset.y),moving:c.dataset.moving}));
const shot=name=>page.screenshot({path:`${output}/${name}.png`,animations:'disabled'});

async function launch(width,height,storageState){
 context=await browser.newContext({viewport:{width,height},deviceScaleFactor:width<1000?2:1,isMobile:width<1000,hasTouch:width<1000,reducedMotion:'no-preference',storageState});
 await context.addInitScript(()=>{
  const connect=AudioNode.prototype.connect,monitors=[],contexts=new WeakMap();
  AudioNode.prototype.connect=function(destination,...args){
   const result=connect.call(this,destination,...args);
   if(destination instanceof AudioDestinationNode){
    let monitor=contexts.get(this.context);
    if(!monitor){const analyser=this.context.createAnalyser();analyser.fftSize=2048;const silence=this.context.createGain();silence.gain.value=0;connect.call(analyser,silence);connect.call(silence,this.context.destination);monitor={analyser,context:this.context,nodes:new WeakSet()};contexts.set(this.context,monitor);monitors.push(monitor);}
    if(!monitor.nodes.has(this)){connect.call(this,monitor.analyser);monitor.nodes.add(this);}
   }
   return result;
  };
  window.__orientationOutput={async sample(){const points=[];for(let i=0;i<10;i++){let square=0,count=0;for(const m of monitors){const a=new Float32Array(m.analyser.fftSize);m.analyser.getFloatTimeDomainData(a);for(const n of a)square+=n*n;count+=a.length;}points.push(count?Math.sqrt(square/count):0);await new Promise(r=>setTimeout(r,25));}return {monitors:monitors.length,maxRms:Math.max(...points),points};}};
 });
 page=await context.newPage();page.setDefaultTimeout(20000);
 page.on('pageerror',e=>errors.push({stage,type:'page',message:e.message}));
 page.on('response',r=>{if(r.status()>=400)errors.push({stage,type:'http',url:r.url(),status:r.status()});});
 page.on('requestfailed',r=>{const entry={stage,url:r.url(),error:r.failure()?.errorText};if(entry.error==='net::ERR_ABORTED'&&/\.(mp3|mp4)(?:[?#]|$)/.test(entry.url))cancelled.push(entry);else errors.push(entry);});
 await page.goto(base,{waitUntil:'networkidle'});
}
async function media(){return page.evaluate(()=>({audio:[...document.querySelectorAll('audio')].map(a=>({src:a.currentSrc||a.src,paused:a.paused,time:a.currentTime})),video:[...document.querySelectorAll('video')].map(a=>({src:a.currentSrc||a.src,paused:a.paused,time:a.currentTime})),diagnostics:globalThis.moonAudioDiagnostics?.()}));}
async function gate(label){
 await page.locator('#orientation-gate').waitFor({state:'visible'});
 const geometry=await page.evaluate(()=>{
  const gate=document.querySelector('#orientation-gate'),rect=gate.getBoundingClientRect();
  const visible=el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none';};
  return {text:gate.innerText,rect:{x:rect.x,y:rect.y,width:rect.width,height:rect.height},viewport:{width:innerWidth,height:innerHeight},exposed:[...document.querySelectorAll('.village-title,.village-header,.field-page,.talk-panel,.desk,.settings-panel,.movie-opening')].filter(visible).map(el=>el.className),overflow:document.documentElement.scrollWidth>innerWidth};
 });
 assert.deepEqual(geometry.exposed,[],label+' portrait only exposes rotation guidance');assert.match(geometry.text,/横/);assert.equal(geometry.overflow,false);
 await page.waitForTimeout(150);const before=await media();await page.waitForTimeout(350);const after=await media();
 assert.ok(after.audio.every(a=>a.paused)&&after.video.every(a=>a.paused),label+' native media paused');
 for(const a of after.audio){const previous=before.audio.find(b=>b.src===a.src);if(previous)assert.ok(Math.abs(a.time-previous.time)<.05,label+' native audio clock held');}
 assert.ok(after.diagnostics.suspended.includes('orientation'),label+' explicit orientation suspension');
 const output=await page.evaluate(()=>window.__orientationOutput.sample());assert.ok(output.maxRms<1e-6,label+' production output silent');
 await shot(label+'-portrait');return {geometry,media:after,output};
}
async function landscape(width,height){
 await page.setViewportSize({width,height});await page.locator('#orientation-gate').waitFor({state:'hidden'});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'no horizontal overflow');
}
async function rotate(label,portrait,land,hero,{heldVideo=false}={}){
 const before=facts(await state(hero));
 if(heldVideo)await page.evaluate(()=>window.__heldOrientationVideo=document.querySelector('#opening-movie'));
 await page.setViewportSize({width:portrait[0],height:portrait[1]});const paused=await gate(label);
 const frozen=await state(hero);assert.deepEqual(facts(frozen),before,label+' story and choices retained on portrait');
 const heldBefore=heldVideo?await page.evaluate(()=>({time:window.__heldOrientationVideo.currentTime,paused:window.__heldOrientationVideo.paused})):null;
 await page.waitForTimeout(220);assert.deepEqual((await state(hero))?.position,frozen?.position,label+' saved position frozen');
 if(heldVideo){const v=await page.evaluate(()=>({time:window.__heldOrientationVideo.currentTime,paused:window.__heldOrientationVideo.paused}));assert.equal(v.paused,true);assert.ok(Math.abs(v.time-heldBefore.time)<.03,label+' old video clock frozen');}
 await landscape(...land);assert.deepEqual(facts(await state(hero)),before,label+' state restored on landscape');
 return {paused,heldBefore};
}
async function playing(){await page.waitForFunction(()=>{const v=document.querySelector('#opening-movie');return v&&v.readyState>=2&&!v.paused&&v.currentTime>.3;});return page.locator('#opening-movie').evaluate(v=>({src:v.currentSrc,width:v.videoWidth,height:v.videoHeight,time:v.currentTime}));}
async function walk(target){
 await ready();const assist=page.locator('.travel-assist');if(!await assist.evaluate(el=>el.open))await assist.locator('summary').click();await click('walk-to',`[data-target="${target}"]`);
 await page.waitForFunction(id=>document.querySelector('#field-interact')?.dataset.target===id&&document.querySelector('#world')?.dataset.moving==='false',target,{timeout:25000});
}
async function visit(target){
 const destination=Object.entries(MAPS).find(([,m])=>m.targets.some(t=>t.id===target))?.[0];assert.ok(destination);
 const from=(await foot()).mapId,q=[{id:from,path:[]}],seen=new Set();let route;
 while(q.length){const n=q.shift();if(seen.has(n.id))continue;seen.add(n.id);if(n.id===destination){route=n.path;break;}for(const door of MAPS[n.id].targets.filter(t=>t.type==='door'))q.push({id:door.to,path:[...n.path,door]});}
 assert.ok(route);for(const door of route){await walk(door.id);await click('interact');await page.waitForFunction(id=>document.querySelector('#world')?.dataset.map===id,door.to);await ready();}
 await walk(target);await click('interact');
}
async function decodePortrait(){const src=await page.locator('.talk-portrait image').getAttribute('href');await page.evaluate(async src=>{const i=new Image();i.src=src;await i.decode();await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));},src);return src;}
async function within(locator,label){const g=await locator.evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,vw:innerWidth,vh:innerHeight};});assert.ok(g.width>=44&&g.height>=44&&g.x>=0&&g.y>=0&&g.x+g.width<=g.vw+1&&g.y+g.height<=g.vh+1,label+' visible 44px action');return g;}

try{
 for(const [width,height,hero]of [[320,568,'kiri'],[390,844,'asa'],[430,932,'kiri']]){
  const portrait=[width,height],land=[height,width],label=`${width}-${hero}`;stage=label+'-title';await launch(width,height);const checks={title:await gate(stage)};
  await landscape(...land);await page.locator('#character-'+hero).click();await within(cmd('start'),'landscape title start');await shot(stage+'-landscape');await click('start');const movie=await playing();assert.ok(movie.width>movie.height);assert.ok(movie.src.endsWith(`opening-${hero}.mp4`));
  stage=label+'-opening';checks.opening=await rotate(stage,portrait,land,hero,{heldVideo:true});const resumedMovie=await playing();assert.ok(resumedMovie.time>=checks.opening.heldBefore.time-.45,'OP resumes without restart');assert.equal(resumedMovie.src,movie.src);await shot(stage+'-landscape');
  await click('pause-opening');const explicit=await page.locator('#opening-movie').evaluate(v=>v.currentTime);checks.explicitPause=await rotate(label+'-opening-paused',portrait,land,hero,{heldVideo:true});await page.waitForTimeout(250);assert.equal(await page.locator('#opening-movie').evaluate(v=>v.paused),true);assert.ok(Math.abs(await page.locator('#opening-movie').evaluate(v=>v.currentTime)-explicit)<.45,'user pause remains paused');await click('pause-opening');await playing();await click('begin');await ready();
  stage=label+'-walking';await page.locator('#world').focus();const start=await foot();await page.keyboard.down('ArrowLeft');await page.waitForTimeout(180);const moving=await foot();assert.ok(moving.x<start.x-10,'real keyboard walking');
  await page.setViewportSize({width,height});checks.walking=await gate(stage);await page.keyboard.up('ArrowLeft');const frozen=(await state(hero)).position;await page.waitForTimeout(250);assert.deepEqual((await state(hero)).position,frozen);await landscape(...land);await ready();const stopped=await foot();await page.waitForTimeout(200);assert.deepEqual(await foot(),stopped,'rotation discards held movement');assert.ok(Math.abs(stopped.x-frozen.x)<.2&&Math.abs(stopped.y-frozen.y)<.2);await shot(stage+'-landscape');
  await visit('npc-chiyo');await page.locator('.talk-panel').waitFor();await decodePortrait();await cmd('question').click();const reply=(await state(hero)).dialogueProgress.chiyo;assert.ok(reply.reply,'selected reply is pending');const replyText=await page.locator('.talk-content').innerText();
  stage=label+'-conversation';checks.conversation=await rotate(stage,portrait,land,hero);await page.locator('.talk-panel').waitFor();assert.deepEqual((await state(hero)).dialogueProgress.chiyo,reply);assert.equal(await page.locator('.talk-content').innerText(),replyText);await decodePortrait();await within(cmd('close-talk'),'conversation close');await shot(stage+'-landscape');
  const conv=content.dialogue.conversations.chiyo;
  for(let n=0;!(await state(hero)).accepted.includes('bell');n++){assert.ok(n<12);const progress=(await state(hero)).dialogueProgress.chiyo;if(progress.reply){await click('dialogue-next');continue;}const node=conv.nodes[progress.node||conv.entry.initial],choice=node.choices.find(c=>c.effects.some(e=>e==='accept:bell'||e==='heard:bell'))||node.choices.find(c=>c.effects.length&&c.next);assert.ok(choice);await click('question',`[data-choice="${choice.id}"]`);}
  await click('close-talk');await ready();await visit('desk-bell');await page.locator('.desk').waitFor();await click('select',`[data-item="${bell.solution.itemId}"]`);await click('observe','[data-action="flip"]');
  stage=label+'-appraisal';checks.appraisal=await rotate(stage,portrait,land,hero);await page.locator('.desk').waitFor();await shot(stage+'-landscape');await click('pin',`[data-item="${bell.solution.itemId}"][data-clue-id="bare_loop"]`);await click('place');await click('stamp');await ready();
  await visit('npc-chiyo');await click('deliver','[data-case="bell"]');await page.locator('.returned-seal').waitFor();assert.deepEqual((await state(hero)).resolved,['bell']);await click('field');await ready();
  stage=label+'-settings';await page.locator('.village-header [data-cmd="settings"]').click();await click('settings-page','[data-page="audio"]');await page.locator('[data-audio="bgmVolume"]').fill('27');await page.locator('[data-audio="seVolume"]').fill('63');
  checks.settings=await rotate(stage,portrait,land,hero);assert.equal(await page.locator('.settings-panel').getAttribute('data-settings-page'),'audio');assert.equal(await page.locator('[data-audio="bgmVolume"]').inputValue(),'27');assert.equal(await page.locator('[data-audio="seVolume"]').inputValue(),'63');await within(cmd('settings-menu'),'settings back');await within(cmd('close-settings'),'settings close');await shot(stage+'-landscape');await click('settings-menu');await click('close-settings');await ready();await click('save');const saved=await state(hero);assert.ok(saved.manualSavedAt);
  stage=label+'-saved-reload';await page.setViewportSize({width,height});checks.saved=await gate(stage);await page.reload({waitUntil:'networkidle'});await gate(stage+'-reloaded');assert.deepEqual((await state(hero)).events,saved.events);await landscape(...land);await page.locator('#character-'+hero).click();await click('start');await ready();const loaded=await state(hero);assert.deepEqual(loaded.events,saved.events);assert.deepEqual(loaded.resolved,['bell']);assert.equal(loaded.manualSavedAt,saved.manualSavedAt);await shot(stage+'-landscape');
  results.push({scenario:label,passed:true,entry:'Fresh normal UI; no saved-state fixture',portrait,landscape:land,hero,movie,checks,bellPhysicalReturn:true,manualSaveReload:true});await context.close();context=null;console.log('PASS orientation '+label);
 }
 const fixtureFile=process.env.QA_COMPLETED_SAVE||'evidence/story/kiri-A-save.json',original=await readFile(fixtureFile),completed=JSON.parse(original);assert.equal(completed.resolved.length,18);
 for(const [width,height]of [[844,390],[1365,768]]){
  stage=`fumi-${width}`;const fixture=structuredClone(completed);Object.assign(fixture,{mode:'field',chapter:2,position:{mapId:'chapter2',...MAPS.chapter2.spawn},activeNpc:null,npcRuntime:{},dialogueProgress:{},readyReturns:[]});fixture.hints.visible=false;fixture.hints.active=null;
  const storageState={cookies:[],origins:[{origin:new URL(base).origin,localStorage:[{name:'moon-station:story:v3:kiri',value:JSON.stringify(fixture)}]}]};
  await launch(width,height,storageState);await page.locator('#character-kiri').click();await click('start');await ready();const before=await state('kiri');await visit('npc-fumi');await page.locator('.talk-panel').waitFor();const portrait=await decodePortrait();await shot(stage+'-conversation');assert.deepEqual((await state('kiri')).events,before.events);assert.deepEqual((await state('kiri')).resolved,before.resolved);
  results.push({scenario:stage,passed:true,width,height,portrait,scope:'Previously captured completed save relocated for photography; actual doors, walking and dialogue through normal UI',fixtureSource:fixtureFile,fixtureSha256:sha(original)});await context.close();context=null;
 }
 assert.deepEqual(await readFile(fixtureFile),original,'source saved record unchanged');assert.deepEqual(errors,[]);const sourceEnd=await sourceHashes();assert.deepEqual(sourceEnd,sourceStart,'runtime sources frozen during QA');
 await writeFile(`${output}/results.json`,JSON.stringify({passed:true,browser:browser.version(),base,sourceStart,sourceEnd,results,errors,cancelled,limitations:['Chrome viewport/touch emulation, not physical iPhone or iOS Safari','Output silence is measured from native production AudioContext, not human listening','Fumi pictures use explicitly relocated completed-save photography fixtures; fresh scenarios do not']},null,2)+'\n');
}catch(error){await page?.screenshot({path:`${output}/failure.png`}).catch(()=>{});await writeFile(`${output}/results.json`,JSON.stringify({passed:false,stage,error:String(error.stack||error),results,errors,cancelled,sourceStart,sourceEnd:await sourceHashes()},null,2)+'\n');console.error(error);process.exitCode=1;}finally{await browser.close();}
