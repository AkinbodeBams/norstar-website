"""Extract real supplied surface pixels using the approved hollow sample recipe."""
from PIL import Image,ImageFilter,ImageOps
import numpy as np,json,hashlib
from pathlib import Path
R=Path(__file__).resolve().parent.parent;C=json.loads((R/'docs/product-library-v2.json').read_text());O=R/'artifacts/product-library-v2';report={}
def quilt(base,settings):
 a=np.asarray(base).astype(float);size=settings['output_px'];patch=settings['patch_px'];step=settings['stride_px'];rng=np.random.default_rng(settings['seed']);result=np.zeros((size,size,3));weights=np.zeros((size,size));w=np.hanning(patch+2)[1:-1];window=w[:,None]*w[None,:]
 for y in range(0,size,step):
  for x in range(0,size,step):
   sx=int(rng.integers(0,a.shape[1]-patch+1));sy=int(rng.integers(0,a.shape[0]-patch+1));p=np.rot90(a[sy:sy+patch,sx:sx+patch],int(rng.integers(0,4)))
   if rng.random()<.5:p=p[:,::-1]
   ix=np.ix_((np.arange(patch)+y)%size,(np.arange(patch)+x)%size);result[ix]+=p*window[:,:,None];weights[ix]+=window
 return Image.fromarray(np.clip(result/np.maximum(weights[:,:,None],1e-9),0,255).astype('uint8'))
for family,m in C['materials'].items():
 out=O/'textures'/family;out.mkdir(parents=True,exist_ok=True);src=O/'references'/m['reference'];im=Image.open(src).convert('RGB');report[family]={'reference':m['reference'],'sha256':hashlib.sha256(src.read_bytes()).hexdigest(),'source_px':list(im.size),'patches':{}}
 for kind in ['side','top']:
  # Same approved extraction, illumination normalisation and mirrored seam treatment.
  wh=(768,512) if kind=='side' else ((768,96) if family=='hollow' or m.get('top_quilting') else (384,384))
  patch_src=O/'references'/m.get(kind+'_reference',m['reference']);im=Image.open(patch_src).convert('RGB');quad=[(x*im.width,y*im.height) for x,y in m[kind]];patch=im.transform(wh,Image.Transform.QUAD,tuple(v for p in quad for v in p),Image.Resampling.BICUBIC);patch.save(out/f'{kind}-reference-patch.png')
  a=np.asarray(patch).astype(float)/255;low=np.asarray(patch.filter(ImageFilter.GaussianBlur(24))).astype(float)/255;neutral=np.clip(a/np.maximum(low,.08)*np.array(m['target_srgb']),0,1);base=Image.fromarray((neutral*255).astype('uint8'));w,h=base.size
  tile=Image.new('RGB',(w*2,h*2));tile.paste(base,(0,0));tile.paste(ImageOps.mirror(base),(w,0));tile.paste(ImageOps.flip(base),(0,h));tile.paste(ImageOps.flip(ImageOps.mirror(base)),(w,h));
  if kind=='top' and m.get('top_quilting'):tile=quilt(base,m['top_quilting'])
  tile.save(out/f'{kind}-basecolor.png')
  g=tile.convert('L');g.save(out/f'{kind}-height-estimate.png');rough=np.clip(.88+(1-np.asarray(g).astype(float)/255)*.08,0,1);Image.fromarray((rough*255).astype('uint8')).save(out/f'{kind}-roughness-estimate.png');report[family]['patches'][kind]={'reference':patch_src.name,'reference_sha256':hashlib.sha256(patch_src.read_bytes()).hexdigest(),'quad_px':quad,'rectified_px':wh,'tile_px':list(tile.size)}
(O/'texture-provenance.json').write_text(json.dumps(report,indent=2),encoding='utf-8');print('Family-specific material recipes prepared from supplied images.')
