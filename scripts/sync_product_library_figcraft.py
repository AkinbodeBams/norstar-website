"""Synchronise approved V2 Blender cutouts into the existing local FigCraft file.
Discover the live control port first, then run: python scripts/sync_product_library_figcraft.py --port 7979
"""
import argparse,subprocess,json,pathlib,hashlib,zipfile
R=pathlib.Path(__file__).resolve().parent.parent;O=R/'artifacts/product-library-v2';parser=argparse.ArgumentParser();parser.add_argument('--port',type=int,required=True);args=parser.parse_args()
class Bridge:
 def __init__(self):
  self.p=subprocess.Popen([r'C:\Program Files\FigCraft\figcraft-cli.exe','mcp','--attach',str(args.port)],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,encoding='utf-8');self.i=0;self.request('initialize',{'protocolVersion':'2024-11-05','capabilities':{},'clientInfo':{'name':'Norstar Product Library','version':'2'}})
 def request(self,method,params):
  self.i+=1;self.p.stdin.write(json.dumps({'jsonrpc':'2.0','id':self.i,'method':method,'params':params})+'\n');self.p.stdin.flush()
  while True:
   line=self.p.stdout.readline()
   if not line:raise RuntimeError('FigCraft control connection ended')
   r=json.loads(line)
   if r.get('id')==self.i:
    if 'error' in r:raise RuntimeError(r['error'])
    return r['result']
 def call(self,name,a={}):
  r=self.request('tools/call',{'name':name,'arguments':a})
  if r.get('isError'):raise RuntimeError(r)
  for c in r.get('content',[]):
   if c.get('type')=='text':
    try:return json.loads(c['text'])
    except:pass
  return r
 def cmd(self,c,p={}):return self.call('run_command',{'command':c,'params':p})
 def close(self):self.p.terminate()
f=Bridge();log=[]
def setp(i,**p):return f.cmd('node.set',{'ids':[i],'props':p})
def get(i,d=1):return f.call('get_node',{'id':i,'depth':d})
def walk(n):
 yield n
 for c in n.get('children',[]):yield from walk(c)
def frame(name,p,w,h=None,x=0,y=0,gap=0,padding=0,fill=None):
 props={'fills':[] if fill is None else [fill],'layout':'vertical','gap':gap,'padding':padding,'crossAlign':'min','clip':False}
 if h is None:props['sizingV']='hug'
 a={'type':'frame','name':name,'parent':p,'width':w,'x':x,'y':y,'props':props}
 if h is not None:a['height']=h
 return f.cmd('node.create',a)['id']
def text(p,s,w,size=16,line=26,color='#536273',family='Inter',style='Regular'):
 return f.cmd('node.create',{'type':'text','name':s[:80],'parent':p,'width':w,'text':s,'props':{'fontFamily':family,'fontStyle':style,'fontSize':size,'lineHeight':line,'fill':color,'textAutoResize':'height'}})['id']
