import {createState as createAppraisal,loadSlot,slotKey,evaluate as evaluateAppraisal} from './engine.js';
import {loadRpgSlot,rpgSlotKey} from './rpg-state.js';
import {MAPS,sanitizePosition} from './village-world.js';

// The old v1/v2 keys are read-only sources. Every shift, event and award in this
// module is committed together to one protagonist's v3 snapshot.
export const STORY_SCHEMA_VERSION=3;
export const storySlotKey=id=>`moon-station:story:v3:${id}`;
export const pendingStorySlotKey=id=>storySlotKey(id)+':pending';
const clone=value=>structuredClone(value);
const unique=values=>[...new Set(values)];
const ids=['kiri','asa'],routes=['A','B','C'];
const modes=['opening','field','dialogue','desk','returned','postcard','notebook','ending'];
const affinity={fumi:'A',yoshi:'B',nono:'C',kana:'A',sei:'B',nao:'C',en:'A',rii:'B',maki:'C'};
let data;
export function configureStoryData(content){data=content;}
const entry=id=>data?.cases.find(c=>c.id===id);
const chapterCases=n=>data?.chapters.find(c=>c.number===n)?.caseIds||[];
const allCases=()=>data?.cases.map(c=>c.id)||[];
const owns=(s,id)=>s.resolved.includes(id);
const done=(s,n)=>chapterCases(n).length===3&&chapterCases(n).every(id=>owns(s,id));
const proofIds=s=>new Set(s.proofs.map(p=>typeof p==='string'?p:p.id));
const first=(s,type,n,filter=()=>true)=>s.orderMissing?.includes(`${n}:${type}`)?undefined:(s.events||[]).filter(e=>e.type===type&&e.chapter===n&&filter(e)).sort((a,b)=>a.seq-b.seq)[0];
const eventPerson=e=>e?.personId||entry(e?.caseId)?.personId;
const eventRoute=e=>affinity[eventPerson(e)]||null;
const spawn=(mapId='waiting-room')=>({mapId,...MAPS[mapId].spawn});

export function createStoryState(playerId){
 if(!ids.includes(playerId))throw Error('勤務札の持ち主を確認できません。');
 return {schemaVersion:3,playerId,shift:1,revision:0,writeId:null,chapter:1,
  heard:[],accepted:[],resolved:[],events:[],seq:0,proofs:[],orderMissing:[],chapterStarts:{},chapterClues:{},
  route:null,routeRecovery:null,tracked:'bell',hints:{remaining:3,max:3,used:[],active:null,visible:false,completed:[],returnRemainder:0},
  position:spawn(),mode:'opening',appraisalWork:{},inspections:{},readyReturns:[],npcRuntime:{},activeNpc:null,activeCase:null,
  puzzleWork:{},seenEndings:[],archives:[],ending:null,dialogueProgress:{},flags:[],manualSavedAt:null,autoSavedAt:null};
}
function append(s,type,c,extra={}){
 const id=`shift:${s.shift}:${type}:${c?.id||extra.personId||extra.id}`;
 if(s.events.some(e=>e.id===id))return false;
 const event={id,seq:++s.seq,type,chapter:c?.chapter||s.chapter,...(c?{caseId:c.id,personId:c.personId}:{}),...extra};
 s.events.push(event);
 if(['heard','return'].includes(type)){s.chapterStarts[event.chapter]||={};s.chapterStarts[event.chapter][type]??=event.id;}
 return true;
}
function addProof(s,p){if(!p?.id||proofIds(s).has(p.id))return;s.proofs.push({...p,seq:s.seq});}
function chapterOneSeed(s){const h=first(s,'heard',1,e=>['glove','timetable'].includes(e.caseId)),r=first(s,'return',1,e=>['glove','timetable'].includes(e.caseId));return h&&r?h.caseId!==r.caseId?'C':h.caseId==='glove'?'A':'B':null;}

