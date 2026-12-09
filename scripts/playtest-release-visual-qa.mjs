// Fresh normal-entry OP/layout checks plus explicitly labelled completed-save
// photography for six notebook chapter illustrations. Never uses a real profile.
import {chromium} from '../.qa/node_modules/playwright/index.mjs';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {MAPS} from '../public/village-world.js';
import {CHAPTER_ART} from '../public/chapter-art.js';

const base=process.env.GAME_URL||'http://127.0.0.1:5173',output=process.env.QA_OUTPUT||'evidence/playtest-release/mobile-cast/opening-notebook';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const results=[],errors=[],sizes=[[1365,768],[320,568],[390,844],[430,932]];
const selectedSizes=sizes.filter(([w])=>!process.env.QA_VIEWPORT_WIDTH||w===Number(process.env.QA_VIEWPORT_WIDTH));
const selectedHeroes=['kiri','asa'].filter(id=>!process.env.QA_HERO||id===process.env.QA_HERO);
assert.ok(selectedSizes.length&&selectedHeroes.length,'QA filters must select supported viewport and protagonist');
let page,scenario;
const cmd=(p,id)=>p.locator(`[data-cmd="${id}"]`).first();
const stateOf=(p,hero)=>p.evaluate(id=>JSON.parse(localStorage.getItem('moon-station:story:v3:'+id)),hero);
async function context(width,height,storageState){
 const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:width<600?2:1,isMobile:width<600,hasTouch:width<600,reducedMotion:'no-preference',storageState});
 page=await ctx.newPage();page.setDefaultTimeout(20000);
 page.on('pageerror',e=>errors.push({scenario,message:e.message}));page.on('response',r=>{if(r.status()>=400)errors.push({scenario,status:r.status(),url:r.url()});});
 return ctx;
}
async function layout(){const value=await page.evaluate(()=>({viewport:[innerWidth,innerHeight],document:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],font:document.fonts.check('16px MoonPOP')}));assert.ok(value.document[0]<=value.viewport[0],'no horizontal overflow');assert.equal(value.font,true);return value;}
async function screenshot(name){await page.screenshot({path:`${output}/${name}.png`,fullPage:true});}
async function field(){await page.locator('#world[data-ready="true"]').waitFor();}