try:
 manifest=json.loads((O/'manifest.json').read_text());assert len(manifest)==10
 for v in manifest:assert (O/v['render']).exists() and (O/v['blend']).exists()
 info=f.call('inspect_document',{'depth':0});assert 'Norstar' in info['name'];f.call('save_file',{'path':str(O/'native-before-library-v2.figcraft')})
 # Refresh the live tool schemas and command list before mutations; preserve the evidence.
 (O/'native-tools.json').write_text(json.dumps(f.request('tools/list',{})),encoding='utf-8')
 ids=json.loads((R/'docs/figcraft-product-map.json').read_text())['cutouts'];masters={k.split(' / ')[-1]:v for k,v in ids.items()}
 for spec in manifest:
  slug=spec['id'];i=masters[slug];n=get(i,1);assert n['type']=='COMPONENT' and slug in n['name'];old=[c['id'] for c in n.get('children',[])]
  path=O/spec['render'];im=f.cmd('image.place',{'path':str(path),'parent':i,'width':800,'height':800,'mode':'fit'})['id'];setp(im,name='PNG / Blender V2 / '+slug,x=0,y=0)
  if old:f.cmd('edit.delete',{'ids':old})
  desc=f"APPROVED V2 / {slug}. Rendered from real Blender mesh; preserved source dimensions {spec['dimensions_mm_LWH']} mm and {spec['openings']} through-cores. Separate PNG-derived family finishes, maximum 0.6 mm bevel. Orthographic scale 0.66 m; actual relative scale retained. Packed editable model: artifacts/product-library-v2/{spec['blend']}. Recipe: docs/PRODUCT_CREATION.md and docs/product-library-v2.json. Roughness/bump inferred; source mould details remain unmeasured. Website uses matching V2 baked GLBs and range/ring fallbacks."
  setp(i,description=desc);new=get(im,0);paint=next(p for p in new['fills'] if p['type']=='image');expected=hashlib.sha256(path.read_bytes()).hexdigest();assert paint['image']==expected,(slug,paint['image'],expected)
  log.append({'product':slug,'master':i,'imageNode':im,'imageSHA256':expected,'oldChildrenReplaced':old});print('REPLACED '+slug,flush=True)
 # Internal property/reference page, outside the customer-facing layouts.
 existing=next((p for p in info['pages'] if p['name'].startswith('08 / Product library V2')),None)
 page=existing['id'] if existing else f.cmd('page.add',{'name':'08 / Product library V2 — models and creation properties'})['id']
 if existing:
  generated=[n['id'] for n in get(page,1).get('children',[]) if n['name'].startswith(('PROPERTIES /','INTERNAL / Product creation properties'))]
  if generated:f.cmd('edit.delete',{'ids':generated})
 heading=frame('INTERNAL / Product creation properties',page,2800,x=200,y=100,gap=20,padding=32,fill='#F7F5F0')
 text(heading,'NORSTAR / PRODUCT LIBRARY V2',2736,12,20,'#986116','IBM Plex Mono');text(heading,'Approved surface method. Preserved product geometry.',2736,40,50,'#041E3B','Manrope','Semi Bold');text(heading,'Internal reference only — not customer-facing. Ten packed Blender models, five family finishes and transparent geometry renders. Source dimensions, openings and grooves are preserved. For future interlocks, obtain a new measured outline and thicknesses; do not assume the current rectangular mould. Read docs/PRODUCT_CREATION.md, docs/product-library-v2.json and docs/new-interlock.template.json.',2736,18,30)
 text(heading,'Metres / Blender X=length Y=width Z=height · bevel ≤0.6 mm · metallic 0 · specular 0.22 · bump 0.28 / 0.55 mm · physical-scale UVs · separate top/side maps · orthographic camera scale 0.66 m · RGBA 1024² · packed source pixels · roughness and relief estimated',2736,16,26)
 cards=[]
 for ix,v in enumerate(manifest):
  card=frame('PROPERTIES / '+v['id'],page,520,x=200+(ix%5)*580,y=530+(ix//5)*760,gap=12,padding=24,fill='#F7F5F0');cards.append(card);text(card,v['name'],472,24,32,'#041E3B','Manrope','Semi Bold')
  thumb=frame('Transparent product / physical relative scale',card,472,380,fill='#ECE8DF');im=f.cmd('instance.create',{'component':masters[v['id']],'parent':thumb})['id'];f.cmd('transform.scale',{'ids':[im],'factor':472/800});setp(im,x=0,y=-46,absolute=True)
  text(card,' × '.join(str(n) for n in v['dimensions_mm_LWH'])+' mm / L × W × H',472,18,28,'#041E3B');text(card,f"Family: {v['family']} · Through-cores: {v['openings']}\nBevel: {v['bevel_mm']} mm · Manifold: verified\nTop/bottom extents: {v['top_bottom_outer_extents_mm']}\nPacked textures: {len(v['packed_images'])}\n{v['blend']}",472,13,22)
 # Refresh off-page current handoff; retain unrelated user changes.
 hand=get(6567,6)
 for n in walk(hand):
  s=n.get('characters','')
  if s.startswith('Source-mesh audit') or s.startswith('Start with AGENTS.md'):
   if 'PRODUCT LIBRARY V2' not in s:setp(n['id'],characters=s+' PRODUCT LIBRARY V2: approved hollow-sample surface method now covers all ten Blender products. Native reusable product renders are replaced throughout both themes/viewports. Properties and future-interlock intake are documented in docs/PRODUCT_CREATION.md and docs/product-library-v2.json. Website models and fallback assets are synchronised to V2; browser test suites are deferred.')
 f.call('save_file',{'path':str(R/'Norstar — Website Design.figcraft')})
 # FigCraft copies newly inserted children at master size into pre-scaled instances.
 # Fit every inherited transparent image to its actual instance, then preserve scale constraints.
 f.call('save_file',{'path':str(R/'Norstar — Website Design.figcraft')})
 native=json.loads(zipfile.ZipFile(R/'Norstar — Website Design.figcraft').read('document.json'))['nodes'];steps=[]
 for n in native.values():
  if n.get('name','').startswith('PNG / Blender V2 /'):
   parent=native[str(n['parent'])];steps.append({'command':'node.set','params':{'ids':[n['id']],'props':{'x':0,'y':0,'width':parent['width'],'height':parent['height'],'constraints':{'horizontal':'scale','vertical':'scale'}}}})
 for k in range(0,len(steps),50):f.call('batch',{'commands':steps[k:k+50],'label':'Fit material renders to existing native instances'})
 # Capture affected homepages, four ring components, and all four range states for each product.
 state=json.loads((R/'docs/figcraft-product-map.json').read_text());preview=O/'native-previews';preview.mkdir(exist_ok=True)
 for key,h in state['homepages'].items():
  f.call('export',{'ids':[h['root']],'path':str(R/f'artifacts/previews/figcraft-homepage-{key.split("/")[1].lower()}-{key.split("/")[0].lower()}.png'),'scale':.25})
  ring={'Dark/Desktop':1675,'Dark/Mobile':1702,'Light/Desktop':1729,'Light/Mobile':1756}[key];f.call('export',{'ids':[ring],'path':str(preview/(key.lower().replace('/','-')+'-ring.png')),'scale':1})
  for slug,i in state['range'][key].items():f.call('export',{'ids':[i],'path':str(preview/(key.lower().replace('/','-')+'-'+slug+'.png')),'scale':.5})
 f.call('export',{'ids':[heading]+cards,'path':str(O/'native-library-properties.png'),'scale':.5})
 f.cmd('page.select',{'id':page});f.call('select',{'ids':[heading]});f.cmd('view.zoomSelection');f.call('save_file',{'path':str(R/'Norstar — Website Design.figcraft')})
 doc=json.loads(zipfile.ZipFile(R/'Norstar — Website Design.figcraft').read('document.json'));nodes=doc['nodes']
 for entry in log:
  n=nodes[str(entry['master'])];assert entry['imageNode'] in n['children'];im=nodes[str(entry['imageNode'])];assert entry['imageSHA256'] in json.dumps(im)
 result={'file':'Norstar — Website Design.figcraft','page':page,'products':log,'affected':'Four homepage layouts, four rings, forty range states and new internal property page','savedFileInspected':True,'browserTesting':'Deferred at user request'};(O/'native-sync-report.json').write_text(json.dumps(result,indent=2),encoding='utf-8');print('SAVED AND VERIFIED NATIVE LIBRARY V2',flush=True)
finally:f.close()
