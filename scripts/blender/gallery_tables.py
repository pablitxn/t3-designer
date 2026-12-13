"""Independent table studies in metres. Overall sizes follow the IKEA Spain
listings. Corner profiles, joinery, finish and tube gauges are estimates.
"""
import math

import bpy
import numpy as np
from mathutils import Matrix

import create_current_assets as library
from current_finishes import field, finish, normal


def _loft(name, rings, material, *, closed=False):
    """Connect counterclockwise Blender XY sections, keeping planar caps flat."""
    count = len(rings[0])
    points = [p for ring in rings for p in ring]
    faces = []
    for i in range(len(rings) if closed else len(rings) - 1):
        a, b = i * count, (i + 1) % len(rings) * count
        for j in range(count):
            k = (j + 1) % count
            faces.append((a + j, a + k, b + k, b + j))
    if not closed:
        faces.extend((tuple(reversed(range(count))), tuple(range(len(points) - count, len(points)))))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    mesh.update()
    for face in mesh.polygons:
        face.use_smooth = len(face.vertices) == 4
    obj = bpy.data.objects.new(name, mesh)
    library.scene.collection.objects.link(obj)
    library.link_part(obj, name, material)
    return mesh


def _rounded(x, y, z, a, b, radius, steps):
    ring = []
    for corner, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for j in range(steps + 1):
            angle = math.pi / 2 * (corner + j / steps)
            ring.append((x + sx * (a - radius) + radius * math.cos(angle),
                         y + sy * (b - radius) + radius * math.sin(angle), z))
    return ring


def _wood_finishes():
    # A shallow cut through the annual rings produces arcs near the middle
    # of a veneer leaf and long parallel fibres towards its two edges.
    u, v, noise = field(512, 384, 70294339)
    growth = u + .011 * noise(5, 2) + .003 * noise(19, 3)
    centre = 4 * growth - .10 + .042 * noise(6, 2)
    offset = centre - np.floor(centre) - .5
    depth = .31 + .115 * np.sin(math.tau * (v + .12 * noise(6, 2))) + .092 * noise(8, 3)
    rings = 32 * np.hypot(offset, depth) + .42 * noise(27, 3, growth) + .15 * noise(101, 5, growth)
    latewood = (.5 + .5 * np.cos(math.tau * rings)) ** 4
    pores = latewood * (.68 + .32 * noise(230, 60, growth))
    fibres = noise(420, 21, growth) + .55 * noise(492, 93, growth)
    ribbons = .072 * noise(12, 2, growth) + .042 * noise(43, 4, growth)
    tone = ribbons + .025 * fibres - .109 * pores
    ash = library.material('lisabo-ash', (.79, .64, .43), roughness=.4)
    color = np.array([.921, .812, .649]) + tone[:, :, None] * [.81, .98, 1.06]
    relief = normal((.42 * fibres - pores)[::2, ::2], .054)
    roughness = .386 + .14 * pores - .045 * fibres - .24 * ribbons
    finish(ash, 'Ash', library.OWNER, color, relief, roughness[::4, ::4])
    birch = library.material('lisabo-birch', (.72, .55, .36), roughness=.44)
    tone = .78 * ribbons + .026 * fibres + .033 * noise(136, 8, growth)
    color = np.array([.875, .754, .594]) + tone[:, :, None] * [.82, .95, 1.]
    finish(birch, 'Birch', library.OWNER, color[::2, ::2], roughness=(.42 - .36 * tone)[::4, ::4])


def lisabo():
    """Ash veneer with a broad undercut, four splayed solid birch legs."""
    _wood_finishes()

    top = _loft('Undercut ash top', [
        _rounded(0, 0, z, .70 - inset, .39 - inset, .052 - inset, 8)
        for z, inset in ((.700, .031), (.701, .028), (.726, .001), (.729, 0),
                         (.738, 0), (.7395, .0006), (.740, .002))
    ], 'lisabo-ash')
    uv = top.uv_layers.new()
    for face in top.polygons:
        for li in face.loop_indices:
            x, y, z = top.vertices[top.loops[li].vertex_index].co
            # Edge banding runs along the length of each edge.
            if abs(face.normal.z) > .9:
                a, b = y, x
            else:
                a, b = z, y if abs(face.normal.x) > abs(face.normal.y) else x
            uv.data[li].uv = (.5 + a / .81, .5 + b / 1.42)

    # The dimension drawing places the foot centres 128 x 66 cm apart.
    for sx in (-1, 1):
        for sy in (-1, 1):
            leg = _loft('Tapered birch leg', [
                _rounded(sx * (.64 - z * .087), sy * (.33 - z * .087), z,
                         r, r, r * .71, 4)
                for z, r in ((0, .015), (.001, .017), (.003, .018), (.667, .026),
                             (.691, .027), (.698, .028), (.6995, .027), (.701, .025))
            ], 'lisabo-birch')
            uv = leg.uv_layers.new()
            for face in leg.polygons:
                for li in face.loop_indices:
                    x, y, z = leg.vertices[leg.loops[li].vertex_index].co
                    u = x + sx * z * .087 if abs(face.normal.y) > .7 else y + sy * z * .087
                    v = x if abs(face.normal.z) > .9 else z
                    uv.data[li].uv = (u * 1.8 + sx * .15 + sy * .25, v * 1.3)
            # A recessed, single cam fastener sits inboard of each socket.
            _fastener(.545 * sx, .235 * sy, .700, down=True)


