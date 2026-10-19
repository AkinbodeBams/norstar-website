"""One isolated material/shape review. Never writes website assets or source masters."""
import bpy,bmesh,math,json,hashlib
from pathlib import Path
from mathutils import Vector
R=Path(__file__).resolve().parent.parent;OUT=R/'artifacts/model-review/hollow-6inch-v1';SRC=R/'.codex-qa/product-assets/norstar-3d-products/models/hollow-6inch.blend'
original_hash=hashlib.sha256(SRC.read_bytes()).hexdigest();public_hash=hashlib.sha256((R/'public/models/hollow-6inch.glb').read_bytes()).hexdigest()
bpy.ops.wm.open_mainfile(filepath=str(SRC));scene=bpy.context.scene;scene.frame_set(1)
obj=next(o for o in scene.objects if o.type=='MESH' and o.parent);world=obj.matrix_world.copy();obj.parent=None;obj.matrix_world=world;obj.animation_data_clear()
for o in list(scene.objects):
 if o!=obj:bpy.data.objects.remove(o,do_unlink=True)
obj.name='Hollow 6-inch — PNG material study';obj['review_status']='Unapproved sample; website unchanged';obj['dimensions_mm_LWH']=[450,150,225]
for poly in obj.data.polygons:poly.use_smooth=False
origmat=obj.data.materials[0];origwidth=obj.modifiers[0].width
report={'product':'hollow-6inch','status':'Review sample only','dimensions_mm_LWH':[450,150,225],'sourceSHA256':original_hash,'websiteGLBSHA256':public_hash,'sourceBevel_mm':origwidth*1000,'candidateBevel_mm':.6,'views':[]}
levels=sorted(set(round(v.co.z,6) for v in obj.data.vertices));cross=[]
for z in [levels[0],levels[-1]]:
 vs=[v.co for v in obj.data.vertices if abs(v.co.z-z)<1e-6];cross.append({'z_mm':z*1000,'length_mm':(max(v.x for v in vs)-min(v.x for v in vs))*1000,'width_mm':(max(v.y for v in vs)-min(v.y for v in vs))*1000})
report['sourceCrossSections']=cross;assert abs(cross[0]['width_mm']-cross[1]['width_mm'])<.001;assert abs(cross[0]['length_mm']-cross[1]['length_mm'])<.001
bm=bmesh.new();bm.from_mesh(obj.data);report['manifold']=all(e.is_manifold for e in bm.edges);report['euler']=len(bm.verts)-len(bm.edges)+len(bm.faces);bm.free();assert report['manifold'] and report['euler']==-2
# Soft studio light and an orthographic camera: no perspective convergence.
scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=16;scene.cycles.use_denoising=True;scene.render.threads_mode='FIXED';scene.render.threads=10
scene.render.resolution_x=1400;scene.render.resolution_y=1000;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG';scene.render.film_transparent=False
scene.world=bpy.data.worlds.new('Neutral review studio');scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.75,.75,.75,1);scene.world.node_tree.nodes['Background'].inputs[1].default_value=.25
scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=0
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.001));floor=bpy.context.object;floor.name='Neutral review floor';fm=bpy.data.materials.new('Warm neutral studio');fm.diffuse_color=(.65,.64,.61,1);fm.use_nodes=True;fm.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.65,.64,.61,1);fm.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value=.9;floor.data.materials.append(fm)
def aim(o,pt):o.rotation_euler=(Vector(pt)-o.location).to_track_quat('-Z','Y').to_euler()
for name,loc,power,size in [('Key',(-.45,-.55,.95),12,.65),('Fill',(.65,-.1,.45),3,.6),('Rim',(.1,.55,.7),7,.55)]:
 data=bpy.data.lights.new(name,'AREA');data.energy=power;data.shape='DISK';data.size=size;o=bpy.data.objects.new(name,data);scene.collection.objects.link(o);o.location=loc;aim(o,(0,0,.1))
def camera(name,loc,scale):
 data=bpy.data.cameras.new(name);data.type='ORTHO';data.ortho_scale=scale;o=bpy.data.objects.new(name,data);scene.collection.objects.link(o);o.location=loc;aim(o,(0,0,.1125));return o
