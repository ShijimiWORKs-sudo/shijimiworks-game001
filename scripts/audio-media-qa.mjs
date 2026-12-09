// Real Chrome media QA. Uses production soundtrack controls, native decoders,
// and a passive post-gain graph tap; no Audio/AudioContext mocks or story injection.
import {chromium} from '../.qa/node_modules/playwright/index.mjs';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import path from 'node:path';
import {BGM_IDS,SE_IDS} from './import-soundtrack.mjs';

const base=process.env.GAME_URL||'http://127.0.0.1:5173';
const output=process.env.QA_OUTPUT||'evidence/audio';await mkdir(output,{recursive:true});
async function writeEnvelopes(data){
 const rows=[...data.bgmPlayback.map(row=>({...row,kind:'BGM'})),...data.effectPlayback.map(row=>({...row,kind:'SE'}))];
 const width=1200,height=104+rows.length*62;
 const parts=[`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Measured production audio output RMS envelopes"><rect width="100%" height="100%" fill="#101d2c"/><g font-family="sans-serif" fill="#ecede7"><text x="28" y="33" font-size="21">Actual Chrome production audio output</text><text x="28" y="57" font-size="13">Post-gain analyser: 2048 samples per window, measured every ~40 ms. Each row scaled to its own maximum RMS.</text><text x="28" y="78" font-size="13">These are measured level envelopes, not the full audio waveform. No subjective listening assessment.</text>`];
 for(let i=0;i<rows.length;i++){
  const row=rows[i],y=102+i*62,points=row.output.points,max=Math.max(...points.map(p=>p.rms),1e-9),duration=Math.max(points.at(-1)?.ms||1,1);
  const coordinates=points.map(p=>`${(220+p.ms/duration*760).toFixed(2)},${(y+42-p.rms/max*35).toFixed(2)}`).join(' ');
  parts.push(`<text x="28" y="${y+23}" font-size="14">${row.kind} ${row.id}</text><path d="M220 ${y+42}H980" stroke="#536375"/><polyline points="${coordinates}" fill="none" stroke="#d0b88a" stroke-width="1.5"/><text x="1000" y="${y+19}" font-size="12">max RMS ${max.toFixed(5)}</text><text x="1000" y="${y+37}" font-size="12">${(duration/1000).toFixed(2)} s measured</text>`);
 }
 parts.push('</g></svg>');await writeFile(path.join(output,'media-output-envelopes.svg'),parts.join('\n')+'\n');
}
if(process.argv.includes('--render-report')){
 const existing=JSON.parse(await readFile(path.join(output,'media-results.json'),'utf8'));
 assert.equal(existing.result,'pass');await writeEnvelopes(existing);process.exit(0);
}
const source=JSON.parse(await readFile('audio-source/import-report.json','utf8'));
const movieRecords=JSON.parse(await readFile('movie-source/verified.json','utf8'));
const hash=data=>createHash('sha256').update(data).digest('hex');
const report={startedAt:new Date().toISOString(),base,environment:process.platform,method:'Native Chrome decoders; production BGM preview controls; actual post-gain AudioContext output',humanListening:false,decoded:[],bgmPlayback:[],effectPlayback:[],movies:[],errors:[]};
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
report.chrome=browser.version();
const context=await browser.newContext({viewport:{width:1280,height:900}});
await context.addInitScript(()=>{
 const original=AudioNode.prototype.connect,monitors=[],byContext=new WeakMap();
 function attach(node,destination){
  if(!(destination instanceof AudioDestinationNode))return;
  const ctx=node.context;let monitor=byContext.get(ctx);
  if(!monitor){
   const analyser=ctx.createAnalyser();analyser.fftSize=2048;
   const silent=ctx.createGain();silent.gain.value=0;
   original.call(analyser,silent);original.call(silent,ctx.destination);
   const stream=ctx.createMediaStreamDestination();
   monitor={ctx,analyser,stream,nodes:new WeakSet(),links:0};byContext.set(ctx,monitor);monitors.push(monitor);
  }
  if(!monitor.nodes.has(node)){original.call(node,monitor.analyser);original.call(node,monitor.stream);monitor.nodes.add(node);monitor.links++;}
 }
 AudioNode.prototype.connect=function(destination,...args){const result=original.call(this,destination,...args);attach(this,destination);return result;};
 window.__mediaQA={monitors,async sample(index,milliseconds){
  const m=monitors[index];if(!m)throw Error('No real output monitor');
  const data=new Float32Array(m.analyser.fftSize),points=[],start=performance.now();
  while(performance.now()-start<milliseconds){
   m.analyser.getFloatTimeDomainData(data);let square=0,peak=0;
   for(const v of data){square+=v*v;peak=Math.max(peak,Math.abs(v));}
   points.push({ms:Math.round(performance.now()-start),rms:Math.sqrt(square/data.length),peak});
   await new Promise(resolve=>setTimeout(resolve,40));
  }
  return {state:m.ctx.state,sampleRate:m.ctx.sampleRate,links:m.links,maxRms:Math.max(...points.map(p=>p.rms)),peak:Math.max(...points.map(p=>p.peak)),points};
 }};
});
const page=await context.newPage();page.setDefaultTimeout(15000);
page.on('pageerror',error=>report.errors.push({kind:'pageerror',message:error.message}));
page.on('response',response=>{if(response.status()>=400)report.errors.push({kind:'http',status:response.status(),url:response.url()});});
page.on('console',message=>{if(message.type()==='error')report.errors.push({kind:'console',message:message.text()});});
const persist=()=>writeFile(path.join(output,'media-results.json'),JSON.stringify(report,null,2)+'\n');

