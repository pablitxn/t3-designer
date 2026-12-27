"""Atmosphera Laia. A cord-wrapped rim, silvered pane and recessed MDF back.

The outline is a hand-fit curve from the frontal product view. The circular
section, pitch, glass recess and hangers are visual estimates. All distances
after outline fitting are in metres, with Y up and Z facing the observer.
"""
import importlib.util
import math
from pathlib import Path

import bpy
import numpy as np


RADIUS = .025
BACK = -.016
BOARD = .003
GLASS = .0033
FACE = BACK + BOARD + GLASS
STATIONS = 256
TURNS = 816


def contour():
    # Cubic spans in a 900-square reference frame. The left edge bends back
    # at the waist, and the crown is offset from the tapered lower lobe.
    p = (425, 14)
    spans = [
        ((307, 14), (228, 163), (228, 305)),
        ((228, 380), (253, 466), (253, 529)),
        ((253, 586), (244, 640), (244, 688)),
        ((244, 805), (282, 886), (378, 886)),
        ((513, 886), (551, 692), (601, 573)),
        ((646, 465), (672, 411), (672, 326)),
        ((672, 175), (574, 14), (425, 14)),
    ]
    curve = []
    t = np.linspace(0, 1, 200, endpoint=False)[:, None]
    for a, b, c in spans:
        curve.append((1-t)**3*p + 3*t*(1-t)**2*a + 3*t*t*(1-t)*b + t**3*c)
        p = c
    outer = (np.vstack(curve) - (450, 450)) * (.58 / 444, -1.14 / 872)

    def normals(points):
        tangent = np.roll(points, -1, axis=0) - np.roll(points, 1, axis=0)
        return tangent[:, [1, 0]] * [1, -1] / np.linalg.norm(tangent, axis=1)[:, None]

    # Sample by centreline distance to keep the wrap pitch constant. The
    # same turns bunch together along the shorter inside of each bend.
    spine = outer - RADIUS * normals(outer)
    closed = np.vstack([spine, spine[0]])
    length = np.r_[0, np.cumsum(np.linalg.norm(np.diff(closed, axis=0), axis=1))]
    stations = np.linspace(0, length[-1], STATIONS, endpoint=False)
    path = np.column_stack([np.interp(stations, length, axis) for axis in closed.T])
    lo, hi = path.min(axis=0), path.max(axis=0)
    path = (path - .5*(lo+hi)) * ([.53, 1.09] / (hi-lo))
    return path, normals(path), float(length[-1])


def finish(name, rgb, roughness, metallic=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    mat.diffuse_color = (*rgb, 1)
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = mat.diffuse_color
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = roughness
    return mat


def wrap_finish(mat, request):
    path = Path(__file__).with_name('current') / 'finishes.py'
    spec = importlib.util.spec_from_file_location('finishes', path)
    maps = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(maps)
    mat.name = 'Laia · Twisted paper cord'
    mat.use_backface_culling = True
    # The tile covers sixteen cords across and half a circumference along
    # the fold. A skew in the long fibres describes the twist of the paper.
    u, v, noise = maps.field(384, 512, 87883)
    phase = u*16 + .093*noise(13, 3) + .051*noise(7, 5)
    roll = (.5 + .5*np.cos(math.tau*phase))**.35
    grain = phase/16 + .19*v + .002*noise(16, 5)
    twist = np.cos(math.tau*(phase*3 + 9*v + .08*noise(37, 13)))
    fibre = noise(178, 12, grain) + .42*noise(343, 42, grain)
    specks = noise(366, 484)
    tone = (.63 + .405*roll + .091*noise(16, 3) + .052*twist
            + .113*fibre + .061*specks + .029*noise(4, 3))
    rgb = np.array([int(request['material']['baseColor'][i:i+2], 16) / 255 for i in (1, 3, 5)])
    normal = maps.normal(roll + .065*twist + .073*fibre + .031*specks, 3.15)
    rough = request['material']['roughness'] + .084*(1-roll) - .043*fibre
    maps.finish(mat, 'Laia', request['id'], rgb*tone[:, :, None], normal, rough[::2, ::2])


def part(name, points, faces, mat, uv=None, smooth=False):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    if uv is not None:
        mesh.uv_layers.new(name='UVMap').data.foreach_set('uv', uv)
    if smooth:
        mesh.polygons.foreach_set('use_smooth', [True] * len(faces))
    mesh.materials.append(mat)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def rim(path, normals, mat):
    points, faces, uv = [], [], []
    sides = 24
    for i, (xy, outward) in enumerate(zip(path, normals)):
        for j in range(sides):
            angle = math.tau*j/sides
            points.append((*xy + RADIUS*math.cos(angle)*outward, RADIUS*math.sin(angle)))
            face = []
            for a, b in ((i, j), (i+1, j), (i+1, j+1), (i, j+1)):
                face.append(a % STATIONS*sides + b % sides)
                # Both seams close on a whole tile. Fan the paper slightly
                # as it rolls from the front around to the underside.
                uv.extend(((TURNS*a/STATIONS + .33*math.sin(math.tau*b/sides))/16, 2*b/sides))
            faces.append(face)
    return part('LaiaRim', points, faces, mat, uv, True)


def panel(name, edge, rear, front, mat, separate_face=None):
    n = len(edge)
    points = [(x, y, z) for z in (rear, front) for x, y in edge]
    faces = [tuple(reversed(range(n)))]
    for i in range(n):
        k = (i+1) % n
        faces.append((i, k, n+k, n+i))
    if separate_face is None:
        faces.append(tuple(range(n, 2*n)))
    else:
        # Keep the optical plane separate so the walkthrough can use the
        # exact trimmed outline. No overlapping surface beneath it.
        pane = points[n:] + [(0, 0, front)]
        separate_face.append(part('LaiaGlass', pane, [(n, i, (i+1) % n) for i in range(n)], mat))
    return part(name, points, faces, mat)


def hangers():
    """Two dark folded steel tabs with wire bails, turned for the two hangs."""
    components = []
    for x, y, angle in [(-.033, .473, 0), (-.184, -.066, math.pi/2)]:
        c, s = math.cos(angle), math.sin(angle)

        def at(a, b, z):
            return (x + a*c - b*s, y + a*s + b*c, z)

        bpy.ops.mesh.primitive_cube_add(size=1, location=at(0, 0, BACK-.00065))
        tab = bpy.context.object
        tab.dimensions = (.027, .016, .0013)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        tab.rotation_euler.z = angle
        bevel = tab.modifiers.new('Folded edge', 'BEVEL')
        bevel.width, bevel.segments = .00055, 2
        bpy.ops.object.modifier_apply(modifier=bevel.name)
        components.append(tab)
        for dx in (-.009, .009):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=6, radius=.0026,
                                                 location=at(dx, 0, BACK-.00125))
            cap = bpy.context.object
            cap.scale.z = .5
            components.append(cap)
        loop = bpy.data.curves.new('Bail', 'CURVE')
        loop.dimensions = '3D'
        loop.bevel_depth, loop.bevel_resolution = .0011, 2
        spline = loop.splines.new('BEZIER')
        shape = [(-.010, .006), (-.011, .016), (0, .018), (.011, .016), (.010, .006)]
        spline.bezier_points.add(len(shape)-1)
        for point, (a, b) in zip(spline.bezier_points, shape):
            point.co = at(a, b, BACK-.0008-.14*(b-.006))
            point.handle_left_type = point.handle_right_type = 'AUTO'
        spline.resolution_u = 5
        spline.use_cyclic_u = True
        bail = bpy.data.objects.new('Bail', loop)
        bpy.context.scene.collection.objects.link(bail)
        bpy.ops.object.select_all(action='DESELECT')
        bail.select_set(True)
        bpy.context.view_layer.objects.active = bail
        bpy.ops.object.convert(target='MESH')
        components.append(bpy.context.object)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in components:
        obj.select_set(True)
    bpy.ops.object.join()
    obj = bpy.context.object
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.name = 'LaiaHangers'
    obj.data.materials.append(finish('Laia · Burnished steel', (.054, .047, .042), .32, .78))
    return obj


