"""Indoor botanicals inspired by IKEA ES 303.494.90 and 004.210.29.

Heights follow the product descriptions. Leaf spreads and growth patterns are
illustrative. The glazed outer pots are original designs around the nursery sizes.
Geometry here uses Blender coordinates in metres, with Z up.
"""
from math import cos, sin, pi, tau
from random import Random

import bpy
import numpy as np

import create_current_assets as library
from current.finishes import field, finish, normal


def _surface(name, rows, material, closed=False):
    """Join rows of (position, uv) pairs as a curved blade or a capped loft."""
    data = [point for row in rows for point in row]
    n = len(rows[0])
    faces = []
    for start in range(0, len(data) - n, n):
        for i in range(n if closed else n - 1):
            a, b = start + i, start + (i + 1) % n
            faces.append((a, b, b + n, a + n))
    if closed:
        faces.extend([tuple(reversed(range(n))), tuple(range(len(data) - n, len(data)))])
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([point for point, uv in data], [], faces)
    mesh.update()
    for face in mesh.polygons:
        face.use_smooth = len(face.vertices) == 4
    if not closed:
        uv = mesh.uv_layers.new()
        for loop in mesh.loops:
            uv.data[loop.index].uv = data[loop.vertex_index][1]
    obj = bpy.data.objects.new(name, mesh)
    library.scene.collection.objects.link(obj)
    library.link_part(obj, name, material)
    return mesh


def _planter(cobalt):
    if cobalt:
        name, tint, steps = 'Cobalt glaze', (.026, .104, .57), 144
        # Rounded foot, twenty-four flutes and a rolled, continuous inner lip.
        profile = [(.082, 0, 0), (.089, .002, 0), (.089, .012, 0),
                   (.101, .015, .001), (.106, .022, .0035), (.119, .177, .0035),
                   (.119, .183, .001), (.121, .187, 0), (.121, .191, 0),
                   (.119, .194, 0), (.113, .194, 0), (.111, .191, 0), (.109, .161, 0)]
        soil, radius = .173, .110
    else:
        name, tint, steps = 'Persimmon glaze', (.87, .151, .027), 64
        profile = [(.055, 0, 0), (.061, .002, 0), (.063, .007, 0),
                   (.063, .016, 0), (.074, .019, 0), (.082, .028, 0),
                   (.085, .043, 0), (.085, .094, 0), (.082, .109, 0),
                   (.079, .114, 0), (.082, .118, 0), (.082, .124, 0),
                   (.079, .127, 0), (.074, .127, 0), (.072, .124, 0), (.072, .096, 0)]
        soil, radius = .111, .073
    library.material(name, tint, roughness=.229)
    rows = []
    for radius_at_height, z, fluting in profile:
        row = []
        for i in range(steps):
            a = tau * i / steps
            r = radius_at_height + fluting * cos(24 * a)
            row.append(((r * cos(a), r * sin(a), z), None))
        rows.append(row)
    _surface('Wheel-thrown planter', rows, name, closed=True)

    if 'Potting mix' not in library.materials:
        mat = library.material('Potting mix', (.064, .036, .021), roughness=.91)
        _, _, noise = field(128, 128, 303)
        grit = noise(54, 60) + .5 * noise(106, 120)
        colour = (.22 + .086 * grit + .25 * np.maximum(0, grit - .54))
        finish(mat, 'Loam', library.OWNER, colour[:, :, None] * [1.2, .86, .61],
               normal(grit, .55))
    library.cylinder('Loam', radius, .012, (0, soil - .006, 0), 'Potting mix', vertices=48)
    return soil


def _leaf_material(name, colour, relief, roughness):
    mat = library.material(name, (.06, .24, .08), roughness=roughness)
    # Thin laminae need to catch light on both faces, including from below.
    mat.use_backface_culling = False
    finish(mat, name, library.OWNER, colour, normal(relief, .32))


def _spread(meshes, soil, width, depth, height):
    """Keep the pot centred while fitting the irregular canopy to its footprint."""
    points = [v.co for mesh in meshes for v in mesh.vertices]
    for index, half in enumerate((width / 2, depth / 2)):
        positive = half / max(p[index] for p in points)
        negative = -half / min(p[index] for p in points)
        for p in points:
            p[index] *= positive if p[index] > 0 else negative
    scale = (height - soil) / (max(p.z for p in points) - soil)
    for p in points:
        p.z = soil + (p.z - soil) * scale
    for mesh in meshes:
        mesh.update()


def _polar(angle, r, side, z):
    return (r * cos(angle) - side * sin(angle), r * sin(angle) + side * cos(angle), z)


