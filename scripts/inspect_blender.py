import bpy,json
from pathlib import Path
p=Path(r'C:\Users\bbamz\Desktop\norstar\website-3\.codex-qa\product-assets\norstar-3d-products\models\hollow-6inch.blend')
bpy.ops.wm.open_mainfile(filepath=str(p));print('SCENE_INFO',json.dumps({'scene':bpy.context.scene.name,'meta':dict(bpy.context.scene.items()),'objects':[{'name':o.name,'type':o.type,'parent':o.parent.name if o.parent else None,'dims':list(o.dimensions),'verts':len(o.data.vertices) if o.type=='MESH' else None} for o in bpy.context.scene.objects]},default=str))
print('EXPORT_PROPERTIES',[(p.identifier,p.default if hasattr(p,'default') else None) for p in bpy.ops.export_scene.gltf.get_rna_type().properties if p.identifier in ['use_selection','export_format','export_animations','export_cameras','export_lights','export_yup','export_apply','export_texcoords','export_normals','export_tangents','export_materials','export_image_format','export_extras']])
