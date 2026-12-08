// Browser save-failure, concurrent-tab and missing-order compatibility tests.
// Faults affect isolated Chromium contexts only. The chapter-five compatibility
// snapshot is synthetic; no historical six-chapter browser save exists.
import {chromium} from '../.qa/node_modules/playwright/index.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {configureStoryData,createStoryState,saveStorySlot,storySlotKey} from '../public/story-state.js';
import {MAPS} from '../public/village-world.js';

const base=process.env.GAME_URL||'http://127.0.0.1:5173';
const output='evidence/village-save';await mkdir(output,{recursive:true});
const key=storySlotKey('kiri');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const results=[],errors=[];let activePage,stage='start';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const raw=page=>page.evaluate(key=>localStorage.getItem(key),key);
const snapshot=async page=>JSON.parse(await raw(page));
const foot=page=>page.locator('#world').evaluate(el=>({mapId:el.dataset.map,x:Number(el.dataset.x),y:Number(el.dataset.y)}));
const xy=p=>({mapId:p.mapId,x:Math.round(p.x*10)/10,y:Math.round(p.y*10)/10});
const ready=page=>page.locator('#world[data-ready="true"]').waitFor();
const cmd=(page,id)=>page.locator(`[data-cmd="${id}"]`).first();
function listen(page){activePage=page;page.setDefaultTimeout(20000);page.on('pageerror',error=>errors.push({stage,message:error.message}));page.on('console',message=>{if(message.type()==='error')errors.push({stage,message:message.text()});});}
async function enter(page){await page.goto(base,{waitUntil:'networkidle'});await page.locator('#character-kiri').click();await cmd(page,'start').click();}
async function save(page){await cmd(page,'save').click();await page.locator('.save-line').filter({hasText:'キリの記録を保存しました'}).waitFor();return snapshot(page);}
async function walkTo(page,id){
  for(let attempt=0;attempt<4;attempt++){
    const details=page.locator('.travel-assist');if(!await details.evaluate(el=>el.open))await details.locator('summary').click();
    await page.locator(`[data-cmd="walk-to"][data-target="${id}"]`).click();
    try{await page.waitForFunction(id=>document.querySelector('#field-interact')?.dataset.target===id&&document.querySelector('#world')?.dataset.moving==='false',id,{timeout:6000});break;}
    catch(error){if(attempt===3)throw error;}
  }
  await page.locator(`#field-interact[data-target="${id}"]`).click();
}

