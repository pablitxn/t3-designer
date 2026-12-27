"""Maisons du Monde Twins 166089, one floor-centred table per export.

The diameters, heights, slab and foot pads follow the product sheet and
assembly drawing. Shoulder, taper, fastener seats and edge radii are
estimates. Blender Z is vertical and the viewing direction is from -Y.
"""
import importlib.util
import math
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector


SLAB = .014
PAD = .002
PLATE = .010
RAIL = .041
HALF_RAIL = .013
TURN = math.tau / 3
SKEW = math.radians(15)
UP = Vector((0, 0, 1))


def radial(angle):
    return Vector((math.cos(angle), math.sin(angle), 0))


def material(name, color, roughness, metallic=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    mat.diffuse_color = (*color, 1)
    shader = next(node for node in mat.node_tree.nodes if node.type == 'BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value = mat.diffuse_color
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Roughness'].default_value = roughness
    return mat


def finishes(stone, request, large):
    path = Path(__file__).with_name('current') / 'finishes.py'
    spec = importlib.util.spec_from_file_location('finishes', path)
    maps = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(maps)
    owner = request['id']
    stone.name = 'Twins · Honed white marble'
    stone.use_backface_culling = True
    # Cut two different slabs. Warped strata carry sparse mineral seams,
    # broken filaments and brighter calcite inclusions through the rim.
    u, v, noise = maps.field(768 if large else 640, 768 if large else 640, 166089 if large else 166090)
    cloud = noise(6, 8) + .58*noise(17, 26) + .31*noise(42, 63) + .15*noise(116, 128)
    warp = .046*noise(3, 5) + .019*noise(9, 13) + .009*noise(24, 32) + .004*noise(77, 95)
    cut = v - (.74 if large else -.53)*u + warp
    split = cut + .035*noise(5, 6) + .014*cloud
    vein = np.zeros_like(cut)
    for i, centre in enumerate((-.24, .12, .22, .47, .77, 1.09, 1.26)):
        strand = (cut if i % 2 else split) - centre + .018*noise(4, 9)
        density = np.clip(.51 + .75*noise(8, 11) + .43*noise(29, 34), 0, 1)
        vein += density * (np.exp(-abs(strand)*305) + .30*np.exp(-abs(strand)*51))
    fleck = noise(374, 367)
    calcite = np.exp(-abs(noise(6, 9) + .2*cloud + .035*fleck)*47)
    rgb = np.array([int(request['material']['baseColor'][i:i+2], 16)/255 for i in (1, 3, 5)])
    inclusions = np.exp(-abs(noise(5, 6) + .33*cloud + .19*noise(36, 47) + .07*fleck)*9)
    tint = (.042*cloud + .023*fleck + .10*calcite - .246*vein
            - (.083 if large else .132)*inclusions - (.004 if large else .018))
    rough = request['material']['roughness'] + .025*cloud - .038*vein + .019*fleck
    maps.finish(stone, 'Twins_stone', owner, rgb + tint[:, :, None]*[1.09, 1, .84],
                roughness=np.clip(rough[::4, ::4], .05, 1))

    oak = material('Twins · Clear oak', (.60, .35, .15), .42)
    # A continuous turn around each leg. V follows the timber length.
    u, v, noise = maps.field(256, 704, 8106 if large else 8107)
    along = u + .018*noise(5, 3) + .006*noise(9, 7) + .002*noise(43, 16)
    crown = np.sin(math.tau*(v + .14*noise(3, 2))) * noise(4, 1, along)
    annual = 29*along + 2.3*crown + 2.45*noise(3, 2, along) + 1.12*noise(7, 3, along) + .18*noise(37, 5, along)
    rings = (.5 + .5*np.cos(math.tau*annual))**4
    pore = rings * (.77 + .46*noise(122, 60, along))
    fibre = noise(220, 24, along) + .63*noise(247, 124, along)
    rays = np.maximum(0, noise(28, 149, along) - .59)*(.65 + .5*noise(7, 4))
    shade = .075*noise(7, 2, along) + .054*noise(19, 3, along) - .158*pore + .057*fibre + .09*rays
    oak_rgb = np.array([.778, .597, .40]) + shade[:, :, None]*[.81, .98, 1.08]
    maps.finish(oak, 'Twins_oak', owner, oak_rgb, maps.normal((.38*fibre - pore)[::2, ::2], .064),
                (.42 + .081*pore - .037*fibre)[::4, ::4])
    return oak


def loft(name, rings, uv=None, smooth=True, fan=False):
    """Connect counter-clockwise sections. Both ends are closed planar cuts."""
    count = len(rings[0])
    faces = [list(reversed(range(count)))]
    for row in range(len(rings)-1):
        for i in range(count):
            a, b = row*count + i, row*count + (i+1) % count
            faces.append((a, b, b+count, a+count))
    vertices = [p for ring in rings for p in ring]
    last = len(vertices)-count
    if fan:
        # A fan avoids triangulating collinear points on flat-sided profiles.
        center = len(vertices)
        vertices.append(sum(rings[-1], Vector()) / count)
        faces.extend((last+i, last+(i+1) % count, center) for i in range(count))
    else:
        faces.append(list(range(last, last+count)))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    layer = mesh.uv_layers.new(name='Surface') if uv else None
    for face in mesh.polygons:
        side = (face.index-1) % count if 0 < face.index <= last else None
        face.use_smooth = smooth and side is not None
        if layer:
            for loop in face.loop_indices:
                idx = mesh.loops[loop].vertex_index
                layer.data[loop].uv = uv(mesh.vertices[idx].co, idx % count, side)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.vertex_groups.new(name=name).add(list(range(len(mesh.vertices))), 1, 'REPLACE')
    return obj


def disc(radius, height):
    # A short quarter round at each arris leaves the 14 mm edge legible.
    rings, normals = [], []
    directions = [radial(i*math.tau/128) for i in range(128)]
    for degrees in (-90, -60, -30, 0, 0, 30, 60, 90):
        bottom = len(rings) < 4
        roll = .00135 if bottom else .0018
        angle = math.radians(degrees)
        r = radius - roll*(1-math.cos(angle))
        z = height - (SLAB-roll if bottom else roll) + roll*math.sin(angle)
        rings.append([r*d + z*UP for d in directions])
        normals.extend(math.cos(angle)*d + math.sin(angle)*UP for d in directions)

    def cut(p, _, side):
        # Unfold the narrow edge around the same stone field as the top.
        factor = 1 if side is None else 1 + (height-p.z)/radius
        return (.5 + p.x*factor/(2*radius+.04), .5 + p.y*factor/(2*radius+.04))

    slab = loft('Marble', rings, cut)
    slab.data.normals_split_custom_set_from_vertices(normals)
    return slab


def board(name, outline, z, thickness, origin, axis):
    across = UP.cross(axis)
    obj = loft(name, [[p + UP*level for p in outline] for level in (z, z+thickness)], smooth=False)
    bpy.context.view_layer.objects.active = obj
    edge = obj.modifiers.new('Eased edges', 'BEVEL')
    edge.width = .00085
    edge.segments = 2
    bpy.ops.object.modifier_apply(modifier=edge.name)
    # Project after beveling. End cuts and bevel faces need their own
    # projection to keep the normal map well defined at every corner.
    mesh = obj.data
    layer = mesh.uv_layers.new(name='Surface')
    for face in mesh.polygons:
        normal = face.normal
        dominant = max((UP, across, axis), key=lambda direction: abs(direction.dot(normal)))
        u = UP if dominant == across else across
        v = UP if dominant == axis else axis
        for loop in face.loop_indices:
            p = mesh.vertices[mesh.loops[loop].vertex_index].co - origin
            layer.data[loop].uv = (.5 + p.dot(u)/.13, .5 + p.dot(v)/.54)
    return obj


def leg(index, shoulder, foot, axis, z):
    """Blend a round turned foot into the flat seat of the radial rail."""
    across = UP.cross(axis)
    # Sample the D-shaped shoulder in millimetres. Space points along the
    # flats too, so the grain wraps the full width of the leg without stretching.
    half = [(21, 0), (21, 4), (21, 8), (21, 12), (20.41, 13.41), (19, 14),
            (14.5, 14), (10, 14), (5.5, 14), (1, 14), (-3.5, 14), (-8, 14)]
    for k in range(1, 6):
        a = math.pi*(.5 + .1*k)
        half.append((-8 + 14*math.cos(a), 14*math.sin(a)))
    head = [(x/1000, y/1000) for x, y in half + [(x, -y) for x, y in reversed(half[1:-1])]]
    count = len(head)
    rings = []
    for level, blend, scale in ((PAD, 0, .91), (PAD+.0004, 0, .98), (PAD+.0012, 0, 1),
                                (z*.50, .45, 1), (z-.095, .71, 1), (z-.072, .83, 1),
                                (z-.050, .97, 1), (z-RAIL, 1, 1), (z-.001, 1, 1), (z, 1, .965)):
        base = foot.lerp(shoulder, (level-PAD)/(z-PAD))
        ring = []
        for j, (x, y) in enumerate(head):
            a = j*math.tau/count
            # Keep the inner shoulder plumb where the stretcher meets it.
            seat = max(0, (base-shoulder).dot(-axis)) * max(0, blend*4-3) * (x+.022)/.043
            u = blend*(x+seat) + (1-blend)*.0132*math.cos(a)
            v = blend*y + (1-blend)*.0132*math.sin(a)
            ring.append(base + scale*(u*axis + v*across) + level*UP)
        rings.append(ring)

    def grain(p, j, side):
        if side is None:
            return (p.x/.13, p.y/.54)
        turn = 1 if j == 0 and side == count-1 else j/count
        return (turn + index*.303, p.z/.54 + index*.193)
    return loft(f'Leg {index+1}', rings, grain, fan=True)


def fastener(name, point, normal, axis):
    """Visible M6 washer, cap rim and recessed hex drive. Omit the buried shank."""
    across = normal.cross(axis)
    steps = 18
    circle = [math.cos(i*math.tau/steps)*axis + math.sin(i*math.tau/steps)*across for i in range(steps)]
    hexagon = [circle[i//3*3].lerp(circle[(i//3*3+3) % steps], i % 3 / 3) for i in range(steps)]
    rings = [[point + depth*normal + r*d for d in section] for r, depth, section in (
        (.0068, 0, circle), (.0068, .001, circle), (.0054, .001, circle),
        (.0054, .0031, circle), (.00485, .0036, circle),
        (.0023, .0036, hexagon), (.0023, .0014, hexagon))]
    return loft(name, rings, smooth=False, fan=True)


def batch(name, parts, finish):
    bpy.ops.object.select_all(action='DESELECT')
    for part in parts:
        part.select_set(True)
    obj = parts[0]
    bpy.context.view_layer.objects.active = obj
    if len(parts) > 1:
        bpy.ops.object.join()
    obj.name = obj.data.name = name
    obj.data.materials.append(finish)
    return obj


def build(request, stone):
    large = request['parameters']['size'] == 'large'
    width, height, _ = request['dimensions']
    wood = finishes(stone, request, large)
    steel = material('Twins · Satin steel', (.44, .42, .38), .31, .83)
    felt = material('Twins · Felt', (.105, .078, .052), .89)
    shoulder, foot, plate = (.137, .229, .183) if large else (.104, .1865, .150)
    phase = math.radians(4 if large else -6)
    base = height-SLAB-PLATE
    woodwork = [board('Mounting plate', [plate*radial(phase+i*TURN) for i in range(3)],
                      base, PLATE, Vector(), radial(phase))]
    pads, bolts = [], []
    # The three off-centre arms form a pinwheel. Stop each end exactly
    # on the following arm's side face. The opposite face takes two bolts.
    offset = math.sqrt(3)*math.sin(SKEW)
    near = shoulder*(math.cos(SKEW)-offset)
    far = shoulder*(math.cos(SKEW)+offset)
    for i in range(3):
        angle = phase + i*TURN
        start = shoulder*radial(angle)
        end = foot*radial(angle + math.radians(4 if large else -1))
        axis = -radial(angle+SKEW)
        across = UP.cross(axis)
        woodwork.append(leg(i, start, end, axis, base))
        corners = []
        for outer, v in ((False, -HALF_RAIL), (True, -HALF_RAIL), (True, HALF_RAIL), (False, HALF_RAIL)):
            u = far - (HALF_RAIL - .5*v)/math.sin(TURN) if outer else .021
            corners.append(start + u*axis + v*across)
        woodwork.append(board(f'Arm {i+1}', corners, base-RAIL, RAIL, start, axis))
        pads.append(loft(f'Pad {i+1}', [[end + r*radial(j*math.tau/20) + h*UP for j in range(20)]
                                       for r, h in ((.0076, 0), (.008, .0003), (.008, PAD))]))
        anchor = start + .037*axis + (base-RAIL)*UP
        bolts.append(fastener(f'Plate screw {i+1}', anchor, -UP, axis))
        for j, depth in enumerate((.0105, .0305)):
            point = start + near*axis + HALF_RAIL*across + (base-depth)*UP
            bolts.append(fastener(f'Joint screw {i+1}.{j+1}', point, across, axis))
    parts = [batch('Marble', [disc(width/2, height)], stone), batch('Oak', woodwork, wood),
             batch('Fasteners', bolts, steel), batch('Pads', pads, felt)]
    return parts, {'recipe': 'twins', 'version': 1, 'size': request['parameters']['size'],
                   'slabThickness': SLAB, 'footRadius': foot, 'shoulderRadius': shoulder,
                   'legs': 3, 'fasteners': len(bolts), 'padThickness': PAD}
