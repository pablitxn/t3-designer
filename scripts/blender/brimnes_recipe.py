"""IKEA BRIMNES 199.282.88, white with two 90 cm LURÖY bases.

Coordinates below are web metres (Y up, +Z at the panelled foot). The
published closed and open widths include the pulls in this interpretation.
The mounting height, profiles and hardware are inferred from the product
views and assembly instructions AA-473492-22. Bedding belongs to the viewer.
"""
import importlib.util
import math
from pathlib import Path

import bmesh
import bpy
import numpy as np


TRAVEL = .41
CROWN = .40
PITCH = .12


def finishes(foil, request):
    path = Path(__file__).with_name('current') / 'finishes.py'
    spec = importlib.util.spec_from_file_location('finishes', path)
    maps = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(maps)

    def finish(name, rgb, roughness, metallic=0):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        mat.diffuse_color = (*rgb, 1)
        shader = mat.node_tree.nodes.get('Principled BSDF')
        shader.inputs['Base Color'].default_value = mat.diffuse_color
        shader.inputs['Metallic'].default_value = metallic
        shader.inputs['Roughness'].default_value = roughness
        return mat

    foil.name = 'BRIMNES · Satin white foil'
    _, _, noise = maps.field(128, 128, 10228719)
    tooth = .73*noise(99, 98) + .27*noise(30, 29)
    maps.finish(foil, 'Pressed_foil', request['id'], relief=maps.normal(tooth, .025),
                roughness=request['material']['roughness'] + .034*tooth)

    birch = finish('LURÖY · Peeled birch veneer', (.79, .59, .39), .54)
    # Compound growth rings follow the leaf. The narrow edge strip on the
    # right of the atlas exposes the darker glue lines between the plies.
    u, v, noise = maps.field(384, 512, 90160211)
    grain = u + .018*noise(6, 2) + .002*noise(14, 5)
    rings = 41*grain + .94*noise(12, 3, grain) + .33*noise(32, 3, grain)
    lines = (.5 + .5*np.cos(math.tau*rings))**5
    fibre = noise(346, 35, grain) + .34*noise(360, 289)
    figure = .029*noise(25, 4, grain) + .039*noise(9, 2, grain) + .018*fibre - .033*lines
    tone = [.899, .787, .643] + figure[:, :, None]*[.63, .91, 1.12]
    ply = ((u-.86)/.12*6 + .028*noise(4, 7)) % 1
    edge = -.045 - .07*(.5+.5*np.cos(math.tau*ply))**3 + .011*fibre
    tone[u > .84] = ([.87, .748, .604] + edge[:, :, None])[u > .84]
    maps.finish(birch, 'Rotary_birch', request['id'], tone,
                maps.normal((fibre-lines)[::2, ::2], .038))
    steel = finish('SKORVA · Galvanised steel', (.46, .48, .49), .46, .81)
    tape = finish('LURÖY · Warm grey polyester', (.39, .361, .334), .86)
    for mat in (foil, birch, steel, tape):
        mat.use_backface_culling = True
    return birch, steel, tape


