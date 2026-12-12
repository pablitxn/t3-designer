"""Original photo-informed T3 assets, in metres, authored in a scoped Blender scene.

MCP: exec(compile(open(path).read(), path, 'exec'), {'__file__': path,
    '__name__': 't3_assets'}); then setup(); build_batch(...); finish().
CLI: Blender --background --python scripts/blender/create_current_assets.py
All dimensions are estimated. Source photography is evidence, not an image texture.
The user's other scenes are preserved. Only our owner-tagged scene is regenerated.
"""
from pathlib import Path
import bpy
import json
import math
import runpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'apps/web/public/models/current'
SOURCE = ROOT / 'assets/blender/asset-library.blend'
PREVIEW = ROOT / 'assets/blender/current-assets.png'
OWNER = 't3.current-assets.v1'
SCENE_NAME = 'T3 · Current-state asset library'
SPECS = [
 ('fridge-freezer', 'Réfrigérateur congélateur inox', (.60,1.85,.64), ['photo-06','photo-11']),
 ('washing-machine', 'Lave-linge frontal', (.60,.85,.60), ['photo-02']),
 ('oven-cooktop', 'Four encastré et plaque vitrocéramique', (.60,.88,.60), ['photo-08','photo-11']),
 ('microwave', 'Micro-ondes noir', (.48,.29,.38), ['photo-08','photo-11']),
 ('extractor-hood', 'Hotte cheminée inox', (.60,.65,.48), ['photo-08','photo-11']),
 ('boiler', 'Chaudière murale blanche', (.40,.75,.30), ['photo-08','photo-11']),
 ('base-cabinet', 'Meuble bas chêne et plan noir', (.60,.90,.60), ['photo-08','photo-11']),
 ('sink-cabinet', 'Meuble évier inox et égouttoir', (.90,1.05,.60), ['photo-06','photo-11']),
 ('wall-cabinet', 'Meuble haut chêne à deux portes', (.80,.70,.32), ['photo-06','photo-11']),
 ('bathroom-vanity', 'Vasque inox sur plan bois', (.60,.88,.50), ['photo-02']),
 ('toilet', 'WC au sol avec réservoir', (.38,.78,.65), ['photo-03']),
 ('radiator', 'Radiateur blanc à éléments verticaux', (.90,.60,.10), ['photo-10','photo-07']),
 ('towel-rail', 'Sèche-serviettes blanc', (.45,.70,.10), ['photo-02']),
 ('glass-block-screen', 'Paroi en pavés de verre', (.80,2.10,.08), ['photo-02']),
 ('shower-tray', 'Receveur de douche carré', (.80,.12,.80), ['photo-02']),
 ('electrical-panel', 'Tableau électrique à deux rangées', (.38,.52,.09), ['photo-04']),
]
scene = None
materials = {}
current_root = None
built = {}


def enum_set(obj, key, value):
    choices = [i.identifier for i in obj.bl_rna.properties[key].enum_items]
    if value not in choices:
        raise ValueError(f'{key}: {value} unavailable; {choices}')
    setattr(obj, key, value)


def material(name, color, metallic=0, roughness=.5):
    mat = bpy.data.materials.new('T3 current · ' + name)
    mat['owner'] = OWNER
    mat.diffuse_color = (*color, 1)
    mat.use_backface_culling = True
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = roughness
    materials[name] = mat
    return mat


def link_part(obj, name, mat):
    obj.name = f'{current_root.name} · {name}' if current_root else name
    obj['owner'] = OWNER
    if current_root:
        obj.parent = current_root
    if mat:
        obj.data.materials.append(materials[mat])
    return obj


def app_loc(v):
    return (v[0], -v[2], v[1])


def bevel(obj, width=.004, segments=3):
    if width <= 0:
        return obj
    mod = obj.modifiers.new('Rounded manufactured edges', 'BEVEL')
    mod.width = width
    mod.segments = min(segments, 1 if width < .0012 else 2 if width < .003 else 3)
    mod.harden_normals = True
    return obj


