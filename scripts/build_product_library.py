"""Extend the approved PNG-derived Blender finish. Output library only; no production writes.
Run Blender --background --python scripts/build_product_library.py
Source dimensions and geometry remain authoritative; recipe: docs/product-library-v2.json.
"""
import bpy,bmesh,json,hashlib,math,time,traceback
from pathlib import Path
from mathutils import Vector
R=Path(__file__).resolve().parent.parent;C=json.loads((R/'docs/product-library-v2.json').read_text());O=R/'artifacts/product-library-v2';(O/'models').mkdir(parents=True,exist_ok=True);(O/'renders').mkdir(exist_ok=True);reports=[];config_hash=hashlib.sha256((R/'docs/product-library-v2.json').read_bytes()).hexdigest()
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def aim(o,pt):o.rotation_euler=(Vector(pt)-o.location).to_track_quat('-Z','Y').to_euler()
def make_material(family,kind):
 m=bpy.data.materials.new(f'Norstar V2 / {family} / {kind}');m.use_nodes=True;n=m.node_tree.nodes;l=m.node_tree.links;n.clear();out=n.new('ShaderNodeOutputMaterial');p=n.new('ShaderNodeBsdfPrincipled');p.inputs['Metallic'].default_value=0;p.inputs['Specular IOR Level'].default_value=.22;l.new(p.outputs['BSDF'],out.inputs['Surface'])
 for suffix,slot in [('basecolor','Base Color'),('roughness-estimate','Roughness')]:
  im=bpy.data.images.load(str(O/'textures'/family/f'{kind}-{suffix}.png'),check_existing=True);im.colorspace_settings.name='sRGB' if suffix=='basecolor' else 'Non-Color';im.pack();t=n.new('ShaderNodeTexImage');t.image=im;t.extension='REPEAT';l.new(t.outputs['Color'],p.inputs[slot])
 im=bpy.data.images.load(str(O/'textures'/family/f'{kind}-height-estimate.png'),check_existing=True);im.colorspace_settings.name='Non-Color';im.pack();t=n.new('ShaderNodeTexImage');t.image=im;t.extension='REPEAT';b=n.new('ShaderNodeBump');b.inputs['Strength'].default_value=.28;b.inputs['Distance'].default_value=.00055;l.new(t.outputs['Color'],b.inputs['Height']);l.new(b.outputs['Normal'],p.inputs['Normal']);m['recipe']='docs/product-library-v2.json';m['relief_status']='Inferred bump and roughness from reference luminance; not measured maps';return m
