// The install UI never changes the game's localStorage or ordinary save keys.
// Register only after a deliberate save request; file:// and HTTP LAN keep playing.
export function createOfflineSupport({onChange=()=>{}}={}){
 const scope=new URL('./',import.meta.url).href;
 const supported=location.protocol!=='file:'&&globalThis.isSecureContext&&'serviceWorker' in navigator;
 let registration=null,downloadWorker=null,serial=0,operation=0;
 const emptySnapshot={version:null,servingVersion:null,ready:false,servingReady:false,downloading:false,doneFiles:0,totalFiles:0,doneBytes:0,totalBytes:0,currentUrl:''};
 const state={...emptySnapshot,supported,phase:'idle',busy:false,error:'',persistent:null};
 if(!supported)state.phase='unsupported';
 const emit=patch=>{Object.assign(state,patch);onChange({...state});};
 const getState=()=>({...state});
 async function findRegistration(){
  const found=await navigator.serviceWorker.getRegistration(scope);
  return found?.scope===scope?found:null;
 }
 async function settledWorker(reg){
  const installing=reg.installing;
  if(installing&&installing.state!=='installed'&&installing.state!=='activated'){
   await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>finish(Error('保存の準備が時間内に終わりませんでした。通信を確かめて再試行してください。')),30000);
    const finish=error=>{clearTimeout(timer);installing.removeEventListener('statechange',changed);error?reject(error):resolve();};
    const changed=()=>{if(['installed','activated'].includes(installing.state))finish();else if(installing.state==='redundant')finish(Error('保存の準備に失敗しました。通信を確かめて再試行してください。'));};
    installing.addEventListener('statechange',changed);changed();
   });
  }
  const worker=reg.waiting||reg.active;
  if(!worker)throw Error('保存の準備ができていません。もう一度お試しください。');
  return worker;
 }
 function request(worker,type,onProgress=()=>{}){
  return new Promise((resolve,reject)=>{
   const channel=new MessageChannel(),requestId='moon-'+(++serial);let timer;
   const cleanup=()=>{clearTimeout(timer);channel.port1.close();};
   const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>{cleanup();reject(Error('端末への保存が中断されました。画面を開いたまま再試行してください。'));},type==='DOWNLOAD'?90000:20000);};
   channel.port1.onmessage=event=>{
    const reply=event.data;if(reply?.requestId!==requestId)return;arm();
    if(reply.type==='progress'){onProgress(reply);return;}
    cleanup();if(reply.type==='error'){const error=Error(reply.error||'保存できませんでした。');error.reply=reply;reject(error);}else resolve(reply);
   };
   arm();try{worker.postMessage({type,requestId},[channel.port2]);}catch(error){cleanup();reject(error);}
  });
 }
 function accept(reply,extra={}){
  const fields={};
  for(const key of ['version','servingVersion','ready','servingReady','downloading','doneFiles','totalFiles','doneBytes','totalBytes','currentUrl'])if(key in reply)fields[key]=reply[key];
  emit({...fields,phase:reply.downloading?'downloading':reply.ready?'ready':reply.doneFiles?'partial':'idle',error:'',...extra});
 }
 function fail(error){
  if(error.reply)accept(error.reply);
  if(error.reply?.errorCode==='cancelled'){emit({phase:'partial',busy:false,downloading:false,currentUrl:'',error:''});return;}
  emit({phase:'error',busy:false,downloading:false,error:error.message||String(error)});
 }
 async function inspect(){
  if(!supported||state.busy)return getState();
  const ticket=++operation;emit({busy:true,phase:'checking',error:''});
  try{
   registration=await findRegistration();
   if(!registration){if(ticket===operation)emit({...emptySnapshot,busy:false,phase:'idle'});return getState();}
   const reply=await request(await settledWorker(registration),'STATUS');
   if(ticket===operation)accept(reply,{busy:false});
  }catch(error){if(ticket===operation)fail(error);}
  return getState();
 }
 async function download(){
  if(!supported||state.busy)return;
  ++operation;emit({busy:true,phase:'checking',error:''});
  // A denial is normal; never prevent play or claim permanent storage.
  const persistence=navigator.storage?.persist?navigator.storage.persist().catch(()=>false):Promise.resolve(false);
  try{
   registration=await findRegistration()||await navigator.serviceWorker.register(new URL('sw.js',scope),{scope,updateViaCache:'none'});
   const worker=await settledWorker(registration);
   downloadWorker=worker;
   emit({persistent:await persistence,phase:'downloading',downloading:true});
   const reply=await request(worker,'DOWNLOAD',progress=>accept(progress,{busy:true,phase:'downloading'}));
   accept(reply,{busy:false});
  }catch(error){fail(error);}finally{downloadWorker=null;}
 }
 async function check(){
  if(!supported||state.busy)return;
  ++operation;emit({busy:true,phase:'checking',error:''});
  try{
   registration=await findRegistration();
   if(!registration){emit({...emptySnapshot,busy:false,phase:'idle'});return;}
   await registration.update();
   accept(await request(await settledWorker(registration),'STATUS'),{busy:false});
  }catch(error){fail(error);}
 }
 async function cancel(){
  if(!registration||!state.downloading)return;
  try{await request(downloadWorker||await settledWorker(registration),'CANCEL');}catch(error){fail(error);}
 }
 return {getState,inspect,download,check,cancel};
}
