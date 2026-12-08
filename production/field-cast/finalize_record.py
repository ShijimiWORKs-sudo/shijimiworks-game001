from pathlib import Path
from PIL import Image
import hashlib,json

root=Path('production/field-cast')
def read(name):return json.loads((root/name).read_text(encoding='utf-8'))
def write(name,data):(root/name).write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()

sources={
 'kiri-walk.png':'exec-f64d5f3c-6f49-47f2-b1bf-f85743ea30f0.png',
 'asa-walk.png':'exec-794fe557-1c38-4b50-bb19-8395f3bd2cfe.png',
 'nell-walk-v1.png':'exec-a3e173d3-1cfe-412e-81e4-f539e4ab7f4c.png',
 'nell-walk.png':'exec-64eaf9a4-37c4-478a-9ba2-b1797a0de1f0.png',
 'colin-walk.png':'exec-55f8e4da-2a88-41f9-a6ec-0539d6a48214.png',
 'may-walk.png':'exec-e362a33e-8c93-4e27-a442-4db29dc5bdf8.png',
 'chiyo-actions-v1.png':'exec-6dda1b1e-fbe8-4beb-958b-c72ce43eeada.png',
 'chiyo-actions.png':'exec-4aab770c-d8cd-405a-b2a8-4c93cb8c49ee.png',
 'seated-actions-v1.png':'exec-98c434dc-52df-48b5-95ac-c581a0a504f1.png',
 'seated-actions-v2.png':'exec-032c7cb0-3123-4319-b101-67420fe7c854.png',
 'seated-actions.png':'exec-98c434dc-52df-48b5-95ac-c581a0a504f1.png',
 'living-actions-v1.png':'exec-cb0c46ac-0adc-47c3-93cb-2f8f64aee5de.png',
 'living-actions.png':'exec-103ae881-1def-41cc-8acb-0e0bf57ed588.png',
 'living-actions-final.png':'exec-9e2047e2-1fc6-42b9-a5f5-6c2df3fb74a8.png'
}
records=read('generation-v2.json')
for r in records['records']:
 filename={'nell-walk':'nell-walk-v1.png','nell-walk-v2':'nell-walk.png','chiyo-actions':'chiyo-actions-v1.png','seated-actions':'seated-actions-v1.png','living-actions':'living-actions-v1.png'}.get(r['id'],r['id']+'.png')
 r['output']=filename;r['generatedOriginal']=sources[filename]
write('generation-v2.json',records)
records=read('refinements.json')
for r in records['records']:
 filename={'chiyo-actions-final':'chiyo-actions.png','seated-actions-final':'seated-actions-v2.png','living-actions-final':'living-actions.png'}[r['id']]
 r['output']=filename;r['generatedOriginal']=sources[filename]
write('refinements.json',records)
records=read('living-proportions.json');records['output']='living-actions-final.png';records['generatedOriginal']=sources[records['output']];write('living-proportions.json',records)

actions=read('actions.json');active={Path(s['source']).name for s in actions['sheets'].values()};assets=[]
for p in sorted(root.glob('*.png')):
 with Image.open(p) as im:
  assets.append({'file':p.as_posix(),'width':im.width,'height':im.height,'mode':im.mode,'sha256':sha(p),'generatedOriginal':sources[p.name],'active':p.name in active,'rasterProcessing':'none; generated PNG copied unchanged'})
frames=[f for a in actions['actors'].values() for group in ['walk','actions'] for sequence in a.get(group,{}).values() for f in sequence]
walkCount=sum(len(fs) for a in actions['actors'].values() for fs in a.get('walk',{}).values())
manifest={'version':1,'method':'OpenAI built-in image_gen.imagegen','scope':'Additional motions only. The eight original field-cast PNG plates remain unchanged. No dialogue portraits were edited.','promptRecords':['production/field-cast/generation-v2.json','production/field-cast/refinements.json','production/field-cast/living-proportions.json'],'measurementScript':'production/field-cast/measure_actions.py','actions':'production/field-cast/actions.json','actorsWithNewMotion':len(actions['actors']),'walkingFrames':walkCount,'gestureFrames':len(frames)-walkCount,'approvedSheets':len(active),'assets':assets,'identityReferences':[{'file':p.as_posix(),'sha256':sha(p)} for p in Path('field-cast/art').glob('*.png')],'notes':['Nell left-facing row was redrawn; no horizontal image flipping was used.','Only Chiyo bell-after-return frames contain the returned bell.','Seated v1 selected: its transparent gutters were cleaner than the background-removal retry. Both variants retained for provenance.','Living gesture sheet was redrawn to match the approved compact walking proportions.','Frame rects use measured alpha>=128 bounds; source PNG is unchanged.','Each actor/sheet uses one stopped reference height, preserving movement proportions.']}
write('manifest.json',manifest)
print(f'Recorded {len(active)} approved sheets, {walkCount} walking frames, {len(frames)-walkCount} gesture frames.')