try{
 for(const [width,height]of selectedSizes)for(const hero of selectedHeroes){
  scenario=`fresh-${hero}-${width}`;const ctx=await context(width,height);
  try{
   await page.goto(base);await page.locator('#character-'+hero).click();await cmd(page,'start').click();
   await page.waitForFunction(()=>{const v=document.querySelector('#opening-movie');return v&&v.readyState>=2&&!v.paused&&v.currentTime>.2;});
   const video=await page.locator('#opening-movie').evaluate(v=>({src:v.getAttribute('src'),width:v.videoWidth,height:v.videoHeight,duration:v.duration,time:v.currentTime}));
   assert.ok(video.src.endsWith(`opening-${hero}${height>width?'-portrait':''}.mp4`));assert.equal(video.duration,66);assert.deepEqual([video.width,video.height],height>width?[720,1280]:[1280,720]);
   await cmd(page,'pause-opening').click();await page.waitForTimeout(100);const before=await page.locator('#opening-movie').evaluate(v=>v.currentTime);await page.waitForTimeout(350);const paused=await page.locator('#opening-movie').evaluate(v=>({paused:v.paused,time:v.currentTime}));assert.equal(paused.paused,true);assert.ok(Math.abs(paused.time-before)<.08);
   await layout();await screenshot(scenario+'-opening-paused');
   await cmd(page,'full-opening').click();assert.ok(await page.locator('.opening-transcript p').count()>=6);await layout();await screenshot(scenario+'-opening-full');
   await cmd(page,'movie-opening').click();await page.waitForFunction(()=>{const v=document.querySelector('#opening-movie');return v&&v.readyState>=2&&!v.paused;});
   await cmd(page,'begin').click();await field();
   const npcs=await page.locator('#world').evaluate(c=>Object.keys(JSON.parse(c.dataset.npcs)));assert.deepEqual(npcs,['chiyo']);
   await page.locator('.chapter-arrival [data-chapter-art="1"] img').waitFor();
   const arrivalButton=await page.locator('.chapter-arrival button').evaluate(button=>{const s=getComputedStyle(button),luminance=c=>{const v=c.match(/[\d.]+/g).slice(0,3).map(Number).map(n=>{n/=255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;});return .2126*v[0]+.7152*v[1]+.0722*v[2];},a=luminance(s.color),b=luminance(s.backgroundColor);return {color:s.color,background:s.backgroundColor,contrast:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};});
   assert.ok(arrivalButton.contrast>=4.5,'arrival acknowledgement text contrast');
   assert.equal(await page.locator('[role="dialog"]').count(),0,'arrival card does not block walking');
   await cmd(page,'hint').click();assert.equal((await stateOf(page,hero)).hints.remaining,2);await cmd(page,'hint').click();assert.equal((await stateOf(page,hero)).hints.remaining,2);
   await field();await screenshot(scenario+'-arrival-hint');await cmd(page,'save').click();const saved=await stateOf(page,hero);assert.ok(saved.manualSavedAt);
   await cmd(page,'title').click();await page.locator('#character-'+hero).click();await cmd(page,'start').click();await field();const resumed=await stateOf(page,hero);assert.equal(resumed.manualSavedAt,saved.manualSavedAt);assert.deepEqual(resumed.hints,saved.hints);
   await cmd(page,'notebook').click();await page.locator('.notebook [data-chapter-art="1"] img').waitFor();await layout();await screenshot(scenario+'-notebook');
   results.push({scenario,width,height,hero,passed:true,video,pause:true,fullText:true,resumeVideo:true,skip:true,onlyChiyo:true,arrivalNonModal:true,arrivalButton,hint:[3,2,2],manualSaveResume:true,chapterOneNotebook:true});console.log('PASS '+scenario);
  }finally{await ctx.close();}
 }
 const sourceFile=process.env.QA_COMPLETED_SAVE||'evidence/story/kiri-A-save.json',original=await readFile(sourceFile),completed=JSON.parse(original.toString());
 assert.equal(completed.resolved.length,18,'captured completed source');const sourceSha256=createHash('sha256').update(original).digest('hex');
 for(const [width,height]of selectedSizes){
  scenario=`notebook-six-${width}`;const state=structuredClone(completed);Object.assign(state,{mode:'field',chapter:6,position:{mapId:'chapter6',...MAPS.chapter6.spawn},activeNpc:null,npcRuntime:{},readyReturns:[]});
  const fixture={cookies:[],origins:[{origin:new URL(base).origin,localStorage:[{name:'moon-station:story:v3:kiri',value:JSON.stringify(state)}]}]};
  await writeFile(`${output}/notebook-six-${width}-photography-fixture.json`,JSON.stringify({scope:'Previously captured A completion relocated only for current notebook photography; not a new playthrough.',sourceFile,sourceSha256,storageState:fixture},null,2)+'\n');
  const ctx=await context(width,height,fixture);
  try{
   await page.goto(base);await page.locator('#character-kiri').click();await cmd(page,'start').click();await field();await cmd(page,'notebook').click();
   const chapters=[];for(let n=1;n<=6;n++){
    await page.locator(`[data-cmd="book-chapter"][data-chapter="${n}"]`).click();const img=page.locator(`.notebook [data-chapter-art="${n}"] img`);await img.evaluate(async i=>i.decode());
    const art=await img.evaluate(i=>({src:i.getAttribute('src'),width:i.naturalWidth,height:i.naturalHeight,alt:i.alt}));assert.equal(art.src,CHAPTER_ART[n-1].src);assert.deepEqual([art.width,art.height],[1008,500]);assert.ok(art.alt.length>10);
    await img.scrollIntoViewIfNeeded();await layout();await screenshot(`${scenario}-chapter-${n}`);chapters.push({chapter:n,...art});
   }
   const after=await stateOf(page,'kiri');assert.deepEqual(after.events,completed.events);assert.deepEqual(after.resolved,completed.resolved);
   results.push({scenario,width,height,passed:true,sourceFile,sourceSha256,scope:'Completed-save photography fixture; six UI tabs and current image decoding.',chapters});console.log('PASS '+scenario);
  }finally{await ctx.close();}
 }
 assert.deepEqual(await readFile(sourceFile),original,'historical source save remains unchanged');assert.deepEqual(errors,[]);
 await writeFile(`${output}/results.json`,JSON.stringify({passed:true,browser:browser.version(),base,results,errors,notTested:['Physical iPhone','Safari','VoiceOver']},null,2)+'\n');
}catch(error){if(page&&!page.isClosed())await screenshot('failure').catch(()=>{});await writeFile(`${output}/results.json`,JSON.stringify({passed:false,scenario,error:String(error.stack||error),results,errors},null,2)+'\n');throw error;}finally{await browser.close();}
