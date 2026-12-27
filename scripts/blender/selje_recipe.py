"""White IKEA SELJE. Dimensions below are in millimetres, front toward Blender -Y.

Only the external envelope is published. The three listing photographs constrain
the flared silhouette, the corner pull and the proportions of the folded steel.
The rear opening, runners and drawer stroke are illustrative.
"""
import math

HEIGHT = 555
HALF_TOP = 170
HALF_DEPTH = 185
CASE_BASE = 403
LIP = 528
STROKE = 220


def support_polygon():
    """Exclude the rolled edges and the extra width between the splayed feet."""
    x, z = (HALF_TOP - 3) / 1000, (HALF_DEPTH - 3) / 1000
    return [[-x, -z], [x, -z], [x, z], [-x, z]]


def outside(z):
    return 230 - (230 - HALF_TOP) * z / HEIGHT


def panel(name, profile, front, rear, material, radius=.6, segments=2):
    """Press a closed XZ contour between two Y stations and soften the arrises."""
    import bmesh
    import bpy

    n = len(profile)
    vertices = [(x / 1000, y / 1000, z / 1000) for y in (front, rear) for x, z in profile]
    faces = [list(range(n)), list(reversed(range(n, 2*n)))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, i+n, j+n, j))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.normal_update()
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=radius / 1000, segments=segments,
                    profile=.5, affect='EDGES', clamp_overlap=True)
    for face in bm.faces:
        face.smooth = True
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.vertex_groups.new(name=name).add(list(range(len(mesh.vertices))), 1, 'REPLACE')
    return obj


def strip(name, x1, x2, y1, y2, low, high, mat, radius=.45, segments=2):
    return panel(name, [(x1, low), (x2, low), (x2, high), (x1, high)],
                 y1, y2, mat, radius, segments)


def batch(name, parts):
    """One transform per mechanism. Named vertex groups retain the individual folds."""
    import bpy

    bpy.ops.object.select_all(action='DESELECT')
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    obj = parts[0]
    obj.name = obj.data.name = name
    normals = obj.modifiers.new('Flat sheet and radiused edges', 'WEIGHTED_NORMAL')
    normals.weight = 65
    bpy.ops.object.modifier_apply(modifier=normals.name)
    return obj


def finish(name, rgb, roughness, metallic=0):
    import bpy

    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    mat.diffuse_color = (*rgb, 1)
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = mat.diffuse_color
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    return mat


def frame(paint, feet, zinc):
    parts = [
        panel('Rolled top', [(-outside(LIP), LIP), (outside(LIP), LIP),
                            (HALF_TOP, HEIGHT), (-HALF_TOP, HEIGHT)],
              -HALF_DEPTH, HALF_DEPTH, paint, 1.65, 4),
    ]
    for hand, side in [(-1, 'Left'), (1, 'Right')]:
        def tube(label, low, high, front, back, width, material, radius):
            profile = [(hand * (outside(z) - inset), z)
                       for z, inset in [(low, width), (low, 0), (high, 0), (high, width)]]
            parts.append(panel(side + ' ' + label, profile, front, back, material, radius, 3))

        tube('cheek', CASE_BASE, LIP, -185, 185, 25, paint, 1.05)
        for tag, y in [('front', -172.25), ('rear', 172.25)]:
            tube(tag + ' leg', 2, CASE_BASE, y-12.5, y+12.5, 25, paint, 1.55)
            # A level floor insert preserves the full width at the foot.
            parts.append(strip(f'{side} {tag} glide', hand*205, hand*230, y-12, y+12,
                               0, 2, feet, .45))
        # The inclined cheek carries a straight channel. Its inner edge clears the tray.
        profile = [(hand * x, z) for x, z in [(141, 427), (outside(427)-25, 427),
                                             (outside(451)-25, 451), (141, 451)]]
        parts.append(panel(side + ' slide bed', profile, -167, 146, paint, .55))
        for z in [427, 447.5]:
            parts.append(strip(side + f' track {z}', hand*136, hand*141, -167, 146,
                               z, z+3.5, zinc, .48))

    # Notch the top edge of the rear sheet so a cord can pass over the tray wall.
    def back_width(z):
        return outside(z) - 25.15

    contour = [(-back_width(CASE_BASE), CASE_BASE), (back_width(CASE_BASE), CASE_BASE),
               (back_width(527.8), 527.8), (31, 527.8)]
    contour += [(31*math.cos(i*math.pi/20), 516-31*math.sin(i*math.pi/20)) for i in range(21)]
    contour += [(-31, 527.8), (-back_width(527.8), 527.8)]
    parts.append(panel('Cable entry', contour, 182.3, 184.8, paint, .68))
    parts.append(strip('Lower pan', -161, 161, -179, 182.3, CASE_BASE, 404.9, paint, .68))
    return batch('SeljeFrame', parts)