def box(name, dims, loc, mat='white', edge=.003):
    bpy.ops.mesh.primitive_cube_add(size=1, location=app_loc(loc))
    o = bpy.context.object
    o.dimensions = (dims[0],dims[2],dims[1])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    link_part(o,name,mat)
    bevel(o, min(edge, min(dims)*.4))
    # V follows the board length. Offset by position so pairs of doors
    # remain individual cuts. Brushed steel uses horizontal strokes.
    horizontal = mat in ('oak', 'oak-dark') and dims[0] > dims[1] and dims[2] > .025
    offset = app_loc(loc)
    if o.data.uv_layers.active:
        for p in o.data.polygons:
            major = max(range(3), key=lambda i: abs(p.normal[i]))
            for li in p.loop_indices:
                c = o.data.vertices[o.data.loops[li].vertex_index].co + Vector(offset)
                if major == 1: uv = (c.x*1.6+.5,c.z*1.6+.5)
                elif major == 0: uv = (c.y*1.6+.5,c.z*1.6+.5)
                else: uv = (c.x*1.6+.5,c.y*1.6+.5)
                if horizontal and major != 0:
                    uv = uv[::-1]
                o.data.uv_layers.active.data[li].uv = uv
    return o


def cylinder(name, radius, depth, loc, mat='metal', axis='y', vertices=32):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=radius,depth=depth,location=app_loc(loc))
    o=bpy.context.object
    if axis=='z':o.rotation_euler[0]=math.pi/2
    if axis=='x':o.rotation_euler[1]=math.pi/2
    bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
    link_part(o,name,mat)
    bevel(o, min(.0015, depth*.4, radius*.4), 2)
    for p in o.data.polygons:p.use_smooth=len(p.vertices)==4
    return o


def tube(name, pts, radius, mat='metal'):
    curve=bpy.data.curves.new(name,'CURVE')
    enum_set(curve,'dimensions','3D')
    curve.resolution_u=12
    curve.bevel_depth=radius
    curve.bevel_resolution=2
    curve.use_fill_caps=True
    spline=curve.splines.new('POLY')
    spline.points.add(len(pts)-1)
    for p,v in zip(spline.points,pts):p.co=(*app_loc(v),1)
    o=bpy.data.objects.new(name,curve)
    scene.collection.objects.link(o)
    link_part(o,name,mat)
    # Export all authored parts as meshes; no runtime curve extension needed.
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active=o
    bpy.ops.object.convert(target='MESH')
    return bpy.context.object


BUILDERS = {}
MODULES = Path(__file__).resolve().parent


SPECS.append(('wall-mirror','Grand miroir de salle de bain',(1.20,1.00,.035),['photo-02']))
SPECS.append(('low-table','Petite table carrée en bois',(.65,.48,.65),['video-04@00:44']))


