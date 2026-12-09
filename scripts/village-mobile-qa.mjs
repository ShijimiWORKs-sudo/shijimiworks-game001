// Isolated Chromium touch/layout and legacy migration checks through the normal
// game entry. No developer progress controls or real Chrome profile are used.
// Chromium emulation is not an iPhone / Safari / VoiceOver device test.
import {chromium} from '../.qa/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {loadRpgSlot,rpgSlotKey} from '../public/rpg-state.js';
import {NPC_ATLAS} from '../public/assets/village/atlas.js';

const base=process.env.GAME_URL||'http://127.0.0.1:5173';
const origin=new URL(base).origin;
const output=process.env.QA_OUTPUT||'evidence/village-mobile';
const slotKey=id=>`moon-station:story:v3:${id}`;
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const results=[],resourceChecks=[],errors=[];
let activePage,currentScenario;
await mkdir(output,{recursive:true});
const unwrap=raw=>raw?.state||raw?.data||raw;
const stateOf=async(page,id='kiri')=>unwrap(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),slotKey(id)));
const foot=page=>page.locator('#world').evaluate(el=>({mapId:el.dataset.map,x:Number(el.dataset.x),y:Number(el.dataset.y),direction:el.dataset.direction,moving:el.dataset.moving}));
const xy=value=>({mapId:value.mapId,x:value.x,y:value.y});
const screenshot=(page,name)=>page.screenshot({path:`${output}/${name}.png`,fullPage:true});
const command=(page,cmd)=>page.locator(`[data-cmd="${cmd}"]`).first();
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function contextFor(width,height,storageState){
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'reduce',storageState});
  const page=await context.newPage();activePage=page;
  page.setDefaultTimeout(15000);
  page.on('pageerror',error=>errors.push({scenario:currentScenario,type:'pageerror',message:error.message}));
  page.on('console',message=>{if(message.type()==='error')errors.push({scenario:currentScenario,type:'console',message:message.text()});});
  return {context,page};
}
async function enter(page,id='kiri'){
  await page.goto(base,{waitUntil:'networkidle'});
  await page.locator(`#character-${id}`).tap();
  await command(page,'start').tap();
}
async function readyField(page){await page.locator('#world[data-ready="true"]').waitFor();}
async function assertLayout(page,label){
  const size=await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth,font:document.fonts.check('16px MoonPOP'),bodyFont:getComputedStyle(document.body).fontFamily}));
  assert.ok(size.document<=size.viewport,`${label} horizontal overflow: ${JSON.stringify(size)}`);
  assert.ok(size.font&&size.bodyFont.includes('MoonPOP'),`${label} Japanese font not loaded`);
  return size;
}
async function assertStill(page,label,delay=250){
  const start=await foot(page);await pause(delay);const end=await foot(page);
  assert.deepEqual(xy(end),xy(start),label);
  assert.equal(end.moving,'false',label+' moving flag');
  return end;
}
async function touch(cdp,type,point){await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:point?[{...point,id:1}]:[]});}
async function walkTo(page,id){
  const details=page.locator('.travel-assist');
  if(!await details.evaluate(el=>el.open))await details.locator('summary').tap();
  await page.locator(`[data-cmd="walk-to"][data-target="${id}"]`).tap();
  await page.waitForFunction(id=>document.querySelector('#field-interact')?.dataset.target===id&&document.querySelector('#world')?.dataset.moving==='false',id,{timeout:20000});
}
async function scrollTalk(page,context){
  const panel=page.locator('.talk-panel');
  const scrollSelector=await panel.evaluate(el=>{const content=el.querySelector('.talk-content');return content&&/auto|scroll/.test(getComputedStyle(content).overflowY)?'.talk-content':'.talk-panel';});
  const scroll=page.locator(scrollSelector);
  const initial=await scroll.evaluate(el=>({height:el.clientHeight,total:el.scrollHeight,top:el.scrollTop,overflow:getComputedStyle(el).overflowY}));
  let scrolled=false;
  if(initial.total>initial.height+5){
    const bounds=await scroll.boundingBox(),cdp=await context.newCDPSession(page);
    const start={x:bounds.x+bounds.width*.58,y:Math.min(bounds.y+bounds.height-45,bounds.y+initial.height*.8)};
    await touch(cdp,'touchStart',start);
    for(let i=1;i<=5;i++){await touch(cdp,'touchMove',{x:start.x,y:start.y-i*35});await pause(30);}
    await touch(cdp,'touchEnd');await pause(250);
    scrolled=await scroll.evaluate(el=>el.scrollTop>0);
    assert.equal(scrolled,true,'long conversation is scrollable by touch');
  }
  const close=page.locator('[data-cmd="close-talk"]');
  await close.scrollIntoViewIfNeeded();
  const visible=await close.evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth;});
  assert.equal(visible,true,'conversation close control can be reached');
  const overlappingChoices=await panel.evaluate(el=>{
    const close=el.querySelector('[data-cmd="close-talk"]').getBoundingClientRect();
    return [...el.querySelectorAll('.dialogue-options button,.connected-questions button')].filter(button=>{
      const rect=button.getBoundingClientRect(),content=button.closest('.talk-content'),clip=content&&/auto|scroll|hidden/.test(getComputedStyle(content).overflowY)?content.getBoundingClientRect():el.getBoundingClientRect();
      const left=Math.max(rect.left,clip.left),right=Math.min(rect.right,clip.right),top=Math.max(rect.top,clip.top),bottom=Math.min(rect.bottom,clip.bottom);
      return Math.min(close.right,right)-Math.max(close.left,left)>1&&Math.min(close.bottom,bottom)-Math.max(close.top,top)>1;
    }).map(button=>button.textContent.trim());
  });
  assert.deepEqual(overlappingChoices,[],'close control must not cover a dialogue choice');
  return {...initial,scrollSelector,touchScrolled:scrolled,overlappingChoices};
}

