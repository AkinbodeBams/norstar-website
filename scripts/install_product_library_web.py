"""Install the fully verified staged V2 asset set, preserving prior production assets."""
from pathlib import Path
import json,hashlib,shutil,struct
R=Path(__file__).resolve().parent.parent;O=R/'artifacts/product-library-v2';W=O/'web-models';manifest=json.loads((W/'export-manifest.json').read_text());assert len(manifest)==10
for v in manifest:
 raw=(W/(v['id']+'.glb')).read_bytes();assert hashlib.sha256(raw).hexdigest()==v['glb_sha256'];g=json.loads(raw[20:20+struct.unpack_from('<I',raw,12)[0]]);assert len(g['meshes'])==1 and len(g['images'])==3 and not g.get('animations')
backup=O/'website-before-v2'
if not backup.exists():
 backup.mkdir();shutil.copytree(R/'public/models',backup/'models');shutil.copy2(R/'public/images/complete-ring-gold.png',backup/'complete-ring-gold.png')
 for name in ['src/components/ProductRange.astro','src/scripts/range.ts','scripts/verify-assets.mjs']:
  dst=(backup/name).with_name(Path(name).name+'.bak');dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(R/name,dst)
for v in manifest:shutil.copy2(W/(v['id']+'.glb'),R/'public/models'/(v['id']+'.glb'))
shutil.copy2(W/'export-manifest.json',R/'public/models/export-manifest.json');(R/'public/product-renders').mkdir(exist_ok=True)
for p in (O/'renders').glob('*.png'):shutil.copy2(p,R/'public/product-renders'/p.name)
p=R/'src/components/ProductRange.astro';s=p.read_text(encoding='utf-8').replace('src={`/products/${product.id}.png`} width="800" height="800"','src={`/product-renders/${product.id}.png`} width="1024" height="1024"');p.write_text(s,encoding='utf-8',newline='\n')
p=R/'src/scripts/range.ts';s=p.read_text(encoding='utf-8').replace('`/products/${id}.png`','`/product-renders/${id}.png`');p.write_text(s,encoding='utf-8',newline='\n')
p=R/'scripts/verify-assets.mjs';s=p.read_text(encoding='utf-8').replace('assert.equal(gltf.images.length, 2);','assert.equal(gltf.images.length, item.embedded_maps ?? 2);').replace('embeddedMaps: 2,','embeddedMaps: gltf.images.length,');
if 'if (item.material_version === 2)' not in s:s=s.replace('assert.ok(material.pbrMetallicRoughness.baseColorTexture);','assert.ok(material.pbrMetallicRoughness.baseColorTexture);\n    if (item.material_version === 2) assert.ok(material.pbrMetallicRoughness.metallicRoughnessTexture);')
s=s.replace('embedded colour/normal textures','embedded material textures');p.write_text(s,encoding='utf-8',newline='\n');print('Installed ten V2 GLBs and matching fallbacks; prior assets backed up, supplied PNGs preserved.')
