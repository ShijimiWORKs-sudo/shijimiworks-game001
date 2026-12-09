// Targeted orientation lifecycle checks. The conversation is fresh; the final
// light puzzle uses a labelled real completed save, relocated in an isolated profile.
import {chromium} from '../.qa/node_modules/playwright/index.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {MAPS} from '../public/village-world.js';

const base=process.env.GAME_URL||'http://127.0.0.1:5173/';
const output=process.env.QA_OUTPUT||`evidence/landscape-only/orientation-state-${Date.now()}`;
await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const landscape={width:844,height:390},portrait={width:390,height:844},results=[],errors=[];
let context,page,stage='start';
const cmd=(name,extra='')=>page.locator(`[data-cmd="${name}"]${extra}`).first();
const click=(name,extra='')=>cmd(name,extra).click();
const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('moon-station:story:v3:kiri')));
const ready=()=>page.locator('#world[data-ready="true"]').waitFor();
const stamp=()=>page.evaluate(()=>performance.now());
const shot=name=>page.screenshot({path:`${output}/${name}.png`});
const facts=s=>({events:s.events,heard:s.heard,resolved:s.resolved,hints:s.hints,position:s.position,npcRuntime:s.npcRuntime,dialogueProgress:s.dialogueProgress,appraisalWork:s.appraisalWork,puzzleWork:s.puzzleWork});
async function launch(fixture){
 context=await browser.newContext({viewport:landscape,isMobile:true,hasTouch:true,deviceScaleFactor:2,
  ...(fixture?{storageState:{cookies:[],origins:[{origin:new URL(base).origin,localStorage:[{name:'moon-station:story:v3:kiri',value:JSON.stringify(fixture)}]}]}}:{})});
 page=await context.newPage();page.setDefaultTimeout(15000);
 page.on('pageerror',e=>errors.push({stage,message:e.message}));page.on('response',r=>{if(r.status()>=400)errors.push({stage,status:r.status(),url:r.url()});});
 await page.goto(base);await page.locator('#character-kiri').click();await click('start');
}
async function use(id){
 await ready();const assist=page.locator('.travel-assist');if(!await assist.evaluate(e=>e.open))await assist.locator('summary').click();
 await click('walk-to',`[data-target="${id}"]`);await page.waitForFunction(id=>document.querySelector('#field-interact')?.dataset.target===id&&document.querySelector('#world')?.dataset.moving==='false',id,{timeout:25000});await click('interact');
}
async function turnPortrait(){
 await page.setViewportSize(portrait);await page.locator('#orientation-gate').waitFor();
 await page.waitForFunction(()=>document.querySelector('#app')?.dataset.orientation==='portrait');
 assert.equal(await page.locator('.village-shell:visible,.talk-backdrop:visible,.dialog-backdrop:visible,#world:visible').count(),0);
 assert.ok(await page.locator('.village-shell').evaluate(e=>e.inert));
 const audio=await page.evaluate(()=>moonAudioDiagnostics());assert.ok(audio.suspended.includes('orientation'));assert.ok(audio.decks.every(d=>d.paused));
}
async function turnLandscape(){await page.setViewportSize(landscape);await page.locator('#orientation-gate').waitFor({state:'hidden'});await page.waitForFunction(()=>document.querySelector('#app')?.dataset.orientation==='landscape');}
try{
 stage='same-question-focus';await launch();await page.locator('#opening-movie').waitFor();await click('begin');await use('npc-chiyo');
 const small=cmd('question','[data-choice="waiting"]');await small.focus();
 const focusBefore=await small.evaluate(e=>({...e.dataset})),before=facts(await saved());
 await turnPortrait();const held=facts(await saved());await page.waitForTimeout(2200);assert.deepEqual(facts(await saved()),held);await shot('conversation-portrait-held');
 await turnLandscape();await page.locator('.talk-panel').waitFor();const focusAfter=await page.evaluate(()=>({...document.activeElement.dataset}));
 assert.deepEqual(focusAfter,focusBefore);assert.deepEqual((await saved()).events,before.events);assert.deepEqual((await saved()).heard,[]);
 await page.keyboard.press('Enter');await page.locator('.question-echo').waitFor();assert.deepEqual((await saved()).heard,[],'restored small-talk focus does not accidentally ask the first main question');await shot('conversation-landscape-restored');
 results.push({scenario:'same-question-focus',passed:true,entry:'Fresh Kiri, real walk to Chiyo',playViewport:landscape,pausedViewport:portrait,focusBefore,focusAfter,portraitHoldMs:2200,heardStillEmpty:true});await context.close();context=null;

 const fixturePath='evidence/playtest-release/story/kiri-A-save.json';
 const fixture=JSON.parse(await readFile(fixturePath,'utf8'));fixture.mode='field';fixture.ending=null;fixture.chapter=6;fixture.position={mapId:'ending-a',...MAPS['ending-a'].spawn};fixture.flags=fixture.flags.filter(flag=>!/^A\.light/.test(flag));fixture.puzzleWork['light-1']={};fixture.puzzleWork['light-2']={};
 stage='light-reply-orientation';await launch(fixture);await ready();await use('light-1');
 const started=await stamp();await click('look-reply');await page.waitForTimeout(450);await turnPortrait();const paused=await stamp(),waitBefore=(await saved()).puzzleWork['light-1'];
 assert.equal(waitBefore.waiting,true);assert.ok(!waitBefore.reply);await page.waitForTimeout(2300);assert.deepEqual((await saved()).puzzleWork['light-1'],waitBefore);await shot('reply-portrait-still-waiting');
 await turnLandscape();const resumed=await stamp();assert.ok(!(await saved()).puzzleWork['light-1'].reply);await page.waitForTimeout(200);assert.ok(!(await saved()).puzzleWork['light-1'].reply);
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('moon-station:story:v3:kiri')).puzzleWork['light-1']?.reply===true);const finished=await stamp(),activeMs=paused-started+finished-resumed;
 assert.ok(activeMs>=1700&&activeMs<2250,`remaining active time, not a restarted 1800ms: ${activeMs}`);assert.equal((await saved()).puzzleWork['light-1'].waiting,false);await shot('reply-landscape-ready');
 results.push({scenario:'reply-orientation-remaining-time',passed:true,fixture:fixturePath,relocation:'Ending A start; A light flags and light-1/2 puzzle work cleared, in isolated storage only',playViewport:landscape,pausedViewport:portrait,portraitHoldMs:2300,activeBeforePauseMs:paused-started,resumeToReplyMs:finished-resumed,totalObservedActiveMs:activeMs});

 stage='light-reply-settings';await click('send-light');await use('light-2');const settingsStarted=await stamp();await click('look-reply');await page.waitForTimeout(400);await page.locator('.village-modal [data-cmd="settings"]').click();const settingsPaused=await stamp();
 await page.waitForTimeout(2200);const during=(await saved()).puzzleWork['light-2'];assert.equal(during.waiting,true);assert.ok(!during.reply);await shot('reply-settings-held');
 await click('close-settings');const settingsResumed=await stamp();assert.ok(!(await saved()).puzzleWork['light-2'].reply);
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('moon-station:story:v3:kiri')).puzzleWork['light-2']?.reply===true);const settingsFinished=await stamp();
 const settingsActive=settingsPaused-settingsStarted+settingsFinished-settingsResumed;assert.ok(settingsActive>=1700&&settingsActive<2250,`settings leaves only remaining time: ${settingsActive}`);
 results.push({scenario:'reply-settings-remaining-time',passed:true,settingsHoldMs:2200,totalObservedActiveMs:settingsActive});
 assert.deepEqual(errors,[]);await writeFile(`${output}/results.json`,JSON.stringify({passed:true,base,results,errors,notVerified:['Physical iPhone/iOS Safari rotation','Native browser background visibility']},null,2));console.log('PASS orientation lifecycle: '+results.length+' scenarios');
}catch(error){await shot('failure').catch(()=>{});await writeFile(`${output}/results.json`,JSON.stringify({passed:false,base,stage,error:String(error.stack),results,errors},null,2));console.error(error);process.exitCode=1;}
finally{await context?.close();await browser.close();}