/** Pure, reproducible 10-point comparison; missing historical order is absent,
 * never inferred from the order of a completed-case collection. */
export function routeDecision(state){
 const scores={A:0,B:0,C:0},missing=[],seed=chapterOneSeed(state);
 if(seed)scores[seed]++;else missing.push('chapter1');
 for(let n=2;n<=4;n++)for(const [type,points]of [['heard',1],['return',2]]){
  const r=eventRoute(first(state,type,n));if(r)scores[r]+=points;else missing.push(`chapter${n}:${type}`);
 }
 const max=Math.max(...Object.values(scores)),tied=routes.filter(r=>scores[r]===max);
 let route=max>0&&tied.length===1?tied[0]:null;
 if(!route&&max>0){for(const type of ['return','heard']){for(const n of [4,3,2]){const r=eventRoute(first(state,type,n));if(tied.includes(r)){route=r;break;}}if(route)break;}if(!route&&tied.includes(seed))route=seed;}
 // Explicit re-visits only resolve missing historical information; they are
 // neither first returns nor hint-recovery events and never add score.
 if(!route){const recovery=(state.events||[]).filter(e=>e.type==='restore-route').sort((a,b)=>a.seq-b.seq).find(e=>tied.includes(e.route));if(recovery)route=recovery.route;}
 return {route,scores,tied,missing,recoveryRequired:!route,candidates:tied.map(r=>({A:'en',B:'rii',C:'maki'}[r])),seed};
}
function lockRoute(s){if(s.route||!done(s,4))return;const d=routeDecision(s);if(d.route){s.route=d.route;s.routeRecovery=null;s.routeLockedAt=s.seq;s.routeScore=clone(d.scores);}else s.routeRecovery={candidates:d.candidates,tied:d.tied,missing:d.missing};}
function available(s,c){return c&&c.chapter===s.chapter&&(c.chapter!==1||c.id==='bell'||owns(s,'bell'));}
function heard(s,c){
 if(!available(s,c)||s.heard.includes(c.id))return;
 s.heard.push(c.id);append(s,'heard',c);
 const e=data.routeEvidence?.find(e=>e.caseId===c.id);if(e&&(c.chapter<2||c.chapter>4||first(s,'heard',c.chapter)?.caseId===c.id))addProof(s,{...e.heard,caseId:c.id,kind:'testimony'});
}
function accept(s,c){if(available(s,c)&&s.heard.includes(c.id)&&!s.accepted.includes(c.id)){s.accepted.push(c.id);s.tracked=c.id;}}
function applyEffects(s,effects){for(const effect of effects||[]){const split=effect.indexOf(':'),type=effect.slice(0,split),id=effect.slice(split+1);if(type==='heard')heard(s,entry(id));if(type==='accept')accept(s,entry(id));if(type==='fact')addProof(s,{id,kind:'request'});}}
function appraisalData(c){return {playerIds:ids,station:{caseOrder:[c.id]},cases:[c]};}
function appraisalReady(s,c){if(!c||!s.appraisalWork[c.id])return false;try{const d=appraisalData(c),a=createAppraisal(d,s.playerId);a.scene='desk';a.work[c.id]=s.appraisalWork[c.id];return evaluateAppraisal(d,a).ok;}catch{return false;}}
function validProof(s,event){const e=data.routeEvidence?.find(e=>e.return.id===event.id||e.heard.id===event.id);if(e){const c=entry(e.caseId),type=e.return.id===event.id?'return':'heard';return (type==='return'?owns(s,e.caseId):s.heard.includes(e.caseId))&&(c.chapter<2||c.chapter>4||first(s,type,c.chapter)?.caseId===c.id);}const q=data.contextualQuestions?.find(q=>q.grantsProof===event.id);return !q||orderedQuestions(s,q.personId).includes(q);}
export function orderedQuestions(state,npcId){const known=proofIds(state);return (data?.contextualQuestions||[]).filter(q=>q.personId===npcId&&(q.requiresProofs||[]).every(id=>known.has(id))&&(q.requiresHeard||[]).every(id=>state.heard.includes(id))&&(q.requiresResolved||[]).every(id=>owns(state,id)));}