def setup():
    global scene, current_root
    OUT.mkdir(parents=True,exist_ok=True);SOURCE.parent.mkdir(parents=True,exist_ok=True)
    # Remove only generated data, never the user's default Scene or authored scene.
    for old in list(bpy.data.scenes):
        if old.get('owner')==OWNER:
            for o in list(old.objects):
                if o.get('owner')==OWNER:bpy.data.objects.remove(o,do_unlink=True)
            bpy.data.scenes.remove(old)
    for mats in [bpy.data.materials,bpy.data.images,bpy.data.meshes,bpy.data.curves]:
        for item in list(mats):
            if item.get('owner')==OWNER and item.users==0:mats.remove(item)
    scene=bpy.data.scenes.new(SCENE_NAME);scene['owner']=OWNER
    scene['dimensions_are_surveyed']=False
    scene['evidence']='Illustrative reconstruction; proportions estimated. Original private reference material is excluded.'
    bpy.context.window.scene=scene
    enum_set(scene.unit_settings,'system','METRIC');scene.unit_settings.scale_length=1
    current_root=None
    material('white',(.82,.83,.815),0,.28)
    material('cream',(.76,.735,.66),0,.38)
    material('ceramic',(.86,.87,.81),0,.20)
    material('metal',(.55,.59,.63),.95,.345)
    material('silver',(.57,.61,.60),.82,.37)
    material('charcoal',(.035,.041,.043),.15,.42)
    material('rubber',(.012,.015,.018),0,.72)
    material('dark-glass',(.020,.029,.031),.32,.13)
    material('glass-block',(.66,.83,.80),0,.135)
    material('hob',(.010,.016,.020),.28,.10)
    material('burner',(.085,.09,.085),.45,.33)
    material('oak',(.56,.405,.23),0,.42)
    material('stone',(.065,.07,.075),0,.35)
    material('blue',(.012,.13,.28),.15,.28)
    material('red',(.27,.039,.028),0,.4)
    material('copper',(.46,.20,.085),.75,.42)
    material('paper',(.59,.48,.30),0,.75)
    material('mirror',(.76,.80,.80),.86,.06)
    material('bronze',(.62,.425,.228),.94,.305)
    material('oak-dark',(.21,.115,.065),0,.44)
    material('chrome',(.72,.76,.80),1,.135)
    material('steel-dark',(.097,.109,.123),.82,.35)
    material('ink',(.51,.55,.57),0,.49)
    # Satin hardware shares the same BRDF. Per-vertex alloy tint lets all
    # pulls, screws and brackets render as one opaque primitive per model.
    hardware = material('satin', (1,1,1), .88, .36)
    nodes = hardware.node_tree.nodes
    tint = nodes.new('ShaderNodeVertexColor')
    tint.layer_name = 'Alloy'
    tint.location = (-460, 220)
    hardware.node_tree.links.new(tint.outputs['Color'],
        next(n for n in nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'])
    led = material('led',(.58,.8,.93),0,.32)
    emitter = next(n for n in led.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    emitter.inputs['Emission Color'].default_value = (.58,.84,1,1)
    emitter.inputs['Emission Strength'].default_value = 1.6
    runpy.run_path(str(MODULES / 'current_finishes.py'))['install'](materials, OWNER)
    # Resolve relative to the script even when executed from Blender's text editor.
    built.clear()
    BUILDERS.clear()
    for module in ('current_joinery', 'current_fixtures', 'current_appliances'):
        register = runpy.run_path(str(MODULES / (module + '.py')))['register']
        BUILDERS.update(register(globals()))
    if set(BUILDERS) != {spec[0] for spec in SPECS}:
        raise ValueError('The fixture builders and catalog must agree.')
    # Transmission is deliberately modest so the blocks remain legible in WebGL.
    n=next(n for n in materials['glass-block'].node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    n.inputs['Transmission Weight'].default_value=.62
    n.inputs['IOR'].default_value=1.48
    print('T3_ASSET_SETUP_READY',len(SPECS),'assets; preserved scenes:',[s.name for s in bpy.data.scenes if s!=scene])


def actual_bounds(objects):
    bpy.context.view_layer.update()
    points=[o.matrix_world@v.co for o in objects if o.type=='MESH' for v in o.data.vertices]
    mi=[min(v[i] for v in points) for i in range(3)]
    ma=[max(v[i] for v in points) for i in range(3)]
    return {'x':ma[0]-mi[0],'y':ma[2]-mi[2],'z':ma[1]-mi[1]}, {'x':mi[0],'y':mi[2],'z':-ma[1]}


def build_asset(asset_id):
    spec = next(s for s in SPECS if s[0] == asset_id)
    root = export_model(asset_id, spec[2], BUILDERS[asset_id], OUT / (asset_id+'.glb'))
    built[asset_id] = root
    index = SPECS.index(spec)
    root.location = app_loc(((index % 5)*1.40, 0, (index // 5)*-1.50))


def export_model(asset_id, target, builder, destination):
    """Export a single centred model, excluding all studio and sibling objects."""
    global current_root
    old_roots=[o for o in scene.objects if o.get('asset_id')==asset_id]
    for old in old_roots:
        for c in list(old.children):bpy.data.objects.remove(c,do_unlink=True)
        bpy.data.objects.remove(old,do_unlink=True)
    root=bpy.data.objects.new(asset_id,None);root['owner']=OWNER;root['asset_id']=asset_id
    root['dimensional_status']='estimated';scene.collection.objects.link(root);current_root=root
    builder()
    bpy.ops.object.select_all(action='DESELECT')
    parts=list(root.children)
    # Consolidate geometry by material to keep each asset practical for the web.
    by_mat={}
    for o in parts:
        if o.type=='MESH':
            bpy.context.view_layer.objects.active=o;o.select_set(True)
            for mod in list(o.modifiers):bpy.ops.object.modifier_apply(modifier=mod.name)
            original = o.data.materials[0]
            if original in (materials['silver'], materials['bronze'], materials['steel-dark'], materials['copper']):
                color = o.data.color_attributes.new(name='Alloy', type='BYTE_COLOR', domain='POINT')
                color.data.foreach_set('color', tuple(original.diffuse_color) * len(color.data))
                o.data.materials[0] = materials['satin']
            # Drop generated cube/cylinder UVs from untextured finishes.
            if not any(n.type == 'TEX_IMAGE' for n in o.data.materials[0].node_tree.nodes):
                for layer in list(o.data.uv_layers):
                    o.data.uv_layers.remove(layer)
            elif not o.data.uv_layers:
                # Turned profiles need a continuous brush direction.
                layer = o.data.uv_layers.new()
                for loop in o.data.loops:
                    p = o.data.vertices[loop.vertex_index].co
                    layer.data[loop.index].uv = ((p.x + p.y)*1.6, (p.z + .2*p.y)*1.6)
            if o.data.uv_layers:
                o.data.uv_layers.active.name = 'UVMap'
            o.select_set(False)
            name=o.data.materials[0].name if o.data.materials else 'none'
            by_mat.setdefault(name,[]).append(o)
    for name,objs in by_mat.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs:o.select_set(True)
        bpy.context.view_layer.objects.active=objs[0]
        if len(objs)>1:bpy.ops.object.join()
        merged=bpy.context.object;merged.name=asset_id+' · '+name.split(' · ')[-1]
        merged.parent=root;merged['owner']=OWNER
    parts=list(root.children)
    dims,minimum=actual_bounds(parts)
    # Recenter and normalize to the declared metric bounds. Wall items also start at floor=0.
    factors=(target[0]/dims['x'],target[2]/dims['z'],target[1]/dims['y'])
    center_x=minimum['x']+dims['x']/2;center_z=minimum['z']+dims['z']/2
    for o in parts:
        world=o.matrix_world.copy()
        for v in o.data.vertices:
            p=world@v.co
            v.co=((p.x-center_x)*factors[0],(p.y+center_z)*factors[1],(p.z-minimum['y'])*factors[2])
        o.location=(0,0,0);o.rotation_euler=(0,0,0);o.scale=(1,1,1);o.data.update()
    bpy.context.view_layer.update()
    for o in list(scene.objects):o.select_set(False)
    for o in [root,*parts]:o.select_set(True)
    bpy.context.view_layer.objects.active=root
    exp=bpy.ops.export_scene.gltf.get_rna_type().properties
    fmt=[i.identifier for i in exp['export_format'].enum_items]
    if not fmt:
        from io_scene_gltf2 import get_format_items
        fmt=[i[0] for i in get_format_items(scene,bpy.context)]
    mats=[i.identifier for i in exp['export_materials'].enum_items]
    if 'GLB' not in fmt or 'EXPORT' not in mats:raise RuntimeError('glTF exporter differs')
    bpy.ops.export_scene.gltf(filepath=str(destination),export_format='GLB',
        use_selection=True,use_active_scene=True,export_yup=True,export_apply=True,
        export_materials='EXPORT',export_cameras=False,export_lights=False,export_extras=True)
    current_root=None
    print('T3_ASSET_EXPORTED',asset_id,len(parts),'material groups',tuple(target))
    return root


def build_batch(ids):
    for asset_id in ids:build_asset(asset_id)


def finish(render=True):
    global current_root
    current_root=None
    entries=[]
    for aid,label,dims,evidence in SPECS:
        entries.append({'id':aid,'label':label,'url':f'/models/current/{aid}.glb',
          'dimensions':dict(zip(('x','y','z'),dims)), 'dimensionalStatus':'estimated',
          'evidence':evidence,'source':'Original Blender reconstruction from supplied photographs',
          'authoringScene':SCENE_NAME,'front':'+Z','origin':'floor-center',
          'notes':'Apariencia observada; dimensiones nominales por verificar.'})
    (OUT/'manifest.json').write_text(json.dumps({'version':1,'units':'metres','up':'+Y',
       'front':'+Z','license':'MIT',
       'assets':entries},ensure_ascii=False,indent=2)+'\n')
    world=bpy.data.worlds.new('T3 current · Neutral studio');world.use_nodes=True
    node=next(n for n in world.node_tree.nodes if n.type=='BACKGROUND')
    node.inputs[0].default_value=(.27,.30,.32,1);node.inputs[1].default_value=.7;scene.world=world
    # Studio floor is isolated from the exported asset selections.
    material('plaster', (.36,.342,.32), 0, .74)
    floor=box('T3 current · Studio floor',(200,.035,200),(2.8,-.0175,-2.1),'plaster',0)
    floor['studio_helper']=True
    data=bpy.data.cameras.new('T3 current · Library camera');camera=bpy.data.objects.new(data.name,data)
    scene.collection.objects.link(camera);camera['owner']=OWNER
    # Space the rows so the smaller items remain visible from the studio camera.
    order = [
        ['low-table','shower-tray','microwave','electrical-panel','towel-rail'],
        ['toilet','bathroom-vanity','washing-machine','radiator','boiler'],
        ['wall-mirror','sink-cabinet','base-cabinet','oven-cooktop','extractor-hood'],
        ['glass-block-screen','wall-cabinet','fridge-freezer'],
    ]
    for row, ids in enumerate(order):
        for col, asset_id in enumerate(ids):
            if asset_id not in built:
                continue
            root = built[asset_id]
            root.location = (2.8 + (col-(len(ids)-1)/2)*1.32 - .31*row, 1.54*row, 0)
            root.rotation_euler.z = math.radians(-12)
    target=Vector((2.38,2.42,.64)); camera.location=(5.28,-11,10.45)
    camera.rotation_euler=(target-camera.location).to_track_quat('-Z','Y').to_euler()
    enum_set(data,'type','ORTHO');data.ortho_scale=8.12;scene.camera=camera
    for name,pos,energy,size in [('Key',(-2,-3,7),1200,4),('Fill',(8,0,5),380,5),('Rim',(2,7,6),950,4)]:
        ld=bpy.data.lights.new('T3 current · '+name,'AREA');ld.energy=energy;ld.size=size
        ld.color = (1,.91,.80) if name=='Key' else (.83,.9,1)
        light=bpy.data.objects.new(ld.name,ld);scene.collection.objects.link(light);light['owner']=OWNER
        light.location=pos;light.rotation_euler=(target-light.location).to_track_quat('-Z','Y').to_euler()
    scene.render.resolution_x=1800;scene.render.resolution_y=1400;scene.render.resolution_percentage=100
    enum_set(scene.render.image_settings,'file_format','PNG');scene.render.filepath="//" + PREVIEW.name;scene.render.use_stamp_filename=False
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 16
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.cycles.use_denoising = True
    scene.cycles.use_animated_seed = False
    scene.render.use_stamp = False
    scene.render.film_transparent=False
    # Keep the live viewport in an inspectable, photographic studio angle.
    for area in bpy.context.screen.areas:
        if area.type=='VIEW_3D':
            area.spaces.active.overlay.show_overlays=False
            area.spaces.active.region_3d.view_distance=10
            area.spaces.active.region_3d.view_location=target
            area.spaces.active.region_3d.view_rotation=camera.rotation_euler.to_quaternion()
            enum_set(area.spaces.active.shading,'type','MATERIAL')
    bpy.ops.object.select_all(action='DESELECT')
    bpy.data.libraries.write(str(SOURCE),{scene},fake_user=True,compress=True)
    if render:
        scene.render.filepath=str(PREVIEW)
        bpy.ops.render.render(write_still=True)
    print('T3_LIBRARY_READY',str(SOURCE),str(PREVIEW),len(entries))


if __name__=='__main__':
    setup();build_batch([s[0] for s in SPECS]);finish()
