// NPC motion measurements from actual rendered frames and normal UI travel.
// Entry is the browser-captured v1 completed Asa save, migrated without inventing
// order history. This is not counted as a fresh playthrough of the eighteen cases.
import {chromium} from '../.qa/node_modules/playwright/index.mjs';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {MAPS} from '../public/village-world.js';

const base=process.env.GAME_URL||'http://127.0.0.1:5173';
const output='evidence/village-npc';
await mkdir(`${output}/frames`,{recursive:true});
await mkdir(`${output}/video`,{recursive:true});
const source=JSON.parse(await readFile('evidence/baseline/legacy-browser-complete.json','utf8'));
const entry=source.origins[0].localStorage.find(item=>item.name==='moon-station:v1:asa');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const context=await browser.newContext({viewport:{width:1280,height:900},deviceScaleFactor:1,storageState:{cookies:[],origins:[{origin:new URL(base).origin,localStorage:[entry]}]},recordVideo:{dir:`${output}/video`,size:{width:1280,height:900}}});
const page=await context.newPage();page.setDefaultTimeout(20000);
const video=page.video();
const errors=[],results=[];
let stage='start';
page.on('pageerror',error=>errors.push({stage,message:error.message}));
page.on('console',message=>{if(message.type()==='error')errors.push({stage,message:message.text()});});
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const snap=()=>page.locator('#world').evaluate(el=>({mapId:el.dataset.map,x:Number(el.dataset.x),y:Number(el.dataset.y),moving:el.dataset.moving,npcs:JSON.parse(el.dataset.npcs||'{}')}));
const delta=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const expectedFace=(a,b)=>Math.abs(b.x-a.x)>Math.abs(b.y-a.y)?b.x<a.x?'left':'right':b.y<a.y?'up':'down';
const ready=()=>page.locator('#world[data-ready="true"]').waitFor();
async function walkNear(id){
  for(let attempt=0;attempt<5;attempt++){
    const details=page.locator('.travel-assist');
    if(!await details.evaluate(el=>el.open))await details.locator('summary').click();
    await page.locator(`[data-cmd="walk-to"][data-target="${id}"]`).click();
    try{
      await page.waitForFunction(id=>document.querySelector('#field-interact')?.dataset.target===id&&document.querySelector('#world')?.dataset.moving==='false',id,{timeout:5000});
      return;
    }catch(error){if(attempt===4)throw error;}
  }
}
async function openTarget(id){await walkNear(id);await page.locator(`#field-interact[data-target="${id}"]`).click();}