cams={'angle':camera('Review / Angled orthographic',(-.62,-.88,.65),.66),'front':camera('Review / Front — parallel outer walls',(0,-1,.1125),.60),'end':camera('Review / End — equal top and bottom widths',(-1,0,.1125),.38),'top':camera('Review / Top — two through-cores',(0,0,1),.60)}
def render(name,cam):
 scene.camera=cams[cam];scene.render.filepath=str(OUT/(name+'.png'));bpy.ops.render.render(write_still=True);report['views'].append(name);print('RENDERED '+name,flush=True)
render('01-source-material-angle','angle')
# PBR material from the supplied PNG, packed into the editable blend.
def material(kind):
 m=bpy.data.materials.new('PNG study / '+kind+' concrete');m.use_nodes=True;n=m.node_tree.nodes;l=m.node_tree.links;n.clear();out=n.new('ShaderNodeOutputMaterial');p=n.new('ShaderNodeBsdfPrincipled');p.inputs['Metallic'].default_value=0;p.inputs['Specular IOR Level'].default_value=.22;l.new(p.outputs['BSDF'],out.inputs['Surface'])
 for suffix,slot in [('basecolor','Base Color'),('roughness-estimate','Roughness')]:
  im=bpy.data.images.load(str(OUT/f'{kind}-{suffix}.png'),check_existing=True);im.colorspace_settings.name='sRGB' if suffix=='basecolor' else 'Non-Color';im.pack();t=n.new('ShaderNodeTexImage');t.image=im;t.extension='REPEAT';l.new(t.outputs['Color'],p.inputs[slot])
 im=bpy.data.images.load(str(OUT/f'{kind}-height-estimate.png'),check_existing=True);im.colorspace_settings.name='Non-Color';im.pack();t=n.new('ShaderNodeTexImage');t.image=im;t.extension='REPEAT';b=n.new('ShaderNodeBump');b.inputs['Strength'].default_value=.28;b.inputs['Distance'].default_value=.00055;l.new(t.outputs['Color'],b.inputs['Height']);l.new(b.outputs['Normal'],p.inputs['Normal']);m['provenance']='Extracted visible PNG patch, broad illumination normalised; roughness/bump are estimates';return m
obj.data.materials.clear();obj.data.materials.append(material('side'));obj.data.materials.append(material('top'))
uv=obj.data.uv_layers.new(name='Physical-scale face UV');obj.data.uv_layers.active=uv;uv.active_render=True
for p in obj.data.polygons:
 is_top=p.normal.z>.9;p.material_index=1 if is_top else 0
 for li in p.loop_indices:
  v=obj.data.vertices[obj.data.loops[li].vertex_index].co
  if abs(p.normal.z)>.9:coords=(v.x/.46+.35,v.y/.044+.3) if is_top else (v.x/.56+.35,v.y/.28+.4)
  elif abs(p.normal.y)>.5:coords=(v.x/.56+.35,v.z/.28+.4)
  else:coords=(v.y/.56+.35,v.z/.28+.4)
  uv.data[li].uv=coords
obj.modifiers[0].width=.0006
bpy.context.view_layer.update();assert all(abs(a-b)<1e-6 for a,b in zip(obj.dimensions,[.45,.15,.225]))
scene.camera=cams['angle'];bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'hollow-6inch-material-study.blend'))
# Candidate beauty plus straight-on checks, all actual Blender renders.
for name,cam in [('02-candidate-angle','angle'),('03-candidate-front','front'),('04-candidate-end','end'),('05-candidate-top','top')]:render(name,cam)
scene.camera=cams['angle'];bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
for area in bpy.context.screen.areas:
 if area.type=='VIEW_3D':area.spaces.active.region_3d.view_distance=.85;area.spaces.active.region_3d.view_location=(0,0,.1125)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'hollow-6inch-material-study.blend'))
assert hashlib.sha256(SRC.read_bytes()).hexdigest()==original_hash;assert hashlib.sha256((R/'public/models/hollow-6inch.glb').read_bytes()).hexdigest()==public_hash
report['sourceAndWebsiteUnchanged']=True;report['geometryChange']='Bevel reduced from 1.2 to 0.6 mm; source dimensions, vertical walls, openings and grooves retained. No taper was present.'
(OUT/'review-report.json').write_text(json.dumps(report,indent=2),encoding='utf-8');print('SAMPLE COMPLETE',flush=True)
