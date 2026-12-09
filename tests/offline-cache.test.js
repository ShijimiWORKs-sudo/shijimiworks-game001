import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
import '../public/offline-cache.js';
const {normalizeManifest,cacheNames,inScope,parseRange,rangedResponse,createOfflineManager,SHA_HEADER,SIZE_HEADER}=globalThis.MoonOfflineCache;
const scope='https://example.test/repo/';
const hash=value=>createHash('sha256').update(value).digest('hex');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function manifest(version='v1',content={'./index.html':'<html>v1</html>','./app.js':'version one','./audio/song.mp3':'0123456789'}){
 const files=Object.entries(content).map(([url,value])=>({url,size:Buffer.byteLength(value),sha256:hash(value)}));
 return {version,files,totalBytes:files.reduce((n,f)=>n+f.size,0)};
}
class MemoryCache{
 constructor(owner,name){this.owner=owner;this.name=name;this.entries=new Map();}
 url(request){return typeof request==='string'?request:request.url;}
 async match(request){this.owner.matches++;return this.entries.get(this.url(request))?.clone();}
 async put(request,response){const url=this.url(request);if(this.owner.failPut?.(url,this.name))throw Object.assign(Error('quota exceeded'),{name:'QuotaExceededError'});this.entries.set(url,response.clone());}
 async delete(request){return this.entries.delete(this.url(request));}
 async keys(){return [...this.entries.keys()].map(url=>new Request(url));}
}
class MemoryCaches{
 constructor(){this.entries=new Map();this.matches=0;this.deleted=[];}
 async open(name){if(!this.entries.has(name))this.entries.set(name,new MemoryCache(this,name));return this.entries.get(name);}
 async keys(){return [...this.entries.keys()];}
 async delete(name){this.deleted.push(name);return this.entries.delete(name);}
}
function rig({version='v1',content,cacheStorage=new MemoryCaches(),fetcher}={}){
 content??={'./index.html':'<html>v1</html>','./app.js':'version one','./audio/song.mp3':'0123456789'};
 const list=manifest(version,content),calls=[];
 const network=async(request,options)=>{const url=typeof request==='string'?request:request.url;calls.push({url,options});if(fetcher)return fetcher(url,options);const path='./'+new URL(url).pathname.slice(new URL(scope).pathname.length);return new Response(content[path]??'missing',{status:path in content?200:404,headers:{'Content-Type':path.endsWith('.mp3')?'audio/mpeg':'text/plain'}});};
 const manager=createOfflineManager({manifest:list,scope,caches:cacheStorage,fetch:network,crypto:webcrypto,now:()=>100});
 return {manager,list,content,calls,caches:cacheStorage,network};
}
const navigation=(url=scope)=>({url,mode:'navigate',method:'GET',headers:new Headers()});
const read=(r,path='./app.js',clientId='a')=>r.manager.respond(new Request(new URL(path,scope)),{clientId});

test('manifest validation requires scoped relative paths, unique files, known sizes and full SHA-256 signatures',()=>{
 assert.equal(normalizeManifest(manifest(),scope).files[0].url,scope+'index.html');
 for(const url of ['https://evil.test/a','/index.html','../outside','./../outside','./%2e%2e/outside','./a\\b','./a%5cb','./app.js?x=1','./app.js#x','./__moon_offline__/ready']){
  const bad=manifest();bad.files[0].url=url;assert.throws(()=>normalizeManifest(bad,scope),undefined,url);
 }
 for(const patch of [{size:-1},{size:1.5},{sha256:'x'.repeat(64)},{sha256:'abc'}]){const bad=manifest();Object.assign(bad.files[0],patch);assert.throws(()=>normalizeManifest(bad,scope));}
 const duplicate=manifest();duplicate.files.push(duplicate.files[0]);assert.throws(()=>normalizeManifest(duplicate,scope));
 const wrongTotal=manifest();wrongTotal.totalBytes++;assert.throws(()=>normalizeManifest(wrongTotal,scope));
 assert.equal(inScope('https://example.test/repo/file',scope),true);assert.equal(inScope('https://example.test/repository/file',scope),false);assert.equal(inScope('https://evil.test/repo/file',scope),false);
 assert.notEqual(cacheNames(scope,'v1').meta,cacheNames('https://example.test/','v1').meta);
});

