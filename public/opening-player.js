// The supplied 66-second silent movie is the clock for its separate music recording.
export function mountOpeningMovie(video,{audio,seconds=0,paused=false,onTime,onEnd,onError}={}) {
  let disposed=false,held=paused;
  const hold=()=>{video.pause();audio.suspend('opening-buffer');};
  const sync=()=>{if(Math.abs((audio.getDiagnostics().currentTime||0)-video.currentTime)>.3)audio.seekBgm(video.currentTime);};
  const play=()=>{
    if(disposed||held||document.hidden)return;
    audio.resume('opening-paused');
    video.play().catch(error=>{if(!disposed&&error.name!=='AbortError'){held=true;hold();onError?.('序章を再生できませんでした。全文を読むか、再開を押してください。');}});
  };
  const ready=()=>{if(seconds>0&&Math.abs(video.currentTime-seconds)>.4)video.currentTime=seconds;play();};
  const playing=()=>{sync();audio.resume('opening-buffer');};
  const tick=()=>{onTime?.(video.currentTime);sync();};
  const ended=()=>{onTime?.(0);onEnd?.();};
  const error=()=>{hold();onError?.('序章の映像を読み込めません: '+video.getAttribute('src'));};
  const visibility=()=>{if(document.hidden)video.pause();else play();};
  const handlers={loadedmetadata:ready,playing,timeupdate:tick,waiting:()=>audio.suspend('opening-buffer'),ended,error};
  for(const [event,fn]of Object.entries(handlers))video.addEventListener(event,fn);
  document.addEventListener('visibilitychange',visibility);
  audio.suspend('opening-buffer');
  if(video.readyState>=1)ready();
  return {
    setPaused(value){held=value;if(held){audio.suspend('opening-paused');video.pause();}else play();},
    destroy(){disposed=true;onTime?.(video.currentTime);video.pause();for(const [event,fn]of Object.entries(handlers))video.removeEventListener(event,fn);document.removeEventListener('visibilitychange',visibility);}
  };
}
