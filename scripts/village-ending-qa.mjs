// UI regression after real browser-completed runs. These are replay checks from
// captured saves, not additional fresh eighteen-case playthroughs.
import {chromium} from '../.qa/node_modules/playwright/index.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {configureStoryData,routeDecision} from '../public/story-state.js';

const base=process.env.GAME_URL||'http://127.0.0.1:5173',output='evidence/village-ending';
await mkdir(output,{recursive:true});
const content=JSON.parse(await readFile('public/data/village-content.json','utf8'));configureStoryData(content);
const sourceFiles={kiri:'evidence/story/kiri-C-browser.json',asa:'evidence/story/asa-A-browser.json'};
const sources={};
for(const [id,path] of Object.entries(sourceFiles)){
  const file=JSON.parse(await readFile(path,'utf8'));
  sources[id]=file.origins[0].localStorage.find(item=>item.name===`moon-station:story:v3:${id}`);
  assert.ok(sources[id],path);
}
const completed=JSON.parse(sources.kiri.value);
assert.equal(completed.ending.route,'C');assert.equal(completed.resolved.length,18);assert.equal(completed.puzzleWork.train.destination,0);
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const context=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:new URL(base).origin,localStorage:Object.values(sources)}]}});
const page=await context.newPage();page.setDefaultTimeout(20000);
const results=[],errors=[],endingViews=[];let stage='resume-real-C';
page.on('pageerror',error=>errors.push({stage,message:error.message}));
page.on('console',message=>{if(message.type()==='error')errors.push({stage,message:message.text()});});
const cmd=id=>page.locator(`[data-cmd="${id}"]`).first();
const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('moon-station:story:v3:kiri')));
const otherBytes=()=>page.evaluate(()=>localStorage.getItem('moon-station:story:v3:asa'));
const ready=()=>page.locator('#world[data-ready="true"]').waitFor();
const foot=()=>page.locator('#world').evaluate(el=>({mapId:el.dataset.map,x:Number(el.dataset.x),y:Number(el.dataset.y)}));
const digest=buffer=>createHash('sha256').update(buffer).digest('hex');
async function centeredShot(locator,path){await locator.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));return locator.screenshot({path});}
async function walkTo(id){
  const before=await foot();
  for(let attempt=0;attempt<4;attempt++){
    const assist=page.locator('.travel-assist');if(!await assist.evaluate(el=>el.open))await assist.locator('summary').click();
    await page.locator(`[data-cmd="walk-to"][data-target="${id}"]`).click();
    try{await page.waitForFunction(id=>document.querySelector('#field-interact')?.dataset.target===id&&document.querySelector('#world')?.dataset.moving==='false',id,{timeout:6000});break;}
    catch(error){if(attempt===3)throw error;}
  }
  const after=await foot();await page.locator(`#field-interact[data-target="${id}"]`).click();
  return {target:id,before,after,distanceWorldPx:Math.hypot(before.x-after.x,before.y-after.y)};
}
async function captureEnding(index){
  await page.locator('.ending-page[data-ending="C"]').waitFor();await page.waitForLoadState('networkidle');
  const expected=content.endingDestinations[index],scene={window:1,bridge:2,harbor:4}[expected.id];
  const morning=await page.locator('.destination-morning').innerText();assert.equal(morning,expected.morning);
  const image=page.locator('.ending-art svg image'),svg=page.locator('.ending-art svg');
  assert.equal(await image.getAttribute('href'),'/assets/village/postcards.png');
  assert.equal(Number(await image.getAttribute('x')),-((scene-1)%3)*512+0);
  assert.equal(Number(await image.getAttribute('y')),-Math.floor((scene-1)/3)*512+0);
  assert.match(await svg.getAttribute('aria-label'),/完成した朝の絵葉書/);
  const white=page.locator('.white-drawer'),paper=page.locator('.white-drawer .blank-paper');
  await white.scrollIntoViewIfNeeded();assert.equal(await white.isVisible(),true);
  assert.match(await white.getAttribute('aria-label'),/乗車後.*白く/);
  const blank=await paper.evaluate(el=>{const r=el.getBoundingClientRect();return {text:el.textContent.trim(),background:getComputedStyle(el).backgroundColor,width:r.width,height:r.height};});
  assert.equal(blank.text,'');assert.equal(blank.background,'rgb(255, 253, 240)');assert.ok(blank.width>200&&blank.height>=150);
  await centeredShot(white,`${output}/white-drawer-${expected.id}.png`);
  const art=await centeredShot(page.locator('.ending-art'),`${output}/morning-${expected.id}.png`);
  await page.screenshot({path:`${output}/ending-${expected.id}.png`,fullPage:true});
  const saved=await state();assert.equal(saved.puzzleWork.train.destination,index);assert.equal(saved.resolved.length,18);assert.equal(saved.events.length,completed.events.length);
  const view={destination:expected.id,index,morning,postcardScene:scene,artSha256:digest(art),whitePaper:blank};endingViews.push(view);
  return view;
}