test('byte range parser covers closed, open and suffix requests and rejects impossible or multipart ranges',()=>{
 for(const [text,value]of [['bytes=0-1',{start:0,end:1}],['bytes=5-',{start:5,end:9}],['bytes=-3',{start:7,end:9}],['bytes=8-100',{start:8,end:9}],['bytes=-100',{start:0,end:9}]])assert.deepEqual(parseRange(text,10),value,text);
 for(const text of ['bytes=','bytes=-','bytes=-0','bytes=10-','bytes=7-2','bytes=0-1,4-5','items=0-1','bytes=9007199254740992-'])assert.equal(parseRange(text,10),null,text);
 assert.equal(parseRange('bytes=0-',0),null);
});

test('cached audio/video return real 206 slices, 416 lengths, HEAD and If-Range semantics',async()=>{
 const full=()=>new Response('0123456789',{headers:{'Content-Type':'video/mp4','Content-Length':'10',ETag:'"exact"'}});
 const response=await rangedResponse(new Request(scope+'movie.mp4',{headers:{Range:'bytes=2-5'}}),full());
 assert.equal(response.status,206);assert.equal(await response.text(),'2345');assert.equal(response.headers.get('Content-Range'),'bytes 2-5/10');assert.equal(response.headers.get('Content-Length'),'4');assert.equal(response.headers.get('Content-Type'),'video/mp4');assert.equal(response.headers.get('Accept-Ranges'),'bytes');
 const invalid=await rangedResponse(new Request(scope+'movie.mp4',{headers:{Range:'bytes=20-'}}),full());assert.equal(invalid.status,416);assert.equal(invalid.headers.get('Content-Range'),'bytes */10');assert.equal(await invalid.text(),'');
 const head=await rangedResponse(new Request(scope+'movie.mp4',{method:'HEAD',headers:{Range:'bytes=0-1'}}),full());assert.equal(head.status,200);assert.equal(head.headers.get('Content-Length'),'10');assert.equal(await head.text(),'');
 const changed=await rangedResponse(new Request(scope+'movie.mp4',{headers:{Range:'bytes=0-1','If-Range':'"other"'}}),full());assert.equal(changed.status,200);assert.equal(await changed.text(),'0123456789');
});

test('creating, activating and checking a worker never implicitly download or declare an incomplete release ready',async()=>{
 const r=rig();assert.equal((await r.manager.status()).ready,false);await r.manager.activate([]);assert.equal(r.calls.length,0);assert.equal((await r.manager.status()).servingReady,false);assert.deepEqual(r.caches.deleted,[]);
});

test('explicit download validates every file and commits ready only after every successful cache write',async()=>{
 const r=rig(),updates=[];const result=await r.manager.download(value=>updates.push(value));
 assert.equal(result.ready,true);assert.equal(result.downloading,false);assert.equal(result.doneFiles,3);assert.equal(result.doneBytes,r.list.totalBytes);assert.ok(updates.every(u=>u.ready===false));
 assert.equal(r.calls.length,3);assert.ok(r.calls.every(c=>c.options.cache==='no-store'&&c.options.redirect==='error'&&!c.options.headers.Range));
 const cache=await r.caches.open(r.manager.names.release),audio=await cache.match(scope+'audio/song.mp3');assert.equal(audio.headers.get(SHA_HEADER),hash('0123456789'));assert.equal(audio.headers.get(SIZE_HEADER),'10');
 const marker=await (await cache.match(scope+'__moon_offline__/ready')).json();assert.equal(marker.totalFiles,3);assert.deepEqual(r.caches.deleted,[]);
});

