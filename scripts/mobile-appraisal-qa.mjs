import {chromium} from '../.qa/node_modules/playwright/index.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const results=[];let activePage,currentCase;await mkdir('evidence/mobile-appraisal',{recursive:true});
try{
 for(const width of [320,390,430])for(const scene of ['bell','glove','timetable']){
  let storageState;
  if(scene==='bell')storageState=JSON.parse(await readFile('evidence/baseline/legacy-browser-partial.json','utf8'));
  else {const f=JSON.parse(await readFile(`tests/fixtures/legacy/partial-${scene}.json`,'utf8'));storageState={cookies:[],origins:[{origin:f.origin,localStorage:Object.entries(f.storage).map(([name,value])=>({name,value}))}]};}
  const context=await browser.newContext({storageState,viewport:{width,height:844},isMobile:true,hasTouch:true}),page=await context.newPage();activePage=page;currentCase={width,scene};
  const player=scene==='timetable'?'asa':'kiri';
  await page.goto('http://127.0.0.1:5173/');await page.locator(`#character-${player}`).tap();await page.locator('[data-cmd=start]').tap();await page.locator('.desk').waitFor();
  if(scene==='glove'){await page.locator('[data-cmd=overlay-source]').tap();await page.locator('[data-cmd=anchor]').tap();await page.locator('#pin-glove_a-matching_gap').tap();}
  if(scene==='timetable'){await page.locator('#item-table_a').tap();await page.locator('#observe-unfold').tap();for(const kind of ['depart','arrive']){await page.locator(`#source-${kind}`).tap();await page.locator(`#time-up_1-${kind}`).tap();}for(const clue of ['depart_stamp','arrival_note'])await page.locator(`#pin-up_1-${clue}`).tap();}
  await page.locator('[data-cmd=place]').first().tap();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  if(width===390)await page.screenshot({path:`evidence/mobile-appraisal/${scene}-390.png`,fullPage:true});
  await page.locator('#stamp').tap();await page.locator('.returned-seal').waitFor();results.push({width,scene,passed:true,input:'Chrome emulated touch and document scrolling'});await context.close();
 }
 await writeFile('evidence/mobile-appraisal/results.json',JSON.stringify({browser:await browser.version(),results,notTested:'Physical iPhone Safari/VoiceOver'},null,2));console.log(results);
}catch(error){console.error(currentCase);if(activePage&&!activePage.isClosed()){await activePage.screenshot({path:'evidence/mobile-appraisal/failure.png',fullPage:true});console.error(await activePage.locator('body').innerText());}throw error;}finally{await browser.close();}
