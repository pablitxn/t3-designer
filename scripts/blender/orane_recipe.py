"""Orane 202688. Model in metres, with the bottom of the example globe at zero.

The shade size, rose and E27 envelope follow the product sheet. The undulation,
hoops, wrapped fibres, bulb and small fittings are estimates from the seven views.
Changing the drop moves the rose and extends only the exposed lead.
"""
import importlib.util
from math import cos, sin, tau, pi
from pathlib import Path
from random import Random

import bpy
import numpy as np
from mathutils import Vector

SEED = 202688
BUNDLES = 416
HUB = .1475
RIM = .3875
OPENING = .0475
GLOBE = .0475
CORD_START = .195
GLAND = .051


def material(name, color, roughness, metallic=0, opacity=1):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    mat.diffuse_color = (*color, opacity)
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metallic
    if opacity < 1:
        mat.surface_render_method = 'BLENDED'
        shader.inputs['Alpha'].default_value = opacity
    return mat


def straw_finish(straw, request):
    path = Path(__file__).with_name('current') / 'finishes.py'
    spec = importlib.util.spec_from_file_location('finishes', path)
    maps = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(maps)
    straw.name = 'OraneRaffia'
    straw.use_backface_culling = True
    u, v, noise = maps.field(512, 256, SEED)
    # A strip samples a different 4–9 mm slice from a seamless hank of fibres.
    # A low frequency gold-to-cream change survives texture minification.
    x = u + .0031*noise(17, 5) + .0013*noise(39, 12)
    streaks = noise(154, 5, x) + .43*noise(380, 15, x)
    splits = (.5 + .5*np.cos(tau*(98*x + .25*noise(28, 4))))**7
    grain = .65*noise(35, 3, x) + .59*streaks - .87*splits + .27*noise(312, 64)
    dye = np.array([int(request['material']['baseColor'][i:i+2], 16)/255 for i in (1, 3, 5)])
    colour = dye + grain[:, :, None] * [.142, .168, .17]
    rough = request['material']['roughness'] - .05*grain + .07*splits
    maps.finish(straw, 'Orane', request['id'], colour,
                maps.normal(.38*streaks - splits, .32), rough[::2, ::2])


def radial(a):
    return Vector((sin(a), -cos(a), 0))


UP = Vector((0, 0, 1))


