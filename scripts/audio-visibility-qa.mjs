// Short native visibility test. Restores Chromium's ordinary backgrounding
// switches, without modifying document.hidden or dispatching synthetic events.
import {chromium} from '../.qa/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.env.GAME_URL||'http://127.0.0.1:5181',output=process.env.QA_OUTPUT||'evidence/audio/native-visibility';
const ignoreDefaultArgs=['--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding','--disable-background-timer-throttling'];
await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:false,ignoreDefaultArgs});
const context=await browser.newContext({viewport:{width:1365,height:1000},reducedMotion:'no-preference'}),page=await context.newPage();
const report={origin:base,browser:await browser.version(),headless:false,ignoreDefaultArgs,syntheticVisibility:false,hardwareVerified:false},errors=[];
page.on('pageerror',error=>errors.push(error.message));
const shot=()=>page.evaluate(()=>({hidden:document.hidden,visibility:document.visibilityState,video:{time:document.querySelector('#opening-movie').currentTime,paused:document.querySelector('#opening-movie').paused},audio:window.moonAudioDiagnostics()}));
try{
 await page.goto(base,{waitUntil:'networkidle'});await page.locator('#character-kiri').click();await page.locator('[data-cmd="start"]').click();
 await page.waitForFunction(()=>document.querySelector('#opening-movie')?.currentTime>1);report.before=await shot();
 const other=await context.newPage();await other.goto('about:blank');await other.bringToFront();await page.waitForTimeout(500);
 let hidden=await page.evaluate(()=>document.hidden),method='tab-switch',windowId;
 const cdp=await context.newCDPSession(page);
 if(!hidden){({windowId}=await cdp.send('Browser.getWindowForTarget'));await cdp.send('Browser.setWindowBounds',{windowId,bounds:{windowState:'minimized'}});await page.waitForTimeout(500);hidden=await page.evaluate(()=>document.hidden);method='native-window-minimize';}
 report.hiddenStart=await shot();await page.waitForTimeout(1400);report.hiddenEnd=await shot();report.method=method;
 if(hidden){
  assert.equal(report.hiddenStart.video.paused,true);assert.ok(report.hiddenStart.audio.decks.every(d=>d.paused));
  assert.ok(Math.abs(report.hiddenEnd.video.time-report.hiddenStart.video.time)<.15,'hidden video stopped');assert.ok(Math.abs(report.hiddenEnd.audio.currentTime-report.hiddenStart.audio.currentTime)<.15,'hidden music stopped');
 }
 if(windowId)await cdp.send('Browser.setWindowBounds',{windowId,bounds:{windowState:'normal'}});await page.bringToFront();await other.close();await page.waitForTimeout(1600);
 report.resumed=await shot();
 if(hidden){assert.equal(report.resumed.hidden,false);assert.equal(report.resumed.video.paused,false);assert.ok(report.resumed.video.time>report.hiddenEnd.video.time+.5);assert.ok(report.resumed.audio.currentTime>report.hiddenEnd.audio.currentTime+.5);assert.ok(Math.abs(report.resumed.audio.currentTime-report.resumed.video.time)<.5);}
 report.visibilityVerified=hidden;report.passed=hidden;report.errors=errors;
 if(!hidden)report.limitation='Chrome kept document.hidden false for both native tab activation and window minimize despite restored backgrounding switches. This environment cannot verify native background interruption.';
 assert.deepEqual(errors,[]);await page.screenshot({path:output+'/resumed.png'});await writeFile(output+'/results.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({visibilityVerified:hidden,method,output,videoTimes:[report.hiddenStart.video.time,report.hiddenEnd.video.time,report.resumed.video.time],audioTimes:[report.hiddenStart.audio.currentTime,report.hiddenEnd.audio.currentTime,report.resumed.audio.currentTime]}));
}catch(error){report.passed=false;report.error=error.stack;report.errors=errors;await writeFile(output+'/results.json',JSON.stringify(report,null,2)+'\n');throw error;}
finally{await browser.close();}