try{
  const context=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce'});
  const page=await context.newPage();listen(page);
  stage='write-failure-and-retry';await enter(page);await cmd(page,'begin').click();await ready(page);
  const baseline=await save(page),before=await raw(page);assert.ok(baseline.manualSavedAt);
  await page.evaluate(()=>{
    const original=Storage.prototype.setItem;
    window.__saveFault={blocked:true,failures:0};
    Storage.prototype.setItem=function(key,value){
      if(window.__saveFault.blocked&&key.startsWith('moon-station:story:v3:')){window.__saveFault.failures++;throw new DOMException('QA injected quota failure','QuotaExceededError');}
      return original.call(this,key,value);
    };
  });
  await page.locator('#world').focus();await page.keyboard.down('ArrowRight');await pause(250);await page.keyboard.up('ArrowRight');await pause(100);
  const moved=await foot(page);assert.ok(moved.x>baseline.position.x+30,'there is unsaved RAM progress');
  await cmd(page,'save').click();await page.locator('.save-error').waitFor();
  assert.match(await page.locator('.save-error').innerText(),/保存できません|保存.*できません/);
  assert.equal(await raw(page),before,'failed write leaves committed bytes intact');
  assert.equal((await snapshot(page)).manualSavedAt,baseline.manualSavedAt,'failed manual save does not advance saved time');
  assert.ok(await page.evaluate(()=>window.__saveFault.failures)>0);
  await page.screenshot({path:`${output}/write-failure.png`,fullPage:true});
  await cmd(page,'title').click();await page.locator('#character-kiri').click();await cmd(page,'start').click();await ready(page);
  assert.deepEqual(await foot(page),moved,'title and resume keep unsaved in-memory progress');
  assert.equal(await raw(page),before);
  await page.evaluate(()=>window.__saveFault.blocked=false);
  await page.locator('.save-error [data-cmd="save"]').click();
  await page.locator('.save-error').waitFor({state:'detached'});
  const retried=await snapshot(page);assert.notEqual(retried.manualSavedAt,baseline.manualSavedAt);assert.deepEqual(xy(retried.position),moved);
  await page.screenshot({path:`${output}/retry-succeeded.png`,fullPage:true});
  await enter(page);await ready(page);assert.deepEqual(xy((await snapshot(page)).position),moved);
  results.push({scenario:stage,passed:true,originalManualSavedAt:baseline.manualSavedAt,retriedManualSavedAt:retried.manualSavedAt,failedWritePreservesBytes:true,titleRetainsUnsavedProgress:true,normalReloadRetainsRetry:true});

  stage='concurrent-tab-conflict';
  const other=await context.newPage();listen(other);await enter(other);await ready(other);
  await other.locator('#world').focus();await other.keyboard.down('ArrowRight');await pause(180);await other.keyboard.up('ArrowRight');await pause(80);
  const newer=await save(other);
  await page.bringToFront();await pause(120);activePage=page;
  const latest=await raw(page);
  await cmd(page,'save').click();await page.locator('.save-error').waitFor();
  assert.match(await page.locator('.save-error').innerText(),/別の画面/);
  assert.equal(await raw(page),latest,'stale tab does not overwrite another tab');
  assert.equal((await snapshot(page)).manualSavedAt,newer.manualSavedAt);
  await page.screenshot({path:`${output}/concurrent-conflict.png`,fullPage:true});
  await page.locator('.save-error [data-cmd="reload-record"]').click();
  await page.locator('#character-kiri').waitFor();await page.locator('#character-kiri').click();await cmd(page,'start').click();await ready(page);
  const reloaded=await snapshot(page);assert.deepEqual(xy(reloaded.position),xy(newer.position));assert.equal(reloaded.manualSavedAt,newer.manualSavedAt);
  assert.equal(await page.locator('.save-error').count(),0);
  results.push({scenario:stage,passed:true,staleWriteRejected:true,newerManualSavedAt:newer.manualSavedAt,explicitReloadUsesNewerPosition:true});
  await context.close();

  stage='synthetic-missing-order-revisit';
  const content=JSON.parse(await readFile('public/data/village-content.json','utf8'));configureStoryData(content);
  const fixture=createStoryState('kiri'),firstTwelve=content.cases.filter(entry=>entry.chapter<=4).map(entry=>entry.id);
  Object.assign(fixture,{chapter:5,mode:'field',position:{mapId:'chapter5',...MAPS.chapter5.spawn},resolved:[...firstTwelve],heard:[...firstTwelve],accepted:[...firstTwelve],events:[],seq:0,route:null});
  fixture.hints.remaining=1;fixture.hints.returnRemainder=0;
  const memory=new Map(),storage={getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value),removeItem:key=>memory.delete(key)};
  assert.equal(saveStorySlot(storage,fixture).ok,true);
  await writeFile(`${output}/synthetic-missing-order-fixture.json`,JSON.stringify({synthetic:true,reason:'No historical six-chapter save exists; createStoryState with twelve completed cases and deliberately absent order events.',state:JSON.parse(memory.get(key))},null,2)+'\n');
  const recoveryContext=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:new URL(base).origin,localStorage:[{name:key,value:memory.get(key)}]}]}});
  const recoveryPage=await recoveryContext.newPage();listen(recoveryPage);await enter(recoveryPage);await ready(recoveryPage);
  const initial=await snapshot(recoveryPage);
  assert.equal(initial.chapter,4);assert.equal(initial.position.mapId,'chapter4');assert.equal(initial.route,null);
  assert.deepEqual(new Set(initial.routeRecovery.candidates),new Set(['en','rii','maki']));assert.deepEqual(initial.events,[]);
  assert.equal(initial.resolved.length,12);assert.equal(initial.hints.remaining,1);
  await recoveryPage.screenshot({path:`${output}/missing-order-revisit.png`,fullPage:true});
  await walkTo(recoveryPage,'npc-rii');await recoveryPage.locator('.talk-panel').waitFor();
  assert.equal(await recoveryPage.locator('#talk-name').innerText(),'リイ');
  await cmd(recoveryPage,'recover-route').click();await ready(recoveryPage);
  const recovered=await snapshot(recoveryPage);
  assert.equal(recovered.route,'B');assert.equal(recovered.routeRecovery,null);assert.equal(recovered.chapter,4);
  assert.equal(recovered.events.length,1);assert.equal(recovered.events[0].type,'restore-route');assert.equal(recovered.events[0].personId,'rii');assert.equal(recovered.events[0].route,'B');
  assert.deepEqual(recovered.resolved,initial.resolved);assert.deepEqual(recovered.heard,initial.heard);assert.deepEqual(recovered.accepted,initial.accepted);
  assert.equal(recovered.hints.remaining,initial.hints.remaining);assert.equal(recovered.hints.returnRemainder,initial.hints.returnRemainder);
  await save(recoveryPage);await enter(recoveryPage);await ready(recoveryPage);
  assert.equal((await snapshot(recoveryPage)).route,'B');
  await walkTo(recoveryPage,'next-chapter');await recoveryPage.locator('.village-modal').waitFor();
  assert.equal((await snapshot(recoveryPage)).chapter,5);assert.equal((await snapshot(recoveryPage)).position.mapId,'chapter5');
  await cmd(recoveryPage,'close-modal').click();await ready(recoveryPage);
  const continued=await snapshot(recoveryPage);assert.equal(continued.route,'B');assert.equal(continued.resolved.length,12);assert.equal(continued.events.length,1);assert.equal(continued.hints.remaining,1);
  assert.ok(!continued.flags.includes('route:B:chapter5'),'the chapter-five route investigation remains to be played');
  assert.match(await recoveryPage.locator('.field-objective').innerText(),/トワ/);
  await recoveryPage.screenshot({path:`${output}/recovered-chapter-five.png`,fullPage:true});
  results.push({scenario:stage,passed:true,syntheticFixture:true,route:'B',restorationEventCount:1,ordinaryReturnEvents:0,completedCases:12,hintsBefore:1,hintsAfter:1,nextChapter:5,routeInvestigationStillRequired:true});
  await recoveryContext.close();
  assert.deepEqual(errors,[]);
  const report={browser:await browser.version(),passed:true,results,errors,scope:'Isolated Chromium normal game entry with explicitly injected Storage.setItem failures; simultaneous real pages share localStorage. Missing-order chapter-five snapshot is synthetic, not a historical playthrough.'};
  await writeFile(`${output}/results.json`,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}catch(error){
  if(activePage&&!activePage.isClosed()){await activePage.screenshot({path:`${output}/failure.png`,fullPage:true}).catch(()=>{});await writeFile(`${output}/failure.txt`,`${stage}\n${error.stack}\n\n${await activePage.locator('body').innerText()}\n`);}
  await writeFile(`${output}/results.json`,JSON.stringify({passed:false,stage,error:error.message,results,errors},null,2)+'\n');throw error;
}finally{await browser.close();}