try{
  await page.goto(base,{waitUntil:'networkidle'});await page.locator('#character-kiri').click();await cmd('start').click();
  const resumed=await state();assert.equal(resumed.ending.route,'C');assert.deepEqual(resumed.events,completed.events);assert.deepEqual(resumed.resolved,completed.resolved);
  await captureEnding(0);
  stage='six-completed-postcards';await page.locator('.ending-page [data-cmd="notebook"]').click();
  const postcards=[];
  for(let n=1;n<=6;n++){
    await page.locator(`[data-cmd="book-chapter"][data-chapter="${n}"]`).click();
    assert.equal(await page.locator('.notebook .complete-caption').innerText(),'完成');
    const svg=page.locator('.chapter-postcard svg');assert.match(await svg.getAttribute('aria-label'),/完成した朝の絵葉書/);
    assert.equal(await svg.locator('rect').count(),0,'complete postcard has no unrevealed mask');
    const image=svg.locator('image');assert.equal(Number(await image.getAttribute('x')),-((n-1)%3)*512+0);assert.equal(Number(await image.getAttribute('y')),-Math.floor((n-1)/3)*512+0);
    await centeredShot(page.locator('.chapter-postcard'),`${output}/postcard-${n}.png`);postcards.push(n);
  }
  results.push({scenario:stage,passed:true,completedChapters:postcards});

  for(const index of [1,2]){
    stage=`C-destination-${content.endingDestinations[index].id}`;
    if(await page.locator('.ending-page').count())await page.locator('.ending-page [data-cmd="notebook"]').click();
    await page.locator('.notebook [data-cmd="field"]').click();await ready();assert.equal((await foot()).mapId,'ending-c');
    const drawerWalk=await walkTo('drawer');await page.locator('.village-modal').waitFor();
    assert.match(await page.locator('.village-modal').innerText(),/上の引き出し/);assert.match(await page.locator('.ticket-art').innerText(),/番号27/);
    await cmd('take-ticket').click();await ready();
    const boardingWalk=await walkTo('boarding');assert.ok(boardingWalk.distanceWorldPx>300,'the player walks from the drawer to boarding');
    await page.locator(`[data-cmd="board-train"][data-value="${index}"]`).click();
    const view=await captureEnding(index);
    assert.equal(await otherBytes(),sources.asa.value,'the independent Asa run remains byte-for-byte intact');
    results.push({scenario:stage,passed:true,drawerWalk,boardingWalk,...view});
  }
  assert.equal(new Set(endingViews.map(view=>view.morning)).size,3);assert.equal(new Set(endingViews.map(view=>view.artSha256)).size,3);

  stage='new-shift-retains-completion';const beforeNew=await state();
  await page.locator('.ending-page [data-cmd="new-shift"]').click();await page.locator('#opening').waitFor();
  const fresh=await state();assert.equal(fresh.shift,beforeNew.shift+1);assert.equal(fresh.chapter,1);assert.equal(fresh.mode,'opening');
  assert.equal(fresh.ending,null);assert.equal(fresh.route,null);assert.equal(fresh.routeRecovery,null);assert.equal(fresh.seq,0);
  for(const field of ['events','heard','accepted','resolved','proofs','flags','readyReturns'])assert.deepEqual(fresh[field],[],`${field} is fresh`);
  for(const field of ['appraisalWork','puzzleWork','chapterStarts','chapterClues'])assert.deepEqual(fresh[field],{},`${field} is fresh`);
  assert.deepEqual(routeDecision(fresh).scores,{A:0,B:0,C:0});assert.equal(fresh.routeScore,undefined);
  assert.equal(fresh.hints.remaining,3);assert.deepEqual(fresh.hints.used,[]);assert.deepEqual(fresh.hints.completed,[]);assert.equal(fresh.hints.returnRemainder,0);
  assert.deepEqual(fresh.seenEndings,beforeNew.seenEndings);assert.equal(fresh.archives.length,beforeNew.archives.length+1);
  const archive=fresh.archives.at(-1);for(const field of ['ending','route','routeScore','events','heard','resolved','proofs','puzzleWork','postcards'])assert.deepEqual(archive[field],beforeNew[field],`archive preserves ${field}`);
  assert.equal(await otherBytes(),sources.asa.value);
  await page.screenshot({path:`${output}/new-shift-opening.png`,fullPage:true});
  await cmd('begin').click();await ready();assert.equal((await foot()).mapId,'waiting-room');assert.match(await page.locator('.field-objective').innerText(),/チヨ/);
  await cmd('title').click();await page.locator('#character-kiri').click();
  const gallery=page.locator('.village-title details');await gallery.locator('summary').click();assert.match(await gallery.innerText(),/明日から届く忘れ物/);
  assert.match(await page.locator('#character-kiri').innerText(),/返却 0\/18/);
  await page.screenshot({path:`${output}/new-shift-gallery.png`,fullPage:true});
  await page.locator('#character-asa').click();assert.match(await page.locator('#character-asa').innerText(),/返却 18\/18/);assert.equal(await otherBytes(),sources.asa.value);
  await page.locator('#character-kiri').click();await cmd('start').click();await ready();const roundTrip=await state();
  assert.equal(roundTrip.archives.length,fresh.archives.length);assert.deepEqual(roundTrip.seenEndings,fresh.seenEndings);assert.deepEqual(roundTrip.events,[]);assert.deepEqual(roundTrip.resolved,[]);
  results.push({scenario:stage,passed:true,newShift:fresh.shift,archiveCount:fresh.archives.length,archivedRoute:archive.route,archivedCases:archive.resolved.length,seenEndings:fresh.seenEndings,scores:routeDecision(fresh).scores,hints:fresh.hints.remaining,otherProtagonistUnchanged:true});

  assert.deepEqual(errors,[]);
  const report={browser:await browser.version(),passed:true,entry:'Replayed the actual browser-completed Kiri C capture; retained the actual Asa A capture in the same isolated context as an independence sentinel.',sourceFiles,results,endingViews,errors,notCountedAs:'Additional fresh eighteen-case playthroughs'};
  await writeFile(`${output}/results.json`,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}catch(error){
  await page.screenshot({path:`${output}/failure.png`,fullPage:true}).catch(()=>{});await writeFile(`${output}/failure.txt`,`${stage}\n${error.stack}\n\n${await page.locator('body').innerText()}\n`);
  await writeFile(`${output}/results.json`,JSON.stringify({passed:false,stage,error:error.message,results,endingViews,errors},null,2)+'\n');throw error;
}finally{await context.close();await browser.close();}
