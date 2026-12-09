// Imports only the already-approved soundtrack; never downloads or replaces game code.
import {createHash} from 'node:crypto';
import {readFile,readdir,mkdir,writeFile,unlink} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

export const APPROVED_ARCHIVE_SHA256='e9602d3892163d5901e20bdf01dea9b01f7fb232f77fb02ab83cee2de4247344';
export const BGM_IDS=['title','opening','station',...Array.from({length:6},(_,i)=>'district-'+(i+1)),'home','river','bridge','old-stop','train','finale','ending-A','ending-B','ending-C','hall','home-courier','home-bakery','home-workshop','home-tailor','home-harbor','home-photo','home-railway'];
export const SE_IDS=['door','paper','stamp','bell','hint','train'];
const project=fileURLToPath(new URL('../',import.meta.url));
const digest=data=>createHash('sha256').update(data).digest('hex');
const json=async file=>JSON.parse((await readFile(file,'utf8')).replace(/^\uFEFF/,''));
const rates1=[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320];
const rates2=[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160];

// Counts complete MPEG Layer III frames, including MP3 encoder delay/padding.
// This structural check is deliberately not described as a fresh PCM decode.
export function inspectMp3(data){
 let at=0,seconds=0,frames=0,sampleRate=null,channels=null;
 if(data.toString('ascii',0,3)==='ID3'){
  if(data.length<10||[...data.subarray(6,10)].some(n=>n>127))throw Error('Invalid ID3 header');
  at=10+[...data.subarray(6,10)].reduce((v,n)=>v*128+n,0);
  if(data[3]===4&&(data[5]&16))at+=10;
 }
 while(at<data.length&&data[at]===0)at++;
 while(at<data.length){
  if(data.toString('ascii',at,at+3)==='TAG'&&data.length-at===128)break;
  if(data.toString('ascii',at,at+8)==='APETAGEX')break;
  if(data[at]===0&&data.subarray(at).every(n=>n===0))break;
  if(at+4>data.length||data[at]!==255||(data[at+1]&224)!==224)throw Error('Broken MP3 frame at '+at);
  const version=(data[at+1]>>3)&3,layer=(data[at+1]>>1)&3,freq=(data[at+2]>>2)&3;
  if(version===1||layer!==1||freq===3)throw Error('Invalid MPEG Layer III header');
  const rate=(version===3?rates1:rates2)[data[at+2]>>4];if(!rate)throw Error('Invalid MP3 bitrate');
  const hz=[44100,48000,32000][freq]/(version===3?1:version===2?2:4);
  const length=Math.floor((version===3?144000:72000)*rate/hz)+((data[at+2]>>1)&1);
  if(at+length>data.length)throw Error('Truncated MP3 frame');
  const ch=(data[at+3]>>6)===3?1:2;
  if(sampleRate!==null&&(hz!==sampleRate||ch!==channels))throw Error('MP3 stream format changes');
  sampleRate=hz;channels=ch;seconds+=(version===3?1152:576)/hz;frames++;at+=length;
 }
 if(frames<3)throw Error('No playable MP3 frames');
 return {frameSeconds:Math.round(seconds*1000)/1000,frames,sampleRate,channels};
}

function expectIds(rows,expected,label){
 const actual=rows.map(r=>typeof r==='string'?r:r.id);
 if(actual.length!==expected.length||new Set(actual).size!==expected.length||expected.some(id=>!actual.includes(id)))throw Error(label+' must contain exactly: '+expected.join(', '));
}
const metadata=[
 ['audio-source/bgm-provenance.json','audio-source/bgm-provenance.json'],
 ['audio-source/tracks.json','audio-source/tracks.json'],
 ['audio-source/SOUND_EFFECTS.md','audio-source/SOUND_EFFECTS.md'],
 ['audio-source/SUNO_TAKES.md','audio-source/SUNO_TAKES.md'],
 ['audio-source/SCORE_README.md','audio-source/from-release/SCORE_README.md'],
 ['SOUND_UPDATE.md','audio-source/from-release/SOUND_UPDATE.md'],
 ['CODEX_SUNO.md','audio-source/from-release/CODEX_SUNO.md'],
 ...['suno-sheet.json','suno-mastering.json','suno-release-audio.json','soundeffect-lab.json'].map(name=>['verification/'+name,'audio-source/from-release/verification/'+name])
];

