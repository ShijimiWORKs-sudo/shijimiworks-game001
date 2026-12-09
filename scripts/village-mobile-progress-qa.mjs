// Touch-only gameplay at three phone widths. Starts from the actual captured v1
// completed Asa save, then walks doors and completes the first chapter-two case.
// This is a migration/continuation test, not a fresh complete playthrough.
import {chromium} from '../.qa/node_modules/playwright/index.mjs';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {MAPS} from '../public/village-world.js';

const base=process.env.GAME_URL||'http://127.0.0.1:5173',output=process.env.QA_OUTPUT||'evidence/village-mobile-progress';
await mkdir(output,{recursive:true});
const source=JSON.parse(await readFile('evidence/baseline/legacy-browser-complete.json','utf8'));
const old=source.origins[0].localStorage.find(item=>item.name==='moon-station:v1:asa');
const content=JSON.parse(await readFile('public/data/village-content.json','utf8'));
const umbrella=content.cases.find(entry=>entry.id==='folding_umbrella');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const results=[],errors=[];let activePage,stage='start';
const snapshot=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('moon-station:story:v3:asa')));
const cmd=(page,id,extra='')=>page.locator(`[data-cmd="${id}"]${extra}`).first();
const tap=(page,id,extra='')=>cmd(page,id,extra).tap();
const ready=page=>page.locator('#world[data-ready="true"]').waitFor();
const foot=page=>page.locator('#world').evaluate(el=>({mapId:el.dataset.map,x:Number(el.dataset.x),y:Number(el.dataset.y)}));
async function noOverflow(page){assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal overflow');}
async function travelToTarget(page,id){
  await ready(page);
  const mapId=(await foot(page)).mapId;
  if(!MAPS[mapId].targets.some(t=>t.id===id)){
    const destination=Object.entries(MAPS).find(([,map])=>map.targets.some(t=>t.id===id))?.[0];assert.ok(destination,'target map '+id);
    const queue=[{map:mapId,path:[]}],seen=new Set();let route;
    while(queue.length){const n=queue.shift();if(seen.has(n.map))continue;seen.add(n.map);if(n.map===destination){route=n.path;break;}for(const door of MAPS[n.map].targets.filter(t=>t.type==='door'))queue.push({map:door.to,path:[...n.path,door]});}
    assert.ok(route,`door route ${mapId} to ${destination}`);
    for(const door of route){await travelToTarget(page,door.id);await page.waitForFunction(map=>document.querySelector('#world')?.dataset.map===map,door.to);await ready(page);}
  }
  const before=await foot(page);
  for(let attempt=0;attempt<3;attempt++){
    const details=page.locator('.travel-assist');if(!await details.evaluate(el=>el.open))await details.locator('summary').tap();
    await tap(page,'walk-to',`[data-target="${id}"]`);
    try{await page.waitForFunction(id=>document.querySelector('#field-interact')?.dataset.target===id&&document.querySelector('#world')?.dataset.moving==='false',id,{timeout:16000});break;}
    catch(error){if(attempt===2)throw error;}
  }
  const arrived=await foot(page);await page.locator(`#field-interact[data-target="${id}"]`).tap();
  return {target:id,before,arrived,distanceWorldPx:Math.hypot(arrived.x-before.x,arrived.y-before.y)};
}
async function acceptRequest(page,entry){
  const conversation=content.dialogue.conversations[entry.personId];
  await travelToTarget(page,'npc-'+entry.personId);await page.locator('.talk-panel').waitFor();
  let steps=0;
  while(!(await snapshot(page)).accepted.includes(entry.id)){
    assert.ok(steps++<9,'finite normal request conversation');
    const progress=(await snapshot(page)).dialogueProgress[entry.personId];
    if(progress?.reply){await tap(page,'dialogue-next');continue;}
    const node=progress?.node||conversation.entry.initial;
    const choice=conversation.nodes[node].choices.find(choice=>choice.effects.some(effect=>effect===`heard:${entry.id}`||effect===`accept:${entry.id}`))||conversation.nodes[node].choices.find(choice=>choice.effects.length&&choice.next);
    assert.ok(choice,'next visible request question');await tap(page,'question',`[data-choice="${choice.id}"]`);
  }
  await tap(page,'close-talk');await ready(page);
}

try{
  for(const [width,height] of [[320,568],[390,844],[430,932]]){
    const focusCase=width===430?content.cases.find(entry=>entry.id==='river_rule'):umbrella;
    stage=`${width}-resume`;
    const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin:new URL(base).origin,localStorage:[old]}]}});
    const page=await context.newPage();activePage=page;page.setDefaultTimeout(20000);
    page.on('pageerror',error=>errors.push({stage,message:error.message}));page.on('console',message=>{if(message.type()==='error')errors.push({stage,message:message.text()});});
    await page.goto(base,{waitUntil:'networkidle'});await page.locator('#character-asa').tap();await tap(page,'start');await ready(page);
    const initial=await snapshot(page);assert.equal(initial.resolved.length,3);assert.equal(initial.hints.remaining,3);assert.equal(initial.hints.returnRemainder,1);assert.equal(initial.events.length,0);
    assert.equal((await foot(page)).mapId,'waiting-room');
    const doors=[];
    for(const [target,destination] of [['to-hall','hall'],['to-waiting','waiting-room'],['to-village','village'],['to-waiting','waiting-room'],['to-village','village']]){
      stage=`${width}-door-${target}-${destination}`;
      const walked=await travelToTarget(page,target);await ready(page);assert.equal((await foot(page)).mapId,destination);assert.ok(walked.distanceWorldPx>10,'door is reached by walking');
      doors.push({...walked,destination});await noOverflow(page);
    }
    assert.equal((await snapshot(page)).events.length,0,'door visits do not count as story order');
    await page.screenshot({path:`${output}/door-round-trips-${width}.png`,fullPage:true});

    stage=`${width}-chapter-two`;
    await travelToTarget(page,'next-chapter');await ready(page);assert.equal((await foot(page)).mapId,'chapter2');assert.equal((await snapshot(page)).chapter,2);
    for(const personId of width===430?['fumi','yoshi','nono']:['fumi']){
      await acceptRequest(page,content.cases.find(entry=>entry.personId===personId));
    }
    const heardBeforeReturn=(await snapshot(page)).events.filter(event=>event.type==='heard'&&event.chapter===2).map(event=>event.personId);
    assert.deepEqual(heardBeforeReturn,width===430?['fumi','yoshi','nono']:['fumi']);
    assert.equal((await snapshot(page)).resolved.length,3,'all selected requests are heard before any return');
    if(width===430){await tap(page,'notebook');await tap(page,'track',`[data-case="${focusCase.id}"]`);await page.locator('.notebook [data-cmd="field"]').tap();await ready(page);}
    await tap(page,'hint');assert.equal((await snapshot(page)).hints.remaining,2);await ready(page);
    await page.screenshot({path:`${output}/hint-used-${width}.png`,fullPage:true});

    stage=`${width}-${focusCase.id}-physical-appraisal`;
    await travelToTarget(page,'desk-'+focusCase.id);await page.locator('.desk').waitFor();
    await tap(page,'select',`[data-item="${focusCase.solution.itemId}"]`);
    assert.equal(await page.locator('.clue-buttons button').count(),0,'unobserved evidence is unavailable');
    await tap(page,'observe',`[data-action="${focusCase.actions[0].id}"]`);
    assert.equal(await page.locator('.clue-buttons button').count(),1,'opening exposes only the first physical evidence point');
    await tap(page,'observe',`[data-action="${focusCase.actions[1].id}"]`);
    for(const clueId of focusCase.solution.clueIds)await page.locator(`button[data-cmd="pin"][data-clue-id="${clueId}"][data-subject="${focusCase.solution.subjectId}"]`).tap();
    await tap(page,'place');
    const physical=await snapshot(page),work=physical.appraisalWork[focusCase.id];
    assert.deepEqual(work.observations[focusCase.solution.itemId],focusCase.actions.map(action=>action.id));assert.equal(work.pins.length,2);
    assert.ok(work.pins.every(pin=>pin.itemId===focusCase.solution.itemId&&pin.subjectId===focusCase.solution.subjectId));
    assert.equal(physical.hints.remaining,2);assert.equal(physical.resolved.length,3);await noOverflow(page);
    assert.ok(!(await page.locator('.desk').innerText()).includes('undefined'),'no missing gesture text in the appraisal');
    await page.screenshot({path:`${output}/${focusCase.id}-evidence-${width}.png`,fullPage:true});
    await tap(page,'stamp');await ready(page);
    assert.ok((await snapshot(page)).readyReturns.includes(focusCase.id));assert.equal((await snapshot(page)).resolved.length,3,'appraisal alone is not a return');
    assert.equal((await snapshot(page)).hints.remaining,2);

    stage=`${width}-return-and-hint-recovery`;
    await travelToTarget(page,'npc-'+focusCase.personId);await page.locator('.talk-panel').waitFor();
    await tap(page,'deliver',`[data-case="${focusCase.id}"]`);await page.locator('.returned-seal').waitFor();
    const returned=await snapshot(page);assert.equal(returned.resolved.length,4);assert.ok(returned.resolved.includes(focusCase.id));assert.equal(returned.hints.remaining,3);assert.equal(returned.hints.returnRemainder,0);
    assert.equal(returned.events.filter(event=>event.type==='return'&&event.caseId===focusCase.id).length,1);
    assert.deepEqual(returned.events.filter(event=>event.type==='return'&&event.chapter===2).map(event=>event.personId),[focusCase.personId]);
    await noOverflow(page);await page.screenshot({path:`${output}/hint-recovered-${width}.png`,fullPage:true});
    await tap(page,'field');await ready(page);await tap(page,'save');
    const beforeReload=await snapshot(page);
    await page.reload({waitUntil:'networkidle'});await page.locator('#character-asa').tap();await tap(page,'start');await ready(page);
    const resumed=await snapshot(page);assert.deepEqual(resumed.events,beforeReload.events);assert.deepEqual(resumed.resolved,beforeReload.resolved);assert.deepEqual(resumed.hints,beforeReload.hints);
    assert.equal(resumed.hints.remaining,3);assert.equal(resumed.hints.returnRemainder,0);
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),old.name),old.value,'original v1 bytes preserved throughout');
    await noOverflow(page);await page.screenshot({path:`${output}/resumed-four-returns-${width}.png`,fullPage:true});
    results.push({width,height,passed:true,input:'All gameplay choices and travel-assist controls tapped in Chromium touch mode',entry:'Actual captured v1 completed Asa save',doorRoundTrips:doors,chapter:resumed.chapter,heardBeforeReturn,firstReturn:focusCase.personId,physicalActions:work.observations[focusCase.solution.itemId],evidence:work.pins.map(pin=>pin.clueId),hintSequence:[3,2,3],completedCases:resumed.resolved.length,returnEvents:resumed.events.filter(event=>event.type==='return'&&event.caseId===focusCase.id).length,reloadPreservesFullHintState:true,originalV1BytesUnchanged:true});
    await context.close();
  }
  assert.deepEqual(errors,[]);
  const report={browser:await browser.version(),passed:true,results,errors,notTested:['Physical iPhone','Safari','VoiceOver'],scope:'Continuation from a real v1 complete save; three mobile widths, physical travel, two observed same-item clues, owner delivery and hint recovery. Not a fresh eighteen-case playthrough.'};
  await writeFile(`${output}/results.json`,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}catch(error){
  if(activePage&&!activePage.isClosed()){await activePage.screenshot({path:`${output}/failure.png`,fullPage:true}).catch(()=>{});await writeFile(`${output}/failure.txt`,`${stage}\n${error.stack}\n\n${await activePage.locator('body').innerText()}\n`);}
  await writeFile(`${output}/results.json`,JSON.stringify({passed:false,stage,error:error.message,results,errors},null,2)+'\n');throw error;
}finally{await browser.close();}