class Parts:
    """One draw per finish and moving assembly. Preserve connected solids."""

    def __init__(self, name, material):
        self.name = name
        self.material = material
        self.vertices, self.faces = [], []

    def sweep(self, sections):
        first = len(self.vertices)
        for i, section in enumerate(sections):
            start = len(self.vertices)
            self.vertices.extend((x, -z, y) for x, y, z in section)
            count = len(self.vertices) - start
            if i:
                for j in range(count):
                    k = (j+1) % count
                    self.faces.append((start-count+j, start-count+k, start+k, start+j))
        self.faces += [tuple(reversed(range(first, first+count))), tuple(range(start, start+count))]

    def panel(self, x, y, z, width, height, depth):
        self.sweep([[(x+i*width/2, level, z+j*depth/2)
                     for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]]
                    for level in (y-height/2, y+height/2)])

    def disc(self, x, y, z, radius, length, along_x=False):
        ring = [(radius*math.cos(i*math.pi/6), radius*math.sin(i*math.pi/6)) for i in range(12)]
        self.sweep([[(x+t, y+a, z+b) if along_x else (x+a, y+b, z+t) for a, b in ring]
                    for t in (0, length)])

    def build(self, bevel=0, segments=1, uv=None):
        data = bpy.data.meshes.new(self.name)
        data.from_pydata(self.vertices, [], self.faces)
        bm = bmesh.new()
        bm.from_mesh(data)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        if bevel:
            bmesh.ops.bevel(bm, geom=list(bm.edges) + list(bm.verts), offset=bevel,
                            segments=segments, affect='EDGES', clamp_overlap=True)
        for edge in bm.edges:
            edge.smooth = edge.calc_face_angle() < .9
        bm.to_mesh(data)
        bm.free()
        data.update()
        for face in data.polygons:
            face.use_smooth = True
        if uv:
            layer = data.uv_layers.new(name='Surface')
            for face in data.polygons:
                for loop in face.loop_indices:
                    x, y, z = data.vertices[data.loops[loop].vertex_index].co
                    layer.data[loop].uv = uv(x, z, -y, face.normal)
        obj = bpy.data.objects.new(self.name, data)
        bpy.context.scene.collection.objects.link(obj)
        data.materials.append(self.material)
        if bevel:
            # Apply weighted normals before animation export. The large panel
            # faces must stay flat across the small light-catching bevels.
            bpy.context.view_layer.objects.active = obj
            modifier = obj.modifiers.new('Flat fields', 'WEIGHTED_NORMAL')
            modifier.keep_sharp = True
            bpy.ops.object.modifier_apply(modifier=modifier.name)
        return obj


def foil_uv(x, y, z, normal):
    dominant = max(range(3), key=lambda i: abs(normal[i]))
    a, b = ((z, y), (x, y), (x, z))[dominant]
    return a/.155, b/.155


def carcass(frame, hardware):
    # Plain head end. The foot has a back sheet, two rails and three stiles.
    frame.panel(0, .235, -1.018, 1.86, .47, .024)
    frame.panel(0, .235, 1.009, 1.86, .47, .006)
    frame.panel(0, .075, 1.021, 1.86, .15, .018)
    frame.panel(0, .3935, 1.021, 1.86, .153, .018)
    for x in (-.85, 0, .85):
        frame.panel(x, .2335, 1.021, .16, .167, .018)
    # Lower cross, inset floor runners and upper sideboards.
    frame.panel(0, .151, 0, .018, .302, 2.012)
    for sign in (-1, 1):
        frame.panel(.918*sign, .3935, 0, .024, .153, 2.012)
        frame.panel(.838*sign, .008, 0, .078, .016, 2.012)
        frame.panel(.443*sign, .1665, 0, .868, .301, .018)
        # Shelf angles and the two diagonal anti-racking ties at each end.
        hardware.panel(.905*sign, .378, 0, .002, .04, 1.98)
        hardware.panel(.882*sign, .359, 0, .048, .002, 1.98)
        for end in (-1, 1):
            inner = .033 if end < 0 else .0295
            hardware.sweep([[(sign*x, level, end*(z+j*.011))
                             for x, z, j in [(inner, .97, -1), (.894, .65, -1),
                                             (.894, .65, 1), (inner, .97, 1)]]
                            for level in (.356, .358)])
            # The moving runners bear on rollers at the outer ends of the
            # fixed channels. Both contacts stay engaged through 410 mm.
            for z, facing in ((.015, 1), (1.0, -1)):
                hardware.panel(sign*.603, .032, end*z, .548, .022, .012)
                hardware.disc(sign*.841, .0335, end*(z+facing*.006), .0105, end*facing*.010)
    # Gauge change where the inner section of the telescoping beam emerges.
    hardware.panel(0, .331, -.312, .066, .058, 1.38)
    hardware.panel(0, .332, .690, .059, .056, .624)
    for end in (-1, 1):
        hardware.panel(0, .361, end*1.004, .09, .112, .004)


def slatted_base(blades, webbing):
    # Two independent crowns. The small returns soften the laminated edges
    # while keeping the long middle field tangent across the span.
    profile = [(-.025, 0), (.025, 0), (.0265, .0015), (.0265, .0085),
               (.025, .010), (-.025, .010), (-.0265, .0085), (-.0265, .0015)]
    for sign in (-1, 1):
        for row in range(-8, 9):
            sections = []
            for i in range(-6, 7):
                t = i/6
                x = sign*(.451+.449*t)
                y = CROWN-.010-.030*t*t
                sections.append([(x, y+h, row*PITCH+z) for z, h in profile])
            blades.sweep(sections)
        # Follow the outermost facet under each blade, including its slope.
        slope = .030*(1-(5/6)**2)/(.449/6)
        for x in (.064, .838):
            webbing.sweep([[(sign*a, CROWN-.040+slope*min(a-.002, .900-a)-h, z)
                            for a, h in ((x-.011, 0), (x+.011, 0), (x+.011, .0012), (x-.011, .0012))]
                           for z in (-.984, .984)])