export async function auditSoundtrack(source,{archive=null,destination=project}={}){
 const from=path.resolve(source),to=path.resolve(destination);
 if(from===to)throw Error('Source must be a separate extracted release folder');
 let archiveReport=null;
 if(archive){
  const file=path.resolve(archive),data=await readFile(file),sha256=digest(data);
  if(sha256!==APPROVED_ARCHIVE_SHA256)throw Error('Archive SHA-256 is not the approved Suno release');
  archiveReport={filename:path.basename(file),bytes:data.length,sha256};
 }
 const [provenance,plan,se,mastering]=await Promise.all([
  json(path.join(from,'audio-source/bgm-provenance.json')),json(path.join(from,'audio-source/tracks.json')),
  json(path.join(from,'verification/soundeffect-lab.json')),json(path.join(from,'verification/suno-mastering.json'))
 ]);
 expectIds(provenance.tracks,BGM_IDS,'BGM provenance');expectIds(plan,BGM_IDS,'BGM plan');expectIds(mastering.tracks,BGM_IDS,'BGM mastering');expectIds(se.checks,SE_IDS,'SE provenance');
 const files=[],tracks=[],effects=[],urls=new Set();
 for(const [kind,rows,expected] of [['bgm',provenance.tracks,BGM_IDS],['se',se.checks,SE_IDS]]){
  const names=(await readdir(path.join(from,'public/audio',kind))).filter(n=>n.toLowerCase().endsWith('.mp3'));
  expectIds(names,expected.map(id=>id+'.mp3'),kind+' files');
  for(const row of rows){
   const relative='public/audio/'+kind+'/'+row.id+'.mp3',data=await readFile(path.join(from,relative)),sha256=digest(data),check=inspectMp3(data);
   if(sha256!==row.sha256)throw Error(relative+' SHA-256 differs from provenance');
   const recordedSeconds=kind==='bgm'?row.seconds:row.durationSeconds;
   if(!Number.isFinite(recordedSeconds)||Math.abs(recordedSeconds-check.frameSeconds)>.15)throw Error(relative+' duration differs from provenance');
   const record={id:row.id,file:relative,bytes:data.length,sha256,recordedSeconds,...check};
   if(kind==='bgm'){
    const u=new URL(row.sourceURL),master=mastering.tracks.find(t=>t.id===row.id);
    if(row.source!=='suno'||u.origin!=='https://suno.com'||!/^\/song\/[0-9a-f-]{36}$/.test(u.pathname)||urls.has(u.href))throw Error(row.id+' missing unique official Suno URL');
    if(master.gameSha256!==sha256||master.originalSha256!==row.originalSha256||master.sourceURL!==row.sourceURL||master.songId!==u.pathname.split('/').at(-1)||master.chosenCandidate!==master.songId)throw Error(row.id+' mastering provenance mismatch');
    urls.add(u.href);Object.assign(record,{source:'suno',sourceURL:u.href,durationBasis:row.durationBasis});tracks.push(record);
   }else{
    const u=new URL(row.listingPage);if(u.origin!=='https://soundeffect-lab.info')throw Error(row.id+' invalid SE source page');
    if(row.bytes!==data.length)throw Error(row.id+' SE byte count differs');
    Object.assign(record,{source:'効果音ラボ',sourceURL:u.href,sourceTitle:row.sourceTitle});effects.push(record);
   }
   files.push({relative,data,sha256});
  }
 }
 for(const [input,relative] of metadata){const data=await readFile(path.join(from,input));files.push({relative,data,sha256:digest(data)});}
 for(const f of files){
  const target=path.resolve(to,f.relative);if(!target.startsWith(to+path.sep))throw Error('Destination escapes project');
  try{if(digest(await readFile(target))!==f.sha256)throw Error('Refusing to replace a different existing file: '+f.relative);f.unchanged=true;}catch(e){if(e.code!=='ENOENT')throw e;f.unchanged=false;}
 }
 const report={version:1,generatedBy:'scripts/import-soundtrack.mjs',archive:archiveReport,sourceFolder:from,verification:'SHA-256, complete MPEG frame scan, exact filename set, provenance cross-check',currentPcmDecode:false,sourceURLCheck:'26 unique official Suno song URLs matched to supplied mastering record; no network fetch',bgmCount:tracks.length,seCount:effects.length,audioBytes:[...tracks,...effects].reduce((sum,t)=>sum+t.bytes,0),tracks,effects,metadata:files.filter(f=>!f.relative.startsWith('public/')).map(f=>({file:f.relative,sha256:f.sha256})),omitted:['All game JavaScript, HTML, CSS, maps, images, saves and media','Suno Studio UI and reference-score generator; no generation or download is needed']};
 return {report,files,destination:to};
}

export async function importSoundtrack(source,options={}){
 const {report,files,destination}=await auditSoundtrack(source,options);
 if(!options.apply)return {...report,applied:false,newFiles:files.filter(f=>!f.unchanged).length,unchangedFiles:files.filter(f=>f.unchanged).length};
 if(!report.archive)throw Error('--apply requires --archive pointing to the approved downloaded ZIP');
 const written=[];
 try{
  for(const f of files){if(f.unchanged)continue;const target=path.join(destination,f.relative);await mkdir(path.dirname(target),{recursive:true});await writeFile(target,f.data,{flag:'wx'});written.push(f);}
  for(const f of files)if(digest(await readFile(path.join(destination,f.relative)))!==f.sha256)throw Error('Copied file verification failed: '+f.relative);
  const auditFile=path.join(destination,'audio-source/import-report.json');
  try{await writeFile(auditFile,JSON.stringify({...report,applied:true},null,2)+'\n',{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;const previous=await json(auditFile);if(previous.generatedBy!==report.generatedBy||previous.archive?.sha256!==report.archive.sha256)throw Error('Existing import report has a different owner/source');}
 }catch(error){
  for(const f of written.reverse()){const target=path.join(destination,f.relative);try{if(digest(await readFile(target))===f.sha256)await unlink(target);}catch{}}
  throw error;
 }
 return {...report,applied:true,newFiles:written.length,unchangedFiles:files.length-written.length};
}

async function cli(){
 const args=process.argv.slice(2);let source=null,archive=null,apply=false;
 for(let i=0;i<args.length;i++){
  if(args[i]==='--archive'){archive=args[++i];if(!archive)throw Error('--archive requires a ZIP path');}
  else if(args[i]==='--apply')apply=true;else if(args[i]==='--dry-run'){}else if(args[i].startsWith('--')||source)throw Error('Unknown argument: '+args[i]);else source=args[i];
 }
 if(!source)throw Error('Usage: node scripts/import-soundtrack.mjs <extracted moon-release> --archive <downloaded ZIP> [--dry-run | --apply]');
 const report=await importSoundtrack(source,{archive,apply});
 console.log(JSON.stringify({applied:report.applied,bgm:report.bgmCount,se:report.seCount,bytes:report.audioBytes,newFiles:report.newFiles,unchangedFiles:report.unchangedFiles,archiveSha256:report.archive?.sha256,verification:report.verification},null,2));
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)cli().catch(error=>{console.error(error.message);process.exitCode=1;});