try{
  await page.goto(base,{waitUntil:'networkidle'});
  await page.locator('#character-asa').click();await page.locator('[data-cmd="start"]').click();await ready();
  assert.equal((await snap()).mapId,'waiting-room');
  await openTarget('to-village');await ready();
  assert.equal((await snap()).mapId,'village');
  const initialState=await page.evaluate(()=>JSON.parse(localStorage.getItem('moon-station:story:v3:asa')));
  assert.deepEqual(new Set(initialState.resolved),new Set(['bell','glove','timetable']));
  assert.equal(initialState.events.length,0,'migrated completion does not imply visit order');
  assert.equal(await page.evaluate(()=>localStorage.getItem('moon-station:v1:asa')),entry.value);

  stage='twelve-second-walk';
  await page.locator('#world').scrollIntoViewIfNeeded();await page.locator('#world').focus();
  const schedule=[[0,'ArrowRight'],[3200,'ArrowDown'],[3650,'ArrowLeft'],[7000,'ArrowUp'],[7400,'ArrowRight'],[10800,'ArrowLeft']];
  const frames=[];let held=null,nextFrame=0,frameNumber=0;
  const started=Date.now();
  while(Date.now()-started<12000){
    const elapsed=Date.now()-started,key=schedule.findLast(([at])=>at<=elapsed)[1];
    if(key!==held){if(held)await page.keyboard.up(held);await page.keyboard.down(key);held=key;}
    const sample={elapsedMs:Date.now()-started,...await snap()};
    if(elapsed>=nextFrame){
      const file=`walk-${String(frameNumber++).padStart(3,'0')}.png`;
      await page.locator('#world').screenshot({path:`${output}/frames/${file}`});sample.frame=file;nextFrame+=500;
    }
    frames.push(sample);await pause(80);
  }
  if(held)await page.keyboard.up(held);await pause(120);
  const actualDurationMs=Date.now()-started;
  assert.ok(actualDurationMs>=12000&&actualDurationMs<15000,`continuous walk duration ${actualDurationMs}`);
  assert.ok(Math.max(...frames.map(frame=>frame.x))-Math.min(...frames.map(frame=>frame.x))>400,'player actually walks across town');
  const roles=MAPS.village.targets.filter(target=>target.npc);
  const seated=roles.filter(target=>target.seat).map(target=>target.npc),patrol=roles.filter(target=>target.patrol).map(target=>target.npc);
  assert.deepEqual(seated,['eda','burt']);assert.deepEqual(patrol,['nell','colin','may']);
  const movement={};
  for(const id of [...seated,...patrol]){
    const first=frames[0].npcs[id],range=Math.max(...frames.map(frame=>delta(first,frame.npcs[id])));
    movement[id]={rangeWorldPx:Number(range.toFixed(2)),legTransitions:new Set(frames.map(frame=>frame.npcs[id].leg)).size};
    if(seated.includes(id))assert.equal(range,0,`${id} stays seated`);
    else assert.ok(range>25,`${id} follows a distinct patrol`);
  }
  await writeFile(`${output}/walk-frames.json`,JSON.stringify({durationMs:actualDurationMs,sampleCount:frames.length,capturedFrames:frameNumber,frames},null,2)+'\n');
  results.push({scenario:'continuous-walk-and-five-residents',passed:true,durationMs:actualDurationMs,capturedFrames:frameNumber,movement});

  for(const id of ['nell','colin','may','eda','burt']){
    stage='conversation-'+id;
    await openTarget('npc-'+id);await page.locator('.talk-panel').waitFor();await ready();
    const conversationStart=await snap();
    assert.equal(await page.locator('#talk-name').innerText(),{nell:'ネル',colin:'コリン',may:'メイ',eda:'エダ',burt:'バート'}[id]);
    const before=conversationStart.npcs[id];
    const during=[conversationStart];
    for(let i=0;i<15;i++){await pause(100);during.push(await snap());}
    const after=during.at(-1).npcs[id];
    assert.equal(delta(before,after),0,`${id} does not walk while being addressed`);
    assert.equal(after.leg,before.leg,`${id} preserves current patrol destination`);
    assert.equal(after.rest,before.rest,`${id} pauses its current resting interval`);
    assert.equal(after.direction,expectedFace(after,conversationStart),`${id} faces the player`);
    assert.ok(during.every(frame=>delta(frame,conversationStart)===0),'the player remains still in dialogue');
    const movingOthers=patrol.filter(other=>other!==id&&Math.max(...during.map(frame=>delta(during[0].npcs[other],frame.npcs[other])))>1);
    assert.ok(movingOthers.length>0,'other residents continue their own lives');
    await page.screenshot({path:`${output}/talk-${id}.png`});
    await page.locator('[data-cmd="close-talk"]').click();await ready();
    const resumed=await snap();
    assert.equal(resumed.npcs[id].leg,after.leg,`${id} resumes the same leg rather than resetting to its first waypoint`);
    const waitStart=Date.now();let latest=resumed;
    if(patrol.includes(id)){
      while(Date.now()-waitStart<6500&&delta(after,latest.npcs[id])<6){await pause(100);latest=await snap();}
      assert.ok(delta(after,latest.npcs[id])>=6,`${id} resumes its patrol after the conversation`);
    }else{
      await pause(800);latest=await snap();assert.equal(delta(after,latest.npcs[id]),0,`${id} remains seated after the conversation`);
    }
    results.push({scenario:stage,passed:true,pausedPosition:{x:after.x,y:after.y},preservedLeg:after.leg,faces:after.direction,otherMovingResidents:movingOthers,resumedMovementWorldPx:delta(after,latest.npcs[id])});
  }
  assert.deepEqual(errors,[]);
  await page.locator('[data-cmd="save"]').click();
  const state=await page.evaluate(()=>JSON.parse(localStorage.getItem('moon-station:story:v3:asa')));
  assert.equal(state.events.length,0,'ambient greetings and movement do not change route order');
  assert.equal(state.hints.remaining,3,'ambient conversation does not consume hints');
  await writeFile(`${output}/results.json`,JSON.stringify({browser:await browser.version(),passed:true,entry:'Real browser-captured v1 completed Asa fixture, migrated via normal title; entered town by walking through its door',results,errors,notTested:['Physical device motion smoothness','iOS Safari'],video:'village-npc.webm'},null,2)+'\n');
  console.log(JSON.stringify(results,null,2));
}catch(error){
  const lastFrame=await snap().catch(()=>null);
  await page.screenshot({path:`${output}/failure.png`,fullPage:true}).catch(()=>{});
  await writeFile(`${output}/failure.txt`,`${stage}\n${error.stack}\n\n${await page.locator('body').innerText()}\n`);
  await writeFile(`${output}/results.json`,JSON.stringify({passed:false,stage,error:error.message,lastFrame,results,errors},null,2)+'\n');
  throw error;
}finally{
  await context.close();
  if(video)await video.saveAs(`${output}/village-npc.webm`);
  await browser.close();
}
