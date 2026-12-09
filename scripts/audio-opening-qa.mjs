// Real-time opening playback through the normal UI. No seek, playback-rate
// override, state injection or existing browser profile is used.
import {chromium} from '../.qa/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.env.GAME_URL||'http://127.0.0.1:5181';
const output=process.env.QA_OUTPUT||'evidence/audio/natural-opening';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:false});
const context=await browser.newContext({viewport:{width:1365,height:1000},reducedMotion:'no-preference'});
const page=await context.newPage(),errors=[];
page.on('pageerror',error=>errors.push(error.message));
const report={origin:base,hero:'kiri',browser:await browser.version(),isolatedContext:true,headless:false,noFastForward:true,hardwareAudioVerified:false,physicalIPhoneVerified:false};
const snapshot=()=>page.evaluate(()=>({hidden:document.hidden,video:document.querySelector('#opening-movie')?{time:document.querySelector('#opening-movie').currentTime,paused:document.querySelector('#opening-movie').paused,duration:document.querySelector('#opening-movie').duration,rate:document.querySelector('#opening-movie').playbackRate}:null,audio:window.moonAudioDiagnostics()}));
try{
 await page.goto(base,{waitUntil:'networkidle'});await page.locator('#character-kiri').click();
 const started=Date.now();await page.locator('[data-cmd="start"]').click();
 await page.waitForFunction(()=>document.querySelector('#opening-movie')?.currentTime>1);
 await page.evaluate(()=>{window.openingQaTimes=[];const video=document.querySelector('#opening-movie');video.addEventListener('timeupdate',()=>window.openingQaTimes.push({wall:performance.now(),time:video.currentTime,rate:video.playbackRate}));});
 report.start=await snapshot();await page.screenshot({path:output+'/playing.png'});
 await page.waitForTimeout(3000);
 const background=await context.newPage();await background.goto('about:blank');await background.bringToFront();await page.waitForTimeout(300);
 let hidden=await page.evaluate(()=>document.hidden),method='tab-switch',windowId;
 const cdp=await context.newCDPSession(page);
 if(!hidden){
  // Some automation builds keep each target visible despite tab activation.
  // Minimize the actual isolated browser window; do not override document.hidden.
  ({windowId}=await cdp.send('Browser.getWindowForTarget'));
  await cdp.send('Browser.setWindowBounds',{windowId,bounds:{windowState:'minimized'}});await page.waitForTimeout(300);
  hidden=await page.evaluate(()=>document.hidden);method='native-window-minimize';
 }
 if(hidden){
  const heldStart=await snapshot();await page.waitForTimeout(1200);const heldEnd=await snapshot();
  assert.equal(heldStart.video.paused,true);
  assert.ok(Math.abs(heldStart.video.time-heldEnd.video.time)<.12,'real hidden tab pauses video playhead');
  assert.ok(Math.abs(heldStart.audio.currentTime-heldEnd.audio.currentTime)<.12,'real hidden tab pauses BGM playhead');
  assert.ok(heldEnd.audio.decks.every(deck=>deck.paused));
  report.visibility={verified:true,method,heldStart,heldEnd};
 }else report.visibility={verified:false,method,reason:'This automated Chrome kept document.hidden false for tab activation and window minimize; no synthetic visibility override was used.'};
 if(windowId)await cdp.send('Browser.setWindowBounds',{windowId,bounds:{windowState:'normal'}});
 await page.bringToFront();await background.close();await page.waitForFunction(()=>!document.hidden&&!document.querySelector('#opening-movie')?.paused);
 report.resumed=await snapshot();
 await page.locator('#world[data-ready="true"]').waitFor({timeout:85000});
 report.realElapsedMs=Date.now()-started;assert.ok(report.realElapsedMs>=65000,'66-second video completed in real time');
 const samples=await page.evaluate(()=>window.openingQaTimes);assert.ok(samples.length>30);assert.ok(Math.max(...samples.map(s=>s.time))>=65);assert.ok(samples.every(s=>s.rate===1));
 report.samples=samples;report.end=await snapshot();assert.equal(report.end.video,null);assert.equal(report.end.audio.desired,'station');
 const map=await page.locator('#world').getAttribute('data-map');assert.equal(map,'waiting-room');report.finalMap=map;
 await page.screenshot({path:output+'/natural-waiting-room.png',fullPage:true});assert.deepEqual(errors,[]);report.errors=errors;report.passed=true;
 await writeFile(output+'/results.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({passed:true,realElapsedMs:report.realElapsedMs,samples:samples.length,nativeVisibility:report.visibility.verified,finalMap:map,output}));
}catch(error){report.passed=false;report.error=error.stack;report.errors=errors;await page.screenshot({path:output+'/failure.png',fullPage:true}).catch(()=>{});await writeFile(output+'/results.json',JSON.stringify(report,null,2)+'\n');throw error;}
finally{await browser.close();}
