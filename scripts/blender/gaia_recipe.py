"""IDMarket GAIA 16481 in metres. Only the overall envelope is specified.

The gallery resolves the conflicting leg count. The joint, rail section,
taper, rim profile and finish are visual estimates. Local -Y is glTF +Z.
"""
import importlib.util
import math
from pathlib import Path


TOP = .75
THICKNESS = .018
UNDERSIDE = TOP - THICKNESS
SHOULDERS = [(-.39, -.304), (.39, -.304), (0, .367)]
FEET = [(-.484, -.36), (.484, -.36), (0, .476)]


def half_outline(steps):
    """Two tangent cubic spans, from the front midpoint to the rear apex."""
    def cubic(a, b, c, d, t):
        s = 1 - t
        return s**3*a + 3*s*s*t*b + 3*s*t*t*c + t**3*d

    spans = [
        ((0, .396, .55, .55), (-.50, -.50, -.482, -.306)),
        ((.55, .55, .188, 0), (-.306, -.106, .50, .50)),
    ]
    return [(cubic(*xs, i/steps), cubic(*ys, i/steps))
            for xs, ys in spans for i in range(steps)] + [(0, .5)]


def support_polygon():
    # The control polygon of the enclosing box would allow floating objects
    # at two corners. Sample the same curved perimeter inside the rolled lip.
    right = [(round(.985*x, 6), round(-.985*y, 6)) for x, y in half_outline(10)]
    return [list(p) for p in reversed(right)] + [[-x, z] for x, z in right[1:-1]]


def pine_material(owner):
    import bpy
    import numpy as np

    path = Path(__file__).with_name('current') / 'finishes.py'
    spec = importlib.util.spec_from_file_location('finishes', path)
    maps = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(maps)
    wood = bpy.data.materials.new('GAIA · Honey pine')
    wood.use_nodes = True
    wood.use_backface_culling = True
    # One 32 x 85 cm cut. Latewood bands and fibres bend together at the crown.
    u, v, noise = maps.field(512, 768, 16481)
    drift = .009*noise(4, 2) + .002*noise(13, 5) + .0007*noise(47, 19)
    cut = u + drift
    rings = 63*cut + 1.8*noise(6, 2, cut) + .57*noise(28, 4, cut) + .19*noise(83, 7, cut)
    late = (.5 + .5*np.cos(math.tau*rings))**5
    fibres = noise(247, 26, cut) + .48*noise(411, 86, cut)
    grain = .047*noise(19, 3, cut) + .039*fibres - .107*late*(.8 + .44*noise(140, 14, cut))
    color = np.array([.865, .739, .555]) + grain[:, :, None]*[.74, .94, 1.09]
    relief = maps.normal((.45*fibres - late)[::2, ::2], .038)
    maps.finish(wood, 'GAIA_pine', owner, color, relief, (.43 + .064*late - .025*fibres)[::4, ::4])
    return wood


def loft(name, rings, material, uv=None, flat=()):
    """Closed horizontal sections in counterclockwise order, with level end cuts."""
    import bpy

    n = len(rings[0])
    faces = [list(reversed(range(n)))]
    for j in range(len(rings)-1):
        for i in range(n):
            p, q = j*n+i, j*n+(i+1) % n
            faces.append((p, q, q+n, p+n))
    faces.append(list(range((len(rings)-1)*n, len(rings)*n)))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([p for ring in rings for p in ring], [], faces)
    mesh.update()
    mesh.materials.append(material)
    layer = mesh.uv_layers.new(name='Grain') if uv else None
    for face in mesh.polygons:
        side = (face.index-1) % n if 0 < face.index < len(faces)-1 else None
        face.use_smooth = side is not None and side not in flat
        if layer:
            for index in face.loop_indices:
                vertex = mesh.loops[index].vertex_index
                layer.data[index].uv = uv(mesh.vertices[vertex].co, vertex % n, side)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.vertex_groups.new(name=name).add(list(range(len(mesh.vertices))), 1, 'REPLACE')
    return obj