for spec in C['products']:
 start=time.monotonic();config_hash=hashlib.sha256(json.dumps({'product':spec,'material':C['materials'][spec.get('material_family',spec['family'])],'method':C['material_method'],'render':C['render']},sort_keys=True).encode()).hexdigest();slug=spec['id'];src=R/spec['source_blend'];record=O/'models'/f'{slug}.json';blend=O/'models'/f'{slug}.blend';render=O/'renders'/f'{slug}.png'
 if record.exists() and blend.exists() and render.exists():
  old=json.loads(record.read_text());
  if old.get('recipe_sha256')==config_hash and old.get('source_sha256')==sha(src):reports.append(old);print('REUSED '+slug,flush=True);continue
 print('START '+slug,flush=True);bpy.ops.wm.open_mainfile(filepath=str(src));scene=bpy.context.scene;scene.frame_set(1);obj=next(o for o in scene.objects if o.type=='MESH' and o.parent and o.parent.type=='EMPTY');world=obj.matrix_world.copy();obj.parent=None;obj.matrix_world=world;obj.animation_data_clear()
 source_sha=sha(src);source_vertices=hashlib.sha256(str([(tuple(v.co)) for v in obj.data.vertices]).encode()).hexdigest();dims=list(obj.dimensions)
 for o in list(scene.objects):
  if o!=obj:bpy.data.objects.remove(o,do_unlink=True)
 obj.name=slug;obj['library_version']=2;obj['product_id']=slug;obj['dimensions_mm_LWH']=spec['dimensions_mm_LWH'];obj['opening_count']=spec['openings'];obj['recipe']='docs/product-library-v2.json';obj['geometry_status']='Source visualisation preserved; unmeasured opening/shell/groove details require client confirmation'
 for p in obj.data.polygons:p.use_smooth=False
 for mod in obj.modifiers:
  if mod.type=='BEVEL':mod.width=min(mod.width,.0006)
 family=spec.get('material_family',spec['family']);recipe=C['materials'][family];obj.data.materials.clear();obj.data.materials.append(make_material(family,'side'));obj.data.materials.append(make_material(family,'top'));uv=obj.data.uv_layers.new(name='V2 physical-scale face UV');obj.data.uv_layers.active=uv;uv.active_render=True
 for p in obj.data.polygons:
  top=p.normal.z>.9;p.material_index=1 if top else 0;su,sv=recipe['top_tile_m'] if top else recipe['side_tile_m']
  for li in p.loop_indices:
   v=obj.data.vertices[obj.data.loops[li].vertex_index].co
   if abs(p.normal.z)>.9:coords=(v.x/su+.35,v.y/sv+(.3 if top else .4))
   elif abs(p.normal.y)>.5:coords=(v.x/su+.35,v.z/sv+.4)
   else:coords=(v.y/su+.35,v.z/sv+.4)
   uv.data[li].uv=coords
 bpy.context.view_layer.update();assert all(abs(a-b)<1e-6 for a,b in zip(obj.dimensions,dims));assert all(abs(d*1000-mm)<.01 for d,mm in zip(dims,spec['dimensions_mm_LWH']))
 assert hashlib.sha256(str([(tuple(v.co)) for v in obj.data.vertices]).encode()).hexdigest()==source_vertices
 bm=bmesh.new();bm.from_mesh(obj.data);euler=len(bm.verts)-len(bm.edges)+len(bm.faces);manifold=all(e.is_manifold for e in bm.edges);bm.free();assert manifold and euler==2-2*spec['openings'],(slug,euler)
 z0=min(v.co.z for v in obj.data.vertices);z1=max(v.co.z for v in obj.data.vertices);cross=[]
 for z in [z0,z1]:
  vs=[v.co for v in obj.data.vertices if abs(v.co.z-z)<1e-6];cross.append([round((max(v.x for v in vs)-min(v.x for v in vs))*1000,3),round((max(v.y for v in vs)-min(v.y for v in vs))*1000,3)])
 scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=16;scene.cycles.use_denoising=True;scene.render.threads_mode='FIXED';scene.render.threads=8;scene.render.resolution_x=1024;scene.render.resolution_y=1024;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA';scene.render.film_transparent=True
 scene.world=bpy.data.worlds.new('V2 neutral studio');scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.75,.75,.75,1);scene.world.node_tree.nodes['Background'].inputs[1].default_value=.25;scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=0
 mid=dims[2]/2
 for name,loc,power,size in [('Key',(-.45,-.55,.95),12,.65),('Fill',(.65,-.1,.45),3,.6),('Rim',(.1,.55,.7),7,.55)]:
  data=bpy.data.lights.new('V2 '+name,'AREA');data.energy=power;data.shape='DISK';data.size=size;o=bpy.data.objects.new('V2 '+name,data);scene.collection.objects.link(o);o.location=loc;aim(o,(0,0,mid))
 cameras={}
 for name,loc,scale in [('Angle',(-.62,-.88,mid+.5375),.66),('Front',(0,-1,mid),max(dims[0]*1.3,.3)),('End',(-1,0,mid),max(dims[1],dims[2])*1.5),('Top',(0,0,1),max(dims[0],dims[1])*1.3)]:
  data=bpy.data.cameras.new('Review / '+name);data.type='ORTHO';data.ortho_scale=scale;o=bpy.data.objects.new('Review / '+name,data);scene.collection.objects.link(o);o.location=loc;aim(o,(0,0,mid));cameras[name]=o
 if spec.get('preview_camera'):
  pc=spec['preview_camera'];cameras['Angle'].location=Vector(pc['direction'])+Vector((0,0,mid));cameras['Angle'].data.ortho_scale=pc['ortho_scale_m'];aim(cameras['Angle'],(0,0,mid))
 if spec.get('cavity_occlusion'):
  for mat in obj.data.materials:
   nt=mat.node_tree;pbr=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED');original=pbr.inputs['Base Color'].links[0].from_socket;ao=nt.nodes.new('ShaderNodeAmbientOcclusion');ao.inputs['Distance'].default_value=.12;ao.only_local=True;ao.samples=16;mix=nt.nodes.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=.8;nt.links.new(original,mix.inputs[1]);nt.links.new(ao.outputs['Color'],mix.inputs[2]);nt.links.new(mix.outputs[0],pbr.inputs['Base Color'])
 scene.camera=cameras['Angle'];scene.render.filepath=str(render);bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
 for area in bpy.context.screen.areas:
  if area.type=='VIEW_3D':area.spaces.active.region_3d.view_distance=.85;area.spaces.active.region_3d.view_location=(0,0,mid)
 scene['library_status']='Approved sample method extended; native design renders; production website assets are separate';bpy.ops.wm.save_as_mainfile(filepath=str(blend));bpy.ops.render.render(write_still=True)
 assert sha(src)==source_sha;packed=[im.name for im in bpy.data.images if im.packed_file];assert len(packed)>=6
 row={**spec,'recipe_sha256':config_hash,'source_sha256':source_sha,'mesh_vertex_sha256':source_vertices,'source_dimensions_m':dims,'top_bottom_outer_extents_mm':cross,'top_bottom_outer_extents_equal':cross[0]==cross[1],'manifold':manifold,'euler':euler,'bevel_mm':[round(m.width*1000,3) for m in obj.modifiers if m.type=='BEVEL'],'mesh_vertices':len(obj.data.vertices),'packed_images':packed,'render':f'renders/{slug}.png','blend':f'models/{slug}.blend','seconds':round(time.monotonic()-start,2)}
 record.write_text(json.dumps(row,indent=2),encoding='utf-8');reports.append(row);(O/'manifest.json').write_text(json.dumps(reports,indent=2),encoding='utf-8');print('FINISHED '+slug+' '+str(row['seconds'])+'s',flush=True)
(O/'manifest.json').write_text(json.dumps(reports,indent=2),encoding='utf-8')
print('ALL TEN LIBRARY MODELS COMPLETE',flush=True)
