// Dependency-free file:// build of the CURRENT public/index.html entry.
// Keep the generated HTML beside public/. Never substitute another game tree.
import {readFile,writeFile,realpath} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {Script} from 'node:vm';

const projectRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const safeJSON=value=>JSON.stringify(value).replace(/</g,'\\u003c');
const localAssetRoots='assets|audio|media|data|fonts';
const relativeAssets=source=>source.replace(new RegExp('(["\'`])/(?=(?:'+localAssetRoots+')/)','g'),'$1./');

function bindings(text){return text.split(',').map(s=>s.trim()).filter(Boolean).map(s=>{
 const match=/^([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/.exec(s);
 if(!match)throw Error('未対応のモジュール宣言: '+s);
 return {original:match[1],alias:match[2]||match[1]};
});}

// Read a const declaration, splitting only top-level commas. This supports the
// existing WORLD_WIDTH, WORLD_HEIGHT, SPEED declaration without losing exports.
function constNames(source,start){
 const parts=[];let begin=start,depth=0,quote=null,escaped=false,lineComment=false,blockComment=false;
 for(let i=start;i<source.length;i++){
  const c=source[i],next=source[i+1];
  if(lineComment){if(c==='\n')lineComment=false;continue;}
  if(blockComment){if(c==='*'&&next==='/'){blockComment=false;i++;}continue;}
  if(quote){if(escaped){escaped=false;continue;}if(c==='\\'){escaped=true;continue;}if(c===quote)quote=null;continue;}
  if(c==='/'&&next==='/'){lineComment=true;i++;continue;}
  if(c==='/'&&next==='*'){blockComment=true;i++;continue;}
  if(c==='"'||c==="'"||c==='`'){quote=c;continue;}
  if('([{'.includes(c))depth++;
  else if(')]}'.includes(c))depth--;
  else if(depth===0&&(c===','||c===';')){
   parts.push(source.slice(begin,i));begin=i+1;
   if(c===';')return parts.map(part=>{const m=/^\s*([A-Za-z_$][\w$]*)\s*=/.exec(part);if(!m)throw Error('未対応のexport const: '+part.slice(0,80));return m[1];});
  }
 }
 throw Error('export const の終端を確認できません。');
}

export async function createOfflineHTML({root=projectRoot,publicDir=path.join(root,'public')}={}){
 const web=path.resolve(publicDir),sections=[],complete=new Set(),loading=new Set(),exported=new Map(),jsonFiles=new Set(),fonts=new Set();
 const webReal=await realpath(web);
 function resolveLocal(parent,reference){
  if(/^[a-z]+:/i.test(reference)||reference.startsWith('//'))throw Error('外部依存は直接起動版へ同梱できません: '+reference);
  const name=path.posix.normalize(reference.startsWith('/')?reference.slice(1):path.posix.join(path.posix.dirname(parent),reference));
  if(name==='..'||name.startsWith('../')||name.includes('\\')||name.includes(':'))throw Error('public外を指す参照: '+reference);
  return name;
 }
 async function readPublic(name,encoding){
  const file=await realpath(path.join(web,...name.split('/'))),relative=path.relative(webReal,file);
  if(!relative||relative==='..'||relative.startsWith('..'+path.sep)||path.isAbsolute(relative))throw Error('public外を指す参照: '+name);
  return readFile(file,encoding);
 }
 async function collect(name){
  if(complete.has(name))return;
  if(loading.has(name))throw Error('循環するモジュール依存: '+name);
  loading.add(name);let source=await readPublic(name,'utf8');
  for(const match of source.matchAll(/["'`]((?:\/|\.{1,2}\/)[^\s"'`${}?#]+\.json)(?:[?#][^"'`]*)?["'`]/g))jsonFiles.add(resolveLocal(name,match[1]));
  const imports=/^import\s*\{([^}]+)\}\s*from\s*["']([^"']+)["'];?[^\S\r\n]*$/gm,references=[...source.matchAll(imports)],resolved=new Map();
  for(const [,list,reference]of references){
   const dependency=resolveLocal(name,reference);await collect(dependency);resolved.set(reference,dependency);
   for(const {original}of bindings(list))if(!exported.get(dependency).has(original))throw Error(`${name}: ${dependency} は ${original} をexportしていません。`);
  }
  source=source.replace(imports,(_,list,reference)=>'const {'+bindings(list).map(b=>b.original===b.alias?b.original:b.original+':'+b.alias).join(',')+'}=modules['+safeJSON(resolved.get(reference))+'];');
  const names=new Map();
  source=source.replace(/^export\s*\{([^}]+)\};?[^\S\r\n]*$/gm,(_,list)=>{for(const b of bindings(list))names.set(b.alias,b.original);return '';});
  for(const match of source.matchAll(/^export\s+const\s+/gm))for(const id of constNames(source,match.index+match[0].length))names.set(id,id);
  source=source.replace(/^export\s+const\s+/gm,'const ');
  source=source.replace(/^export\s+((?:async\s+)?function|class)\s+([A-Za-z_$][\w$]*)/gm,(_,type,id)=>{names.set(id,id);return type+' '+id;});
  source=source.replace(/\bimport\.meta\.url\b/g,'new URL('+safeJSON(name)+', document.baseURI).href');
  if(/^\s*(?:export|import)\b/m.test(source)||/\bimport\s*\(/.test(source))throw Error('未対応のESモジュール構文: '+name);
  source=relativeAssets(source);
  const properties=[...names].map(([alias,id])=>safeJSON(alias)+':{enumerable:true,get:()=>'+id+'}').join(',');
  sections.push('modules['+safeJSON(name)+']=await (async()=>{\n'+source+'\nreturn Object.defineProperties(Object.create(null),{'+properties+'});\n})();');
  exported.set(name,new Set(names.keys()));loading.delete(name);complete.add(name);
 }

 let html=await readPublic('index.html','utf8');
 const scripts=[...html.matchAll(/<script\b[^>]*type=["']module["'][^>]*src=["']([^"']+)["'][^>]*>\s*<\/script>/gi)];
 if(scripts.length!==1)throw Error('本編のESモジュール入口を一つ指定してください。');
 const entry=resolveLocal('index.html',scripts[0][1]);await collect(entry);
 const inlineJSON={};
 for(const name of [...jsonFiles].sort()){
  let text;
  if(name==='data/station01.json')text=await readFile(path.join(root,'station01.json'),'utf8').catch(cause=>{if(cause.code!=='ENOENT')throw cause;return readPublic(name,'utf8');});
  else text=await readPublic(name,'utf8');
  inlineJSON[name]=JSON.parse(relativeAssets(text));
 }
 const links=[...html.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi)];
 for(const match of links){
  const name=resolveLocal('index.html',match[1]);let css=await readPublic(name,'utf8');
  if(/@import\b/i.test(css))throw Error('CSSの@importは未対応です: '+name);
  const urls=[...css.matchAll(/url\(\s*(["']?)([^)"']+)\1\s*\)/g)];
  for(const url of urls){
   const reference=url[2].trim();if(/^(?:data:|https?:|#)/i.test(reference))continue;
   const resource=resolveLocal(name,reference),ext=path.extname(resource).toLowerCase();let value='./'+resource;
   if(['.ttf','.woff','.woff2','.otf'].includes(ext)){const mime={'.ttf':'font/ttf','.otf':'font/otf','.woff':'font/woff','.woff2':'font/woff2'}[ext];value='data:'+mime+';base64,'+(await readPublic(resource)).toString('base64');fonts.add(resource);}
   css=css.replace(url[0],'url('+JSON.stringify(value)+')');
  }
  html=html.replace(match[0],'<style data-source='+safeJSON(name)+'>'+css.replace(/<\/style/gi,'<\\/style')+'</style>');
 }
 // Local font fetches may be rejected under opaque file origins; @font-face is
 // already embedded, so remove the redundant HTTP-oriented font preload.
 html=html.replace(/<link\b[^>]*\bas=["']font["'][^>]*>/gi,'');
 // A local HTML file cannot install a Service Worker. These links belong to
 // the HTTPS PWA, and must not request root-relative files from file://.
 html=html.replace(/<link\b[^>]*\brel=["'](?:manifest|apple-touch-icon)["'][^>]*>/gi,'');
 if(/<base\b/i.test(html))throw Error('index.html に既存のbase指定があります。');
 html=html.replace(/<head\b[^>]*>/i,match=>match+'\n<base href="./public/">');
 html=html.replace(scripts[0][0],'');
 const program=`void(async()=>{\n'use strict';\nconst modules=Object.create(null);\nconst inlineJSON=new Map(Object.entries(${safeJSON(inlineJSON)}).map(([name,value])=>[new URL(name,document.baseURI).href,value]));\nfunction fetch(input,options){\n const reference=typeof input==='string'&&input.startsWith('/')&&!input.startsWith('//')?'.'+input:input;\n const url=new URL(typeof Request!=='undefined'&&reference instanceof Request?reference.url:reference,document.baseURI);url.hash='';\n const lookup=new URL(url);lookup.search='';\n if(inlineJSON.has(lookup.href)){const method=options?.method||(typeof Request!=='undefined'&&input instanceof Request?input.method:'GET');if(!['GET','HEAD'].includes(method.toUpperCase()))return Promise.resolve(new Response('',{status:405}));return Promise.resolve(new Response(method.toUpperCase()==='HEAD'?null:JSON.stringify(inlineJSON.get(lookup.href)),{headers:{'Content-Type':'application/json; charset=utf-8'}}));}\n return globalThis.fetch(input,options);\n}\n${sections.join('\n')}\n})().catch(error=>{console.error(error);const root=document.querySelector('#app');if(root){root.replaceChildren();const h=document.createElement('h1');h.textContent='本編を開けませんでした';const p=document.createElement('p');p.textContent=error.message+' — このHTMLとpublicフォルダーを同じ場所に置いてください。';root.append(h,p);}});`;
 new Script(program,{filename:'moon-station-offline.js'});
 if(!/<\/body>/i.test(html))throw Error('HTMLのbody終端がありません。');
 html=html.replace(/<\/body>/i,'<script data-entry='+safeJSON(entry)+'>'+program.replace(/<\/script/gi,'<\\/script')+'</script>\n</body>');
 return {html,entry,modules:[...complete],jsonFiles:[...jsonFiles].sort(),fonts:[...fonts]};
}

export async function buildOffline({root=projectRoot,publicDir=path.join(root,'public'),outputFile=path.join(root,'ゲームを開く.html')}={}){
 const result=await createOfflineHTML({root,publicDir});await writeFile(outputFile,result.html,'utf8');
 return {...result,outputFile,bytes:Buffer.byteLength(result.html)};
}

if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 buildOffline().then(result=>console.log(`ゲームを開く.html を現行本編から生成しました（${result.modules.length} modules、${result.jsonFiles.length} JSON、${result.bytes.toLocaleString('ja-JP')} bytes）。隣の public フォルダーと一緒に開いてください。`)).catch(error=>{console.error('直接起動版を生成できませんでした: '+error.message);process.exitCode=1;});
}
