/* Explicit offline snapshots; no skipWaiting, no clients.claim, no save-data access. */
importScripts('./offline-cache.js','./offline-manifest.js');
const offline=MoonOfflineCache.createOfflineManager({manifest:self.MOON_OFFLINE,scope:self.registration.scope});
const liveClients=async()=> (await self.clients.matchAll({type:'window',includeUncontrolled:true})).filter(client=>MoonOfflineCache.inScope(client.url,self.registration.scope));
self.addEventListener('install',event=>{event.waitUntil(Promise.resolve());});
self.addEventListener('activate',event=>{event.waitUntil(liveClients().then(clients=>offline.activate(clients.map(client=>client.id))));});
self.addEventListener('fetch',event=>{
 if(!['GET','HEAD'].includes(event.request.method)||!MoonOfflineCache.inScope(event.request.url,self.registration.scope))return;
 event.respondWith((async()=>offline.respond(event.request,{clientId:event.clientId,resultingClientId:event.resultingClientId,liveClientIds:event.request.mode==='navigate'?(await liveClients()).map(client=>client.id):[]}))());
});
self.addEventListener('message',event=>{
 const message=event.data,port=event.ports?.[0];
 if(!message||!port||!['STATUS','DOWNLOAD','CANCEL'].includes(message.type)||!event.source?.url||!MoonOfflineCache.inScope(event.source.url,self.registration.scope))return;
 const send=(type,status)=>{try{port.postMessage({requestId:message.requestId,type,...status});}catch{}};
 event.waitUntil((async()=>{
  try{
   if(message.type==='STATUS'){send('result',await offline.status(event.source.id));return;}
   if(message.type==='CANCEL'){offline.cancel();send('result',await offline.status(event.source.id));return;}
   const result=await offline.download(status=>send('progress',status));send('result',result);
  }catch(error){let status={};try{status=await offline.status(event.source.id);}catch{}send('error',{...status,error:error.message,errorCode:error.code||'storage'});}
 })());
});
