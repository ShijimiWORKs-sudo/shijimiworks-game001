/* Shared classic-worker core. No DOM, localStorage, install hooks or implicit downloads. */
(function(global){
 'use strict';
 const INTERNAL='__moon_offline__/';
 const SHA_HEADER='X-Moon-Offline-Sha256',SIZE_HEADER='X-Moon-Offline-Size';
 const jsonResponse=value=>new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
 const issue=(code,message)=>Object.assign(new Error(message),{code});
 function scopeURL(value){const url=new URL(value);if(!['https:','http:'].includes(url.protocol)||url.search||url.hash||!url.pathname.endsWith('/'))throw issue('manifest','不正なゲーム公開範囲です。');return url;}
 function inScope(value,scope){try{const url=new URL(value),base=scopeURL(scope);return url.origin===base.origin&&url.pathname.startsWith(base.pathname)&&!url.username&&!url.password;}catch{return false;}}
 function normalizeManifest(input,scope){
  const base=scopeURL(scope);
  if(!input||typeof input.version!=='string'||!/^[a-zA-Z0-9._-]{1,128}$/.test(input.version)||!Array.isArray(input.files)||!input.files.length)throw issue('manifest','オフライン一覧の版・ファイルを確認できません。');
  const seen=new Set(),files=input.files.map(file=>{
   if(typeof file?.url!=='string'||!file.url.startsWith('./')||file.url.includes('\\')||file.url.includes('?')||file.url.includes('#'))throw issue('manifest','公開範囲外のファイルです: '+file?.url);
   let decoded;try{decoded=decodeURIComponent(file.url.slice(2));}catch{throw issue('manifest','URLを読み取れません: '+file.url);}
   if(!decoded||decoded.split('/').some(part=>!part||part==='.'||part==='..')||decoded.includes('\\')||decoded.includes('\0')||decoded.startsWith(INTERNAL))throw issue('manifest','不正なファイル参照です: '+file.url);
   const url=new URL(file.url,base).href;
   if(!inScope(url,base)||seen.has(url)||!Number.isSafeInteger(file.size)||file.size<0||!/^\w{64}$/.test(file.sha256||'')||!/^[a-f0-9]{64}$/i.test(file.sha256))throw issue('manifest','オフライン一覧のサイズ・署名が不正です: '+file.url);
   seen.add(url);return {url,relativeUrl:file.url,size:file.size,sha256:file.sha256.toLowerCase()};
  });
  const totalBytes=files.reduce((sum,file)=>sum+file.size,0);
  if(!Number.isSafeInteger(totalBytes)||totalBytes!==input.totalBytes||!seen.has(new URL('./index.html',base).href))throw issue('manifest','オフライン一覧の合計・起動ページが不正です。');
  return {version:input.version,files,totalBytes};
 }
 const serialManifest=manifest=>({version:manifest.version,files:manifest.files.map(f=>({url:f.relativeUrl,size:f.size,sha256:f.sha256})),totalBytes:manifest.totalBytes});
 function cacheNames(scope,version){const prefix='moon-offline-v1:'+encodeURIComponent(scopeURL(scope).href)+':';return {prefix,meta:prefix+'meta',release:prefix+'release:'+version};}
 function parseRange(header,size){
  if(!Number.isSafeInteger(size)||size<0)return null;
  const match=/^bytes=(\d*)-(\d*)$/i.exec(String(header).trim());
  if(!match||(!match[1]&&!match[2])||size===0)return null;
  const first=match[1]?Number(match[1]):null,last=match[2]?Number(match[2]):null;
  if((first!==null&&!Number.isSafeInteger(first))||(last!==null&&!Number.isSafeInteger(last)))return null;
  const start=first===null?Math.max(0,size-last):first,end=first===null?size-1:last===null?size-1:Math.min(last,size-1);
  return first===null&&last===0||start<0||start>=size||end<start?null:{start,end};
 }
 async function rangedResponse(request,response){
  const headers=new Headers(response.headers);headers.set('Accept-Ranges','bytes');headers.delete('Content-Encoding');
  if(request.method==='HEAD')return new Response(null,{status:200,headers});
  const range=request.headers.get('Range'),ifRange=request.headers.get('If-Range');
  if(!range||ifRange&&ifRange!==headers.get('ETag'))return new Response(response.body,{status:200,headers});
  const blob=await response.blob(),selected=parseRange(range,blob.size);
  if(!selected){headers.set('Content-Range','bytes */'+blob.size);headers.set('Content-Length','0');return new Response(null,{status:416,headers});}
  const {start,end}=selected;headers.set('Content-Range',`bytes ${start}-${end}/${blob.size}`);headers.set('Content-Length',String(end-start+1));
  return new Response(blob.slice(start,end+1),{status:206,headers});
 }
 const validCached=(response,file)=>!!response&&response.status===200&&response.headers.get(SHA_HEADER)===file.sha256&&response.headers.get(SIZE_HEADER)===String(file.size)&&response.headers.get('Content-Length')===String(file.size);
 async function readJSON(cache,url){const response=await cache.match(url);if(!response)return null;try{return await response.json();}catch{return null;}}

 function createOfflineManager({manifest:raw,scope,caches=global.caches,fetch=global.fetch.bind(global),crypto=global.crypto,now=()=>Date.now()}={}){
  const base=scopeURL(scope).href,manifest=normalizeManifest(raw,base),names=cacheNames(base,manifest.version);
  const metaURL=name=>new URL(INTERNAL+name,base).href;
  const manifestURL=metaURL('manifest'),readyURL=metaURL('ready'),servingURL=metaURL('serving');
  const pinURL=id=>metaURL('clients/'+encodeURIComponent(id));
  const metadata=()=>caches.open(names.meta),release=version=>caches.open(cacheNames(base,version).release);
  let task=null,abort=null,currentUrl=null,lastError=null,selection=Promise.resolve(),progressCount=null;
  const readinessDuringDownload=new Map();
  const observers=new Set();
  const notify=status=>{for(const observer of observers)try{observer({...status});}catch{}};
  async function storedManifest(version){
   if(!version)return null;const value=await readJSON(await release(version),manifestURL);if(!value)return null;
   try{const normalized=normalizeManifest(value,base);return normalized.version===version?normalized:null;}catch{return null;}
  }
  async function scan(value,cache){let doneFiles=0,doneBytes=0;for(const file of value.files)if(validCached(await cache.match(file.url),file)){doneFiles++;doneBytes+=file.size;}return {doneFiles,doneBytes};}
  async function releaseStatus(version){
   const value=await storedManifest(version);if(!value)return {version,ready:false,doneFiles:0,doneBytes:0};
   const cache=await release(version),count=await scan(value,cache),marker=await readJSON(cache,readyURL);
   const ready=marker?.version===version&&marker.totalBytes===value.totalBytes&&marker.totalFiles===value.files.length&&count.doneFiles===value.files.length&&count.doneBytes===value.totalBytes;
   return {version,ready,...count,completedAt:marker?.completedAt||0,manifest:value};
  }
  async function readyReleases(){
   const prefix=names.prefix+'release:',results=[];
   for(const name of await caches.keys())if(name.startsWith(prefix)){const result=await releaseStatus(name.slice(prefix.length));if(result.ready)results.push(result);}
   return results.sort((a,b)=>(b.version===manifest.version)-(a.version===manifest.version)||b.completedAt-a.completedAt||a.version.localeCompare(b.version));
  }
  async function status(clientId){
   const cache=await release(manifest.version),count=progressCount?{...progressCount}:await scan(manifest,cache),stored=await readJSON(cache,manifestURL),marker=await readJSON(cache,readyURL);
   const same=stored&&JSON.stringify(stored)===JSON.stringify(serialManifest(manifest));
   const ready=!!same&&marker?.version===manifest.version&&marker.totalFiles===manifest.files.length&&marker.totalBytes===manifest.totalBytes&&count.doneFiles===manifest.files.length;
   const meta=await metadata(),pin=clientId?await readJSON(meta,pinURL(clientId)):null,serving=pin??await readJSON(meta,servingURL),servingVersion=serving?.version||null;
   let servingReady=false;
   if(servingVersion===manifest.version)servingReady=ready;
   else if(servingVersion){if(task&&readinessDuringDownload.has(servingVersion))servingReady=readinessDuringDownload.get(servingVersion);else{servingReady=(await releaseStatus(servingVersion)).ready;if(task)readinessDuringDownload.set(servingVersion,servingReady);}}
   return {version:manifest.version,servingVersion,ready,servingReady,downloading:!!task,...count,totalFiles:manifest.files.length,totalBytes:manifest.totalBytes,currentUrl,error:lastError?.message||null,errorCode:lastError?.code||null};
  }
  async function signature(bytes){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');}
  async function fetchVerified(file,signal){
   let response;try{response=await fetch(file.url,{cache:'no-store',credentials:'same-origin',redirect:'error',signal,headers:{'Accept':'*/*'}});}catch(error){if(signal.aborted)throw issue('cancelled','保存を中断しました。保存済みの続きから再開できます。');throw issue('network','取得できません: '+file.relativeUrl+' ('+error.message+')');}
   if(response.status!==200||response.type==='opaque'||response.url&&(!inScope(response.url,base)||new URL(response.url).href!==file.url))throw issue('network','完全なファイルを取得できません: '+file.relativeUrl+' (HTTP '+response.status+')');
   let bytes;try{bytes=await response.arrayBuffer();}catch(error){throw issue(signal.aborted?'cancelled':'network','ファイルの受信が途切れました: '+file.relativeUrl);}
   if(bytes.byteLength!==file.size||await signature(bytes)!==file.sha256)throw issue('integrity','サイズ・署名が一致しません: '+file.relativeUrl+'。更新の配信完了後に再試行してください。');
   const headers=new Headers(response.headers);headers.delete('Content-Encoding');headers.delete('Content-Range');headers.delete('Vary');headers.set('Content-Length',String(file.size));headers.set('Accept-Ranges','bytes');headers.set('ETag','"'+file.sha256+'"');headers.set(SHA_HEADER,file.sha256);headers.set(SIZE_HEADER,String(file.size));
   return new Response(bytes,{status:200,headers});
  }
  async function download(observer){
   if(observer)observers.add(observer);
   if(task){try{return {...await task,downloading:false};}finally{if(observer)observers.delete(observer);}}
   lastError=null;abort=new AbortController();readinessDuringDownload.clear();
   task=(async()=>{
    const cache=await release(manifest.version),existing=await readJSON(cache,manifestURL),serialized=serialManifest(manifest);
    if(existing&&JSON.stringify(existing)!==JSON.stringify(serialized))throw issue('manifest','同じ版番号に別のファイル一覧があります。配布版を更新してください。');
    try{
     await cache.put(manifestURL,jsonResponse(serialized));
     const previous=(await readyReleases()).filter(value=>value.version!==manifest.version);
     previous.forEach(value=>readinessDuringDownload.set(value.version,true));progressCount=await scan(manifest,cache);
     notify(await status());
     for(const file of manifest.files){
      if(abort.signal.aborted)throw issue('cancelled','保存を中断しました。保存済みの続きから再開できます。');
      if(validCached(await cache.match(file.url),file))continue;
      await cache.delete(readyURL);currentUrl=file.relativeUrl;notify(await status());
      let response;
      for(const prior of previous){const candidate=await (await release(prior.version)).match(file.url);if(validCached(candidate,file)){response=candidate;break;}}
      if(!response)response=await fetchVerified(file,abort.signal);
      if(abort.signal.aborted)throw issue('cancelled','保存を中断しました。保存済みの続きから再開できます。');
      await cache.put(file.url,response);progressCount.doneFiles++;progressCount.doneBytes+=file.size;notify(await status());
     }
     const count=await scan(manifest,cache);progressCount=count;
     if(count.doneFiles!==manifest.files.length||count.doneBytes!==manifest.totalBytes)throw issue('storage','保存したファイルを確認できません。空き容量を確かめて再試行してください。');
     await cache.put(readyURL,jsonResponse({version:manifest.version,totalFiles:manifest.files.length,totalBytes:manifest.totalBytes,completedAt:now()}));
     currentUrl=null;return await status();
    }catch(error){lastError=error.code?error:issue('storage','端末へ保存できません: '+(currentUrl||'保存情報')+' ('+error.message+')');throw lastError;}
   })();
   try{const result=await task;return {...result,downloading:false};}finally{task=null;abort=null;currentUrl=null;progressCount=null;readinessDuringDownload.clear();if(observer)observers.delete(observer);}
  }
  function cancel(){abort?.abort();}

  // Navigation pins make an old page retain one complete snapshot even if a
  // worker restarts between its HTML request and later data/media requests.
  async function chooseServing(liveClientIds=[],navigation={}){
   const meta=await metadata(),old=await readJSON(meta,servingURL),others=liveClientIds.filter(id=>id!==navigation.resultingClientId);
   let chosen=old?.version||null;
   if(!chosen||others.length===0||!(await releaseStatus(chosen)).ready){const candidates=await readyReleases();chosen=candidates[0]?.version||chosen;}
   if(chosen!==old?.version)await meta.put(servingURL,jsonResponse({version:chosen}));
   if(navigation.resultingClientId||navigation.clientId)await meta.put(pinURL(navigation.resultingClientId||navigation.clientId),jsonResponse({version:chosen}));
   const keep=new Set([...liveClientIds,navigation.resultingClientId,navigation.clientId].filter(Boolean));
   for(const request of await meta.keys())if(request.url.startsWith(metaURL('clients/'))){const id=decodeURIComponent(request.url.slice(metaURL('clients/').length));if(!keep.has(id))await meta.delete(request);}
   return chosen;
  }
  const serialize=fn=>{const result=selection.then(fn,fn);selection=result.catch(()=>{});return result;};
  const activate=(liveClientIds=[])=>serialize(()=>chooseServing(liveClientIds));
  async function respond(request,{clientId='',resultingClientId='',liveClientIds=[]}={}){
   if(!['GET','HEAD'].includes(request.method)||!inScope(request.url,base))return fetch(request);
   const url=new URL(request.url),isNavigation=request.mode==='navigate';
   let version;
   if(isNavigation)version=await serialize(()=>chooseServing(liveClientIds,{clientId,resultingClientId}));
   else{const meta=await metadata(),pin=clientId?await readJSON(meta,pinURL(clientId)):null;version=(pin??await readJSON(meta,servingURL))?.version;}
   if(!version)return fetch(request);
   const value=await storedManifest(version);
   if(!value)return new Response('保存した版を確認できません。オンラインで保存し直してください。',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
   url.search='';
   const requested=isNavigation&&(url.pathname===new URL(base).pathname||url.pathname===new URL('./index.html',base).pathname)?new URL('./index.html',base).href:url.href;
   const file=value.files.find(entry=>entry.url===requested);
   if(!file)return fetch(request);
   const cached=await (await release(version)).match(file.url);
   if(!validCached(cached,file))return new Response('保存したファイルがありません: '+file.relativeUrl+'。オンラインで保存し直してください。',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
   return rangedResponse(request,cached);
  }
  return {manifest,names,status,download,cancel,activate,respond,releaseStatus};
 }
 global.MoonOfflineCache=Object.freeze({normalizeManifest,cacheNames,inScope,parseRange,rangedResponse,validCached,createOfflineManager,SHA_HEADER,SIZE_HEADER,INTERNAL});
})(globalThis);