export function storyReduce(state,event){
 if(!state||!event)return state;
 const s=clone(state),c=entry(event.caseId);
 switch(event.type){
  case 'question':{
   const conv=data.dialogue.conversations[event.npcId];if(!conv)break;
   const request=entry(conv.case);if(request&&!available(s,request)&&!owns(s,request.id))break;
   const node=event.nodeId||s.dialogueProgress[event.npcId]?.node||conv.entry.initial;
   const choice=conv.nodes[node]?.choices.find(q=>q.id===event.choiceId);if(!choice)break;
   // Choice effects must belong to the actual speaker and their active node.
   const current=s.dialogueProgress[event.npcId]?.node||conv.entry.initial;
   if(node!==current)break;
   applyEffects(s,choice.effects);break;
  }
  case 'accept':accept(s,c);break;
  case 'proof':if(validProof(s,event))addProof(s,{id:event.id,caseId:event.caseId,kind:event.kind||'field',text:event.text});break;
  case 'prepare-return':if(c&&s.accepted.includes(c.id)&&!owns(s,c.id)&&!s.readyReturns.includes(c.id)&&appraisalReady(s,c))s.readyReturns.push(c.id);break;
  case 'return':{
   if(!c||!available(s,c)||owns(s,c.id)||!s.accepted.includes(c.id)||!s.readyReturns.includes(c.id)||!appraisalReady(s,c)||(event.npcId&&event.npcId!==c.personId))break;
   s.resolved.push(c.id);s.readyReturns=s.readyReturns.filter(id=>id!==c.id);append(s,'return',c);
   s.hints.returnRemainder=(s.hints.returnRemainder||0)+1;
   if(s.hints.returnRemainder>=2){s.hints.returnRemainder=0;s.hints.remaining=Math.min(3,s.hints.remaining+1);}
   if(done(s,1)&&!s.chapterClues[1]){const route=chapterOneSeed(s);if(route)s.chapterClues[1]={route};}
   s.postcards=Object.fromEntries(data.chapters.map(ch=>[ch.number,ch.caseIds.filter(id=>owns(s,id)).length]));
   lockRoute(s);break;
  }
  case 'update-work':if(c&&s.accepted.includes(c.id)&&!owns(s,c.id))s.appraisalWork[c.id]=clone(event.work);break;
  case 'update-inspection':if(c)s.inspections[c.id]=clone(event.inspection);break;
  case 'position':s.position=sanitizePosition(event.position,s.resolved);break;
  case 'mode':if(modes.includes(event.mode))s.mode=event.mode;break;
  case 'track':if(c&&c.chapter===s.chapter&&!owns(s,c.id))s.tracked=c.id;break;
  case 'hint':{
   if(!event.valid||typeof event.objectiveId!=='string')break;
   const old=s.hints.used.includes(event.objectiveId);
   if(!old&&s.hints.remaining===0)break;
   if(!old){s.hints.remaining--;s.hints.used.push(event.objectiveId);}
   s.hints.active=event.objectiveId;s.hints.visible=true;break;
  }
  case 'hint-hide':s.hints.visible=false;break;
  case 'objective-complete':if(event.objectiveId&&!s.hints.completed.includes(event.objectiveId))s.hints.completed.push(event.objectiveId);if(s.hints.active===event.objectiveId){s.hints.visible=false;s.hints.active=null;}break;
  case 'dialogue':s.activeNpc=event.npcId;s.dialogueProgress[event.npcId]=clone(event.progress);break;
  case 'npc-runtime':s.npcRuntime=clone(event.runtime);break;
  case 'puzzle':if(event.id)s.puzzleWork[event.id]=clone(event.work);break;
  case 'flag':if(typeof event.id==='string'&&!s.flags.includes(event.id))s.flags.push(event.id);break;
  case 'next-chapter':if(s.chapter<6&&done(s,s.chapter)&&!(s.chapter===4&&!s.route)){s.chapter++;s.tracked=chapterCases(s.chapter)[0];s.mode='field';s.activeCase=null;s.activeNpc=null;s.position=spawn('chapter'+s.chapter);}break;
  case 'recover-route':{
   if(!s.routeRecovery||!s.routeRecovery.candidates.includes(event.npcId))break;
   append(s,'restore-route',null,{personId:event.npcId,route:affinity[event.npcId],chapter:4});lockRoute(s);if(s.route){s.chapter=4;s.tracked=chapterCases(4)[0];}break;
  }
  case 'finish-ending':if(event.verified&&s.route===event.route&&routes.includes(s.route)&&allCases().every(id=>owns(s,id))){s.ending={route:s.route,shift:s.shift,atSeq:s.seq};s.seenEndings=unique([...s.seenEndings,s.route]);s.mode='ending';}break;
  case 'new-shift':{
   if(!s.ending)break;
   const next=createStoryState(s.playerId),archive=clone(s);delete archive.archives;
   next.shift=s.shift+1;next.revision=s.revision;next.writeId=s.writeId;next.archives=[...s.archives,archive];next.seenEndings=[...s.seenEndings];
   if(event.skipOpening)next.mode='field';return next;
  }
 }
 return s;
}

