// Exploration facts are distinct from the final physical appraisal evidence.
export const REQUIREMENTS = {
  bell: ['bell-collected'],
  glove: ['window-seam', 'worktable-drawing', 'glove-route'],
  timetable: ['depart-stamp', 'platform-board', 'arrival-note', 'time-route']
};
export const NOTES = {
  'chiyo-talk':'チヨの依頼を受けた。東待合室の窓を見通そう。',
  'window-seen':'窓枠から、向かい合う二軒の窓が見えた。',
  'bell-route':'チヨと窓の記録を照合した。ホールの預かり棚へ。',
  'bell-collected':'同じ房を持つ鈴を二つ預かった。受付机で裏面を調べる。',
  'haru-talk':'ハルの依頼。窓の光と針仕事台から左手の向きを調べる。',
  'window-seam':'長椅子を回り込み、窓の光で掌側の縫い目を写した。',
  'worktable-drawing':'針仕事台の薄紙に、親指を基点とする針穴の図を写した。',
  'glove-route':'ハルが手の向きと薄紙を確かめた。針仕事台で袖を引こう。',
  'courier-talk':'配達員の依頼。ホームの発車印と古い掲示を確かめる。',
  'depart-stamp':'当時の控えは始発駅で5:40発。現在の柱時計とは別の記録。',
  'platform-board':'上りと下りの冬の便を発見した。一行が一つの列車。',
  'arrival-note':'配達員の手帳には「6:00 窓辺駅ホーム」。遅れず着く便を探す。',
  'time-route':'配達員の記録と小包の行先が結び付いた。左の時刻掲示へ。',
  'rain-fumi-talk':'雨どい通り駅でフミに聞いた。橋の見回りには、二つの橋を使い分ける。',
  'rain-nono-talk':'ノノは増水の朝も川番小屋へパンを届けた。配達の道筋を自分で確かめる。',
  'rain-yoshi-talk':'川番ヨシは柱に水位を写している。橋の閉鎖札と同じ朝の記録だ。',
  'rain-low':'低い橋の札は「午前4時から5時まで通行止め」。低い木橋は渡れない。',
  'rain-high':'高い石橋を歩いて渡った。左右の川岸をつなぐ、増水時にも使える道。',
  'rain-level':'川番小屋側の水位印を確かめた。4時半の配達は高い橋から届いた。'
};
export function hasFact(rpg, flag) { return rpg.flags.includes(flag); }
export function addFact(rpg, flag) { if (NOTES[flag] && !hasFact(rpg,flag)) rpg.flags.push(flag); }
export function canAppraise(rpg, caseId=rpg.appraisal.caseId) {
  return !rpg.appraisal.returnedIds.includes(caseId) && REQUIREMENTS[caseId]?.every(f=>hasFact(rpg,f));
}
export function objective(rpg) {
 if(rpg.position?.mapId==='rain-street'){
  if(!hasFact(rpg,'rain-fumi-talk'))return '左岸で見回り係フミに話しかける。';
  if(!hasFact(rpg,'rain-low'))return '手前の低い木橋へ。閉じた橋の通行止め札を調べる。';
  if(!hasFact(rpg,'rain-high'))return '上流の高い石橋へ回り、橋の中央まで歩いて道を確かめる。';
  if(!hasFact(rpg,'rain-level'))return '高い橋から右岸へ。川番小屋の下の水位印を調べる。';
  if(!hasFact(rpg,'rain-yoshi-talk'))return '右岸の川番ヨシに、水位の記録を聞く。';
  if(!hasFact(rpg,'rain-nono-talk'))return '高い橋で左岸へ戻り、パン屋のノノに配達の話を聞く。';
  return '二つの橋の道筋を手帳に記録した。次はフミの傘と柵の照合へ。';
 }
 const done=rpg.appraisal.returnedIds.length;
 if(done===3)return '朝の絵葉書が完成。駅を散歩し、手帳から朝を見返せます。';
 if(done===0){
  if(!hasFact(rpg,'chiyo-talk'))return '東の扉から待合室へ。窓辺のチヨに話しかける。';
  if(!hasFact(rpg,'window-seen'))return '長椅子の右を回り、窓枠から向かいの家を観察する。';
  if(!hasFact(rpg,'bell-route'))return 'チヨに、観察した二つの窓の記録・絵を見せる。';
  return hasFact(rpg,'bell-collected')?'ホールの受付机で鈴を裏返し、物証を添えて返す。':'ホール左の預かり棚で、二つの鈴を受け取る。';
 }
 if(done===1){
  if(!hasFact(rpg,'haru-talk'))return '東待合室の針仕事台の近くでハルに話しかける。';
  if(!hasFact(rpg,'window-seam'))return '長椅子の右端を回り、窓の光で手の縫い目を観察する。';
  if(!hasFact(rpg,'worktable-drawing'))return '針仕事台で、薄紙の針穴の図を写す。';
  if(!hasFact(rpg,'glove-route'))return 'ハルに左手と薄紙の関係を照会する・絵を見せる。';
  return '針仕事台で袖を引き、透明図を重ね、二つの物証を返す。';
 }
 if(!hasFact(rpg,'courier-talk'))return '奥の改札から一番ホームへ。配達員に話しかける。';
 if(!hasFact(rpg,'depart-stamp'))return 'ホームの連絡路に残る発車印の控えを確かめる。';
 if(!hasFact(rpg,'platform-board'))return 'ホーム左、柱時計の下の時刻掲示を調べる。';
 if(!hasFact(rpg,'time-route'))return '配達員に、乗車印と小包の行先の記録・絵を見せる。';
 return '左の掲示板で冬の時刻表を開き、同じ便の発着を照合する。';
}
export function routeClue(rpg,npc,card) {
 const id={chiyo:'bell',haru:'glove',courier:'timetable'}[npc];
 if(!id || rpg.appraisal.returnedIds.includes(id))return {ok:false,text:'この品の記録は手帳に残っています。'};
 const need={chiyo:['chiyo-talk','window-seen'],haru:['haru-talk','window-seam','worktable-drawing'],courier:['courier-talk','depart-stamp','platform-board']}[npc];
 const expected={chiyo:'windows',haru:'hand',courier:'parcel'}[npc];
 if(!need.every(f=>hasFact(rpg,f)))return {ok:false,text:'まだ現地の観察が足りません。手帳の目的を確かめて、そこまで歩いて調べましょう。'};
 if(card!==expected)return {ok:false,text:rpg.playerId==='asa'?'相手は絵を見て首をかしげた。絵札は残っている。別の観察を見せてみよう。':'その記録は今回の届出にはつながらない。観察を残したまま、別の控えを選べます。'};
 const flag={chiyo:'bell-route',haru:'glove-route',courier:'time-route'}[npc];addFact(rpg,flag);
 if(npc==='courier')addFact(rpg,'arrival-note');
 const text=rpg.playerId==='kiri'?{
  chiyo:'二つの窓を描いた届出控えと現地の窓を照会した。チヨが受付日を指す。「同じ日に預けた、同じ房の二つです」。ホールの預かり棚へ。',
  haru:'掌の向きと、薄紙の親指の基点を照会した。ハルが左手を開く。「祖母がこの手に合わせた図です」。針仕事台で現物を調べよう。',
  courier:'5:40の乗車印と小包の宛先を照会した。配達員が手帳を開く。「6:00、窓辺駅ホーム。これが当時の約束です」。同じ便の発着を追おう。'
 }[npc]:{
  chiyo:'アサが実際に見た二つの窓の絵を向ける。チヨは二軒を交互に指し、二つの鈴に共通する房の形を描き足した。預かり棚で照らし合わせられる。',
  haru:'アサが左手と薄紙を描いた絵札を向ける。ハルは掌を開き、中指で針穴の並びをなぞった。アサは親指の基点を絵に留める。',
  courier:'アサが小包と乗車印を描いた絵を向ける。配達員はうなずき、手帳の「6:00 窓辺駅ホーム」を指した。窓辺駅へ届く同じ一便を探す。'
 }[npc];
 return {ok:true,text};
}