def build(request, material):
    from mathutils import Matrix

    bpy.context.scene['t3Mirror'] = 'laia'
    path, normals, length = contour()
    wrap_finish(material, request)
    parts = [rim(path, normals, material)]
    mdf = finish('Laia · Fibreboard', (.30, .213, .137), .89)
    silver = finish('Laia · Silvered glass', (.87, .904, .89), .024, .985)
    parts.append(panel('LaiaBack', path - .017*normals, BACK, BACK+BOARD, mdf))
    parts.append(panel('LaiaEdge', path - .021*normals, BACK+BOARD, FACE, silver, parts))
    parts.append(hangers())
    orientation = request['parameters']['orientation']
    # Rotate first in the plane, then bake to Blender Z-up about the floor pivot.
    transform = Matrix.Rotation(math.pi/2, 4, 'X') @ Matrix.Translation((0, request['dimensions'][1]/2, 0))
    if orientation == 'horizontal':
        transform @= Matrix.Rotation(-math.pi/2, 4, 'Z')
    for obj in parts:
        obj.data.transform(transform)
        obj.data.update()
    return parts, {
        'recipe': 'atmosphera-laia', 'version': 1, 'orientation': orientation,
        'glassThickness': GLASS, 'backThickness': BOARD, 'glassFront': FACE,
        'wraps': TURNS, 'estimatedPitch': round(length/TURNS, 6),
    }


def studio(target):
    """Reflection cards in the editable studio only, outside the asset export."""
    # A raking bank of softboxes. Limit visibility to glossy paths, so the
    # cards neither occlude the camera nor compete with the area lights.
    for index, (x, width, power, color) in enumerate([
        (0, 5, .82, (.91, .93, .95)),
        (-.71, .66, 1.75, (.97, .98, 1.0)),
        (-.30, .11, 1.62, (.97, .98, 1.0)),
        (.34, .46, .71, (.92, .91, .86)),
    ]):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x, -1.6 if not index else -1.25, target.z))
        card = bpy.context.object
        card.name = f'Reflection card {index}'
        card.dimensions = (width, .008, 4)
        card.rotation_euler.y = -.48
        card.visible_camera = card.visible_diffuse = card.visible_shadow = False
        card.display_type = 'WIRE'
        card.hide_set(True)
        mat = finish(card.name, color, 1)
        shader = mat.node_tree.nodes.get('Principled BSDF')
        shader.inputs['Emission Color'].default_value = (*color, 1)
        shader.inputs['Emission Strength'].default_value = power
        card.data.materials.append(mat)