test('interrupted downloads resume in a new worker from verified files without fetching them again',async()=>{
 const data={'./index.html':'page','./app.js':'code','./media/movie.mp4':'movie'},cacheStorage=new MemoryCaches();
 const first=rig({content:data,cacheStorage,fetcher:async url=>{if(url.endsWith('movie.mp4'))throw Error('offline');return new Response(data['./'+url.slice(scope.length)]);}});
 await assert.rejects(first.manager.download(),/movie.mp4/);assert.equal((await first.manager.status()).doneFiles,2);assert.equal((await first.manager.status()).ready,false);
 const retry=rig({content:data,cacheStorage});assert.equal((await retry.manager.download()).ready,true);assert.deepEqual(retry.calls.map(c=>c.url),[scope+'media/movie.mp4']);
});

test('a cache body without verification headers is downloaded again instead of counted as safe',async()=>{
 const r=rig(),cache=await r.caches.open(r.manager.names.release);await cache.put(scope+'app.js',new Response('version one'));
 assert.equal((await r.manager.status()).doneFiles,0);await r.manager.download();assert.ok(r.calls.some(c=>c.url===scope+'app.js'));
});

test('wrong content length or hash, partial HTTP responses and redirected origins cannot complete a snapshot',async()=>{
 for(const kind of ['length','hash','partial','redirect']){
  const r=rig({fetcher:async url=>{const response=new Response(kind==='length'?'x':'x'.repeat(Buffer.byteLength('<html>v1</html>')),{status:kind==='partial'?206:200});if(kind==='redirect')Object.defineProperty(response,'url',{value:'https://evil.test/index.html'});return response;}});
  await assert.rejects(r.manager.download(),error=>['network','integrity'].includes(error.code),kind);assert.equal((await r.manager.status()).ready,false);assert.equal((await r.manager.status()).doneFiles,0);
 }
});

test('a quota failure during the final marker never claims ready and retry does not re-download completed data',async()=>{
 const r=rig();r.caches.failPut=url=>url.endsWith('__moon_offline__/ready');await assert.rejects(r.manager.download(),/保存できません/);const failed=await r.manager.status();assert.equal(failed.doneFiles,3);assert.equal(failed.ready,false);assert.equal(failed.errorCode,'storage');
 r.caches.failPut=null;r.calls.length=0;assert.equal((await r.manager.download()).ready,true);assert.equal(r.calls.length,0);
});

test('cancel keeps verified data and reports a resumable interruption',async()=>{
 let entered=false;const r=rig({fetcher:async(url,options)=>{if(url.endsWith('index.html'))return new Response('<html>v1</html>');entered=true;return new Promise((resolve,reject)=>options.signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true}));}});
 const pending=r.manager.download();while(!entered)await flush();r.manager.cancel();await assert.rejects(pending,error=>error.code==='cancelled');
 const current=await r.manager.status();assert.equal(current.doneFiles,1);assert.equal(current.ready,false);assert.equal(current.downloading,false);
 const resumed=rig({cacheStorage:r.caches});await resumed.manager.download();assert.equal(resumed.calls.length,2);
});

test('concurrent download callers share one transfer and every final reply clears downloading',async()=>{
 const r=rig(),firstUpdates=[],secondUpdates=[];
 const [first,second]=await Promise.all([r.manager.download(status=>firstUpdates.push(status)),r.manager.download(status=>secondUpdates.push(status))]);
 assert.equal(r.calls.length,3,'one fetch per file despite two clients');
 assert.ok(firstUpdates.length>0&&secondUpdates.length>0);
 for(const result of [first,second]){assert.equal(result.ready,true);assert.equal(result.downloading,false);assert.equal(result.doneFiles,3);}
 assert.equal((await r.manager.status()).downloading,false);
});

