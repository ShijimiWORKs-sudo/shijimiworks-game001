// Counts only unpaused time. It does not read or write story saves or DOM state.
export function createActiveWait({
 onReady,
 delay=1800,
 now=()=>performance.now(),
 setTimer=(callback,ms)=>setTimeout(callback,ms),
 clearTimer=timer=>clearTimeout(timer),
}={}){
 if(typeof onReady!=='function')throw new TypeError('onReady must be a function');
 if(!Number.isFinite(delay)||delay<0)throw new RangeError('delay must be nonnegative and finite');
 let paused=false,running=false,remaining=delay,startedAt=0,timer=null,generation=0;
 const disarm=()=>{generation++;if(timer!==null)clearTimer(timer);timer=null;};
 const consume=()=>{remaining=Math.max(0,remaining-Math.max(0,now()-startedAt));};
 function arm(){
  if(!running||paused)return;
  startedAt=now();const token=++generation;
  timer=setTimer(()=>{
   if(token!==generation||!running||paused)return;
   timer=null;consume();
   // Timer precision differs between browsers. An early callback must not
   // complete the puzzle before the requested amount of active time elapsed.
   if(remaining>0){arm();return;}
   running=false;generation++;onReady();
  },remaining);
 }
 return {
  start(){disarm();running=true;remaining=delay;arm();},
  setPaused(value){
   value=Boolean(value);if(value===paused)return;
   if(value&&running&&timer!==null)consume();
   paused=value;
   if(paused)disarm();else arm();
  },
  cancel(){disarm();running=false;remaining=delay;},
 };
}