def tray(paint, zinc):
    def edge(z):
        return outside(z) - 27.1

    # Both sloping edges follow the case. The finger opening is through-cut.
    bottom, top = CASE_BASE + .5, LIP - 2.4
    face = [(-edge(bottom), bottom), (edge(bottom), bottom), (edge(top), top),
            (-edge(top)+66, top), (-edge(top-37), top-37)]
    # One continuous U-section avoids coincident edges along the floor folds.
    section = [(-133, 407), (133, 407), (133, 482), (126.5, 482),
               (126.5, 479.8), (131, 479.8), (131, 409), (-131, 409),
               (-131, 479.8), (-126.5, 479.8), (-126.5, 482), (-133, 482)]
    parts = [
        panel('Diagonal pull', face, -184, -180.6, paint, 1.08, 4),
        panel('Folded tray', section, -180.6, 133, paint, .85, 3),
        strip('Tray back', -130.8, 130.8, 131, 133, 409, 479.6, paint, .62),
        strip('Back return', -126.3, 126.3, 125, 131, 477.4, 479.6, paint, .75),
        strip('Front fold', -78, 141, -180.6, -171.6, 523.4, top, paint, .83),
    ]
    for hand, side in [(-1, 'Left'), (1, 'Right')]:
        parts.extend([
            strip(side + ' runner', hand*133, hand*140.6, -164, 129, 430.9, 447.1, zinc, .8),
            strip(side + ' runner bead', hand*140.6, hand*140.95, -158, 125, 437, 441, zinc, .15, 1),
        ])
    return batch('SeljeDrawer', parts)


def ambient_visibility(body, drawer, paint):
    """Keep local ambient occlusion separate from the white lacquer.

    The stationary box is occluded by the closed tray. Bake the tray separately
    in the extended pose so its inside is exposed when the user opens it.
    """
    import bpy
    import numpy as np

    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 1
    scene.cycles.seed = 4512
    size = 512
    atlas = bpy.data.images.new('SELJE · Indirect visibility', width=size, height=size, alpha=False)
    atlas.colorspace_settings.name = 'Non-Color'
    tree = paint.node_tree
    target = tree.nodes.new('ShaderNodeTexImage')
    target.image = atlas
    target.location = (-820, -510)
    ao = tree.nodes.new('ShaderNodeAmbientOcclusion')
    ao.samples = 128
    ao.inputs['Distance'].default_value = .45
    emission = tree.nodes.new('ShaderNodeEmission')
    output = tree.nodes.get('Material Output').inputs['Surface']
    original = output.links[0].from_socket
    tree.links.new(ao.outputs['AO'], emission.inputs['Color'])
    tree.links.new(emission.outputs[0], output)
    tree.nodes.active = target
    for index, obj in enumerate([body, drawer]):
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        obj.data.uv_layers.new(name='Occlusion')
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(56), island_margin=.012,
                                 margin_method='FRACTION', scale_to_bounds=True)
        bpy.ops.object.mode_set(mode='OBJECT')
        for loop in obj.data.uv_layers.active.data:
            loop.uv.y = (index + .018 + .964 * loop.uv.y) / 2
        drawer.location.y = -index * STROKE / 1000
        bpy.context.view_layer.update()
        bpy.ops.object.bake(type='EMIT', target='IMAGE_TEXTURES', uv_layer='Occlusion',
                            margin=3, margin_type='EXTEND', use_clear=index == 0)
    drawer.location.y = 0
    tree.links.new(original, output)
    tree.nodes.remove(emission)
    tree.nodes.remove(ao)
    # Lightly filter the Monte Carlo estimate before packing the red channel.
    rgba = np.empty((size, size, 4), dtype=np.float32)
    atlas.pixels.foreach_get(rgba.ravel())
    light = rgba[:, :, 0]
    for axis in (0, 1, 0, 1):
        light = (2 * light + np.roll(light, 1, axis) + np.roll(light, -1, axis)) / 4
    rgba[:, :, 0] = .025 + .975 * light
    rgba[:, :, 1:] = 1
    atlas.pixels.foreach_set(rgba.ravel())
    atlas.pack()
    uv = tree.nodes.new('ShaderNodeUVMap')
    uv.uv_map, uv.location = 'Occlusion', (-1080, -510)
    tree.links.new(uv.outputs[0], target.inputs['Vector'])
    channels = tree.nodes.new('ShaderNodeSeparateColor')
    channels.location = (-490, -510)
    tree.links.new(target.outputs['Color'], channels.inputs[0])
    gltf = tree.nodes.new('ShaderNodeGroup')
    gltf.node_tree = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    gltf.node_tree.interface.new_socket(name='Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    gltf.location = (-240, -510)
    tree.links.new(channels.outputs[0], gltf.inputs['Occlusion'])


def build(request, material):
    import bpy

    material.name = 'SELJE · Satin white powder coat'
    material.use_backface_culling = True
    feet = finish('SELJE · Nylon glides', (.55, .55, .51), .68)
    zinc = finish('SELJE · Satin runners', (.48, .50, .51), .39, .82)
    body = frame(material, feet, zinc)
    drawer = tray(material, zinc)
    ambient_visibility(body, drawer, material)
    scene = bpy.context.scene
    scene['t3Storage'] = 'drawer'
    scene.frame_start, scene.frame_end, scene.render.fps = 0, 20, 24
    for frame_index in range(scene.frame_end + 1):
        t = frame_index / scene.frame_end
        drawer.location.y = -(STROKE / 1000) * t*t*(3-2*t)
        drawer.keyframe_insert(data_path='location', frame=frame_index)
    drawer.animation_data.action.name = 'Open drawer'
    scene.frame_set(0)
    return [body, drawer], {
        'recipe': 'selje-white', 'version': 1, 'drawerTravel': STROKE / 1000,
        'topDimensions': [2*HALF_TOP/1000, 2*HALF_DEPTH/1000], 'pull': 'upper-left',
    }