def monstera():
    """Arched petioles and heart-shaped leaves with actual gaps between lobes."""
    soil = _planter(True)
    rng = Random(30349490)
    library.material('Petiole', (.066, .205, .035), roughness=.46)
    u, v, noise = field(192, 256, 303)
    x = abs(2 * u - 1)
    rib = np.exp(-(x / .027)**2)
    veins = np.exp(-110 * np.sin(pi * (5 * v + .1 + .03 * noise(6, 7)))**2)
    relief = .59 * rib + .21 * veins + .039 * noise(64, 48)
    tone = 1 + .31 * rib + .135 * veins + .12 * noise(8, 11) + .045 * noise(100, 90)
    for name, tint in [('Jade', [.125, .401, .233]), ('New growth', [.245, .521, .209])]:
        _leaf_material(name, tone[:, :, None] * tint + relief[:, :, None] * [.17, .08, 0],
                       relief, .375)

    meshes = []
    for i in range(12):
        layer = i // 4
        a = i * 2.4 + .21
        reach = (.14, .088, .042)[layer] + rng.uniform(-.019, .019)
        h = (.374, .476, .578)[layer] + rng.uniform(-.038, .038)
        row = []
        for j in range(9):
            t = j / 8
            r = .025 + (reach - .025) * t**1.7
            z = soil - .008 + (h - soil + .008) * t
            thick = .0058 - t * .0028
            row.append([(_polar(a, r + thick*cos(k*tau/7), thick*sin(k*tau/7), z), None)
                        for k in range(7)])
        meshes.append(_surface('Curved petiole', row, 'Petiole', closed=True))

        length = rng.uniform(.179, .234)
        width = length * rng.uniform(.435, .535)
        tilt = rng.uniform(-.28, .28)
        fall = rng.uniform(.40, .84) - layer * .17
        rows = []
        for j in range(31):
            t = j / 30
            span = width * (.016 + sin(pi * t)**.54) * (1.19 - .52 * t)
            row = []
            for s in (1, .72, .4, .12, 0, -.12, -.4, -.72, -1):
                # Pull the outer margins into the midrib at staggered points.
                slit = j in ((3, 9, 15, 21) if s > 0 else (4, 10, 16, 22)) and i % 5 != 0
                q = s * (.22 if slit else 1)
                side = q * span
                bend = t + (.17 - .48 * np.exp(-12 * t)) * abs(side) / width
                r = reach + length * bend
                z = h + length * (.19 * sin(pi * bend) - fall * bend**2)
                z += side * tilt - abs(side) * (.22 + .096 * cos(tau * 5 * t))
                row.append((_polar(a, r, side, z), (.5 + .49 * q, .01 + .98 * t)))
            rows.append(row)
        meshes.append(_surface('Lobed lamina', rows, 'New growth' if i in (5, 9, 11) else 'Jade'))
    _spread(meshes, soil, .68, .64, .65)


def sansevieria():
    """Twisted sword leaves with wavy transverse bands and golden margins."""
    soil = _planter(False)
    rng = Random(421029)
    u, v, noise = field(128, 384, 421)
    band = np.sin(tau * (31 * v + .18 * noise(7, 54) + .24 * noise(3, 24)))
    mottling = noise(24, 162) + .53 * noise(107, 7)
    tone = .94 + .24 * band + .32 * mottling + .12 * noise(5, 17)
    edge = np.clip((abs(2 * u - 1) - .817 + .048 * noise(4, 7)) * 26, 0, 1)
    margin = edge[:, :, None]
    colour = tone[:, :, None] * [.238, .433, .258] * (1 - margin)
    colour += margin * (1 + .093 * mottling[:, :, None]) * [.85, .816, .366]
    _leaf_material('Laurentii', colour, .13 * noise(88, 4) + .18 * edge, .43)
    meshes = []
    for i in range(18):
        layer = i // 6
        angle = i * 2.4
        twist = rng.uniform(-1.12, 1.12)
        length = (.151, .218, .278)[layer] * rng.uniform(.82, 1.1)
        lean = (.099, .055, .022)[layer] * rng.uniform(.7, 1.15)
        width = rng.uniform(.017, .027)
        offset = rng.random()
        rows = []
        for j in range(19):
            t = j / 18
            span = width * (.6 + .4 * sin(pi*t)) * (1 - .99 * t**7)
            r = .039 - layer * .015 + lean * t**1.42
            z = soil - .006 + t * length
            x, y, _ = _polar(angle, r, 0, z)
            row = []
            for s in (-1, -.8, -.45, 0, .45, .8, 1):
                side = s * span * (1 + .054 * sin(13*t + i))
                dx, dy, _ = _polar(angle + twist*t, -.31 * span * s*s, side, z)
                row.append(((x + dx, y + dy, z), (.5 + .495 * s, offset + t * length / .29)))
            rows.append(row)
        meshes.append(_surface('Sword blade', rows, 'Laurentii'))
    _spread(meshes, soil, .29, .26, .40)