test('an updated but incomplete worker serves the complete previous snapshot and preserves every old cache',async()=>{
 const old=rig();await old.manager.download();await old.manager.activate([]);await old.manager.respond(navigation(),{resultingClientId:'a',liveClientIds:['a']});
 const next=rig({version:'v2',content:{'./index.html':'new page','./app.js':'new code','./audio/song.mp3':'changed'},cacheStorage:old.caches,fetcher:async()=>new Response('unavailable',{status:503})});
 await next.manager.activate(['a']);await assert.rejects(next.manager.download(),/index.html/);const status=await next.manager.status('a');assert.equal(status.version,'v2');assert.equal(status.servingVersion,'v1');assert.equal(status.servingReady,true);assert.equal(status.ready,false);
 assert.equal(await (await read(next)).text(),'version one');assert.ok((await old.caches.keys()).includes(old.manager.names.release));assert.deepEqual(old.caches.deleted,[]);
});

test('a complete update waits for all old clients to close and pins each page across worker restarts',async()=>{
 const old=rig();await old.manager.download();await old.manager.activate([]);await old.manager.respond(navigation(),{resultingClientId:'a',liveClientIds:['a']});
 const content={'./index.html':'new page','./app.js':'new code','./audio/song.mp3':'0123456789'},next=rig({version:'v2',content,cacheStorage:old.caches});
 await next.manager.activate(['a']);await next.manager.download();assert.equal((await next.manager.status('a')).servingVersion,'v1');assert.ok(!next.calls.some(c=>c.url.endsWith('song.mp3')),'unchanged verified bytes copied from old complete cache');
 assert.equal(await (await next.manager.respond(navigation(),{resultingClientId:'b',liveClientIds:['a','b']})).text(),'<html>v1</html>');
 const restarted=rig({version:'v2',content,cacheStorage:old.caches});assert.equal(await (await read(restarted,'./app.js?cache-bust=2','b')).text(),'version one');assert.equal(restarted.calls.length,0);
 assert.equal(await (await restarted.manager.respond(navigation(),{resultingClientId:'c',liveClientIds:['c']})).text(),'new page');assert.equal(await (await read(restarted,'./app.js','c')).text(),'new code');assert.equal((await restarted.manager.status('c')).servingVersion,'v2');assert.ok((await old.caches.keys()).includes(old.manager.names.release));
});

test('missing cached assets invalidate readiness and never silently fetch different-version replacements',async()=>{
 const r=rig();await r.manager.download();await r.manager.activate([]);await r.manager.respond(navigation(),{resultingClientId:'a',liveClientIds:['a']});
 const cache=await r.caches.open(r.manager.names.release);await cache.delete(scope+'app.js');r.calls.length=0;
 assert.equal((await r.manager.status('a')).ready,false);const response=await read(r);assert.equal(response.status,503);assert.match(await response.text(),/app.js/);assert.equal(r.calls.length,0);
});

test('new navigation can recover from an evicted serving snapshot while an existing page remains version pinned',async()=>{
 const old=rig();await old.manager.download();await old.manager.activate([]);await old.manager.respond(navigation(),{resultingClientId:'a',liveClientIds:['a']});
 const next=rig({version:'v2',content:{'./index.html':'new page','./app.js':'new code'},cacheStorage:old.caches});await next.manager.download();
 await (await old.caches.open(old.manager.names.release)).delete(scope+'app.js');
 assert.equal(await (await next.manager.respond(navigation(),{resultingClientId:'b',liveClientIds:['a','b']})).text(),'new page');assert.equal((await read(next,'./app.js','a')).status,503);
});

test('manifest-external and other-origin requests are passed through but never added to any release cache',async()=>{
 const r=rig();await r.manager.download();await r.manager.activate([]);const before=(await (await r.caches.open(r.manager.names.release)).keys()).length;
 for(const url of [scope+'private.json','https://example.test/other/game.js','https://outside.test/audio.mp3'])await r.manager.respond(new Request(url),{clientId:'a'});
 assert.equal((await (await r.caches.open(r.manager.names.release)).keys()).length,before);assert.equal(r.calls.length,6);
});

test('download progress uses local counts, keeping CacheStorage reads linear in file count',async()=>{
 const content={'./index.html':'page'};for(let i=0;i<50;i++)content['./asset-'+i]='asset '+i;
 const r=rig({content});await r.manager.download(()=>{});assert.ok(r.caches.matches<r.list.files.length*20,`matches=${r.caches.matches}`);
});