function markMissingOrder(s){for(let n=1;n<=4;n++)for(const [type,list]of [['heard',s.heard],['return',s.resolved]]){const eligible=id=>entry(id)?.chapter===n&&(n!==1||['glove','timetable'].includes(id));if(list.some(eligible)&&!s.events.some(e=>e.type===type&&e.chapter===n&&eligible(e.caseId)))s.orderMissing=unique([...s.orderMissing,`${n}:${type}`]);}}
function hydrate(raw,playerId){
 if(!raw||raw.schemaVersion!==3||raw.playerId!==playerId||!Number.isSafeInteger(raw.revision)||raw.revision<0||!Array.isArray(raw.resolved))throw Error('勤務札の形式が一致しません。');
 const s={...createStoryState(playerId),...clone(raw)},cases=allCases();
 for(const name of ['heard','accepted','resolved','readyReturns'])s[name]=unique((Array.isArray(s[name])?s[name]:[]).filter(id=>cases.includes(id)));
 s.chapter=Math.max(1,Math.min(6,Number.isInteger(s.chapter)?s.chapter:1));
 s.proofs=Array.isArray(s.proofs)?s.proofs.filter(p=>typeof p==='string'||p&&typeof p.id==='string'):[];
 s.events=Array.isArray(s.events)?s.events.filter(e=>e&&Number.isSafeInteger(e.seq)&&e.seq>0&&['heard','return','restore-route'].includes(e.type)):[];
 s.events=s.events.filter((e,i,es)=>es.findIndex(x=>(x.id&&x.id===e.id)||(x.type===e.type&&(x.caseId||x.personId)===(e.caseId||e.personId)))===i).sort((a,b)=>a.seq-b.seq);
 s.seq=Math.max(0,Number.isSafeInteger(s.seq)?s.seq:0,...s.events.map(e=>e.seq));
 s.orderMissing=unique(Array.isArray(s.orderMissing)?s.orderMissing:[]);markMissingOrder(s);s.route=routes.includes(s.route)?s.route:null;s.routeRecovery=null;lockRoute(s);
 s.position=sanitizePosition(s.position,s.resolved);s.mode=modes.includes(s.mode)?s.mode:'field';
 s.hints={remaining:3,max:3,used:[],active:null,visible:false,completed:[],returnRemainder:s.resolved.length%2,...s.hints};
 s.hints.remaining=Math.min(3,Math.max(0,Number(s.hints.remaining)||0));s.hints.max=3;
 for(const key of ['used','completed'])s.hints[key]=unique((Array.isArray(s.hints[key])?s.hints[key]:[]).filter(id=>typeof id==='string'));
 s.flags=unique((Array.isArray(s.flags)?s.flags:[]).filter(id=>typeof id==='string'));
 for(const key of ['appraisalWork','inspections','dialogueProgress','puzzleWork','npcRuntime','chapterStarts','chapterClues'])if(!s[key]||Array.isArray(s[key])||typeof s[key]!=='object')s[key]={};
 for(const [id,work]of Object.entries(s.appraisalWork)){const c=entry(id);if(!c){delete s.appraisalWork[id];continue;}const d=appraisalData(c),a=createAppraisal(d,playerId);a.scene='desk';a.work[id]=work;const loaded=loadSlot({getItem:()=>JSON.stringify(a)},d,playerId);if(loaded.state)s.appraisalWork[id]=loaded.state.work[id];else delete s.appraisalWork[id];}
s.readyReturns=s.readyReturns.filter(id=>appraisalReady(s,entry(id)));
 s.seenEndings=unique((s.seenEndings||[]).filter(id=>routes.includes(id)));s.archives=Array.isArray(s.archives)?s.archives:[];
 if(s.routeRecovery){s.chapter=4;s.position=spawn('chapter4');s.mode='field';}
 if(s.mode==='desk'&&!entry(s.activeCase||s.tracked))s.mode='field';
 return s;
}
function migrate(appraisal,rpg,history){
 const s=createStoryState(appraisal.playerId);s.resolved=[...appraisal.returnedIds];s.heard=[...s.resolved];s.accepted=[...s.resolved];
 s.appraisalWork=clone(appraisal.work);s.legacySnapshot=clone(rpg||appraisal);s.migratedFrom=rpg?2:1;
 s.postcards={1:appraisal.postcardStage};s.hints.returnRemainder=s.resolved.length%2;
 s.tracked=appraisal.caseId||'bell';s.activeCase=appraisal.caseId||'bell';
 const partial=appraisal.scene==='desk'||rpg?.mode==='desk';
 if(partial){s.heard=unique([...s.heard,s.activeCase]);s.accepted=unique([...s.accepted,s.activeCase]);}
 s.mode=s.resolved.length===3?'field':partial?'desk':appraisal.scene==='intro'?'opening':appraisal.scene==='returned'?'returned':'field';
 s.position=spawn(s.activeCase==='glove'?'haru-home':s.activeCase==='timetable'?'courier-home':'hall');
 if(s.resolved.length===3)s.position=spawn('waiting-room');
 // No order is fabricated: the old array is a completion set, not an event log.
 // If an explicitly sequenced history exists, only its documented events count.
 if(Array.isArray(history?.events)){
  const valid=history.events.filter(e=>{const c=entry(e.caseId);return c&&c.chapter===1&&['heard','return'].includes(e.type)&&Number.isSafeInteger(e.seq)&&e.seq>0&&(!e.chapter||e.chapter===c.chapter)&&(!e.personId||e.personId===c.personId)&&(!e.playerId||e.playerId===s.playerId)&&(e.type!=='return'||s.resolved.includes(e.caseId));}).sort((a,b)=>a.seq-b.seq);
  if(new Set(valid.map(e=>e.seq)).size===valid.length)for(const e of valid)if(!s.events.some(old=>old.type===e.type&&old.caseId===e.caseId)){const c=entry(e.caseId);s.events.push({...clone(e),id:e.id||`legacy:v2:${e.type}:${e.caseId}`,chapter:1,personId:c.personId});}
  s.heard=unique([...s.heard,...s.events.filter(e=>e.type==='heard').map(e=>e.caseId)]);
 }
 if(history?.hints&&Number.isInteger(history.hints.remaining)&&history.hints.remaining>=0&&history.hints.remaining<=3){s.hints={...s.hints,remaining:history.hints.remaining,used:unique((Array.isArray(history.hints.used)?history.hints.used:[]).filter(id=>typeof id==='string')),completed:unique((Array.isArray(history.hints.completed)?history.hints.completed:[]).filter(id=>typeof id==='string')),active:typeof history.hints.active==='string'?history.hints.active:null,visible:!!history.hints.visible};}
 s.seq=Math.max(0,...s.events.map(e=>e.seq));markMissingOrder(s);return s;
}
export function loadStorySlot(storage,legacyData,playerId){
 if(!ids.includes(playerId))return {state:null,error:'勤務札の持ち主を確認できません。',migrated:false};
 try{
  const encoded=storage.getItem(storySlotKey(playerId));
  if(encoded!==null){try{return {state:hydrate(JSON.parse(encoded),playerId),error:null,migrated:false};}catch{return {state:null,error:'新しい勤務札を読み取れませんでした。元の保存は変更していません。',migrated:false};}}
  const oldRpg=storage.getItem(rpgSlotKey(playerId));let legacy,rpg,history;
  if(oldRpg!==null){const result=loadRpgSlot({getItem:k=>storage.getItem(k),setItem(){throw Error('read only');}},legacyData,playerId);if(!result.state)return {...result,migrated:false};rpg=result.state;legacy=rpg.appraisal;history=JSON.parse(oldRpg);}
  else {const result=loadSlot(storage,legacyData,playerId);if(!result.state)return {...result,migrated:false};legacy=result.state;}
  const state=migrate(legacy,rpg,history);const result=saveStorySlot(storage,state);
  return {state,error:result.ok?null:'旧版を読み込みましたが、移行の保存ができませんでした。'+result.error,migrated:result.ok};
 }catch{return {state:null,error:'保存領域を読み込めません。元の記録は変更していません。',migrated:false};}
}
const failure=(error='保存できませんでした。元の記録は残っています。閉じる前に「記録 セーブ」で再試行してください。',conflict=false)=>({ok:false,error,conflict});
export function saveStorySlot(storage,state,{replaceInvalid=false,manual=false}={}){
 if(!state||state.schemaVersion!==3||!ids.includes(state.playerId))return failure('保存する勤務札の形式が一致しません。');
 const key=storySlotKey(state.playerId),pending=pendingStorySlotKey(state.playerId);
 try{
  const previous=storage.getItem(key);let stored;
  if(previous!==null){try{stored=JSON.parse(previous);if(stored.schemaVersion!==3||stored.playerId!==state.playerId||!Array.isArray(stored.resolved))stored=undefined;}catch{}if(!stored&&!replaceInvalid)return failure('保存済みの勤務札を確認できないため上書きしません。元の記録は残っています。');}
  if(stored&&(stored.revision!==state.revision||stored.writeId!==state.writeId))return failure('別の画面で勤務札が更新されています。「保存された勤務札を読み直す」で確認してください。',true);
  const now=new Date().toISOString(),candidate={...state,revision:(Number(state.revision)||0)+1,writeId:globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random()}`,autoSavedAt:now,manualSavedAt:manual?now:state.manualSavedAt};
  const encoded=JSON.stringify(candidate);storage.setItem(pending,encoded);if(storage.getItem(pending)!==encoded)return failure();
  if(storage.getItem(key)!==previous)return failure('別の画面で勤務札が更新されたため上書きしません。',true);
  storage.setItem(key,encoded);if(storage.getItem(key)!==encoded)return failure('保存の確認ができませんでした。',true);
  state.revision=candidate.revision;state.writeId=candidate.writeId;state.autoSavedAt=now;state.manualSavedAt=candidate.manualSavedAt;
  try{storage.removeItem?.(pending);}catch{}
  return {ok:true,error:null,conflict:false};
 }catch{return failure();}
}
