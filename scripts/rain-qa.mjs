import {chromium} from '../.qa/node_modules/playwright/index.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const f=JSON.parse(await readFile('tests/fixtures/legacy/complete.json','utf8'));
const storageState={cookies:[],origins:[{origin:f.origin,localStorage:Object.entries(f.storage).map(([name,value])=>({name,value}))}]};
await mkdir('evidence/rain',{recursive:true});let page;const results=[],errors=[];
async function walk(id,map){await page.locator('.travel-assist').evaluate(el=>el.open=true);const label=(await page.locator(`[data-target="${id}"]`).innerText()).slice(0,-1);await page.locator(`[data-target="${id}"]`).click();if(map)await page.waitForFunction(map=>document.querySelector('#world')?.dataset.map===map,map,{timeout:20000});else await page.waitForFunction(name=>document.querySelector('#field-interact')?.textContent.includes(name),label,{timeout:20000});}
const click=cmd=>page.locator(`[data-cmd="${cmd}"]`).first().click();
async function visit(id){await walk(id);await click('interact');await page.locator('.talk-panel').waitFor();}
try{
 for(const player of ['kiri','asa']){
  const context=await browser.newContext({storageState,viewport:{width:1365,height:960}});page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:5173/');await page.locator(`#character-${player}`).click();await click('start');
  const read=()=>page.evaluate(id=>JSON.parse(localStorage.getItem('moon-station:rpg:v2:'+id)),player),before=(await read()).appraisal;
  await walk('to-platform','platform');await walk('journey-rain');await click('interact');await page.waitForFunction(()=>document.querySelector('#world')?.dataset.map==='rain-street');await page.waitForFunction(()=>document.querySelector('#world')?.dataset.ready==='true');
  await page.screenshot({path:`evidence/rain/${player}-arrival.png`,fullPage:true});
  await visit('rain-fumi');await page.screenshot({path:`evidence/rain/${player}-fumi.png`,fullPage:true});await click('close-talk');
  await visit('rain-low');await click('close-talk');
  await page.locator('#world').focus();await page.keyboard.down('ArrowRight');await page.waitForTimeout(1000);await page.keyboard.up('ArrowRight');assert.ok(+(await page.locator('#world').getAttribute('data-x'))<500);await page.screenshot({path:`evidence/rain/${player}-closed-bridge.png`,fullPage:true});
  await page.evaluate(()=>{window.__rainTrace=[];window.__rainTimer=setInterval(()=>{const c=document.querySelector('#world');if(c?.dataset.map==='rain-street')window.__rainTrace.push({x:+c.dataset.x,y:+c.dataset.y});},50);});
  await visit('rain-high');await click('close-talk');await page.screenshot({path:`evidence/rain/${player}-high-bridge.png`,fullPage:true});
  await visit('rain-level');await click('close-talk');await visit('rain-yoshi');await click('close-talk');
  const trace=await page.evaluate(()=>{clearInterval(window.__rainTimer);return window.__rainTrace;});const river=trace.filter(p=>p.x>600&&p.x<1100);assert.ok(river.length>5);assert.ok(river.every(p=>p.y>300&&p.y<450));await writeFile(`evidence/rain/${player}-bridge-path.json`,JSON.stringify(trace));
  await page.reload();await page.locator(`#character-${player}`).click();await click('start');assert.equal((await read()).position.mapId,'rain-street');
  await visit('rain-nono');await click('close-talk');
  const s=await read();assert.equal(s.flags.filter(x=>x.startsWith('rain-')).length,6);assert.deepEqual(s.appraisal,before);
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:`evidence/rain/${player}-390.png`,fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await walk('rain-exit');await click('interact');await page.waitForFunction(()=>document.querySelector('#world')?.dataset.map==='platform');assert.deepEqual((await read()).appraisal,before);
  const legacy=await page.evaluate(()=>Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.startsWith('moon-station:v1:'))));assert.deepEqual(legacy,f.storage);
  results.push(`${player}: departed from completed legacy slot, talked to all three residents, low bridge blocked, high bridge crossed, water level inspected, reloaded on right bank, returned to station one with rewards unchanged`);
  await context.close();
 }
 assert.deepEqual(errors,[]);await writeFile('evidence/rain/results.json',JSON.stringify({browser:await browser.version(),results,errors},null,2));console.log(results);
}catch(error){if(page&&!page.isClosed()){await page.screenshot({path:'evidence/rain/failure.png',fullPage:true});console.error(await page.locator('#world').evaluate(el=>({...el.dataset})).catch(()=>null));console.error(await page.locator('body').innerText());}throw error;}finally{await browser.close();}
