// Optional rendering tests: npm.cmd install --prefix .qa --no-save playwright
// Uses fresh Chrome contexts; never opens or resets an everyday browser profile.
import { chromium } from '../.qa/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const output=resolve('evidence/rpg');await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const errors=[],results=[];let activePage;
const shot=async(page,name)=>page.screenshot({path:resolve(output,name+'.png'),fullPage:true});
const snapshot=(page,id)=>page.evaluate(id=>JSON.parse(localStorage.getItem('moon-station:rpg:v2:'+id)),id);
const click=async(page,cmd,attrs='')=>page.locator(`[data-cmd="${cmd}"]${attrs}`).first().click();
async function walk(page,id,doorMap){
 await page.locator('.travel-assist').evaluate(el=>el.open=true);
 await click(page,'walk-to',`[data-target="${id}"]`);
 if(doorMap){await page.waitForFunction(map=>document.querySelector('canvas')?.getAttribute('data-map')===map,doorMap,{timeout:20000});}
 else {await page.waitForFunction(id=>document.querySelector('#field-interact')?.textContent.includes(id),await page.locator(`[data-target="${id}"]`).textContent().then(t=>t.slice(0,-1)),{timeout:20000});await page.waitForTimeout(250);}
}
async function visit(page,id){await walk(page,id);await click(page,'interact');await page.locator('.talk-panel').waitFor();}
async function close(page){await click(page,'close-talk');}
async function route(page,npc,card){await visit(page,npc);await click(page,'route',`[data-card="${card}"]`);await close(page);}
async function solve(page,id,player){
 const cfg={bell:{item:'bell_a',pins:['bare_loop']},glove:{item:'glove_a',pins:['palm_mend','matching_gap']},timetable:{item:'table_a',pins:['depart_stamp','arrival_note'],subject:'up_1'}}[id];
 await page.locator('.desk').waitFor();
 if(id==='timetable'){
  await click(page,'select','[data-item="table_b"]');await click(page,'observe','[data-action="unfold"]');
  for(const kind of ['depart','arrive']){await click(page,'source',`[data-kind="${kind}"]`);await click(page,'compare-cell',`[data-row="down_2"][data-kind="${kind}"]`);}
  for(const clue of ['depart_stamp','arrival_note'])await click(page,'pin',`[data-clue-id="${clue}"][data-subject="down_2"]`);
  await click(page,'place');await click(page,'stamp');
  const wrong=await snapshot(page,player);assert.equal(wrong.appraisal.work.timetable.pins.length,2);assert.equal(wrong.appraisal.returnedIds.length,2);
  assert.match(await page.locator('.feedback').innerText(),/到着|遅|6:00|06:07|6時を過ぎ/);await shot(page,`${player}-wrong-arrival-retained`);
 }
 await click(page,'select',`[data-item="${cfg.item}"]`);
 await click(page,'stamp');assert.match(await page.locator('.feedback').innerText(),/手がかり|仮置き|物証/);
 if(id==='bell')await click(page,'observe','[data-action="flip"]');
 if(id==='glove'){
  await click(page,'observe','[data-action="pull_cuff"]');
  await click(page,'pin','[data-clue-id="palm_mend"]');
  const before=await snapshot(page,player);await page.reload();await click(page,'choose',`[data-player="${player}"]`);await click(page,'start');
  const after=await snapshot(page,player);assert.deepEqual(after.appraisal.work.glove,before.appraisal.work.glove);
  await click(page,'overlay-source');await click(page,'anchor');
 }
 if(id==='timetable'){
  await click(page,'observe','[data-action="unfold"]');
  for(const kind of ['depart','arrive']){await click(page,'source',`[data-kind="${kind}"]`);await click(page,'compare-cell',`[data-row="up_1"][data-kind="${kind}"]`);}
 }
 for(const pin of cfg.pins){if(id==='glove'&&pin==='palm_mend')continue;if(id==='bell')await page.locator('#art-pin-bell_a-bare_loop').click();else await click(page,'pin',`[data-clue-id="${pin}"][data-subject="${cfg.subject||cfg.item}"]`);}
 await click(page,'place');await shot(page,`${player}-${id}-appraisal`);await click(page,'stamp');await page.locator('.returned-seal').waitFor();
 const s=await snapshot(page,player);assert.equal(s.appraisal.postcardStage,{bell:1,glove:2,timetable:3}[id]);assert.equal(s.appraisal.work[id].pins.length,id==='bell'?1:2);
 await click(page,'field');
}
try{
 const context=await browser.newContext({viewport:{width:1365,height:960}});const page=await context.newPage();activePage=page;
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
 await page.goto('http://127.0.0.1:5173/');await page.locator('#character-kiri').waitFor();await shot(page,'title');
 for(const player of ['kiri','asa']){
  await click(page,'choose',`[data-player="${player}"]`);await click(page,'start');await click(page,'begin');await page.locator('#world').waitFor();await page.waitForTimeout(700);
  await shot(page,`${player}-hall`);
  // Genuine keyboard movement and stopping, with foot animation visible in frames.
  const start=await snapshot(page,player);await page.locator('#world').focus();await page.keyboard.down('ArrowLeft');await page.waitForTimeout(500);await page.keyboard.up('ArrowLeft');await page.waitForTimeout(200);
  const end=await snapshot(page,player);assert.ok(Math.abs(end.position.x-start.position.x)>30);await page.waitForTimeout(400);assert.deepEqual((await snapshot(page,player)).position,end.position);
  // Destroying the field performs a final save: refresh the title slots only
  // after that write, or the next start resumes a stale revision and conflicts.
  for(let resume=0;resume<2;resume++){
   const beforeTitle=await snapshot(page,player);await click(page,'title');
   await click(page,'choose',`[data-player="${player}"]`);await click(page,'start');
   await page.waitForFunction(()=>document.querySelector('#world')?.dataset.ready==='true');
   const continued=await snapshot(page,player);assert.deepEqual(continued.position,beforeTitle.position);
   assert.ok(continued.revision>beforeTitle.revision);assert.equal(await page.locator('[data-cmd="reload-record"]').count(),0);
  }
  await walk(page,'to-waiting','waiting-room');await walk(page,'chiyo');await page.locator('#world').focus();await page.keyboard.down('Enter');await page.locator('.talk-panel').waitFor();await page.keyboard.down('Enter');await page.waitForTimeout(150);assert.equal(await page.locator('.talk-panel').count(),1);await page.keyboard.up('Enter');await shot(page,`${player}-conversation`);
  const stopped=(await snapshot(page,player)).position;await page.keyboard.down('ArrowRight');await page.waitForTimeout(200);await page.keyboard.up('ArrowRight');assert.deepEqual((await snapshot(page,player)).position,stopped);await close(page);
  await visit(page,'window');await close(page);await route(page,'chiyo','windows');
  await walk(page,'to-hall','hall');await visit(page,'shelf');await close(page);await walk(page,'desk');await click(page,'interact');await solve(page,'bell',player);await shot(page,`${player}-lit-board`);
  await walk(page,'to-waiting','waiting-room');await visit(page,'haru');await close(page);await visit(page,'window');await close(page);await visit(page,'worktable');await close(page);await route(page,'haru','hand');await walk(page,'worktable');await click(page,'interact');await solve(page,'glove',player);
  await walk(page,'to-hall','hall');await walk(page,'to-platform','platform');await visit(page,'courier');await close(page);await visit(page,'depart-stamp');await close(page);await visit(page,'timetable');await close(page);await route(page,'courier','parcel');await walk(page,'timetable');await click(page,'interact');await solve(page,'timetable',player);
  await click(page,'notebook');await shot(page,`${player}-completed-postcard`);assert.match(await page.locator('.complete-caption').innerText(),/完成/);await click(page,'title');
  results.push(`${player}: actual walking, three exploration routes, physical 1/2/2 clues, reload during glove, completed postcard`);
 }
 await page.reload();const a=await snapshot(page,'kiri'),b=await snapshot(page,'asa');assert.equal(a.appraisal.returnedIds.length,3);assert.equal(b.appraisal.returnedIds.length,3);
 for(const width of [320,390,430]){
  await page.setViewportSize({width,height:844});await shot(page,`mobile-${width}-title`);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await click(page,'choose','[data-player="asa"]');await click(page,'start');await page.waitForTimeout(300);await shot(page,`mobile-${width}-field`);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await click(page,'notebook');await shot(page,`mobile-${width}-postcard`);await click(page,'title');
 }
 await context.close();
 // Legacy browser snapshots were captured before any migration implementation.
 for(const fixture of ['partial','complete']){
  const legacy=JSON.parse(await readFile(resolve(`evidence/baseline/legacy-browser-${fixture}.json`),'utf8'));
  const migration=await browser.newContext({storageState:legacy,viewport:{width:1280,height:900}});const p=await migration.newPage();await p.goto('http://127.0.0.1:5173/');await p.locator('#character-kiri').waitFor();
  for(const entry of legacy.origins[0].localStorage)assert.equal(await p.evaluate(key=>localStorage.getItem(key),entry.name),entry.value);
  await click(p,'choose',`[data-player="${fixture==='partial'?'kiri':'asa'}"]`);await click(p,'start');
  if(fixture==='partial')await p.locator('.desk').waitFor();else await p.locator('#world').waitFor();
  await shot(p,`migration-${fixture}`);await migration.close();results.push(`legacy ${fixture}: original bytes retained, migrated destination rendered`);
 }
 assert.deepEqual(errors,[]);await writeFile(resolve(output,'browser-results.json'),JSON.stringify({date:'2026-12-08',browser:await browser.version(),results,errors},null,2));console.log(JSON.stringify({results,errors},null,2));
}catch(error){console.error('Browser errors:',errors);if(activePage&&!activePage.isClosed()){await activePage.context().storageState({path:resolve('.qa/failure-state.json')});await activePage.screenshot({path:resolve(output,'failure.png'),fullPage:true});console.error(await activePage.locator('#world').evaluate(el=>({...el.dataset})).catch(()=>null));console.error((await activePage.locator('body').innerText()).slice(0,1600));}throw error;}finally{await browser.close();}