def leaf(hand, paint):
    outline = half_outline(36)
    # A shallow underside chamfer runs into a narrow vertical edge band.
    # Roll the two panel edges separately at the centre join.
    rings = []
    for z, inset, seam in [(0, .011, .00050), (.0006, .009, .00014), (.0068, .0014, .00014),
                           (.0082, .00035, .00014), (.0094, 0, .00014), (.0163, 0, .00014),
                           (.0172, .00025, .00014), (.0178, .00090, .00019), (.018, .0018, .00034)]:
        row = []
        for i, (x, y) in enumerate(outline):
            # Inset along the inward normal to preserve an even bevel width.
            dx, dy = 1 if i == 0 else -1, 0
            if 0 < i < len(outline)-1:
                dx = outline[i+1][0] - outline[i-1][0]
                dy = outline[i+1][1] - outline[i-1][1]
            scale = inset/math.hypot(dx, dy)
            row.append((hand * (x - scale*dy if x else seam), y + scale*dx, UNDERSIDE+z))
        rings.append(row[::hand])
    return loft('Panel ' + ('right' if hand == 1 else 'left'), rings, paint, flat={len(outline)-1})


def leg(index, wood):
    foot = FEET[index]
    shoulder = SHOULDERS[index]
    n = 32
    rings = []
    for z, radius in [(0, .0135), (.00045, .01455), (.0015, .015), (.727, .02195),
                      (.731, .022), (UNDERSIDE, .021)]:
        cx, cy = [a + (b-a)*z/UNDERSIDE for a, b in zip(foot, shoulder)]
        rings.append([(cx + radius*math.cos(math.tau*i/n), cy + radius*math.sin(math.tau*i/n), z)
                      for i in range(n)])

    def grain(point, i, side):
        if side is None:
            return point.x/.32, point.y/.85
        # The wrap seam faces the interior of the frame.
        start = round(n*math.atan2(-foot[1], -foot[0])/math.tau) % n
        k = (i-start) % n
        if not k and side != start:
            k = n
        return .306*index + .368*k/n, point.z/.85 + .14*index

    return loft(f'Tapered leg {index+1}', rings, wood, grain)


def rail(index, wood):
    import bpy
    from mathutils import Vector

    a, b = Vector(SHOULDERS[index]), Vector(SHOULDERS[(index+1) % 3])
    along = (b-a).normalized()
    across = Vector((-along.y, along.x))
    start, end = a + .017*along, b - .017*along
    corners = [start-.01*across, end-.01*across, end+.01*across, start+.01*across]

    def grain(point, i, side):
        return .19*index + (point.z+point.xy.dot(across))/.32, (point.xy-a).dot(along)/.85

    obj = loft(f'Apron {index+1}', [[(*p, z) for p in corners] for z in (UNDERSIDE-.041, UNDERSIDE)],
               wood, grain, flat=range(4))
    bpy.context.view_layer.objects.active = obj
    bevel = obj.modifiers.new('Eased arris', 'BEVEL')
    bevel.width, bevel.segments = .00135, 3
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    return obj


def batch(name, pieces):
    import bpy

    bpy.ops.object.select_all(action='DESELECT')
    for piece in pieces:
        piece.select_set(True)
    bpy.context.view_layer.objects.active = pieces[0]
    bpy.ops.object.join()
    pieces[0].name = pieces[0].data.name = name
    return pieces[0]


def build(request, paint):
    paint.use_backface_culling = True
    paint.name = 'GAIA · Satin white MDF'
    wood = pine_material(request['id'])
    top = batch('GAIA · White tabletop', [leaf(hand, paint) for hand in (-1, 1)])
    frame = batch('GAIA · Pine frame', [leg(i, wood) for i in range(3)] + [rail(i, wood) for i in range(3)])
    return [top, frame], {'recipe': 'idmarket-gaia', 'version': 1, 'legs': 3, 'rails': 3,
                          'panels': 2, 'estimatedThickness': THICKNESS}
