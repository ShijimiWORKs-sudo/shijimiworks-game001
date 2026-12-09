// Fault/visibility injection is explicit. These are deterministic browser
// integration checks, not claims about real OS tab visibility or iPhone sleep.
import {chromium} from '../.qa/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.env.GAME_URL||'http://127.0.0.1:5173',output=process.env.QA_OUTPUT||'evidence/audio';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const results=[];
try{
 const ctx=await browser.newContext(),p=await ctx.newPage();await p.goto(base);await p.locator('#character-kiri').click();await p.locator('[data-cmd=start]').click();await p.waitForFunction(()=>document.querySelector('video')?.currentTime>1);
 const sample=()=>p.evaluate(()=>({audio:moonAudioDiagnostics(),video:{time:document.querySelector('video').currentTime,paused:document.querySelector('video').paused}}));
 await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));});const held=await sample();await p.waitForTimeout(450);const still=await sample();assert.ok(still.video.paused);assert.equal(still.video.time,held.video.time);assert.equal(still.audio.currentTime,held.audio.currentTime);assert.ok(still.audio.suspended.includes('hidden'));
 await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});document.dispatchEvent(new Event('visibilitychange'));});await p.waitForFunction(t=>document.querySelector('video').currentTime>t+.3,held.video.time);const resumed=await sample();assert.ok(resumed.audio.currentTime>held.audio.currentTime);await p.evaluate(()=>delete document.hidden);results.push({kind:'injected-visibility-event',held,still,resumed,nativeOSVerified:false});
 await p.locator('[data-cmd="settings"]').click();await p.locator('[data-cmd="settings-page"][data-page="audio"]').click();
 await p.waitForFunction(()=>document.querySelector('video').readyState>=1);const settingsHeld=await sample();
 await p.locator('.soundtrack summary').click();await p.locator('#music-track').selectOption('home-bakery');await p.locator('[data-cmd="preview-music"]').click();
 await p.waitForFunction(()=>{const a=moonAudioDiagnostics();return a.desired==='home-bakery'&&a.decks.some(d=>d.id==='home-bakery'&&!d.paused&&d.level>.7);});
 const preview=await sample();assert.equal(preview.video.paused,true);assert.equal(preview.video.time,settingsHeld.video.time);assert.ok(!preview.audio.suspended.includes('opening-paused'));assert.ok(!preview.audio.suspended.includes('opening-buffer'));
 await p.locator('[data-cmd="settings-menu"]').click();const menu=await sample();assert.equal(menu.audio.desired,'opening');assert.ok(menu.audio.suspended.includes('opening-paused'));
 await p.locator('[data-cmd="close-settings"]').click();await p.waitForFunction(t=>document.querySelector('video').currentTime>t+.3,settingsHeld.video.time);const closed=await sample();assert.equal(closed.audio.desired,'opening');assert.ok(Math.abs(closed.audio.currentTime-closed.video.time)<.5);
 results.push({kind:'opening-settings-preview-back-close',settingsHeld,preview,menu,closed});
 await p.locator('[data-cmd=begin]').click();await p.locator('#world[data-ready=true]').waitFor();await p.locator('[data-cmd=settings]').click();await p.locator('[data-cmd="settings-page"][data-page="audio"]').click();await p.evaluate(()=>{const real=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='moon-station:audio:v1')throw Error('QA storage failure');return real.call(this,k,v);};});await p.locator('[data-audio=bgmVolume]').fill('33');assert.match(await p.locator('#audio-notice').innerText(),/保存できません/);await p.screenshot({path:output+'/settings-save-failure.png'});results.push({kind:'injected-audio-settings-write-failure',visible:true});await ctx.close();
 const broken=await browser.newContext();await broken.route('**/audio/bgm/title.mp3',r=>r.abort('failed'));const q=await broken.newPage();await q.goto(base);await q.locator('#character-asa').click();await q.waitForFunction(()=>document.querySelector('#audio-global-notice').textContent.includes('/audio/bgm/title.mp3'));await q.locator('[data-cmd=start]').click();await q.locator('[data-cmd=begin]').click();await q.locator('#world[data-ready=true]').waitFor();await q.waitForFunction(()=>moonAudioDiagnostics().desired==='station'&&moonAudioDiagnostics().decks.some(d=>d.id==='station'&&!d.paused&&d.currentTime>.2));results.push({kind:'injected-missing-title-mp3',filenameShown:true,gameContinues:true});await broken.close();
 await writeFile(output+'/edge-results.json',JSON.stringify({results,passed:true},null,2));console.log('Audio edge integration: '+results.length+' passed');
}finally{await browser.close();}
