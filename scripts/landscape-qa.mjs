// Actual current-game UI in isolated Chromium contexts. Five viewport sizes,
// touch input, real fresh first-case play and a separate captured ending fixture.
// Chromium emulation does not establish physical iPhone/Safari behavior.
import {chromium} from '../.qa/node_modules/playwright/index.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {MAPS} from '../public/village-world.js';
import {createHash} from 'node:crypto';

const base=process.env.GAME_URL||'http://127.0.0.1:5173',output=process.env.QA_OUTPUT||`evidence/landscape-only/layout-${Date.now()}`;
const sourceFiles=['public/village-app.js','public/landscape.css','public/village-field.js','public/active-wait.js'];
const sourceHashes=async()=>Object.fromEntries(await Promise.all(sourceFiles.map(async file=>[file,createHash('sha256').update(await readFile(file)).digest('hex')])));
const sourcesAtStart=await sourceHashes();
const dimensions=(process.env.QA_SIZES?process.env.QA_SIZES.split(',').map(size=>size.split('x').map(Number)):[[1365,768],[568,320],[844,390],[932,430],[390,844]]);
const content=JSON.parse(await readFile('public/data/village-content.json','utf8'));
const bell=content.cases.find(c=>c.id==='bell');
await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const results=[],errors=[],cancelledMediaRequests=[];let page,context,cdp,stage='initial';
const cmd=(name,attrs='')=>page.locator(`[data-cmd="${name}"]${attrs}`).first();
const tap=(name,attrs='')=>cmd(name,attrs).tap();
const snapshot=hero=>page.evaluate(id=>JSON.parse(localStorage.getItem('moon-station:story:v3:'+id)),hero);
const sound=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('moon-station:audio:v1')));
const foot=()=>page.locator('#world').evaluate(el=>({mapId:el.dataset.map,x:Number(el.dataset.x),y:Number(el.dataset.y),moving:el.dataset.moving}));
const ready=()=>page.locator('#world[data-ready="true"]').waitFor();
const shot=name=>page.screenshot({path:`${output}/${name}.png`});
const facts=s=>s&&({playerId:s.playerId,heard:s.heard,resolved:s.resolved,events:s.events,hints:s.hints,accepted:s.accepted,appraisalWork:s.appraisalWork,proofs:s.proofs,puzzleWork:s.puzzleWork,manualSavedAt:s.manualSavedAt});
async function launch(width,height,storageState,touchEnabled=true){
 context=await browser.newContext({viewport:{width,height},deviceScaleFactor:width>1000?1:2,isMobile:width<1000,hasTouch:touchEnabled,storageState});
 page=await context.newPage();cdp=await context.newCDPSession(page);page.setDefaultTimeout(18000);
 page.on('pageerror',e=>errors.push({stage,type:'pageerror',message:e.message}));
 page.on('response',r=>{if(r.status()>=400)errors.push({stage,type:'response',status:r.status(),url:r.url()});});
 page.on('requestfailed',r=>{const e={stage,type:'requestfailed',url:r.url(),message:r.failure()?.errorText};if(e.message==='net::ERR_ABORTED'&&/\.(mp3|mp4)(?:[?#]|$)/.test(e.url))cancelledMediaRequests.push(e);else errors.push(e);});
 await page.goto(base,{waitUntil:'networkidle'});
 const entryViewport={width,height};let portraitGate=null;
 if(width<height){
  await page.locator('#orientation-gate').waitFor();await page.waitForFunction(()=>document.querySelector('#app')?.dataset.orientation==='portrait');assert.equal(await page.locator('.village-shell:visible,#world:visible,#opening-movie:visible,[data-cmd]:visible').count(),0,'portrait shows only rotation guidance');
  assert.ok(await page.locator('.village-shell').evaluate(el=>el.inert));
  portraitGate={viewport:entryViewport,gameplayHidden:true,gameplayInert:true};await shot(`${width}x${height}-orientation-gate`);
  await page.setViewportSize({width:height,height:width});await page.locator('#orientation-gate').waitFor({state:'hidden'});await page.waitForFunction(()=>document.querySelector('#app')?.dataset.orientation==='landscape');
 }
 await page.locator('#character-kiri').waitFor();return {entryViewport,playViewport:page.viewportSize(),portraitGate};
}
async function layout(label){
 const value=await page.evaluate(()=>({width:innerWidth,height:innerHeight,documentWidth:document.documentElement.scrollWidth,font:document.fonts.check('16px MoonPOP')}));
 assert.ok(value.documentWidth<=value.width+1,label+' horizontal overflow '+JSON.stringify(value));assert.ok(value.font,label+' font');return value;
}
async function within(locator,label){
 const rect=await locator.evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return{x:r.x,y:r.y,width:r.width,height:r.height,viewportWidth:innerWidth,viewportHeight:innerHeight,visible:r.width>0&&r.height>0&&r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1,uncovered:!!hit&&(hit===el||el.contains(hit))};});
 assert.ok(rect.visible&&rect.uncovered,label+' is visible and tappable '+JSON.stringify(rect));return rect;
}
async function touch(type,point){await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:point?[{...point,id:1}]:[]});}
async function swipe(locator){
 const r=await locator.boundingBox(),x=Math.min(r.x+r.width*.7,await page.evaluate(()=>innerWidth-24)),y=Math.min(r.y+r.height-35,await page.evaluate(()=>innerHeight-70));
 await touch('touchStart',{x,y});for(let n=1;n<=6;n++){await touch('touchMove',{x,y:y-n*22});await page.waitForTimeout(20);}await touch('touchEnd');await page.waitForTimeout(180);
}
async function settings(label,{edit=false,escape=false}={}){
 const before=facts(await snapshot('kiri'));
 const talk=page.locator('.talk-panel');
 const modal=page.locator('.village-modal:not(.settings-panel)');
 if(await talk.count())await talk.locator('[data-cmd="settings"]').tap();else if(await modal.count())await modal.locator('[data-cmd="settings"]').tap();else await page.locator('.village-header [data-cmd="settings"]').tap();
 const menu=cmd('settings-page','[data-page="audio"]');await menu.waitFor();
 const dialog=page.locator('[role="dialog"]').filter({has:menu});
 assert.equal(await dialog.evaluate(el=>el.contains(document.activeElement)),true,label+' settings receives focus');
 if(label==='title'){const viewport=page.viewportSize();await shot(`${viewport.width}x${viewport.height}-settings-menu`);}
 const pages=[];
 for(const id of ['audio','controls','display']){
  await tap('settings-page',`[data-page="${id}"]`);await cmd('settings-menu').waitFor();
  const current=page.locator('[role="dialog"]').filter({has:cmd('settings-menu')});
  await within(cmd('settings-menu'),label+' '+id+' back');await within(cmd('close-settings'),label+' '+id+' close');
  assert.equal(await current.evaluate(el=>el.contains(document.activeElement)),true,label+' '+id+' focus');
  if(id==='audio'){
   assert.equal(await page.locator('[data-audio]').count(),2,'only two volume sliders');
   if(edit){await page.getByRole('slider',{name:'BGMの音量'}).fill('27');await page.getByRole('slider',{name:'効果音の音量'}).fill('63');await tap('mute-audio');const saved=await sound();assert.equal(saved.bgmVolume,.27);assert.equal(saved.seVolume,.63);assert.equal(saved.muted,true);}
   const soundtrack=page.locator('.soundtrack');if(await soundtrack.count())await soundtrack.locator('summary').tap();
   await swipe(current);await within(cmd('settings-menu'),label+' audio scrolled back');await within(cmd('close-settings'),label+' audio scrolled close');
   if(label==='title'){const viewport=page.viewportSize();await shot(`${viewport.width}x${viewport.height}-settings-audio-scrolled`);}
   for(let i=0;i<12;i++){await page.keyboard.press('Tab');assert.equal(await current.evaluate(el=>el.contains(document.activeElement)),true,label+' settings focus trap');}
  }
  await layout(label+' settings '+id);if(label==='title'&&id!=='audio'){const viewport=page.viewportSize();await shot(`${viewport.width}x${viewport.height}-settings-${id}`);}pages.push(id);await tap('settings-menu');await menu.waitFor();
 }
 if(escape)await page.keyboard.press('Escape');else await tap('close-settings');
 await cmd('close-settings').waitFor({state:'detached'});
 const active=await page.evaluate(()=>({cmd:document.activeElement?.dataset.cmd,tag:document.activeElement?.tagName}));
 assert.equal(active.cmd,'settings',label+' restores settings launcher focus '+JSON.stringify(active));
 assert.deepEqual(facts(await snapshot('kiri')),before,label+' settings leave story progress intact');
 return {screen:label,pages,focusTrap:true,restoredFocus:true};
}
async function fieldGeometry(label){
 await ready();const geometry=await page.locator('#world').evaluate(el=>{const r=el.getBoundingClientRect(),stage=el.closest('.field-stage').getBoundingClientRect(),sidebar=document.querySelector('.field-sidebar')?.getBoundingClientRect();return{css:{x:r.x,y:r.y,width:r.width,height:r.height},pixels:{width:el.width,height:el.height},stage:{x:stage.x,y:stage.y,width:stage.width,height:stage.height},sidebar:sidebar?{x:sidebar.x,y:sidebar.y,width:sidebar.width,height:sidebar.height}:null,camera:JSON.parse(el.dataset.camera||'null'),sprites:JSON.parse(el.dataset.sprites||'[]').length,transform:getComputedStyle(el).transform,viewport:{width:innerWidth,height:innerHeight}};});
 assert.ok(geometry.sprites>=2,label+' actual actors rendered');
 assert.ok(Math.abs(geometry.pixels.width/geometry.pixels.height-geometry.css.width/geometry.css.height)<.02,label+' canvas CSS/intrinsic proportions');
 const matrix=geometry.transform==='none'?[1,0,0,1,0,0]:geometry.transform.match(/matrix\(([^)]+)\)/)?.[1].split(',').map(Number);
 assert.ok(matrix&&matrix[0]===1&&matrix[1]===0&&matrix[2]===0&&matrix[3]===1&&Math.abs(matrix[4])<=1&&Math.abs(matrix[5])<=1,label+' canvas allows only existing subpixel snap, no rotation/stretch');
 if(geometry.viewport.width>geometry.viewport.height){assert.ok(geometry.stage.width>geometry.stage.height,label+' landscape stage');assert.ok(geometry.stage.y+geometry.stage.height<=geometry.viewport.height+2,label+' stage fits viewport');assert.ok(geometry.sidebar&&geometry.sidebar.x>=geometry.stage.x+geometry.stage.width-2,label+' sidebar beside scene');}
 await layout(label);return geometry;
}
async function walk(target){
 await ready();const assist=page.locator('.travel-assist');if(!await assist.evaluate(el=>el.open))await assist.locator('summary').tap();await tap('walk-to',`[data-target="${target}"]`);
 await page.waitForFunction(id=>document.querySelector('#field-interact')?.dataset.target===id&&document.querySelector('#world')?.dataset.moving==='false',target,{timeout:25000});
 await page.locator(`#field-interact[data-target="${target}"]`).tap();
}
async function visit(target){
 const destination=Object.entries(MAPS).find(([,map])=>map.targets.some(t=>t.id===target))?.[0];assert.ok(destination,'target exists '+target);
 await ready();const current=(await foot()).mapId,queue=[{id:current,doors:[]}],seen=new Set();let route;
 while(queue.length){const node=queue.shift();if(seen.has(node.id))continue;seen.add(node.id);if(node.id===destination){route=node.doors;break;}for(const door of MAPS[node.id].targets.filter(t=>t.type==='door'))queue.push({id:door.to,doors:[...node.doors,door.id]});}
 assert.ok(route,'walkable maps '+current+' -> '+destination);for(const door of route){await walk(door);await ready();}await walk(target);
}
async function talkScroll(){
 const panel=page.locator('.talk-panel');await panel.waitFor();const selector=await panel.evaluate(el=>{const content=el.querySelector('.talk-content');return content&&/(auto|scroll)/.test(getComputedStyle(content).overflowY)?'.talk-content':'.talk-panel';});
 const reader=page.locator(selector),initial=await reader.evaluate(el=>({clientHeight:el.clientHeight,scrollHeight:el.scrollHeight,scrollTop:el.scrollTop}));
 if(initial.scrollHeight>initial.clientHeight+4){await swipe(reader);assert.ok(await reader.evaluate(el=>el.scrollTop)>initial.scrollTop,'conversation touch scroll');}
 await cmd('close-talk').scrollIntoViewIfNeeded();await within(cmd('close-talk'),'conversation close');return {selector,...initial,scrollAfter:await reader.evaluate(el=>el.scrollTop)};
}
async function movie(hero,label){
 await page.locator('#character-'+hero).tap();await tap('start');await page.locator('#opening-movie').waitFor();
 await page.waitForFunction(()=>document.querySelector('#opening-movie')?.currentTime>.2);
 const video=await page.locator('#opening-movie').evaluate(v=>({src:v.currentSrc,width:v.videoWidth,height:v.videoHeight,duration:v.duration}));
 assert.ok(video.src.endsWith(`/opening-${hero}.mp4`),label+' uses the landscape movie');assert.ok(video.width>video.height,label+' movie dimensions');
 return video;
}

