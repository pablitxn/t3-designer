"""Independent studies of a slipcovered sofa and a tubular coat stand."""
import math

import bpy
import numpy as np
from mathutils import Vector

import create_current_assets as library
from current.finishes import field, finish, normal


def upholstered(name, profile, center, width, radius, *, seat=False):
    """Sweep a clockwise (depth, height) profile along X, rolling the end seams."""
    low, high = (tuple(map(func, zip(*profile))) for func in (min, max))
    rings = []
    for side in (-1, 1):
        # Rounded end transitions and a slight crown across the broad panels.
        for i in (range(6, -1, -1) if side < 0 else range(7)):
            angle = math.pi * min(5, i) / 10
            x = center + side * (width / 2 - radius * (1 - math.sin(angle)))
            inset = radius * (1 - math.cos(angle)) + (.005 if i == 6 else 0)
            rings.append([(x, *[v + inset * (a + b - 2*v) / (b - a)
                                for v, a, b in zip(point, low, high)]) for point in profile])
        if side < 0:
            for i in range(-15, 16):
                t = i / 16
                x = center + t * (width / 2 - radius)
                ring = []
                for d, h in profile:
                    # Compress the cloth where it tucks between the arms. Keep
                    # the load-bearing underside flat and the front continuous.
                    crown = .007 * (1 - t*t)
                    if seat:
                        crown += .007 * (1 - t*t) * math.cos(math.tau * (t - .5))
                        crown -= .006 * t**10 * math.exp(-((d - .25) / .20)**2)
                    bulge = .005 * (1 - t*t) * math.sin(math.pi * (h - low[1]) / (high[1] - low[1]))
                    ring.append((x, d + bulge * (d - low[0]) / (high[0] - low[0]),
                                 h + crown * (h - low[1]) / (high[1] - low[1])))
                rings.append(ring)

    n = len(profile)
    points = [(x, -depth, height) for ring in rings for x, depth, height in ring]
    faces = []
    for start in range(0, len(points) - n, n):
        for j in range(n):
            a, b = start + j, start + (j + 1) % n
            faces.append((a, b, b+n, a+n))
    faces.extend((tuple(reversed(range(n))), tuple(range(len(points)-n, len(points)))))
    data = bpy.data.meshes.new(name)
    data.from_pydata(points, [], faces)
    data.update()
    uv = data.uv_layers.new(name='UVMap')
    # Unroll from the hidden bottom seam. The weave continues around the
    # front corners rather than changing direction halfway around the roll.
    arc = [0.]
    for j, point in enumerate(profile):
        arc.append(arc[-1] + math.dist(point, profile[(j + 1) % n]))
    for face in data.polygons:
        face.use_smooth = True
        end = abs(face.normal.x) > .99
        for corner, li in enumerate(face.loop_indices):
            x, y, z = data.vertices[data.loops[li].vertex_index].co
            u, v = (y, z) if end else (x, arc[(face.index % n) + int(corner in (1, 2))])
            uv.data[li].uv = (u / .16, v / .16)
    obj = bpy.data.objects.new(name, data)
    library.scene.collection.objects.link(obj)
    library.link_part(obj, name, 'vissle')
    # A single folded seam follows the edge of each sewn end panel.
    for ring in (rings[3], rings[-4]):
        path = [(x, h, d) for x, d, h in ring]
        library.tube('Folded cover seam', path + [path[0]], .00165, 'vissle-seam')


def klippan():
    library.material('vissle-seam', (.044, .042, .052), roughness=.85)
    # Keep the front apron continuous with the seat. The 54 cm usable depth
    # ends at the bowed back rather than at the rear edge of the shell.
    upholstered('Seat and apron', [
        (-.176,.11), (-.178,.118), (-.178,.387), (-.165,.403),
        (-.113,.409), (.015,.414), (.19,.423), (.303,.422),
        (.364,.416), (.400,.402), (.423,.379), (.436,.349),
        (.44,.308), (.44,.133), (.437,.119), (.428,.112), (.416,.11),
    ], 0, 1.466, .029, seat=True)
    upholstered('Bowed back', [
        (-.424,.11), (-.436,.115), (-.44,.136), (-.44,.595),
        (-.435,.625), (-.418,.644), (-.383,.652), (-.306,.653),
        (-.263,.648), (-.223,.632), (-.187,.60), (-.157,.555),
        (-.13,.499), (-.109,.426), (-.107,.395), (-.169,.383), (-.169,.11),
    ], 0, 1.468, .022)
    for sign in (-1, 1):
        upholstered('Arm panel', [
            (-.424,.11), (-.436,.116), (-.44,.13), (-.44,.611),
            (-.434,.638), (-.417,.65), (-.388,.653), (.327,.64),
            (.395,.635), (.419,.628), (.435,.610), (.44,.584),
            (.44,.129), (.437,.116), (.424,.11),
        ], sign * .814, .172, .031)
        for z in (-.366, .366):
            x = sign * .823
            library.cylinder('Recessed mount', .031, .009, (x, .108, z), 'rubber', vertices=20)
            library.cylinder('Steel leg', .024, .098, (x, .055, z), 'silver', vertices=24)
            library.cylinder('Foot pad', .023, .007, (x, .0035, z), 'rubber', vertices=20)


def ekrar():
    paint = library.material('porcelain-paint', (.74, .728, .697), 0, .35)
    _, _, noise = field(96, 96, 10415594)
    orange_peel = noise(71, 71)
    finish(paint, 'Porcelain', library.OWNER, relief=normal(orange_peel, .024),
           roughness=.38 + .05 * orange_peel)

    def rod(name, start, end, radius, mat='porcelain-paint'):
        axis = end - start
        obj = library.cylinder(name, radius, axis.length, (start + end) / 2, mat, vertices=16)
        obj.rotation_euler = Vector((0, 0, 1)).rotation_difference(Vector(library.app_loc(axis))).to_euler()

    # Each continuous tube passes tangentially beside the others at the hub.
    # The lower pegs face inwards. The two upper tiers point outwards.
    library.cylinder('Cast joint', .030, .036, (0, 1.222, 0), 'porcelain-paint', vertices=32)
    for i in range(3):
        angle = math.pi / 12 + i * math.tau / 3
        radial = Vector((math.cos(angle), 0, math.sin(angle)))
        tangent = Vector((-radial.z, 0, radial.x))

        def at(height):
            return Vector((0, height, 0)) + radial * ((1.222 - height) * .286) + tangent * .016

        rod('Tripod rail', at(.009), at(1.683), .010)
        rod('Socket', at(1.186), at(1.258), .0125)
        joint = at(1.222)
        rod('Recessed fixing', joint + tangent*.011, joint + tangent*.015, .0048, 'silver')
        rod('Bolt recess', joint + tangent*.0148, joint + tangent*.0152, .002, 'steel-dark')
        rod('Floor cap', at(.003), at(.014), .0106, 'rubber')
        rod('End plug', at(1.682), at(1.688), .0105, 'white')
        for y in (.83, 1.34, 1.598):
            root = at(y)
            tip = root - radial * .06 + Vector((0, .023, 0))
            rod('Peg', root, tip, .006)
            rod('Peg stop', root.lerp(tip, .94), tip, .007, 'white')