try{
  const requestContext=await browser.newContext();
  for(const [path,type] of [['/fonts/MochiyPopOne-Regular.ttf','font/ttf'],['/village-app.js','text/javascript'],['/data/village-content.json','application/json'],['/assets/village/places/waiting-room.png','image/png']]){
    const response=await requestContext.request.get(base+path),mime=response.headers()['content-type']||'';
    assert.equal(response.status(),200,path);assert.ok(mime.startsWith(type),`${path}: ${mime}`);
    resourceChecks.push({path,status:response.status(),mime,bytes:(await response.body()).length});
  }
  await requestContext.close();

  for(const [width,height] of [[320,568],[390,844],[430,932]]){
    currentScenario=`fresh-${width}`;
    const {context,page}=await contextFor(width,height);
    await page.goto(base,{waitUntil:'networkidle'});await page.locator('#character-kiri').waitFor();
    await assertLayout(page,'title');await screenshot(page,`title-${width}`);
    await page.locator('#character-kiri').tap();await command(page,'start').tap();
    await page.locator('#opening').waitFor();await assertLayout(page,'opening');
    await command(page,'begin').tap();await readyField(page);
    await assertLayout(page,'walking');
    const cdp=await context.newCDPSession(page);
    await page.locator('#joystick').scrollIntoViewIfNeeded();
    const rect=await page.locator('#joystick').boundingBox();
    const left={x:rect.x+rect.width/2-27,y:rect.y+rect.height/2};
    const right={...left,x:left.x+54};
    const before=await foot(page);
    await touch(cdp,'touchStart',left);await pause(500);await touch(cdp,'touchEnd');await pause(100);
    const moved=await foot(page);assert.ok(moved.x<before.x-40,'touch joystick advances the actual player');
    await assertStill(page,'touch release stops movement');
    await touch(cdp,'touchStart',right);await pause(180);await touch(cdp,'touchCancel');await pause(100);
    await assertStill(page,'touch cancel stops movement');
    await page.locator('#world').focus();await page.keyboard.down('ArrowRight');await pause(180);await page.keyboard.up('ArrowRight');
    await pause(100);await assertStill(page,'keyboard release stops movement');
    await page.keyboard.down('ArrowRight');await pause(150);
    // This exercises the browser blur listener; it is not a claim of testing iOS app switching.
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')));await pause(100);
    await assertStill(page,'simulated window blur clears held input');await page.keyboard.up('ArrowRight');
    await screenshot(page,`walking-${width}`);

    await walkTo(page,'npc-chiyo');await page.locator('#world').focus();
    await page.keyboard.down('Enter');await page.locator('.talk-panel').waitFor();
    assert.equal(await page.locator('.talk-portrait image').getAttribute('href'),NPC_ATLAS.chiyo.portrait?.file||NPC_ATLAS.chiyo.portraitFile||NPC_ATLAS.chiyo.file,'portrait crop uses its own source sheet');
    await page.keyboard.down('Enter');await pause(400);
    assert.deepEqual((await stateOf(page)).heard,[],'holding the decision key must not answer the opening question');
    await assertStill(page,'walking stops throughout dialogue');await page.keyboard.up('Enter');
    const dialogueScroll=await scrollTalk(page,context);
    await assertLayout(page,'dialogue');await screenshot(page,`dialogue-${width}`);
    await page.screenshot({path:`${output}/dialogue-viewport-${width}.png`});
    // The first dialogue fits these portrait screens. Also constrain the visible
    // height to actually exercise overflow and touch scrolling, rather than
    // claiming a scrolling test from an overflow:auto style alone.
    await page.setViewportSize({width,height:360});await pause(100);
    const compactDialogueScroll=await scrollTalk(page,context);
    assert.equal(compactDialogueScroll.touchScrolled,true,'compact-height dialogue must scroll by touch');
    await assertLayout(page,'compact dialogue');await page.screenshot({path:`${output}/dialogue-compact-${width}.png`});
    await page.setViewportSize({width,height});await pause(100);
    await page.locator('[data-cmd="question"][data-choice="offer"]').tap();
    assert.deepEqual((await stateOf(page)).heard,['bell']);
    await page.locator('[data-cmd="dialogue-next"]').tap();
    await page.keyboard.press('Escape');await readyField(page);
    await command(page,'save').tap();
    await page.locator('.save-line').filter({hasText:'キリの記録を保存しました'}).waitFor();
    const saved=await stateOf(page);assert.ok(saved.manualSavedAt,'manual save timestamp');
    await screenshot(page,`manual-save-${width}`);
    await enter(page);await readyField(page);
    const resumed=await stateOf(page);
    assert.deepEqual(resumed.heard,saved.heard);assert.equal(resumed.manualSavedAt,saved.manualSavedAt);
    assert.deepEqual(xy(resumed.position),xy(saved.position));
    await command(page,'title').tap();await page.locator('#character-asa').tap();await command(page,'start').tap();
    await command(page,'begin').tap();await readyField(page);await command(page,'save').tap();
    const asa=await stateOf(page,'asa'),kiri=await stateOf(page,'kiri');
    assert.equal(asa.playerId,'asa');assert.deepEqual(asa.heard,[]);assert.ok(asa.manualSavedAt);
    assert.deepEqual(kiri.heard,['bell']);assert.equal(kiri.manualSavedAt,saved.manualSavedAt);
    await assertLayout(page,'Asa independent save');
    results.push({scenario:currentScenario,width,height,passed:true,touch:'press/release/cancel',keyboard:'release and simulated blur',dialogueScroll,compactDialogueScroll:{viewportHeight:360,...compactDialogueScroll},manualSaveReload:true,independentProtagonists:true});
    await context.close();
  }

  const sourcePartial=JSON.parse(await readFile('evidence/baseline/legacy-browser-partial.json','utf8'));
  const sourceComplete=JSON.parse(await readFile('evidence/baseline/legacy-browser-complete.json','utf8'));
  const legacy=JSON.parse(await readFile('station01.json','utf8'));
  for(const version of [1,2])for(const [name,source,id] of [['partial',sourcePartial,'kiri'],['complete',sourceComplete,'asa']]){
    currentScenario=`legacy-v${version}-${name}-${id}`;
    const sourceEntry=source.origins[0].localStorage.find(item=>item.name===`moon-station:v1:${id}`);
    const original=JSON.parse(sourceEntry.value);
    let entries=[structuredClone(sourceEntry)];
    if(version===2){
      const memory=new Map([[sourceEntry.name,sourceEntry.value]]);
      const adapter={getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value),removeItem:key=>memory.delete(key)};
      const converted=loadRpgSlot(adapter,legacy,id);assert.ok(converted.state,converted.error);
      entries=[{name:rpgSlotKey(id),value:memory.get(rpgSlotKey(id))}];
    }
    const storageState={cookies:[],origins:[{origin,localStorage:entries}]};
    const {context,page}=await contextFor(390,844,storageState);
    await enter(page,id);await page.locator('.desk, #world, .notebook').first().waitFor();
    const migrated=await stateOf(page,id);
    assert.equal(migrated.schemaVersion,3);assert.equal(migrated.playerId,id);
    assert.deepEqual(new Set(migrated.resolved),new Set(original.returnedIds));
    assert.equal(migrated.events.filter(event=>['heard','return','resolved'].includes(event.type||event.kind)).length,0,'legacy sets do not fabricate order events');
    for(const caseId of ['bell','glove','timetable']){
      const work=migrated.appraisalWork[caseId];assert.ok(work,`preserved ${caseId} work`);
      assert.deepEqual(work.pins,original.work[caseId].pins);
      assert.deepEqual(work.observations,original.work[caseId].observations);
      assert.deepEqual(work.rowObservations,original.work[caseId].rowObservations);
    }
    for(const old of entries)assert.equal(await page.evaluate(key=>localStorage.getItem(key),old.name),old.value,'old slot remains byte-for-byte unchanged');
    if(name==='complete'){
      await command(page,'notebook').tap();
      await page.locator('[data-cmd="book-chapter"][data-chapter="1"]').tap();await page.locator('.chapter-postcard').waitFor();
      assert.match(await page.locator('.notebook').innerText(),/完成|3\/3|三人|3人/);
    }
    await assertLayout(page,currentScenario);await screenshot(page,currentScenario);
    await command(page,'save').tap();const manual=await stateOf(page,id);assert.ok(manual.manualSavedAt);
    await enter(page,id);const reread=await stateOf(page,id);assert.deepEqual(reread.resolved,manual.resolved);assert.equal(reread.manualSavedAt,manual.manualSavedAt);
    results.push({scenario:currentScenario,passed:true,source:version===1?'browser-captured v1 fixture':'valid v2 generated through its released migration/save API',preservedOriginalBytes:true,preservedPhysicalWork:true,restoredOrderEvents:0,manualSaveReload:true});
    await context.close();
  }
  assert.deepEqual(errors,[],'browser errors');
  const report={browser:await browser.version(),origin,results,resourceChecks,errors,notTested:['Physical iPhone hardware','Safari','VoiceOver','iOS background/app switching','multitouch on iOS'],scope:'Normal UI entry, real DOM/canvas and CDP touch; isolated headless Chromium contexts. Legacy v2 is a validated migrated fixture, not a historical browser capture.'};
  await writeFile(`${output}/results.json`,JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));
}catch(error){
  if(activePage&&!activePage.isClosed()){
    await screenshot(activePage,'failure').catch(()=>{});
    await writeFile(`${output}/failure.txt`,`${currentScenario}\n${error.stack}\n\n${await activePage.locator('body').innerText()}\n`);
  }
  await writeFile(`${output}/results.json`,JSON.stringify({passed:false,scenario:currentScenario,error:error.message,results,resourceChecks,errors},null,2)+'\n');
  throw error;
}finally{await browser.close();}