if(process.env.QA_TITLE_ONLY){
 try{stage='final-title-568x320';await launch(568,320);await page.locator('#character-kiri').tap();const start=cmd('start');const bounds=await within(start,'568 title selected start');const clipping=await start.evaluate(el=>{const r=el.getBoundingClientRect(),pane=el.closest('.title-selection').getBoundingClientRect();return{button:{top:r.top,bottom:r.bottom},pane:{top:pane.top,bottom:pane.bottom},fullyInside:r.top>=pane.top&&r.bottom<=pane.bottom};});assert.equal(clipping.fullyInside,true,'start button fully inside title scroll panel');const cards=await page.locator('.character').evaluateAll(nodes=>nodes.map(el=>{const card=el.getBoundingClientRect();return{id:el.id,card:{top:card.top,bottom:card.bottom},children:[...el.querySelectorAll('.portrait,.character-copy small')].map(child=>{const r=child.getBoundingClientRect();return{className:child.className,tag:child.tagName,top:r.top,bottom:r.bottom,fullyInside:r.top>=card.top-1&&r.bottom<=card.bottom+1};})};}));await shot('568x320-title');assert.ok(cards.every(card=>card.children.every(child=>child.fullyInside)),'portrait and save-caption remain inside their duty cards: '+JSON.stringify(cards));await start.tap();await page.locator('#opening-movie').waitFor();await page.waitForFunction(()=>document.querySelector('#opening-movie')?.currentTime>.2);const movie=await page.locator('#opening-movie').evaluate(el=>({src:el.currentSrc,width:el.videoWidth,height:el.videoHeight,currentTime:el.currentTime,error:el.error?.code||null}));assert.ok(movie.width>movie.height);assert.equal(movie.error,null);await shot('568x320-opening');await writeFile(`${output}/title-final.json`,JSON.stringify({passed:true,base,viewport:{width:568,height:320},bounds,clipping,cards,movie,errors,sourcesAtStart,sourcesAtEnd:await sourceHashes(),scope:'Targeted final small-landscape title fit and actual start after the isolated small-height card adjustment. Other full flows are recorded in results.json.'},null,2));console.log('PASS final 568x320 title fit');}
 catch(error){console.error(error);process.exitCode=1;}
 finally{await browser.close();}process.exit(process.exitCode||0);
}
try{
 if(process.env.QA_RESUME){const previous=JSON.parse(await readFile(`${output}/results.json`,'utf8'));assert.deepEqual(previous.sourcesAtStart,sourcesAtStart,'resume must use the same frozen runtime source');results.push(...previous.results.filter(result=>result.passed));}
 for(const [width,height]of dimensions.filter(([w,h])=>!results.some(r=>r.scenario==='fresh-landscape-settings'&&r.width===w&&r.height===h))){
  const size=`${width}x${height}`,screens=[];stage=size+'-title';const orientation=await launch(width,height);await layout(stage);await shot(size+'-title');
  const portrait=width<height;
  screens.push(await settings('title',{edit:true,escape:true}));
  await page.reload({waitUntil:'networkidle'});await page.locator('#character-kiri').waitFor();const persistedSound=await sound();assert.equal(persistedSound.bgmVolume,.27);assert.equal(persistedSound.seVolume,.63);assert.equal(persistedSound.muted,true);
  await tap('settings');await tap('settings-page','[data-page="audio"]');assert.equal(await page.getByRole('slider',{name:'BGMの音量'}).inputValue(),'27');assert.equal(await page.getByRole('slider',{name:'効果音の音量'}).inputValue(),'63');assert.equal(await cmd('mute-audio').getAttribute('aria-pressed'),'true');await shot(size+'-settings-audio');await tap('mute-audio');await tap('close-settings');
  stage=size+'-opening';const kiriMovie=await movie('kiri',stage);screens.push(await settings('opening'));await shot(size+'-opening');await tap('begin');await ready();
  stage=size+'-field';const geometry=await fieldGeometry(stage);await shot(size+'-field');
  const beforeMove=await foot(),stick=page.locator('#joystick');await stick.scrollIntoViewIfNeeded();const r=await stick.boundingBox();await touch('touchStart',{x:r.x+r.width/2-24,y:r.y+r.height/2});await page.waitForTimeout(350);await touch('touchEnd');await page.waitForTimeout(120);const moved=await foot();assert.ok(moved.x<beforeMove.x-20,'actual touch movement');await page.waitForTimeout(200);assert.deepEqual(await foot(),moved,'touch release stops');
  screens.push(await settings('field'));await ready();const afterMenu=await foot();await page.waitForTimeout(180);assert.deepEqual(await foot(),afterMenu,'settings close does not retain input');
  let rotation;
  if(portrait){
   const before=await foot();await page.setViewportSize({width,height});await page.locator('#orientation-gate').waitFor();await page.waitForFunction(()=>document.querySelector('#app')?.dataset.orientation==='portrait');
   assert.equal(await page.locator('#world:visible,#opening-movie:visible,.village-shell:visible').count(),0);assert.ok(await page.locator('.village-shell').evaluate(el=>el.inert));const held=await snapshot('kiri');
   await page.waitForTimeout(300);const later=await snapshot('kiri');assert.deepEqual(facts(later),facts(held));assert.deepEqual(later.position,held.position);assert.deepEqual(later.npcRuntime,held.npcRuntime);
   const audio=await page.evaluate(()=>moonAudioDiagnostics());assert.ok(audio.suspended.includes('orientation'));assert.ok(audio.decks.every(d=>d.paused));
   await shot(size+'-field-paused-portrait');await page.setViewportSize(orientation.playViewport);await page.waitForFunction(()=>document.querySelector('#app')?.dataset.orientation==='landscape');await ready();
   const resumedFoot=await foot();assert.equal(resumedFoot.mapId,before.mapId);assert.ok(Math.hypot(resumedFoot.x-before.x,resumedFoot.y-before.y)<.2);assert.equal(resumedFoot.moving,'false');
   rotation={portrait:{viewport:{width,height},gateOnly:true,progressHeld:true,npcsHeld:true,audioPaused:true},resumed:await fieldGeometry('live rotate landscape')};
  }
  stage=size+'-conversation';await walk('npc-chiyo');const conversation=await talkScroll();screens.push(await settings('conversation'));await page.locator('.talk-panel').waitFor();await shot(size+'-conversation');
  const conv=content.dialogue.conversations.chiyo;
  for(let n=0;!(await snapshot('kiri')).accepted.includes('bell');n++){assert.ok(n<9);const progress=(await snapshot('kiri')).dialogueProgress.chiyo;if(progress.reply){await tap('dialogue-next');continue;}const node=conv.nodes[progress.node||conv.entry.initial],choice=node.choices.find(c=>c.effects.some(e=>e==='accept:bell'||e==='heard:bell'))||node.choices.find(c=>c.effects.length&&c.next);assert.ok(choice);await tap('question',`[data-choice="${choice.id}"]`);}
  await tap('close-talk');await ready();
  stage=size+'-appraisal';await visit('desk-bell');await page.locator('.desk').waitFor();screens.push(await settings('appraisal'));await tap('select',`[data-item="${bell.solution.itemId}"]`);assert.equal(await page.locator('.clue-buttons button').count(),0);await tap('observe','[data-action="flip"]');await tap('pin',`[data-item="${bell.solution.itemId}"][data-clue-id="bare_loop"]`);await tap('place');await layout(stage);await shot(size+'-appraisal');await tap('stamp');await ready();assert.ok((await snapshot('kiri')).readyReturns.includes('bell'));
  await visit('npc-chiyo');await tap('deliver','[data-case="bell"]');await page.locator('.returned-seal').waitFor();screens.push(await settings('returned'));assert.deepEqual((await snapshot('kiri')).resolved,['bell']);await tap('field');await ready();
  stage=size+'-notebook';await tap('notebook');await page.locator('.notebook').waitFor();screens.push(await settings('notebook'));await shot(size+'-notebook');await page.locator('.notebook [data-cmd="field"]').tap();await ready();await tap('save');const saved=await snapshot('kiri');assert.ok(saved.manualSavedAt);
  await page.reload({waitUntil:'networkidle'});await page.locator('#character-kiri').tap();await tap('start');await ready();const resumed=await snapshot('kiri');assert.deepEqual(resumed.events,saved.events);assert.equal(resumed.manualSavedAt,saved.manualSavedAt);assert.deepEqual(resumed.resolved,['bell']);
  stage=size+'-asa';await tap('title');const asaMovie=await movie('asa',stage);await tap('begin');await ready();await tap('save');const asa=await snapshot('asa'),kiri=await snapshot('kiri');assert.equal(asa.playerId,'asa');assert.deepEqual(asa.resolved,[]);assert.equal(kiri.manualSavedAt,saved.manualSavedAt);assert.deepEqual(kiri.events,saved.events);assert.deepEqual(await sound(),{...persistedSound,muted:false});
  results.push({scenario:'fresh-landscape-settings',width,height,...orientation,passed:true,input:'Chromium touch enabled (including the 1365px desktop viewport)',entry:'Fresh Kiri and Asa from normal title; portrait entries show the gate, then rotate before playing; no seeded state',screens,geometry,kiriMovie,asaMovie,conversation,rotation,settingsSavedAfterReload:true,touchMovementAndStop:true,bellPhysicalAppraisalAndReturn:true,manualSaveReload:true,independentProtagonists:true});
  await writeFile(`${output}/progress.json`,JSON.stringify({results,errors},null,2));await context.close();context=null;console.log('PASS '+size);
 }
 stage='ending-fixture';const captured=JSON.parse(await readFile('evidence/story/kiri-C-browser.json','utf8')),slot=captured.origins[0].localStorage.find(s=>s.name==='moon-station:story:v3:kiri');
 await launch(844,390,{cookies:[],origins:[{origin:new URL(base).origin,localStorage:[slot]}]});await page.locator('#character-kiri').tap();await tap('start');await page.locator('.ending-page').waitFor();const endingSettings=await settings('ending');await layout(stage);await shot('844x390-ending');results.push({scenario:'captured-ending-settings',width:844,height:390,passed:true,entry:'Unmodified real completed evidence/story/kiri-C-browser.json',settings:endingSettings});
 await context.close();stage='desktop-fine-pointer';await launch(1365,768,undefined,false);assert.equal(await page.evaluate(()=>matchMedia('(pointer:fine)').matches),true);await page.locator('#character-kiri').click();await cmd('start').click();await page.locator('#opening-movie').waitFor();await cmd('begin').click();await ready();const fineGeometry=await fieldGeometry(stage),beforeKeyboard=await foot();await page.locator('#world').focus();await page.keyboard.down('ArrowLeft');await page.waitForTimeout(300);await page.keyboard.up('ArrowLeft');await page.waitForTimeout(100);const afterKeyboard=await foot();assert.ok(afterKeyboard.x<beforeKeyboard.x-20);await page.waitForTimeout(150);assert.deepEqual(await foot(),afterKeyboard);await shot('1365x768-field-fine-pointer');await cmd('settings').click();await cmd('settings-page','[data-page="audio"]').click();await within(cmd('settings-menu'),'desktop mouse back');await within(cmd('close-settings'),'desktop mouse close');await shot('1365x768-settings-fine-pointer');await cmd('settings-menu').click();await cmd('close-settings').click();await ready();await cmd('save').click();assert.ok((await snapshot('kiri')).manualSavedAt);results.push({scenario:'desktop-fine-pointer',width:1365,height:768,passed:true,input:'Mouse and keyboard, hasTouch:false, pointer:fine',entry:'Fresh Kiri through the normal title',geometry:fineGeometry,keyboardMovementAndStop:true,settingsNavigation:true,manualSave:true});
 assert.deepEqual(errors,[]);const sourcesAtEnd=await sourceHashes();assert.deepEqual(sourcesAtEnd,sourcesAtStart,'game sources remain unchanged during this run');
 await writeFile(`${output}/results.json`,JSON.stringify({passed:true,base,sourcesAtStart,sourcesAtEnd,results,errors,cancelledMediaRequests,limitations:['Chromium device emulation; physical iPhone, iOS Safari and VoiceOver not tested','Ending screen uses an explicitly identified real completed save, not a new complete 18-case playthrough']},null,2));console.log('PASS landscape/settings: '+results.length+' scenarios');
}catch(error){await page?.screenshot({path:`${output}/failure.png`}).catch(()=>{});await writeFile(`${output}/results.json`,JSON.stringify({passed:false,stage,error:String(error.stack||error).slice(0,15000),sourcesAtStart,sourcesAtEnd:await sourceHashes(),results,errors,cancelledMediaRequests},null,2));console.error(String(error.stack||error).slice(0,4000));process.exitCode=1;}finally{await browser.close();}