class Batch:
    """One draw per finish. Preserve component selections in the native file."""

    def __init__(self, name, mat):
        self.name, self.mat = name, mat
        self.vertices, self.faces, self.uv, self.groups = [], [], [], {}

    def group(self, name):
        self.groups[name] = len(self.vertices)

    def skin(self, rows, closed=False, uvs=None):
        """Join counterclockwise rings. Single-vertex rows are pole caps."""
        first = previous = None
        for i, row in enumerate(rows):
            current = list(range(len(self.vertices), len(self.vertices) + len(row)))
            self.vertices.extend(row)
            if uvs is not None:
                self.uv.extend(uvs[i])
            if previous:
                self.bridge(previous, current)
            else:
                first = current
            previous = current
        if closed:
            self.bridge(previous, first)
        else:
            if len(first) > 2:
                self.faces.append(first[::-1])
            if len(previous) > 2:
                self.faces.append(previous)

    def bridge(self, left, right):
        for i in range(max(len(left), len(right))):
            a = left[i-1:i+1] if i else [left[-1], left[0]]
            b = right[i-1:i+1] if i else [right[-1], right[0]]
            self.faces.append((a if len(left) > 1 else left) + (b[::-1] if len(right) > 1 else right))

    def lathe(self, profile, segments=32, hollow=False):
        self.skin([[r*radial(i*tau/segments) + h*UP for i in range(segments if r else 1)]
                   for r, h in profile], closed=hollow)

    def tube(self, start, end, radius, sides=8):
        start, end = Vector(start), Vector(end)
        axis = (end - start).normalized()
        u = axis.orthogonal().normalized()
        v = axis.cross(u)
        ring = [radius*(cos(tau*i/sides)*u + sin(tau*i/sides)*v) for i in range(sides)]
        self.skin([[p+r for r in ring] for p in (start, end)])

    def build(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.update()
        if self.uv:
            coords = np.array(self.uv, dtype=np.float32)
            loops = np.empty(len(mesh.loops), dtype=np.int32)
            mesh.loops.foreach_get('vertex_index', loops)
            mesh.uv_layers.new(name='Longitudinal').data.foreach_set('uv', coords[loops].ravel())
        mesh.polygons.foreach_set('use_smooth', [len(p.vertices) <= 4 for p in mesh.polygons])
        obj = bpy.data.objects.new(mesh.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        obj.data.materials.append(self.mat)
        cuts = list(self.groups.values()) + [len(self.vertices)]
        for i, name in enumerate(self.groups):
            obj.vertex_groups.new(name=name).add(list(range(cuts[i], cuts[i+1])), 1, 'REPLACE')
        return obj


def wave(a):
    # Fit the near lip and the visible rear return in photo F. The second
    # harmonic carries the saddle. The first and third break its symmetry.
    return (84 + 14*sin(a) - 7.7*cos(a) + 38*sin(2*a) - 9*cos(2*a)
            + 5*sin(3*a) + 3*cos(3*a))


PEAK = max(wave(i*tau/1024) for i in range(1024))


def level(a, t):
    # 115 mm between the inner crown and the lowest point of the wire,
    # leaving 2.5 mm of wrapping at either extremity of the 120 mm shade.
    drop = .115 * wave(a)/PEAK
    return HUB - t*(.078 + (drop-.078)*(.57+.43*t) + .008*(1-t))


def hoops(frame):
    for index, (t, radius, count) in enumerate(((0, .00185, 72), (.34, .00145, 104),
                                               (.66, .00145, 144), (1, .00188, 208))):
        frame.group(f'Hoop {index+1}')
        rings = []
        for i in range(count):
            angle = tau*i/count
            direction = radial(angle)
            centre = (OPENING + (RIM-OPENING)*t)*direction + level(angle, t)*UP
            rings.append([centre + radius*(cos(tau*k/6)*direction - sin(tau*k/6)*UP) for k in range(6)])
        frame.skin(rings, closed=True)
    frame.group('Shade spider')
    frame.lathe([(.020, .1445), (.0286, .1445), (.029, .145), (.0288, .146), (.020, .146)], 48, True)
    for i in range(3):
        spoke = radial(tau*i/3 + .15)
        frame.tube(.028*spoke + .1454*UP, OPENING*spoke + HUB*UP, .00165)


def weave(straw):
    """Fold real ribbons over the two edge wires, with gaps between bundles."""
    rng = Random(SEED)
    step = tau/BUNDLES
    straw.group('Radial raffia')
    tails = []
    for i in range(BUNDLES):
        a = i*step
        tint, start = rng.random(), rng.random()
        twist = rng.uniform(-.009, .009)
        width = rng.uniform(.775, 1.25)
        # Most strands pass below the inner ribs. A binding strand loops
        # over each rib every few strips, as seen in the top detail.
        tie1, tie2 = i % 5 == (i//35) % 2, i % 5 == 2 + (i//15) % 3
        bow = rng.uniform(-.00165, .0013)
        # Radius, vertical half-thickness, displacement, relative width.
        sections = [
            (.045, .00055, 0, 1), (OPENING, .0025, 0, 1.05), (.058, .001, -.0009, 1.04),
            (.111, .00052, bow, 1.02), (.1631, .00057, .0019 if tie1 else -.0019, .77 if tie1 else 1.04),
            (.216, .00066, bow, 1), (.2719, .00054, .0019 if tie2 else -.0019, .79 if tie2 else 1.03),
            (.332, .00048, bow, 1.08), (.381, .00068, -.0003, 1.01),
            (RIM-.00135, .00224, 0, 1), (RIM+.00135, .00224, 0, 1), (.39, .00065, 0, 1),
        ]
        rows, uvs = [], []
        for j, (r, thick, offset, factor) in enumerate(sections):
            t = min(1., max(0., (r-OPENING)/(RIM-OPENING)))
            lip = j < 2 or j >= len(sections)-3
            mid = a + (1-t)*twist + step*rng.uniform(-.125, .125)*(0 if lip else 1)
            spread = step*.5*factor*((.38*width+.60) if lip else width*rng.uniform(.88, 1.22))
            tilt = 0 if lip else rng.uniform(-.00058, .00058)
            row, uv = [], []
            for side, face in ((-1,-1), (1,-1), (1,1), (-1,1)):
                theta = mid + side*spread
                z = level(theta, t) + offset + side*tilt + thick*face
                row.append(r*radial(theta) + z*UP)
                # Offset the underside in both axes to keep a non-zero UV
                # area on the thin side faces and the two folded caps too.
                uv.append((tint + side*.016*width + face*.0016, start + 3.3*(r-.045) + face*.001))
            rows.append(row)
            uvs.append(uv)
        straw.skin(rows, uvs=uvs)
        if i % 4 == 2:
            j = rng.choice((3, 5, 7, 8))
            reverse = i % 20 == 2
            u, v = (0, 1) if reverse else (2, 3)
            tails.append(((rows[j][u]+rows[j][v])/2, a, tint, -1 if reverse else 1))
    # Leave short fibrous tips on both faces. A crease and a narrow twist
    # at the knot catch grazing light without a separately shaded mesh.
    straw.group('Knotted ends')
    for root, a, tint, face in tails:
        axis = radial(a + rng.uniform(-1, 1))
        cross = UP.cross(axis)
        rows, uvs = [], []
        length = rng.uniform(.0026, .0085)
        curl = rng.uniform(-.002, .002)
        for t, rise, w in ((0, -.00024, .00086), (.18, .0015, .0012), (.33, .00078, .00135),
                           (.53, .0016, .00081), (1, rng.uniform(.002, .005), .00032)):
            p = root + length*t*axis + face*rise*UP + curl*t*t*cross
            rows.append([p-w*cross-.00028*UP, p+w*cross-.00028*UP, p+.00058*UP])
            uvs.append([(tint-.008, t*.08), (tint+.008, t*.08), (tint, t*.08+.003)])
        straw.skin(rows, uvs=uvs)

    # Align the four extrema to the nominal metric envelope after sampling the arc.
    for axis, lower, upper in ((0,-.39,.39),(1,-.39,.39),(2,.03,.15)):
        lo, hi = min(v[axis] for v in straw.vertices), max(v[axis] for v in straw.vertices)
        for vertex in straw.vertices:
            vertex[axis] = lower + (vertex[axis]-lo)*(upper-lower)/(hi-lo)


def suspension(drop, white, metal):
    rose = Batch('OraneRose', white)
    rose.group('Enamel ceiling cover')
    rose.lathe([(.006, drop-.025), (.0576, drop-.025), (.059, drop-.0247),
                (.05985, drop-.024), (.060, drop-.023), (.060, drop-.0008),
                (.0598, drop-.0002), (.0593, drop), (.0585, drop), (.0585, drop-.0233),
                (.006, drop-.0233)], 64, True)
    rose.group('Strain relief')
    rose.lathe([(.004, drop-GLAND), (.0047, drop-GLAND+.00055), (.0047, drop-.0478),
                (.0068, drop-.0476), (.00745, drop-.0469), (.0075, drop-.028),
                (.007, drop-.027), (.0055, drop-.027), (.0055, drop-.022)], 28)
    rose.group('Metal fittings')
    rose.lathe([(.005, drop-.0275), (.0078, drop-.0275), (.008, drop-.027),
                (.008, drop-.025), (.005, drop-.025)], 28, True)
    for sign in (-1, 1):
        axis = radial(1.25)*sign
        centre = (drop-.0125)*UP + .059*axis
        rose.tube(centre, centre+.00215*axis, .0037, 16)
        rose.tube(centre+.00215*axis, centre+.00265*axis, .00295, 16)
    body = rose.build()
    body.data.materials.append(metal)
    for polygon in body.data.polygons:
        if polygon.vertices[0] >= rose.groups['Metal fittings']:
            polygon.material_index = 1

    lead = Batch('OraneCord', white)
    # A slight bow in the flexible lead. Both ends are coaxial with the glands.
    lead.skin([[.003*radial(i*tau/14) + Vector((.0016*sin(2*tau*t), .0008*sin(tau*t),
               CORD_START + t*(drop-GLAND-CORD_START))) for i in range(14)]
               for t in (j/18 for j in range(19))])
    holder = Batch('OraneSocket', white)
    holder.group('E27 sleeve')
    profile = [(.015, .113), (.0174, .113)]
    for k in range(5):
        h = .113 + .0034*k
        profile.extend([(.0186,h+.0009), (.0186,h+.00185), (.0174,h+.00275)])
    profile += [(.018, .1306), (.0208, .1306), (.0217, .1313), (.0217, .1385),
                (.0275, .1385), (.0284, .1392), (.0285, .1437), (.0277, .1446),
                (.019, .1446), (.019, .1655), (.0184, .1659), (.0184, .1666),
                (.019, .167), (.019, .170), (.01855, .1745), (.0169, .1782),
                (.0148, .181), (.0112, .183), (.008, .184), (0, .184)]
    holder.lathe(profile, 40)
    holder.group('Cable entry')
    holder.lathe([(.0055, .183), (.0055, .1944), (.005, CORD_START)], 20)
    holder.group('Grip flutes')
    for k in range(16):
        root = .02165*radial(tau*k/16)
        holder.tube(root + .1318*UP, root + .1386*UP, .0005, 5)
    return [body, lead.build(), holder.build()]


def bulb(metal):
    # The clear envelope is separate from the filaments. Alpha blending keeps
    # the small globe compatible with the editor's single forward pass.
    glass = Batch('OraneGlass', material('AmberGlass', (.46, .268, .092), .135, .16, .28))
    glass.group('G95 envelope')
    arc = [(GLOBE*sin(i*pi/26), GLOBE*(1-cos(i*pi/26))) for i in range(19)]
    glass.lathe(arc + [(.033, .082), (.025, .088), (.020, .0923), (.017, .096),
                       (.0156, .100), (.0153, .110), (.0159, .1115), (.0159, .114)], 48)
    glass.group('Glass stem')
    glass.lathe([(.0024, .061), (.0033, .062), (.00255, .064), (.002, .092),
                 (.004, .102), (.008, .109), (.009, .113)], 12)
    pins = Batch('OraneWires', metal)
    pins.lathe([(.0146, .1105), (.01585, .111), (.016, .113), (.016, .114)], 32)
    light = Batch('OraneFilaments', material('WarmFilament', (.98, .36, .038), .45))
    for k in range(4):
        top = .012*radial(tau*k/4+.48) + .065*UP
        base = .0056*radial(tau*k/4+1.93) + .033*UP
        light.tube(base, top, .0011)
        pins.tube(.0625*UP, top, .00029, 5)
        pins.tube(.034*UP, base, .00029, 5)
    for sign in (-1, 1):
        pins.tube((sign*.001, 0, .0338), (sign*.0016, 0, .1108), .00024, 5)
    return [glass.build(), pins.build(), light.build()]


def build(request, material_base):
    drop = request['dimensions'][1]
    straw_finish(material_base, request)
    white = material('ChalkEnamel', (.86, .847, .806), .32)
    metal = material('Nickel', (.41, .32, .20), .27, .78)
    frame = Batch('OraneFrame', material('OatEnamel', (.51, .405, .254), .54, .12))
    fibre = Batch('OraneShade', material_base)
    hoops(frame)
    weave(fibre)
    parts = [fibre.build(), frame.build(), *suspension(drop, white, metal), *bulb(metal)]
    bpy.context.scene['t3Pendant'] = 'orane-78'
    return parts, {
        'recipe': 'orane-78', 'sku': '202688', 'version': 1, 'seed': SEED,
        'shadeDimensions': [.78, .12, .78], 'raffiaBundles': BUNDLES, 'hoops': 4,
        'exposedCord': round(drop-GLAND-CORD_START, 6), 'availableCord': .8,
        'bulb': 'Illustrative G95, sold separately', 'lightOffset': [0, GLOBE, 0],
    }


def studio():
    """Use a refractive shell in Cycles after exporting the single-pass GLB."""
    glass = bpy.data.objects['OraneGlass']
    glass.visible_shadow = False
    shader = glass.active_material.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (.99, .933, .812, 1)
    shader.inputs['Alpha'].default_value = 1
    shader.inputs['Metallic'].default_value = 0
    shader.inputs['Roughness'].default_value = .044
    shader.inputs['Transmission Weight'].default_value = 1
    shader.inputs['IOR'].default_value = 1.46
    glass.modifiers.new(name='Blown glass', type='SOLIDIFY').thickness = .00044
    bpy.context.scene.cycles.transmission_bounces = 8
