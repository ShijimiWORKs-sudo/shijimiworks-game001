import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {configureStoryData,createStoryState,storyReduce,routeDecision,orderedQuestions,loadStorySlot,saveStorySlot,storySlotKey,pendingStorySlotKey} from '../public/story-state.js';
import {createState,reduce,slotKey} from '../public/engine.js';
import {createRpgState,rpgSlotKey} from '../public/rpg-state.js';
const content=JSON.parse(await readFile(new URL('../public/data/village-content.json',import.meta.url),'utf8'));
const legacy=JSON.parse(await readFile(new URL('../station01.json',import.meta.url),'utf8'));
const partial=JSON.parse(await readFile(new URL('../evidence/baseline/legacy-browser-partial.json',import.meta.url),'utf8'));
const completed=JSON.parse(await readFile(new URL('../evidence/baseline/legacy-browser-complete.json',import.meta.url),'utf8'));
configureStoryData(content);
const item=id=>content.cases.find(c=>c.id===id),byPerson=id=>content.cases.find(c=>c.personId===id),chap=n=>content.chapters.find(c=>c.number===n).caseIds;
const memory=(initial={})=>{const map=new Map(Object.entries(initial));return {map,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};
const browserStorage=capture=>memory(Object.fromEntries(capture.origins[0].localStorage.map(e=>[e.name,e.value])));
const step=(s,type,values={})=>storyReduce(s,{type,...values});
function question(s,id,nodeId,choiceId){const c=item(id);s=step(s,'dialogue',{npcId:c.personId,progress:{node:nodeId}});return step(s,'question',{npcId:c.personId,nodeId,choiceId});}
function hear(s,id){const c=item(id),conv=content.dialogue.conversations[c.personId],choice=conv.nodes[conv.entry.initial].choices.find(q=>q.effects.includes('heard:'+id));return question(s,id,conv.entry.initial,choice.id);}
function accept(s,id){s=hear(s,id);return step(s,'accept',{caseId:id});}
function validWork(id,player='kiri',wrong=false){const c=item(id),d={playerIds:['kiri','asa'],station:{caseOrder:[id]},cases:[c]},candidate=wrong?c.items.find(i=>i.id!==c.solution.itemId):c.items.find(i=>i.id===c.solution.itemId);let a=createState(d,player);a.scene='desk';a=reduce(d,a,{type:'select',itemId:candidate.id});for(const op of c.actions)a=reduce(d,a,{type:'observe',itemId:candidate.id,actionId:op.id,subjectId:c.solution.subjectId});for(const pin of c.rowPins||candidate.pins)a=reduce(d,a,{type:'pin',itemId:candidate.id,clueId:pin.id,subjectId:c.rowPins?c.solution.subjectId:candidate.id});a=reduce(d,a,{type:'place',itemId:candidate.id});return a.work[id];}
function prepare(s,id){s=accept(s,id);s=step(s,'update-work',{caseId:id,work:validWork(id,s.playerId)});return step(s,'prepare-return',{caseId:id});}
function deliver(s,id){return step(prepare(s,id),'return',{caseId:id,npcId:item(id).personId});}
function chapterComplete(s,n,people){s.chapter=n;for(const p of people||chap(n).map(id=>item(id).personId))s=deliver(s,byPerson(p).id);return s;}
function matrixState(seedPair,heard,returned){const s=createStoryState('kiri');let seq=0;const add=(type,id,n)=>s.events.push({id:`${type}:${id}`,seq:++seq,type,caseId:id,personId:item(id).personId,chapter:n});add('heard',seedPair[0],1);add('return',seedPair[1],1);for(let n=2;n<=4;n++){const persons={2:{A:'fumi',B:'yoshi',C:'nono'},3:{A:'kana',B:'sei',C:'nao'},4:{A:'en',B:'rii',C:'maki'}};add('heard',byPerson(persons[n][heard[n-2]]).id,n);add('return',byPerson(persons[n][returned[n-2]]).id,n);}s.seq=seq;return s;}

test('order matrix: all 2,916 combinations have one stable result, ten points and all three endings',t=>{
 const routes=['A','B','C'],pairs=[['glove','glove'],['timetable','timetable'],['glove','timetable'],['timetable','glove']],counts={A:0,B:0,C:0};let checked=0;
 const triples=[];for(const a of routes)for(const b of routes)for(const c of routes)triples.push([a,b,c]);
 for(const pair of pairs)for(const heard of triples)for(const returned of triples){
  const s=matrixState(pair,heard,returned),before=structuredClone(s),d=routeDecision(s),seed=pair[0]!==pair[1]?'C':pair[0]==='glove'?'A':'B';
  const expected=Object.fromEntries(routes.map(r=>[r,Number(seed===r)+heard.filter(x=>x===r).length+2*returned.filter(x=>x===r).length]));
  const leaders=routes.filter(r=>expected[r]===Math.max(...Object.values(expected))),priority=[...returned].reverse().concat([...heard].reverse(),seed),winner=leaders.length===1?leaders[0]:priority.find(r=>leaders.includes(r));
  assert.deepEqual(d.scores,expected);assert.equal(Object.values(d.scores).reduce((a,b)=>a+b),10);assert.equal(d.route,winner);assert.equal(d.recoveryRequired,false);assert.deepEqual(routeDecision(structuredClone(s)),d);assert.deepEqual(s,before);counts[d.route]++;checked++;
 }
 assert.equal(checked,2916);assert.ok(Object.values(counts).every(n=>n>0));t.diagnostic(JSON.stringify({combinations:checked,endingCounts:counts}));
});
test('changing only first-heard or only first-return changes the ending as specified',()=>{
 for(const r of ['A','B','C']){const d=routeDecision(matrixState(['glove','glove'],[r,r,r],['A','B','C']));assert.equal(d.route,r);assert.equal(d.scores[r],r==='A'?6:5);assert.equal(routeDecision(matrixState(['glove','glove'],['A','A','A'],[r,r,r])).route,r);}
});
test('tie priority uses chapter 4 then chapter 3 returns, independently of time or random values',()=>{
 for(const [returned,expected]of [[['A','B','B'],'B'],[['B','B','A'],'A']]){const d=routeDecision(matrixState(['glove','glove'],['A','A','B'],returned));assert.deepEqual(d.scores,{A:5,B:5,C:0});assert.equal(d.route,expected);}
 const d=routeDecision(matrixState(['glove','glove'],['A','B','B'],['A','B','C']));assert.deepEqual(d.scores,{A:4,B:4,C:2});assert.equal(d.route,'B');
});
test('greeting, acceptance alone, notebook/track and repeated main subject do not fabricate order',()=>{
 let s=createStoryState('asa');const conv=content.dialogue.conversations.chiyo,small=conv.nodes[conv.entry.initial].choices.find(q=>!q.effects.length);s=question(s,'bell',conv.entry.initial,small.id);s=step(s,'accept',{caseId:'bell'});s=step(s,'track',{caseId:'glove'});s=step(s,'mode',{mode:'notebook'});assert.equal(s.events.length,0);assert.deepEqual(s.accepted,[]);
 s=hear(s,'bell');const first=structuredClone(s.events);s=hear(s,'bell');assert.deepEqual(s.events,first);assert.equal(s.events[0].seq,1);
});
test('Chiyo gates both homes, then either home can be heard and returned first including crossed order',()=>{
 for(const pair of [['glove','glove'],['timetable','timetable'],['glove','timetable'],['timetable','glove']]){let s=createStoryState('kiri');s=hear(s,pair[0]);assert.equal(s.heard.length,0);s=deliver(s,'bell');s=hear(s,pair[0]);s=deliver(s,pair[1]);s=deliver(s,pair[1]==='glove'?'timetable':'glove');assert.equal(s.resolved.length,3);assert.equal(s.postcards[1],3);assert.equal(s.chapterClues[1].route,pair[0]===pair[1]?pair[0]==='glove'?'A':'B':'C');}
});
test('physical validation is required before preparation and again at owner return; wrong answers retain work',()=>{
 let s=accept(createStoryState('kiri'),'bell');s=step(s,'prepare-return',{caseId:'bell'});assert.deepEqual(s.readyReturns,[]);const wrong=validWork('bell','kiri',true);s=step(s,'update-work',{caseId:'bell',work:wrong});s=step(s,'prepare-return',{caseId:'bell'});assert.deepEqual(s.appraisalWork.bell,wrong);assert.deepEqual(s.readyReturns,[]);
 s=prepare(s,'bell');const before=structuredClone(s);assert.deepEqual(step(s,'return',{caseId:'bell',npcId:'haru'}).resolved,[]);s.appraisalWork.bell.pins=[];assert.deepEqual(step(s,'return',{caseId:'bell',npcId:'chiyo'}).resolved,[]);assert.equal(before.readyReturns.length,1);
});
test('return, event, postcard and every-second distinct-client hint refill are atomic and idempotent',()=>{
 let s=createStoryState('kiri');for(const objectiveId of ['one','two','three'])s=step(s,'hint',{objectiveId,valid:true});assert.equal(s.hints.remaining,0);
 const before=structuredClone(s);s=deliver(s,'bell');assert.equal(s.hints.remaining,0);assert.deepEqual(before.resolved,[]);s=deliver(s,'timetable');assert.equal(s.hints.remaining,1);assert.equal(s.postcards[1],2);const stable=structuredClone(s);s=step(s,'return',{caseId:'timetable',npcId:'courier'});assert.deepEqual(s,stable);s=deliver(s,'glove');assert.equal(s.hints.remaining,1);s=step(s,'next-chapter');s=deliver(s,'folding_umbrella');assert.equal(s.hints.remaining,2);
});
test('full hint recoveries do not bank; reused guides are free at zero and invalid guides cost nothing',()=>{
 let s=createStoryState('asa');s=deliver(deliver(s,'bell'),'glove');assert.equal(s.hints.remaining,3);for(const id of ['a','b','c'])s=step(s,'hint',{objectiveId:id,valid:true});assert.equal(s.hints.remaining,0);s=step(s,'hint',{objectiveId:'a',valid:true});assert.equal(s.hints.remaining,0);assert.equal(s.hints.active,'a');s=step(s,'hint',{objectiveId:'invalid',valid:false});assert.equal(s.hints.used.includes('invalid'),false);s=deliver(s,'timetable');assert.equal(s.hints.remaining,0);s=step(s,'objective-complete',{objectiveId:'a'});assert.equal(s.hints.visible,false);
});
test('actual proof gates contextual questions and field evidence is not awarded by returning alone',()=>{
 let s=createStoryState('kiri');s.chapter=2;assert.equal(orderedQuestions(s,'nono').length,0);s=hear(s,'river_rule');assert.ok(orderedQuestions(s,'nono').some(q=>q.id==='context_3'));s=deliver(s,'river_rule');assert.ok(!s.proofs.some(p=>p.id==='trace.yoshi'));s=step(s,'proof',{id:'trace.yoshi',kind:'field'});assert.ok(s.proofs.some(p=>p.id==='trace.yoshi'));const count=s.proofs.length;s=step(s,'proof',{id:'trace.yoshi',kind:'field'});assert.equal(s.proofs.length,count);assert.ok(!step(s,'proof',{id:'trace.fumi'}).proofs.some(p=>p.id==='trace.fumi'));
});
test('route locks only on the last chapter-four return and survives later testimony',()=>{
 let s=createStoryState('kiri');for(let n=1;n<=3;n++)s=chapterComplete(s,n);s.chapter=4;s=deliver(deliver(s,'binoculars'),'harbor_sketch');assert.equal(s.route,null);s=deliver(s,'crate_tag');assert.equal(s.route,'A');const score=structuredClone(s.routeScore);s=hear(s,'crate_tag');assert.equal(s.route,'A');assert.deepEqual(s.routeScore,score);
});
test('chapter order changes the actual testimony and field trace that can be discovered',()=>{
 let s=createStoryState('asa');s.chapter=2;s=hear(s,'bread_ledger');s=hear(s,'river_rule');assert.ok(s.proofs.some(p=>p.id==='testimony.nono'));assert.ok(!s.proofs.some(p=>p.id==='testimony.yoshi'));s=deliver(s,'river_rule');s=deliver(s,'bread_ledger');s=step(s,'proof',{id:'trace.nono',kind:'field'});assert.ok(!s.proofs.some(p=>p.id==='trace.nono'));s=step(s,'proof',{id:'trace.yoshi',kind:'field'});assert.ok(s.proofs.some(p=>p.id==='trace.yoshi'));assert.ok(orderedQuestions(s,'yoshi').some(q=>q.id==='context_4'));
});
test('new shift archives the prior save and seen endings, with empty order and new hints',()=>{
 let s=createStoryState('asa');for(let n=1;n<=6;n++)s=chapterComplete(s,n);s=step(s,'finish-ending',{route:s.route,verified:true});assert.ok(s.ending);const old=structuredClone(s);s=step(s,'new-shift');assert.equal(s.shift,2);assert.deepEqual(s.events,[]);assert.deepEqual(s.resolved,[]);assert.equal(s.hints.remaining,3);assert.deepEqual(s.seenEndings,['A']);assert.deepEqual(s.archives[0].events,old.events);assert.equal(s.archives[0].resolved.length,18);
});
test('save commits revisions and manual timestamps only after verified success and keeps heroes independent',()=>{
 const storage=memory(),a=createStoryState('kiri'),b=createStoryState('asa');assert.ok(saveStorySlot(storage,a,{manual:true}).ok);assert.ok(saveStorySlot(storage,b).ok);const before=structuredClone(a),encoded=storage.getItem(storySlotKey('kiri')),other=storage.getItem(storySlotKey('asa'));
 const failing={...storage,setItem(k,v){if(k===storySlotKey('kiri'))throw Error('quota');storage.setItem(k,v);}};assert.equal(saveStorySlot(failing,a,{manual:true}).ok,false);assert.deepEqual(a,before);assert.equal(storage.getItem(storySlotKey('kiri')),encoded);assert.equal(storage.getItem(storySlotKey('asa')),other);assert.ok(saveStorySlot(storage,a,{manual:true}).ok);assert.equal(a.revision,before.revision+1);
});
test('staging corruption, concurrent tab writes and invalid stored records never overwrite committed saves',()=>{
 const storage=memory(),s=createStoryState('kiri');saveStorySlot(storage,s);const before=storage.getItem(storySlotKey('kiri'));
 const corrupt={...storage,getItem:k=>k===pendingStorySlotKey('kiri')?'damaged':storage.getItem(k)};assert.equal(saveStorySlot(corrupt,s).ok,false);assert.equal(storage.getItem(storySlotKey('kiri')),before);
 const stale=structuredClone(s);saveStorySlot(storage,s);assert.equal(saveStorySlot(storage,stale).conflict,true);const committed=storage.getItem(storySlotKey('kiri'));assert.equal(storage.getItem(storySlotKey('kiri')),committed);
 storage.setItem(storySlotKey('kiri'),'broken');assert.equal(loadStorySlot(storage,legacy,'kiri').state,null);assert.equal(saveStorySlot(storage,s).ok,false);assert.equal(storage.getItem(storySlotKey('kiri')),'broken');
});
test('captured v1 partial and complete saves migrate without changing old bytes, observations or postcards',()=>{
 for(const capture of [partial,completed]){const storage=browserStorage(capture),old=new Map(storage.map);for(const hero of ['kiri','asa']){const source=old.get(slotKey(hero));if(!source)continue;const raw=JSON.parse(source),result=loadStorySlot(storage,legacy,hero);assert.ok(result.state);assert.deepEqual(result.state.resolved,raw.returnedIds);assert.deepEqual(result.state.appraisalWork,raw.work);assert.deepEqual(result.state.events,[]);assert.equal(result.state.hints.remaining,3);assert.equal(result.state.hints.returnRemainder,raw.returnedIds.length%2);assert.equal(storage.getItem(slotKey(hero)),source);const again=loadStorySlot(storage,legacy,hero);assert.equal(again.migrated,false);assert.deepEqual(again.state.resolved,result.state.resolved);}}
});
test('v2 remains read-only and has priority over its original v1 source',()=>{
 const storage=browserStorage(completed),original=JSON.parse(storage.getItem(slotKey('asa'))),rpg=createRpgState(legacy,'asa');rpg.appraisal=original;rpg.mode='field';storage.setItem(rpgSlotKey('asa'),JSON.stringify(rpg));const before=new Map(storage.map),r=loadStorySlot(storage,legacy,'asa');assert.equal(r.state.migratedFrom,2);assert.equal(r.state.resolved.length,3);for(const [key,value]of before)assert.equal(storage.getItem(key),value);
});
test('missing first-order stays missing when later events are newly recorded',()=>{
 const old=createState(legacy,'kiri');old.scene='desk';old.caseId='glove';old.returnedIds=['bell'];old.postcardStage=1;const storage=memory({[slotKey('kiri')]:JSON.stringify(old)});let s=loadStorySlot(storage,legacy,'kiri').state;assert.ok(s.orderMissing.includes('1:heard'));s=hear(s,'timetable');s=deliver(s,'glove');assert.equal(routeDecision(s).seed,null);assert.equal(Object.values(routeDecision(s).scores).reduce((a,b)=>a+b),0);
});
test('explicit valid v2 sequence and existing limited hints survive the read-only legacy validator',()=>{
 const storage=browserStorage(completed),original=JSON.parse(storage.getItem(slotKey('asa'))),rpg=createRpgState(legacy,'asa');rpg.appraisal=original;rpg.mode='field';rpg.events=[{seq:1,type:'heard',caseId:'glove',chapter:1},{seq:2,type:'heard',caseId:'timetable',chapter:1},{seq:3,type:'return',caseId:'glove',chapter:1},{seq:4,type:'return',caseId:'timetable',chapter:1}];rpg.hints={remaining:1,used:['glove:inspect'],active:'glove:inspect',visible:true};const source=JSON.stringify(rpg);storage.setItem(rpgSlotKey('asa'),source);const s=loadStorySlot(storage,legacy,'asa').state;assert.equal(routeDecision(s).seed,'A');assert.equal(s.hints.remaining,1);assert.equal(s.events.length,4);assert.equal(storage.getItem(rpgSlotKey('asa')),source);assert.equal(s.hints.returnRemainder,1);
});
test('orderless past-lock compatibility record requires explicit revisit without return rewards',()=>{
 const storage=memory(),s=createStoryState('kiri');s.chapter=5;s.resolved=content.cases.filter(c=>c.chapter<=4).map(c=>c.id);s.heard=[...s.resolved];s.accepted=[...s.resolved];s.hints.remaining=1;saveStorySlot(storage,s);let restored=loadStorySlot(storage,legacy,'kiri').state;assert.equal(restored.route,null);assert.equal(restored.position.mapId,'chapter4');assert.equal(restored.chapter,4);assert.deepEqual(restored.routeRecovery.candidates,['en','rii','maki']);restored=step(restored,'recover-route',{npcId:'rii'});assert.equal(restored.route,'B');assert.equal(restored.resolved.length,12);assert.equal(restored.hints.remaining,1);assert.equal(restored.events.length,1);assert.equal(restored.events[0].type,'restore-route');saveStorySlot(storage,restored);assert.equal(loadStorySlot(storage,legacy,'kiri').state.route,'B');
});
test('load revalidates forged prepared evidence and safely restores position',()=>{
 const storage=memory();let s=prepare(createStoryState('asa'),'bell');s.appraisalWork.bell.pins.push({itemId:'not-real',subjectId:'no',clueId:'fake'});s.position={mapId:'village',x:-500,y:0};saveStorySlot(storage,s);const r=loadStorySlot(storage,legacy,'asa');assert.ok(r.state);assert.ok(r.state.position.x>=0);assert.ok(!r.state.appraisalWork.bell.pins.some(p=>p.clueId==='fake'));
});
