// Real file:// smoke of the generated CURRENT game. Persistent profiles here
// are newly created under .qa; ordinary browser profiles are never opened.
import {chromium} from '../.qa/node_modules/playwright/index.mjs';
import {buildOffline} from './build-offline.mjs';
import {mkdtemp,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const built=await buildOffline(),url=pathToFileURL(built.outputFile).href,output=process.env.QA_OUTPUT||'evidence/audio';await mkdir(output,{recursive:true});await mkdir('.qa',{recursive:true});
const profile=await mkdtemp(path.resolve('.qa/offline-smoke-')),results=[],errors=[],cancelledMediaRequests=[];
let nativeAudioCapture;
let context,page,stage='first-start';
const launch=async()=>{
 context=await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,viewport:{width:1365,height:1000},deviceScaleFactor:1});
 page=await context.newPage();page.setDefaultTimeout(20000);page.on('pageerror',error=>errors.push({stage,type:'pageerror',message:error.message}));page.on('requestfailed',r=>{const entry={stage,type:'requestfailed',url:r.url(),message:r.failure()?.errorText};if(entry.message==='net::ERR_ABORTED'&&/\.(mp3|mp4)(?:[?#]|$)/i.test(entry.url))cancelledMediaRequests.push(entry);else errors.push(entry);});
 await page.goto(url,{waitUntil:'networkidle'});await page.locator('#character-kiri').waitFor();
};
const cmd=name=>page.locator(`[data-cmd="${name}"]`).first();
const slot=hero=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),`moon-station:story:v3:${hero}`);
const diagnostics=()=>page.evaluate(()=>window.moonAudioDiagnostics());
async function captureNativeAudio(){
 return page.evaluate(async()=>{
  const media=[...document.querySelectorAll('audio')].find(a=>a.dataset.music==='opening'&&!a.paused);
  const before={time:media.currentTime,volume:media.volume,muted:media.muted,error:media.error?.code||null};
  let stream,context,source;const samples=[];
  try{
   if(typeof media.captureStream!=='function')return {supported:false,reason:'HTMLMediaElement.captureStream unavailable',before};
   stream=media.captureStream();context=new AudioContext();await context.resume();source=context.createMediaStreamSource(stream);const analyser=context.createAnalyser();analyser.fftSize=2048;source.connect(analyser);
   // This duplicate stream is deliberately NOT connected to a destination.
   // Native media output remains the production path; no createMediaElementSource is used.
   const buffer=new Float32Array(analyser.fftSize),started=performance.now();
   while(performance.now()-started<10000){await new Promise(resolve=>setTimeout(resolve,100));analyser.getFloatTimeDomainData(buffer);samples.push(Math.sqrt(buffer.reduce((sum,value)=>sum+value*value,0)/buffer.length));}
   return {supported:true,method:'captureStream duplicate -> MediaStreamSource -> unconnected AnalyserNode',seconds:(performance.now()-started)/1000,samples:samples.length,maxRms:Math.max(...samples),nonzeroSamples:samples.filter(n=>n>1e-6).length,tracks:stream.getAudioTracks().map(t=>({kind:t.kind,readyState:t.readyState,muted:t.muted})),before,after:{time:media.currentTime,volume:media.volume,muted:media.muted,error:media.error?.code||null},productionAudioContext:window.moonAudioDiagnostics().contextState};
  }catch(error){return {supported:false,name:error.name,reason:error.message,before,after:{time:media.currentTime,error:media.error?.code||null}};}
  finally{source?.disconnect();stream?.getTracks().forEach(t=>t.stop());if(context)await context.close();}
 });
}
async function movie(hero){
 await page.locator(`#character-${hero}`).click();await cmd('start').click();await page.locator('#opening-movie').waitFor();
 await page.waitForFunction(()=>document.querySelector('#opening-movie')?.currentTime>.5&&window.moonAudioDiagnostics().currentTime>.2);
 const media=await page.evaluate(()=>{const v=document.querySelector('#opening-movie');return {src:v.currentSrc,duration:v.duration,time:v.currentTime,muted:v.muted,error:v.error?.code||null,audio:[...document.querySelectorAll('audio')].filter(a=>a.dataset.music==='opening').map(a=>({src:a.currentSrc,time:a.currentTime,volume:a.volume,error:a.error?.code||null}))};});
 assert.ok(media.duration>=65&&media.duration<=67);assert.equal(media.muted,true);assert.equal(media.error,null);assert.equal(media.audio.length,1);assert.ok(media.audio[0].src.includes('/public/audio/bgm/opening.mp3'));assert.ok(media.audio[0].volume>0);
 await cmd('pause-opening').click();const held=await page.locator('#opening-movie').evaluate(v=>({paused:v.paused,time:v.currentTime}));await page.waitForTimeout(200);assert.equal(held.paused,true);assert.ok(Math.abs(await page.locator('#opening-movie').evaluate(v=>v.currentTime)-held.time)<.08);assert.ok((await diagnostics()).decks.every(d=>d.paused));
 await cmd('pause-opening').click();await page.waitForFunction(t=>document.querySelector('#opening-movie').currentTime>t+.2,held.time);
 if(hero==='kiri')nativeAudioCapture=await captureNativeAudio();
 await page.screenshot({path:`${output}/offline-${hero}-movie.png`,fullPage:true});await cmd('begin').click();await page.locator('#world[data-ready="true"]').waitFor();
 await page.waitForFunction(()=>window.moonAudioDiagnostics().desired==='station'&&window.moonAudioDiagnostics().decks.some(d=>d.id==='station'&&!d.paused));
 assert.equal(await page.locator('#world').getAttribute('data-map'),'waiting-room');assert.equal(await page.evaluate(()=>document.fonts.check('16px MoonPOP')),true);
 results.push({scenario:`file-movie-${hero}`,passed:true,media,pausedTogether:true,resumed:true,waitingRoom:true,fontLoaded:true,nativeAudioContext:(await diagnostics()).contextState});
}
try{
 await launch();assert.equal((await diagnostics()).unlocked,false);assert.equal(await page.locator('audio').evaluateAll(nodes=>nodes.some(a=>!a.paused)),false);
 await movie('kiri');await page.locator('#world').focus();await page.keyboard.down('ArrowRight');await page.waitForTimeout(160);await page.keyboard.up('ArrowRight');
 await cmd('save').click();const saved=await slot('kiri');assert.ok(saved.manualSavedAt);
 await cmd('settings').click();await page.locator('[data-cmd="settings-page"][data-page="audio"]').click();const slider=page.locator('[data-audio="bgmVolume"]');await slider.focus();await page.keyboard.press('Home');for(let i=0;i<37;i++)await page.keyboard.press('ArrowRight');
 const soundSettings=await page.evaluate(()=>JSON.parse(localStorage.getItem('moon-station:audio:v1')));assert.equal(soundSettings.bgmVolume,.37);await cmd('close-settings').click();await page.screenshot({path:`${output}/offline-kiri-waiting-room.png`,fullPage:true});
 await context.close();context=null;stage='new-browser-process';await launch();
 assert.equal((await diagnostics()).unlocked,false);assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('moon-station:audio:v1'))),soundSettings);
 await page.locator('#character-kiri').click();await cmd('start').click();await page.locator('#world[data-ready="true"]').waitFor();const resumed=await slot('kiri');assert.deepEqual(resumed.position,saved.position);assert.equal(resumed.manualSavedAt,saved.manualSavedAt);assert.deepEqual(resumed.events,saved.events);
 results.push({scenario:'file-save-new-process',passed:true,position:resumed.position,manualSavedAt:resumed.manualSavedAt,audioSettings:soundSettings,gameSaveIndependentOfAudio:true});
 await cmd('title').click();stage='asa-first-start';await movie('asa');await cmd('save').click();const asa=await slot('asa'),kiri=await slot('kiri');assert.equal(asa.playerId,'asa');assert.deepEqual(kiri.position,saved.position);assert.equal(kiri.manualSavedAt,saved.manualSavedAt);
 results.push({scenario:'file-independent-protagonists',passed:true,kiriManualSavedAt:kiri.manualSavedAt,asaManualSavedAt:asa.manualSavedAt});
 assert.deepEqual(errors,[]);const finalDiagnostics=await diagnostics();assert.deepEqual(finalDiagnostics.errors,[]);
 await writeFile(`${output}/offline-results.json`,JSON.stringify({passed:true,url,build:{entry:built.entry,modules:built.modules,jsonFiles:built.jsonFiles,bytes:built.bytes,sha256:createHash('sha256').update(built.html).digest('hex')},results,errors,cancelledMediaRequests,nativeAudioCapture,scope:'Real direct-file launch in a fresh isolated persistent Chrome profile. Reopened a new browser process for storage verification. Movie playback was sampled and paused/resumed, not watched for all 66 seconds. Media ERR_ABORTED cancellations caused by track changes/skips are preserved separately from failures.',notMeasured:['Physical speaker output','Physical iPhone','iOS Safari',...(!nativeAudioCapture?.supported?['Native PCM amplitude (capture unavailable)']:[])]},null,2));console.log('PASS offline current-game smoke: '+results.length+' scenarios');
}catch(error){await page?.screenshot({path:`${output}/offline-failure.png`,fullPage:true}).catch(()=>{});await writeFile(`${output}/offline-results.json`,JSON.stringify({passed:false,stage,error:String(error.stack||error).slice(0,12000),results,errors,cancelledMediaRequests,nativeAudioCapture},null,2));console.error(String(error.stack||error).slice(0,4000));process.exitCode=1;}finally{await context?.close();}