def veneer_uv(x, y, z, normal):
    # Offset adjacent slices within the atlas. Grain runs across the frame.
    row = round(z/PITCH)
    side = x < 0
    if abs(normal[1]) > .8:
        bottom = CROWN-.010-.030*((abs(x)-.451)/.449)**2
        u = .86+.12*min(1, max(0, (y-bottom)/.010))
    else:
        u = .122 + (.39*row + .147*side) % .576 + (z-row*PITCH)/.264
    return u, x/.945 + row*.231 + .41*side


def drawer(sign, end, foil, steel):
    z = end*.503
    name = 'Brimnes' + ('Left' if sign < 0 else 'Right') + ('Foot' if end > 0 else 'Head')
    box, guides = Parts(name, foil), Parts(name+'Rails', steel)
    box.panel(sign*.8975, .163, z, .017, .300, 1)
    # The 210 mm cheeks house the floor 10 mm above the lower edge.
    box.panel(sign*.343, .155, z, .012, .210, .94)
    box.panel(sign*.619, .057, z, .540, .006, .94)
    guides.panel(sign*.619, .048, z, .540, .012, .018)
    for edge in (-1, 1):
        box.panel(sign*.613, .155, z+edge*.476, .552, .21, .012)
        guides.panel(sign*.613, .047, z+edge*.477, .548, .006, .015)
        guides.panel(sign*.613, .054, z+edge*.486, .548, .020, .003)
        guides.disc(sign*.889, .286, z+edge*.08, .0045, -sign*.002, along_x=True)
        for height in (.084, .229):
            guides.disc(sign*.86, height, z+edge*.482, .0022, edge*.0012)
    # Continuous return lip and a finger recess under the folded edge.
    profile = [(.906, .279), (.906, .292), (.921, .292), (.930, .279),
               (.930, .270), (.926, .270), (.924, .278), (.919, .283), (.911, .283), (.911, .279)]
    box.sweep([[(sign*x, y, z+offset) for x, y in profile] for offset in (-.10, .10)])
    body, channels = box.build(.0009, 2, foil_uv), guides.build()
    channels.parent = body
    body['travelMetres'] = sign*TRAVEL
    # Keep four separate drawer origins at identity for the glTF rest pose.
    # Stagger the pairs so the depth and the second reveal remain legible.
    start = 0 if end > 0 else 10
    for frame in range(37):
        t = min(1., max(0., (frame-start)/26))
        body.location.x = sign*TRAVEL*t*t*(3-2*t)
        body.keyframe_insert(data_path='location', frame=frame)
    return [body, channels]


def build(request, foil):
    scene = bpy.context.scene
    scene['t3Bedding'] = 'brimnes-180x200'
    scene['t3Storage'] = 'drawers'
    scene.frame_start, scene.frame_end, scene.render.fps = 0, 36, 24
    birch, steel, tape = finishes(foil, request)
    frame = Parts('BrimnesFrame', foil)
    hardware = Parts('SkorvaAndRunners', steel)
    blades = Parts('LuroySlats', birch)
    webbing = Parts('LuroyTapes', tape)
    carcass(frame, hardware)
    slatted_base(blades, webbing)
    parts = [frame.build(.00115, 2, foil_uv), hardware.build(),
             blades.build(uv=veneer_uv), webbing.build()]
    for side in (-1, 1):
        for end in (-1, 1):
            parts.extend(drawer(side, end, foil, steel))
    scene.frame_set(0)
    return parts, {
        'recipe': 'brimnes-luroy-180', 'version': 1, 'sku': request['parameters']['sku'],
        'frame': '102.287.19', 'midbeam': '901.245.34', 'slattedBase': '901.602.11',
        'mattress': [1.8, 2.0], 'mattressBaseEstimated': CROWN, 'slats': 34,
        'drawers': 4, 'drawerInterior': [.94, .20, .54], 'travel': TRAVEL, 'openWidth': 2.68,
    }
