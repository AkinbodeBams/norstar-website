"""Verify the persisted native product images, inherited sizes, ring membership and range states."""
from pathlib import Path
import zipfile,json,hashlib
R=Path(__file__).resolve().parent.parent;O=R/'artifacts/product-library-v2';D=json.loads(zipfile.ZipFile(R/'Norstar — Website Design.figcraft').read('document.json'));N=D['nodes'];M=json.loads((R/'docs/figcraft-product-map.json').read_text());manifest=json.loads((O/'manifest.json').read_text());hashes={v['id']:hashlib.sha256((O/v['render']).read_bytes()).hexdigest() for v in manifest}
def descendants(i):
 n=N[str(i)];yield n
 for c in n.get('children',[]):yield from descendants(c)
def imagehash(n):
 if n.get('fills'):
  for p in n['fills']:
   if p.get('type')=='image':return p.get('image')
 if n.get('source'):return imagehash(N[str(n['source'])])
 return None
sized=[]
for n in N.values():
 if n.get('name','').startswith('PNG / Blender V2 /'):
  p=N[str(n['parent'])];assert abs(n['width']-p['width'])<.01 and abs(n['height']-p['height'])<.01,(n['id'],'instance image size mismatch');slug=n['name'].split(' / ')[-1];assert imagehash(n)==hashes[slug],(n['id'],'wrong embedded image');sized.append(n['id'])
ranges=[]
for key,products in M['range'].items():
 for slug,i in products.items():
  images=[n for n in descendants(i) if n.get('name')=='PNG / Blender V2 / '+slug];assert len(images)==1,(key,slug,len(images));assert imagehash(images[0])==hashes[slug];ranges.append({'layout':key,'product':slug,'node':i,'image':images[0]['id']})
rings=[]
for name,i in M['rings'].items():
 slugs=[n['name'].split(' / ')[-1] for n in descendants(i) if n.get('name','').startswith('PNG / Blender V2 /')];assert sorted(slugs)==sorted(hashes),(name,slugs);rings.append({'name':name,'node':i,'tenProducts':True})
report={'savedFile':'Norstar — Website Design.figcraft','nativeImagesSizedAndHashMatched':len(sized),'rangeStates':ranges,'rings':rings,'homepageCount':len(M['homepages']),'propertiesPage':M['internalLibraryPage'],'browserTesting':'Deferred at user request'}
(O/'native-structure-verification.json').write_text(json.dumps(report,indent=2),encoding='utf-8');assert len(ranges)==40 and len(rings)==4;print(f'Persisted document verified: {len(sized)} correctly sized/hash-matched images, 40 range states, four ten-product rings.')