try{
 await page.goto(base);await page.locator('[data-cmd="settings"]').click();await page.locator('[data-cmd="settings-page"][data-page="audio"]').click();
 await page.locator('.soundtrack summary').click();
 await page.waitForFunction(()=>window.__mediaQA.monitors.length>0);
 await page.screenshot({path:path.join(output,'media-soundtrack-controls.png'),fullPage:true});
 const all=[...source.tracks.map(t=>({...t,kind:'bgm'})),...source.effects.map(t=>({...t,kind:'se'}))];
 for(const track of all){
  const observed=await page.evaluate(async record=>{
   window.__decodeContext ||= new AudioContext({sampleRate:44100});
   const response=await fetch('/audio/'+record.kind+'/'+record.id+'.mp3');if(!response.ok)throw Error('Audio fetch '+response.status);
   const bytes=await response.arrayBuffer(),sha256=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');
   const decoded=await window.__decodeContext.decodeAudioData(bytes.slice(0));
   let square=0,peak=0,nonZero=0;const channels=[];
   for(let c=0;c<decoded.numberOfChannels;c++){
    const samples=decoded.getChannelData(c);let sum=0;
    for(const v of samples){sum+=v*v;peak=Math.max(peak,Math.abs(v));if(Math.abs(v)>1e-8)nonZero++;}
    square+=sum;
    channels.push({rms:Math.sqrt(sum/samples.length),pcmFloat32Sha256:[...new Uint8Array(await crypto.subtle.digest('SHA-256',samples.buffer))].map(v=>v.toString(16).padStart(2,'0')).join('')});
   }
   return {id:record.id,kind:record.kind,sha256,bytes:bytes.byteLength,duration:decoded.duration,sampleRate:decoded.sampleRate,channels:decoded.numberOfChannels,samples:decoded.length,nonZero,rms:Math.sqrt(square/(decoded.length*decoded.numberOfChannels)),peak,channelMeasurements:channels};
  },track);
  assert.equal(observed.sha256,track.sha256);assert.ok(Math.abs(observed.duration-track.recordedSeconds)<.11,track.id+' decoded duration');
  assert.ok(observed.nonZero>100&&observed.rms>1e-5,track.id+' nonzero decoded PCM');report.decoded.push(observed);
 }
 console.log('Decoded 26 BGM and 6 SE with native Chrome; SHA and duration matched.');await persist();

 for(const id of BGM_IDS){
  await page.locator('#music-track').selectOption(id);await page.locator('[data-cmd="preview-music"]').click();
  await page.waitForFunction(id=>{const a=[...document.querySelectorAll('audio')].find(a=>a.dataset.music===id);return a&&!a.paused&&a.currentTime>.1&&a.readyState>=3;},id);
  await page.waitForTimeout(1300);
  const before=await page.locator(`audio[data-music="${id}"]`).evaluate(a=>({currentTime:a.currentTime,duration:a.duration,url:a.currentSrc}));
  const outputMeasurement=await page.evaluate(()=>window.__mediaQA.sample(0,900));
  const after=await page.locator(`audio[data-music="${id}"]`).evaluate(a=>({currentTime:a.currentTime,paused:a.paused}));
  assert.ok(after.currentTime>before.currentTime+.45&&!after.paused,id+' advances');
  assert.ok(outputMeasurement.maxRms>1e-5,id+' real post-gain signal');
  report.bgmPlayback.push({id,via:'normal settings soundtrack preview',...before,after,output:outputMeasurement});
  console.log('Real output BGM '+id+' RMS '+outputMeasurement.maxRms.toFixed(6));
 }
 await persist();

 // Record the game's actual current title output after the production UI switch.
 await page.locator('#music-track').selectOption('title');await page.locator('[data-cmd="preview-music"]').click();await page.waitForTimeout(1350);
 const recording=await page.evaluate(async()=>{
  const m=window.__mediaQA.monitors[0],chunks=[];
  const mime=MediaRecorder.isTypeSupported('audio/webm;codecs=opus')?'audio/webm;codecs=opus':'audio/webm';
  const recorder=new MediaRecorder(m.stream.stream,{mimeType:mime});
  recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
  const stopped=new Promise(resolve=>recorder.onstop=resolve);const start=performance.now();recorder.start(1000);
  const measurement=await window.__mediaQA.sample(0,10000);recorder.stop();await stopped;
  const blob=new Blob(chunks,{type:mime}),bytes=new Uint8Array(await blob.arrayBuffer());let binary='';
  for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
  return {base64:btoa(binary),mime,elapsedMs:performance.now()-start,bytes:bytes.length,measurement};
 });
 assert.ok(recording.measurement.maxRms>1e-5&&recording.bytes>1000);
 const audioBytes=Buffer.from(recording.base64,'base64');await writeFile(path.join(output,'media-title-10s.webm'),audioBytes);
 report.recording={file:'evidence/audio/media-title-10s.webm',mime:recording.mime,elapsedMs:recording.elapsedMs,bytes:recording.bytes,sha256:hash(audioBytes),output:recording.measurement,source:'passive tap after production gain nodes; no synthetic samples'};

 // Root's separate playthrough verifies story-action triggers. Here each SE is
 // rendered by the same production audio controller with real native media.
 await page.locator('[data-audio="bgmVolume"]').focus();await page.locator('[data-audio="bgmVolume"]').press('Home');
 await page.evaluate(async()=>{
  const {createGameAudio}=await import('/game-audio.js');
  window.__seQA=createGameAudio({storage:{getItem:()=>null,setItem:()=>{}}});
  window.__seQA.setSettings({bgmVolume:0});await window.__seQA.unlock();
 });
 for(const id of SE_IDS){
  const sample=await page.evaluate(async id=>{
   const index=window.__mediaQA.monitors.length-1;const sampling=window.__mediaQA.sample(index,id==='train'?8200:3200);
   const ok=await window.__seQA.playEffect(id);const output=await sampling;
   const audio=[...document.querySelectorAll('audio')].findLast(a=>a.dataset.effect===id);
   return {id,ok,output,currentTime:audio?.currentTime,duration:audio?.duration,ended:audio?.ended,paused:audio?.paused,via:'production createGameAudio.playEffect with native HTMLAudioElement, separate zero-BGM instance'};
  },id);
  report.effectPlayback.push(sample);assert.ok(sample.ok&&sample.output.maxRms>1e-5&&sample.ended,id+' actual SE playback: '+JSON.stringify({...sample,output:{maxRms:sample.output.maxRms,state:sample.output.state,links:sample.output.links}}));
  console.log('Real output SE '+id+' RMS '+sample.output.maxRms.toFixed(6));
 }
 await page.evaluate(()=>window.__seQA.dispose());await persist();

 for(const record of movieRecords){
  const local=await readFile(path.join('public/media',record.file));assert.equal(hash(local),record.sha256,record.file+' local SHA');
  const movie=await page.evaluate(async record=>{
   const url='/media/'+record.file,response=await fetch(url),bytes=await response.arrayBuffer();
   const sha256=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');
   const video=document.createElement('video');video.muted=true;video.playsInline=true;video.style.cssText='position:fixed;bottom:0;left:0;width:192px;height:108px;z-index:99999';video.src=url;video.preload='auto';document.body.append(video);
   const once=event=>new Promise((resolve,reject)=>{video.addEventListener(event,resolve,{once:true});video.addEventListener('error',()=>reject(Error('Video error '+video.error?.code)),{once:true});});
   await once('loadedmetadata');const dimensions={width:video.videoWidth,height:video.videoHeight,duration:video.duration};
   let callbacks=0,lastMediaTime=0;function seen(now,data){callbacks++;lastMediaTime=data.mediaTime;if(!video.ended)video.requestVideoFrameCallback(seen);}video.requestVideoFrameCallback(seen);
   video.playbackRate=4;const end=once('ended'),start=performance.now();await video.play();await end;
   const quality=video.getVideoPlaybackQuality();const result={file:record.file,sha256,bytes:bytes.byteLength,...dimensions,ended:video.ended,finalTime:video.currentTime,wallMs:performance.now()-start,playbackRate:4,presentedCallbacks:callbacks,lastMediaTime,totalVideoFrames:quality.totalVideoFrames,droppedVideoFrames:quality.droppedVideoFrames};video.remove();return result;
  },record);
  assert.equal(movie.sha256,record.sha256);assert.equal(movie.width,record.width);assert.equal(movie.height,record.height);assert.ok(Math.abs(movie.duration-66)<.1&&movie.ended);
  assert.ok(movie.totalVideoFrames>1000&&movie.presentedCallbacks>20,record.file+' decoded/presented frames');report.movies.push(movie);console.log('Played complete MP4 '+record.file+' frames '+movie.totalVideoFrames);
  await persist();
 }
 assert.equal(report.decoded.length,32);assert.equal(report.bgmPlayback.length,26);assert.equal(report.effectPlayback.length,6);assert.equal(report.movies.length,4);assert.deepEqual(report.errors,[]);
 report.completedAt=new Date().toISOString();report.result='pass';await persist();await writeEnvelopes(report);
 console.log('PASS: 32 native decodes, 32 real audio outputs, 4 complete MP4 plays, 10-second production-output recording.');
}catch(error){report.result='fail';report.failure=error.stack;await persist();throw error;}finally{await context.close();await browser.close();}
