// Six end-to-end runs through the public game, in isolated Chrome contexts.
// No progress, position, evidence or score is injected. Saves are read as assertions only.
import {chromium} from '../.qa/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {MAPS} from '../public/village-world.js';
import {CHAPTER_ART,ENDING_ART} from '../public/chapter-art.js';
import {resolveAudioScene} from '../public/game-audio.js';
const content=JSON.parse(await readFile('public/data/village-content.json','utf8'));
const gameUrl=process.env.GAME_URL||'http://127.0.0.1:5173/';
const output=resolve(process.env.QA_OUTPUT||'evidence/story');await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const only=process.argv[2], runs=only?[only]:['kiri-A','asa-A','kiri-B','asa-B','kiri-C','asa-C'];
const results=only?JSON.parse(await readFile(resolve(output,'playthrough-results.json'),'utf8').catch(()=>'[]')).filter(r=>r.run!==only):[];
const click=(p,cmd,attrs='')=>p.locator(`[data-cmd="${cmd}"]${attrs}`).first().click();
const saved=(p,hero)=>p.evaluate(id=>JSON.parse(localStorage.getItem('moon-station:story:v3:'+id)),hero);
const fieldReady=p=>p.waitForFunction(()=>document.querySelector('#world')?.dataset.ready==='true',null,{timeout:30000});
async function shot(p,name){await p.screenshot({path:resolve(output,name+'.png'),fullPage:true});}
async function chapterArt(p,n,scope){
 const selector=`${scope} [data-chapter-art="${n}"] img`;
 await p.locator(selector).waitFor();
 await p.waitForFunction(selector=>{const i=document.querySelector(selector);return i?.complete&&i.naturalWidth>0;},selector);
 const value=await p.locator(selector).evaluate(i=>({src:new URL(i.currentSrc).pathname,width:i.naturalWidth,height:i.naturalHeight,alt:i.alt,caption:i.closest('figure').querySelector('figcaption').textContent}));
 assert.ok(value.src.endsWith(CHAPTER_ART[n-1].src),`chapter ${n} supplied plate`);assert.ok(value.alt.trim());assert.ok(value.caption.startsWith(`第${n}章`));
 p.qaArt.push({chapter:n,scope,...value});
}
async function chapterBook(p,hero,n){
 const before=await saved(p,hero);await click(p,'notebook');await click(p,'book-chapter',`[data-chapter="${n}"]`);await chapterArt(p,n,'.notebook');
 assert.equal(await p.locator('.complete-caption').innerText(),'完成');assert.ok(await p.locator('.chapter-postcard').isVisible());
 const after=await saved(p,hero);assert.deepEqual(after.events,before.events);assert.equal(after.postcards[n],3);
 await click(p,'back');
}
async function walk(p,id){
 await fieldReady(p);await p.locator('.travel-assist').evaluate(e=>e.open=true);
 await click(p,'walk-to',`[data-target="${id}"]`);
 try {await p.waitForFunction(id=>{const b=document.querySelector('#field-interact'),c=document.querySelector('#world');return b?.dataset.target===id&&!b.disabled&&c?.dataset.moving==='false';},id,{timeout:20000});}
 catch(e){throw Error(`walk ${id}: ${await p.locator('#world').evaluate(e=>JSON.stringify(e.dataset))}; ${await p.locator('#near-name').innerText()}`,{cause:e});}
}
async function use(p,id){await walk(p,id);await click(p,'interact');}
async function go(p,to){
 await fieldReady(p);let current=await p.locator('#world').getAttribute('data-map');
 if(current===to)return;
 const queue=[{map:current,path:[]}],seen=new Set();let path;
 while(queue.length){const n=queue.shift();if(seen.has(n.map))continue;seen.add(n.map);if(n.map===to){path=n.path;break;}for(const t of MAPS[n.map].targets.filter(t=>t.type==='door'))queue.push({map:t.to,path:[...n.path,t]});}
 assert.ok(path,`No door from ${current} to ${to}`);
 for(const door of path){await use(p,door.id);await p.waitForFunction(id=>document.querySelector('#world')?.dataset.map===id,door.to);await fieldReady(p);
  p.qaMaps.add(door.to);
  if(door.to.startsWith('home-')){
   const expected=resolveAudioScene({screen:'game',mapId:door.to});
   assert.equal(await p.evaluate(()=>window.moonAudioDiagnostics().desired),expected,`${door.to} indoor music`);
   const occupants=await p.locator('#world').evaluate(e=>JSON.parse(e.dataset.npcs));assert.deepEqual(Object.keys(occupants),[MAPS[door.to].residentId]);
   if(p.qaLabel==='kiri-A'&&!p.qaRooms.has(door.to)){p.qaRooms.add(door.to);await shot(p,p.qaLabel+'-'+door.to);}
  }
 }
}
const targetMap=id=>Object.entries(MAPS).find(([,m])=>m.targets.some(t=>t.id===id))?.[0];
async function visit(p,person){const id='npc-'+person;await go(p,targetMap(id));await use(p,id);await p.locator('.talk-panel').waitFor();}
async function accept(p,hero,caseId){
 const c=content.cases.find(c=>c.id===caseId),conv=content.dialogue.conversations[c.personId];
 await visit(p,c.personId);
 if(await p.locator('[data-cmd="context-question"]').count()){const before=(await saved(p,hero)).events;await click(p,'context-question');await click(p,'dialogue-next');assert.deepEqual((await saved(p,hero)).events,before,'context question does not count as main subject');}
 let count=0;
 while(!(await saved(p,hero)).accepted.includes(caseId)){
  assert.ok(count++<8,`dialogue loop ${caseId}`);
  const progress=(await saved(p,hero)).dialogueProgress[c.personId];
  if(progress?.reply){await click(p,'dialogue-next');continue;}
  const node=progress?.node||conv.entry.initial;
  const choice=conv.nodes[node].choices.find(c=>c.effects.some(e=>e==='accept:'+caseId||e==='heard:'+caseId))||conv.nodes[node].choices.find(c=>c.effects.length&&c.next);
  assert.ok(choice,`no request choice ${caseId}/${node}`);
  await click(p,'question',`[data-choice="${choice.id}"]`);
 }
 await click(p,'close-talk');
}
async function inspect(p,hero,caseId,{wrong=false,screenshot=false}={}){
 const c=content.cases.find(c=>c.id===caseId),item=c.items.find(i=>i.id===c.solution.itemId);
 await go(p,targetMap('desk-'+caseId));await use(p,'desk-'+caseId);await p.locator('.desk').waitFor();
 if(wrong){const other=c.items.find(i=>i.id!==item.id),subject=c.rowPins?other.rowsAfterUnfold[0].id:other.id;await click(p,'select',`[data-item="${other.id}"]`);
  for(const a of c.actions){if(a.id==='overlay_drawing'){await click(p,'overlay-source');await click(p,'anchor');}else if(a.id.startsWith('compare_')){const kind=a.id.slice(8);await click(p,'source',`[data-kind="${kind}"]`);await click(p,'compare-cell',`[data-row="${subject}"][data-kind="${kind}"]`);}else await click(p,'observe',`[data-action="${a.id}"]`);}
  for(const pin of c.rowPins||other.pins)await p.locator(`button[data-cmd="pin"][data-clue-id="${pin.id}"][data-subject="${subject}"]`).click();await click(p,'place');const wrongWork=(await saved(p,hero)).appraisalWork[caseId];await click(p,'stamp');const after=await saved(p,hero);assert.ok(!after.readyReturns.includes(caseId));assert.deepEqual(after.appraisalWork[caseId],wrongWork);await p.locator('.feedback').waitFor();await shot(p,`${hero}-${caseId}-wrong-proof-retained`);}

 await click(p,'select',`[data-item="${item.id}"]`);
 for(const a of c.actions){
  if(a.id==='overlay_drawing'){await click(p,'overlay-source');await click(p,'anchor');}
  else if(a.id.startsWith('compare_')){const kind=a.id.slice(8);await click(p,'source',`[data-kind="${kind}"]`);await click(p,'compare-cell',`[data-row="${c.solution.subjectId}"][data-kind="${kind}"]`);}
  else await click(p,'observe',`[data-action="${a.id}"]`);
 }
 for(const pin of c.rowPins||item.pins){const subject=c.rowPins?c.solution.subjectId:item.id;await p.locator(`button[data-cmd="pin"][data-clue-id="${pin.id}"][data-subject="${subject}"]`).click();}
 await click(p,'place');
 const before=await saved(p,hero);assert.equal(before.appraisalWork[caseId].pins.length,c.evidenceCount);
 if(screenshot)await shot(p,`${hero}-${caseId}-appraisal`);
 await click(p,'stamp');await fieldReady(p);
 const prepared=await saved(p,hero);assert.ok(prepared.readyReturns.includes(caseId));assert.ok(!prepared.resolved.includes(caseId),'inspection is not return');
}
async function deliver(p,hero,caseId){
 const c=content.cases.find(c=>c.id===caseId);await visit(p,c.personId);await click(p,'deliver',`[data-case="${caseId}"]`);await p.locator('.returned-seal').waitFor();
 const s=await saved(p,hero);assert.ok(s.resolved.includes(caseId));assert.equal(s.events.filter(e=>e.type==='return'&&e.caseId===caseId).length,1);
 await click(p,'field');await fieldReady(p);console.log(`${hero}: returned ${caseId}`);
}
async function solve(p,hero,caseId,opts){await inspect(p,hero,caseId,opts);await deliver(p,hero,caseId);}
async function trace(p,person){await go(p,targetMap('observe-'+person));await use(p,'observe-'+person);await click(p,'evidence-act');await click(p,'record-evidence');await fieldReady(p);}
async function next(p,chapter){await go(p,chapter===2?'village':'chapter'+(chapter-1));await use(p,'next-chapter');if(await p.locator('[data-cmd="close-modal"]').count())await click(p,'close-modal');await p.waitForFunction(n=>document.querySelector('#world')?.dataset.map==='chapter'+n,chapter,{timeout:10000});await fieldReady(p);await chapterArt(p,chapter,'.chapter-arrival');}
async function endgame(p,hero,route){
 await go(p,'chapter5');
 await use(p,'route-investigation');
 if(route==='A'){for(const i of [0,1,2,3])await click(p,'photo-pick',`[data-value="${i}"]`);await click(p,'photo-check');}
 if(route==='B'){await click(p,'map-rotate');await click(p,'map-rotate');await click(p,'map-anchor');await click(p,'map-check');await visit(p,'towa');await click(p,'route-permission');await click(p,'close-talk');}
 if(route==='C'){await click(p,'empty-seat');await click(p,'close-modal');await visit(p,'yui');await click(p,'route-family');await click(p,'close-talk');}
 assert.ok((await saved(p,hero)).flags.includes(`route:${route}:chapter5`));
}
async function run(label){
 const [hero,route]=label.split('-'),errors=[];const ctx=await browser.newContext({viewport:{width:1365,height:1000}}),p=await ctx.newPage();p.setDefaultTimeout(12000);
 p.qaLabel=label;p.qaArt=[];p.qaMaps=new Set();p.qaRooms=new Set();const began=Date.now();
 p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
 try{
  await p.goto(gameUrl);await p.locator('#character-'+hero).waitFor();assert.equal(await saved(p,hero),null,'fresh isolated protagonist slot');await click(p,'choose',`[data-player="${hero}"]`);await click(p,'start');await p.locator('#opening').waitFor();
  if(route==='A'){await click(p,'pause-opening');await shot(p,label+'-opening');await click(p,'full-opening');assert.ok((await p.locator('#opening-scroll p').count())>=6);}
  await click(p,'begin');await fieldReady(p);await chapterArt(p,1,'.chapter-arrival');await shot(p,label+'-chiyo-waiting-room');
  assert.equal(Object.keys(JSON.parse(await p.locator('#world').getAttribute('data-npcs'))).length,1);
  await click(p,'hint');assert.equal((await saved(p,hero)).hints.remaining,2);await click(p,'hint');assert.equal((await saved(p,hero)).hints.remaining,2);
  // General greeting is deliberately not counted as main subject.
  await visit(p,'chiyo');const conv=content.dialogue.conversations.chiyo;const small=conv.nodes[conv.entry.initial].choices.find(c=>!c.effects.length&&c.id!=='leave');
  if(small){await click(p,'question',`[data-choice="${small.id}"]`);assert.deepEqual((await saved(p,hero)).heard,[]);}await click(p,'close-talk');
  await accept(p,hero,'bell');await solve(p,hero,'bell',{wrong:true,screenshot:route==='A'});await go(p,'village');await shot(p,label+'-street-five');
  const first=route==='B'?'timetable':'glove',second=first==='glove'?'timetable':'glove';
  await accept(p,hero,first);await shot(p,label+'-'+first+'-home');
  if(route==='C'){await accept(p,hero,second);await solve(p,hero,second,{screenshot:true});await solve(p,hero,first,{screenshot:true});}
  else{await solve(p,hero,first,{screenshot:route==='A'});await accept(p,hero,second);await shot(p,label+'-'+second+'-home');await solve(p,hero,second,{screenshot:route==='A'});}
  assert.equal((await saved(p,hero)).resolved.length,3);assert.equal((await saved(p,hero)).hints.remaining,3);
  await chapterBook(p,hero,1);await go(p,'village');await next(p,2);
  const orders={2:{A:['fumi','yoshi','nono'],B:['yoshi','fumi','nono'],C:['nono','fumi','yoshi']},3:{A:['kana','sei','nao'],B:['sei','kana','nao'],C:['nao','kana','sei']},4:{A:['en','rii','maki'],B:['rii','en','maki'],C:['maki','en','rii']}};
  for(let n=2;n<=4;n++){
   const people=orders[n][route];
   for(let i=0;i<people.length;i++){
    const id=content.cases.find(c=>c.personId===people[i]).id;await accept(p,hero,id);
    if(n===4&&i===2){await click(p,'save');const s=await saved(p,hero);assert.equal(s.route,null);await p.reload();await click(p,'choose',`[data-player="${hero}"]`);await click(p,'start');await fieldReady(p);assert.deepEqual((await saved(p,hero)).events,s.events);}
    await solve(p,hero,id,{wrong:n===2&&i===0,screenshot:i===0&&route==='A'});if(i===0)await trace(p,people[0]);
   }
   await trace(p,people[0]);await shot(p,label+'-chapter'+n);
   await chapterBook(p,hero,n);
   if(n===4)assert.equal((await saved(p,hero)).route,route);
   await next(p,n+1);
  }
  for(const person of ['towa','yui','hoto']){const id=content.cases.find(c=>c.personId===person).id;await accept(p,hero,id);await solve(p,hero,id);}
  await endgame(p,hero,route);await shot(p,label+'-chapter5-investigation');await chapterBook(p,hero,5);await next(p,6);
  for(const person of ['fuku','michi','mine']){const id=content.cases.find(c=>c.personId===person).id;await accept(p,hero,id);await solve(p,hero,id);}
  await chapterBook(p,hero,6);await go(p,'chapter6');await use(p,'route-investigation');await click(p,'final-reveal');await shot(p,label+'-chapter6-investigation');await click(p,'final-match','[data-value="0"]');await use(p,'next-chapter');await fieldReady(p);
  if(route==='A'){for(let i=1;i<=3;i++){await use(p,'light-'+i);await click(p,'look-reply');await click(p,'send-light');}await go(p,'ending-c');}
  if(route==='B'){for(let i=1;i<=6;i++){await use(p,'gate-'+i);await click(p,'gate-permission');await click(p,'close-modal');await use(p,'gate-cross-'+i);}await use(p,'transfer-record');await shot(p,label+'-transfer-record');await click(p,'draw-route');if(await p.locator('#world').getAttribute('data-map')!=='ending-c')await go(p,'ending-c');}
  if(route==='C'){await use(p,'drawer');await click(p,'tomorrow-confirm');}
  await use(p,'drawer');await click(p,'take-ticket');await use(p,'boarding');await click(p,'board-train','[data-value="0"]');await p.locator('[data-ending="'+route+'"]').waitFor();await shot(p,label+'-ending');
  await p.waitForFunction(()=>{const i=document.querySelector('.ending-art img');return i?.complete&&i.naturalWidth>0;});
  const endingArt=await p.locator('.ending-art img').evaluate(i=>({src:new URL(i.currentSrc).pathname,alt:i.alt,width:i.naturalWidth,height:i.naturalHeight}));assert.ok(endingArt.src.endsWith(ENDING_ART[route].src));assert.ok(endingArt.alt.trim());
  const s=await saved(p,hero);assert.equal(s.resolved.length,18);assert.equal(s.route,route);assert.equal(s.mode,'ending');assert.ok(s.seenEndings.includes(route));assert.deepEqual(errors,[]);
  assert.deepEqual(Object.values(s.postcards),[3,3,3,3,3,3]);assert.equal([...p.qaMaps].filter(id=>id.startsWith('home-')).length,15);
  await writeFile(resolve(output,label+'-save.json'),JSON.stringify(s,null,2));await ctx.storageState({path:resolve(output,label+'-browser.json')});
  await click(p,'notebook');await shot(p,label+'-notebook');
  const result={run:label,passed:true,url:gameUrl,elapsedSeconds:(Date.now()-began)/1000,freshContext:true,resolved:s.resolved.length,heardOrder:s.events.filter(e=>e.type==='heard').map(e=>e.personId||e.caseId),returnOrder:s.events.filter(e=>e.type==='return').map(e=>e.personId||e.caseId),postcards:s.postcards,chapterArt:p.qaArt,visitedMaps:[...p.qaMaps],endingArt,proofs:s.proofs,route:s.route,errors};
  results.push(result);console.log('PASS '+label);await writeFile(resolve(output,'playthrough-results.json'),JSON.stringify(results,null,2));
 }catch(e){await ctx.storageState({path:resolve(output,label+'-failed-browser.json')}).catch(()=>{});await shot(p,label+'-FAILED').catch(()=>{});await writeFile(resolve(output,label+'-failure.txt'),String(e.stack)+'\n'+JSON.stringify(errors)+'\n'+await p.locator('body').innerText());console.error('FAIL '+label,e);throw e;}finally{await ctx.close();}
}
try{for(let i=0;i<runs.length;i+=2)await Promise.all(runs.slice(i,i+2).map(run));}finally{await browser.close();}