def _fastener(x, y, z, down=False):
    """A shallow domed head rolls into an actual hexagonal drive recess."""
    def ring(radius, height, hexagon):
        corners = [(radius * math.cos(i * math.tau / 6), radius * math.sin(i * math.tau / 6))
                   for i in range(6)]
        points = []
        for i, (a, b) in enumerate(corners):
            c, d = corners[(i + 1) % 6]
            scale = .5 if hexagon else 1 / math.sqrt(3)
            points.extend(((a, b, height), ((a + c) * scale, (b + d) * scale, height)))
        return points

    head = _loft('Socket fastener', [ring(*section) for section in (
        (.005, -.0005, False), (.0055, .0004, False), (.005, .0015, False),
        (.0038, .0022, False), (.0023, .0022, True), (.002, .0019, True), (.002, .0002, True)
    )], 'silver')
    head.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.pi if down else 0, 4, 'X'))


def gladom():
    """Satin steel tray, round support hoop and two crossed pairs of braces."""
    paint = 'gladom-green'
    coating = library.material(paint, (.041, .087, .074), roughness=.39)
    # A faint orange-peel finish modulates grazing reflections rather than
    # baking highlights or visible speckles into the powder coat colour.
    _, _, noise = field(96, 96, 70578451)
    stipple = noise(93, 93) + .33 * noise(31, 31)
    finish(coating, 'Enamel', library.OWNER, relief=normal(stipple, .024),
           roughness=.375 + .041 * stipple)

    def circle(radius, z, segments=80):
        return [(radius * math.cos(i * math.tau / segments), radius * math.sin(i * math.tau / segments), z)
                for i in range(segments)]

    # Turn the thin sheet back on itself so the inside of the lip and the
    # underside both remain visible with single-sided materials.
    tray = _loft('Lift-off tray', [circle(r, z) for r, z in (
        (.216, .503), (.220, .5035), (.223, .5055), (.225, .509),
        (.225, .5294), (.2242, .530), (.2234, .5294), (.2234, .509),
        (.222, .507), (.220, .5055), (.216, .505)
    )], paint)
    uv = tray.uv_layers.new()
    for face in tray.polygons:
        axis = max(range(3), key=lambda i: abs(face.normal[i]))
        for li in face.loop_indices:
            x, y, z = tray.vertices[tray.loops[li].vertex_index].co
            a, b = ((y, z), (x, z), (x, y))[axis]
            uv.data[li].uv = (a / .095, b / .095)
    _loft('Tray support hoop', [
        circle(.207 + .003 * math.cos(i * math.tau / 8), .500 + .003 * math.sin(i * math.tau / 8), 64)
        for i in range(8)
    ], paint, closed=True)

    # The four posts flank the tray. The top rails sit under the hoop and
    # the narrower bottom rods cross at the central screw.
    for angle in (math.pi / 4, -math.pi / 4):
        for sign in (-1, 1):
            x, y = sign * .234 * math.cos(angle), sign * .234 * math.sin(angle)
            post = _loft('Capped slim post', [circle(r, z, 12) for r, z in (
                (.0065, 0), (.0077, .001), (.0077, .003), (.0071, .0034), (.0075, .004),
                (.0075, .526), (.0071, .5265), (.0079, .527), (.0079, .529), (.0068, .530)
            )], paint)
            post.transform(Matrix.Translation((x, -y, 0)))
            # The hoop is held to the upper rails by four small saddles.
            pad = library.box('Hoop saddle', (.022, .003, .014),
                              (x * .885, .497, y * .885), paint, .001)
            pad.rotation_euler.z = -angle
        # Only one rail runs through the centre. The other meets its
        # flanks, avoiding coplanar faces on the visible underside.
        rails = [(.468, 0)] if angle > 0 else [(.226, -.121), (.226, .121)]
        for length, offset in rails:
            centre = (offset * math.cos(angle), .4905, -offset * math.sin(angle))
            rail = library.box('Tray rail', (length, .013, .018), centre, paint, .002)
            rail.rotation_euler.z = angle
        rod = library.cylinder('Lower tie', .0037, .468, (0, .031, 0), paint, 'x', 12)
        rod.rotation_euler.z = angle
    library.cylinder('Tie boss', .009, .009, (0, .031, 0), paint, vertices=16)
    _fastener(0, 0, .0355)
    _fastener(0, 0, .484, down=True)
