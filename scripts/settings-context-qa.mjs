// Targeted UI regression using an explicitly relocated, completed browser save.
// The captured source file and ordinary browser storage are never changed.
import {chromium} from '../.qa/node_modules/playwright/index.mjs';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {MAPS} from '../public/village-world.js';
const base=process.env.GAME_URL||'http://127.0.0.1:5173',output=process.env.QA_OUTPUT||'evidence/layout-settings/context';
const sourcePath='evidence/story/kiri-A-browser.json',sourceBytes=await readFile(sourcePath),source=JSON.parse(sourceBytes).origins[0].localStorage.find(item=>item.name==='moon-station:story:v3:kiri');
const baseline=JSON.parse(source.value),results=[],errors=[];
await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
let active;
const state=page=>page.evaluate(()=>{const raw=JSON.parse(localStorage.getItem('moon-station:story:v3:kiri'));return raw.state||raw;});
const click=(page,id,scope='')=>page.locator(`${scope} [data-cmd="${id}"]`.trim()).first().click();
async function enter(mapId,adjust=()=>{}){
 const value=structuredClone(baseline);value.mode='field';value.ending=null;value.position={mapId,...MAPS[mapId].spawn};adjust(value);
 const context=await browser.newContext({viewport:{width:844,height:390},storageState:{cookies:[],origins:[{origin:new URL(base).origin,localStorage:[{name:source.name,value:JSON.stringify(value)}]}]}});
 const page=await context.newPage();active=page;page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);await page.locator('#character-kiri').click();await click(page,'start');await page.locator('#world[data-ready="true"]').waitFor();return {context,page};
}
async function use(page,id){await page.locator('.travel-assist summary').click();await page.locator(`[data-cmd="walk-to"][data-target="${id}"]`).click();await page.waitForFunction(id=>document.querySelector('#field-interact')?.dataset.target===id&&document.querySelector('#world')?.dataset.moving==='false',id);await click(page,'interact');}
async function audioPage(page,scope){await click(page,'settings',scope);await page.locator('[data-cmd="settings-page"][data-page="audio"]').click();}
try{
 {
  const {context,page}=await enter('ending-a',value=>{value.flags=value.flags.filter(id=>!id.startsWith('A.light')&&id!=='ticket-found');delete value.puzzleWork['light-1'];});
  await use(page,'light-1');await click(page,'look-reply');assert.equal((await state(page)).puzzleWork['light-1'].waiting,true);
  await audioPage(page,'.village-modal');await page.locator('[data-audio="bgmVolume"]').focus();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('moon-station:story:v3:kiri')).puzzleWork['light-1']?.reply===true);
  assert.equal(await page.locator('.settings-panel').getAttribute('data-settings-page'),'audio');
  assert.equal(await page.evaluate(()=>document.activeElement?.dataset.audio),'bgmVolume');
  const afterTimer=await state(page);assert.equal(afterTimer.puzzleWork['light-1'].waiting,false);assert.equal(afterTimer.resolved.length,18);assert.equal(afterTimer.flags.includes('A.light1'),false);
  await click(page,'close-settings');await page.locator('[data-cmd="send-light"]').waitFor();assert.match(await page.locator('.village-modal h2').innerText(),/詰め所/);
  assert.deepEqual((await state(page)).puzzleWork['light-1'],afterTimer.puzzleWork['light-1']);
  await page.screenshot({path:output+'/light-reply-restored.png'});results.push({kind:'A-light-timer-during-audio-settings',restored:true,focusPreserved:true,reply:afterTimer.puzzleWork['light-1'],resolved:18});await context.close();
 }
 {
  const {context,page}=await enter('haru-home');await use(page,'observe-haru');await click(page,'evidence-act');
  const heading=await page.locator('.village-modal h2').innerText(),before=await state(page);
  await click(page,'settings','.village-modal');await page.locator('[data-cmd="settings-page"][data-page="controls"]').click();await click(page,'close-settings');
  assert.equal(await page.locator('.village-modal h2').innerText(),heading);await page.locator('[data-cmd="record-evidence"]').waitFor();
  const after=await state(page);assert.deepEqual(after.proofs,before.proofs);assert.deepEqual(after.resolved,before.resolved);assert.deepEqual(after.events,before.events);
  await page.screenshot({path:output+'/inspected-evidence-restored.png'});results.push({kind:'inspected-evidence-payload',restored:true,noExtraProofOrReward:true});await context.close();
 }
 {
  const {context,page}=await enter('waiting-room');await use(page,'npc-chiyo');await page.locator('.talk-panel [data-cmd="question"]').first().click();
  const before=await state(page),reply=await page.locator('.talk-panel .story-copy').innerText();
  await audioPage(page,'.talk-panel');assert.equal(await page.locator('.talk-backdrop').evaluate(el=>el.inert),true);
  await page.locator('.soundtrack summary').click();await page.locator('#music-track').selectOption('home-photo');await click(page,'preview-music');
  await page.waitForFunction(()=>moonAudioDiagnostics().desired==='home-photo'&&moonAudioDiagnostics().decks.some(d=>d.id==='home-photo'&&!d.paused));
  await page.locator('[data-cmd="close-settings"]').focus();await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>!!document.activeElement?.closest('.settings-panel')),true);
  await click(page,'close-settings');assert.equal(await page.locator('.talk-backdrop').evaluate(el=>el.inert),false);assert.equal(await page.locator('.talk-panel .story-copy').innerText(),reply);
  const after=await state(page);assert.equal(after.mode,'dialogue');assert.equal(after.activeNpc,before.activeNpc);assert.deepEqual(after.dialogueProgress,before.dialogueProgress);assert.deepEqual(after.events,before.events);
  assert.equal(await page.evaluate(()=>moonAudioDiagnostics().desired),'station');assert.equal(await page.evaluate(()=>document.activeElement?.closest('.talk-panel')!==null),true);
  await page.screenshot({path:output+'/dialogue-preview-restored.png'});results.push({kind:'dialogue-preview-close',sameReplyAndNext:true,focusReturned:true,trackRestored:'station'});await context.close();
 }
 assert.deepEqual(errors,[]);assert.equal(createHash('sha256').update(await readFile(sourcePath)).digest('hex'),createHash('sha256').update(sourceBytes).digest('hex'));
 const report={passed:true,base,source:sourcePath,sourceSha256:createHash('sha256').update(sourceBytes).digest('hex'),fixtureChanges:'In isolated memory only: mode field, ending null, map spawn; A scene additionally removes A.light flags/ticket and light-1 work. Original 18 returns and route history remain.',results,errors};
 await writeFile(output+'/results.json',JSON.stringify(report,null,2)+'\n');console.log('Settings context regression: '+results.length+' passed');
}catch(error){await active?.screenshot({path:output+'/failure.png'}).catch(()=>{});await writeFile(output+'/results.json',JSON.stringify({passed:false,error:error.stack,results,errors},null,2)+'\n');throw error;}
finally{await browser.close();}
