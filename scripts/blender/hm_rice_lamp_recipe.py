"""H&M HOME 1277534002. Original metric mesh and paper maps from five product views.

The outside height and diameter are published. All other section measurements,
lap joints, fittings and three example lamps are visual estimates. Construction
coordinates use millimetres until the final mesh conversion.
"""
import importlib.util
from math import cos, sin, pi, tau
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

SEED = 1277534002
RIBS = 144
PANELS = 8
BULBS = (213, 612, 1024)
# Elevation and radius. The two drums have a short straight run. Preserve the
# slight difference between their diameters, and the four pinched transitions.
SECTION = [
    (46, 77), (48, 96), (54, 118), (62, 137), (72, 150), (84, 158),
    (99, 161), (188, 161), (201, 159), (215, 151), (225, 138), (235, 119),
    (246, 108), (263, 105), (279, 108), (295, 119), (316, 139), (334, 150),
    (353, 156.5), (369, 158), (391, 154.5), (411, 146), (430, 132),
    (449, 116), (466, 111), (479, 110), (494, 113), (508, 125),
    (527, 148), (551, 167), (573, 176.5), (595, 182.3), (616, 184.5),
    (641, 181), (666, 173), (687, 161), (705, 144), (728, 119),
    (745, 108), (759, 105.5), (776, 108), (793, 118), (815, 139),
    (833, 150), (854, 157), (869, 158.5), (886, 156), (902, 150.5),
    (922, 137.5), (945, 114), (960, 105), (976, 102), (993, 105),
    (1012, 114), (1034, 134), (1049, 142), (1061, 144), (1161, 144.5),
    (1175, 141), (1189, 130), (1202, 110), (1209, 97), (1214, 96),
]


def finish(name, rgb, roughness, metallic=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    mat.diffuse_color = (*rgb, 1)
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = mat.diffuse_color
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    return mat


def polar(angle):
    return Vector((sin(angle), -cos(angle), 0))


UP = Vector((0, 0, 1))


class Parts:
    """Group small fittings by finish, keeping named editable vertex groups."""

    def __init__(self):
        self.vertices, self.faces, self.groups = [], [], {}

    def add(self, name, rows, closed=False):
        first = len(self.vertices)
        n = len(rows[0])
        for row in rows:
            self.vertices.extend(row)
        end = len(self.vertices)
        self.groups.setdefault(name, []).extend(range(first, end))
        for a in range(first, end if closed else end-n, n):
            b = first if a+n == end else a+n
            for i in range(n):
                j = (i+1) % n
                self.faces.append((a+i, a+j, b+j, b+i))
        if not closed:
            self.faces.extend((tuple(reversed(range(first, first+n))), tuple(range(end-n, end))))

    def turn(self, name, profile, origin=(0, 0, 0), sides=28, closed=False, axis=UP):
        w = Vector(axis).normalized()
        u = w.orthogonal().normalized()
        v = w.cross(u)
        ring = [u*cos(tau*i/sides) + v*sin(tau*i/sides) for i in range(sides)]
        self.add(name, [[Vector(origin) + r*d + z*w for d in ring] for r, z in profile], closed)

    def wire(self, name, path, radius, sides=8):
        pts = [Vector(p) for p in path]
        rows = []
        # Parallel transport avoids the twisting highlights of per-segment tubes.
        u = (pts[1]-pts[0]).orthogonal()
        for i, p in enumerate(pts):
            axis = (pts[min(i+1, len(pts)-1)] - pts[max(i-1, 0)]).normalized()
            u = (u - axis*u.dot(axis)).normalized()
            v = axis.cross(u)
            rows.append([p + radius*(cos(tau*j/sides)*u + sin(tau*j/sides)*v) for j in range(sides)])
        self.add(name, rows)

    def mesh(self, name, mat):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([v*.001 for v in self.vertices], [], self.faces)
        mesh.update()
        mesh.materials.append(mat)
        for face in mesh.polygons:
            face.use_smooth = len(face.vertices) == 4
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        for group, indices in self.groups.items():
            obj.vertex_groups.new(name=group).add(indices, 1, 'REPLACE')
        return obj


def meridian():
    """Shape-preserving cubic section, then stations equally spaced along the skin."""
    heights, radii = np.array(SECTION, dtype=float).T
    slopes = np.diff(radii)/np.diff(heights)
    tangents = [slopes[0]] + [2*a*b/(a+b) if a*b > 0 else 0 for a, b in zip(slopes, slopes[1:])] + [slopes[-1]]
    z = np.linspace(heights[0], heights[-1], 8193)
    i = np.clip(np.searchsorted(heights, z)-1, 0, len(slopes)-1)
    dz = heights[i+1] - heights[i]
    t = (z-heights[i])/dz
    m = np.array(tangents)
    r = radii[i] + (radii[i+1]-radii[i])*t*t*(3-2*t) + dz*t*(1-t)*((1-t)*m[i]-t*m[i+1])
    arc = np.r_[0, np.cumsum(np.hypot(np.diff(z), np.diff(r)))]
    stations = np.linspace(0, arc[-1], 2*RIBS+1)
    return np.interp(stations, arc, z), np.interp(stations, arc, r)


def paper_maps(request, paper, z, r):
    path = Path(__file__).with_name('current') / 'finishes.py'
    spec = importlib.util.spec_from_file_location('finishes', path)
    maps = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(maps)
    paper.name = 'Rice paper • folded ivory'
    paper.use_backface_culling = True
    u, v, noise = maps.field(256, 512, SEED)
    lap = np.abs(u-.5 + .006*noise(4, 12) + .003*noise(15, 40))
    joint = np.clip((.042-lap)*350, 0, 1)
    grain = noise(232, 424)
    pulp = .55*noise(21, 33) + .35*noise(56, 90) + .5*grain
    fibre = np.maximum(0, noise(124, 92, u+.065*v, v)-.67)**2
    # The paper lifts over each buried horizontal hoop. Small wrinkles bunch
    # near the bonded edges and fade into the middle of the sheet.
    wave = v*24 + .052*noise(5, 17) + .017*noise(12, 24)
    phase = wave-np.rint(wave)
    hoop = np.exp(-(phase/.089)**2)
    fold = np.exp(-((phase-.112)/.106)**2)
    wrinkle = noise(50, 23, u+.035*noise(6, 18), v) * (.18+.82*np.exp(-lap*10))
    relief = .39*hoop + .058*pulp + .31*wrinkle + .072*joint + .32*fibre
    rgb = np.array([int(request['material']['baseColor'][i:i+2], 16)/255 for i in (1, 3, 5)])
    dye = .031*pulp - .118*hoop + .042*fold - .030*joint - .28*fibre
    base = rgb + dye[:, :, None]*[.90, 1.02, 1.19]
    maps.finish(paper, 'Rice_paper', request['id'], base, maps.normal(relief, .86))
    # A second unwrap covers the full height so the three diffuse pools
    # remain fixed while the high-resolution fibre tile repeats six times.
    y = (np.arange(1536)+.5)/1536
    level = np.interp(y, np.linspace(0, 1, len(z)), z)
    radius = np.interp(y, np.linspace(0, 1, len(r)), r)
    energy = sum((1+((level-h)/(radius*1.14))**2)**-1.6 for h in BULBS)
    energy = .22 + .68*energy*(154/radius)**.40
    density = np.tile((1 - .29*hoop - .095*joint + .054*pulp)[::2, ::2], (6, 1))
    glow = np.clip(energy[:, None]*density, 0, 1)
    tree = paper.node_tree
    uv = tree.nodes.new('ShaderNodeUVMap')
    uv.uv_map, uv.location = 'Diffusion', (-1160, -580)
    tex = tree.nodes.new('ShaderNodeTexImage')
    tex.image = maps.texture('Rice_paper_diffusion', np.repeat(glow[:, :, None], 3, axis=2), request['id'])
    tex.location = (-840, -580)
    tree.links.new(uv.outputs[0], tex.inputs['Vector'])
    shader = tree.nodes.get('Principled BSDF')
    tree.links.new(tex.outputs['Color'], shader.inputs['Emission Color'])
    shader.inputs['Emission Strength'].default_value = .10


def shade(request, paper):
    z, r = meridian()
    paper_maps(request, paper, z, r)
    count = 48
    outer, inner, lining_rows = [], [], []
    # Keep one lining station per hoop except where a straight chord could
    # cut through a tight return in the outside section.
    keep = set(range(0, len(z), 2))
    for k in range(1, len(z)-1, 2):
        chord = np.interp(z[k], z[k-1:k+2:2], r[k-1:k+2:2])
        if abs(chord-r[k]) > .32:
            keep.add(k)
    for i, (height, radius) in enumerate(zip(z, r)):
        row, lining = [], []
        for j in range(count):
            angle = tau*j/count
            # Quiet hand-assembled variation. Fade to an exact circle at the
            # widest hoop and both collars, keeping the published envelope.
            weight = max(0, min(1, (182-radius)/5, i/4, (len(z)-1-i)/4))
            drift = .49*sin(3*angle+height*.011)+.22*cos(7*angle-height*.033)
            rise = .6*sin(3*angle+height*.009) + .26*sin(5*angle-height*.021)
            axis = UP*(height+weight*rise)
            radial = polar(angle)
            row.append(axis + radial*(radius + weight*drift - (i%2)*.49))
            if i in keep:
                lining.append(axis + radial*(radius + weight*drift - 1.38))
        outer.append(row)
        if lining:
            inner.append(lining)
            lining_rows.append(i)
    # Anchor both axes to the specified round envelope even when the peak
    # of the measured cubic falls between two hoops.
    scale = 184.5 / max(p.x for row in outer for p in row)
    body = Parts()
    body.add('Continuous lantern shell', outer + inner[::-1], closed=True)
    for p in body.vertices:
        p.x *= scale
        p.y *= scale
    obj = body.mesh('RicePaper', paper)
    mesh = obj.data
    rows = list(range(2*RIBS+1)) + lining_rows[::-1]
    for name, repeats in [('Grain', 6), ('Diffusion', 1)]:
        layer = mesh.uv_layers.new(name=name, do_init=False)
        coords = []
        for index, row in enumerate(rows):
            next_row = rows[(index+1) % len(rows)]
            low, high = row/(2*RIBS), next_row/(2*RIBS)
            if row == next_row:
                high += .0006 if row else -.0006
            for j in range(count):
                u0, u1 = j*PANELS/count, (j+1)*PANELS/count
                coords.extend([(u0, low*repeats), (u1, low*repeats), (u1, high*repeats), (u0, high*repeats)])
        layer.uv.foreach_set('vector', np.asarray(coords, dtype=np.float32).ravel())
    mesh.uv_layers.active_index = 0
    mesh.uv_layers[0].active_render = True
    return obj


def frame(steel, polymer, pearl, bulbs):
    steel.turn('Base hoop', [(74, 41), (76, 42), (76.8, 44), (76.8, 47), (75, 49),
                             (72, 48), (71.8, 43), (72.5, 41)], sides=64, closed=True)
    steel.turn('Cable gland', [(8, 34), (11, 36), (14, 43), (14, 51), (10, 52)])
    steel.turn('Mast', [(4.6, 49), (4.6, 1207)], origin=(0, 41, 0), sides=12)
    for i in range(3):
        ray = polar(pi/3 + tau*i/3)
        steel.wire(f'Spider {i+1}', [ray*d+UP*45 for d in (10, 74)], 2.2)
        steel.wire(f'Foot {i+1}', [ray*d + UP*h for d, h in (
            (74, 44), (96, 44), (99, 43.6), (101, 42.6), (103, 41), (151.8, 3.2))], 2.25, 12)
        polymer.turn(f'Foot cap {i+1}', [(1.2, 0), (2.5, .65), (2.9, 1.85), (2.92, 3.4), (2.35, 4.8)],
                     origin=ray*151.8, sides=12)
    # Two narrow rolled edges and a light wire yoke tension the top opening.
    for title, h, radius in [('Upper collar', 1212.2, 95), ('Lower collar', 47.1, 76.8)]:
        pearl.turn(title, [(radius+1.65*cos(tau*i/8), h+1.65*sin(tau*i/8)) for i in range(8)],
                   sides=64, closed=True)
    steel.wire('Crown yoke', [(-95, 0, 1212), (-40, 0, 1212), (-9, 40, 1205),
                              (9, 40, 1205), (40, 0, 1212), (95, 0, 1212)], 1.45)
    steel.wire('Mast seat', [(0, 0, 45), (0, 41, 45), (0, 41, 53)], 4.4, 12)
    for n, centre in enumerate(BULBS, 1):
        steel.wire(f'Lamp arm {n}', [(0, 41, centre-67), (0, 0, centre-67), (0, 0, centre-57)], 3.8, 12)
        polymer.turn(f'E14 holder {n}', [(8, -61), (13, -57), (14, -54), (14, -36), (15, -35),
                                       (15, -32), (14, -31), (14, -29), (13, -28)], (0, 0, centre), 20)
        bulbs.turn(f'Illustrative frosted LED {n}', [(9, -29), (10, -25), (14, -21), (19, -13),
                  (21.5, -6), (22, 0), (21, 6), (18.7, 12), (13, 18), (6.5, 21), (2, 22)], (0, 0, centre), 20)


def bezier(a, b, c, d, steps=14):
    return [Vector(a)*(1-t)**3 + Vector(b)*3*t*(1-t)**2 + Vector(c)*3*t*t*(1-t) + Vector(d)*t**3
            for t in np.linspace(0, 1, steps+1)]


def cable(polymer, steel):
    switch = (0, -135, 0)
    polymer.turn('Foot switch lower shell', [(25, 0), (28, .9), (29, 2.2), (29, 9.7), (28.4, 10.1),
                 (28.4, 10.8), (29, 11.1), (28.5, 15), (27, 16.8), (21, 17.5), (20, 17),
                 (20, 16), (18.7, 16), (18.7, 17.1), (17.4, 17.1), (17.4, 15), (15.8, 15)], switch, 40)
    polymer.turn('Foot switch button', [(16.2, 14), (16.2, 18.5), (15.6, 19.6), (14, 20.2), (3, 20.6)], switch, 40)
    # Store slack in a flat spiral. Both strain reliefs are part of the switch.
    for sign in (-1, 1):
        polymer.turn('Strain relief', [(4.2, 27), (4.1, 34), (3, 37)], (0, -135, 8), 12, axis=(sign, 0, 0))
    lead = bezier((0, 0, 36), (0, 0, 6), (-33, -10, 11), (-57, -38, 11))
    lead += bezier(lead[-1], (-98, -86, 11), (-75, -135, 10), (-34, -135, 8))[1:]
    tail = bezier((34, -135, 8), (86, -135, 2.7), (101, -75, 2.7), (101, 0, 2.7), 24)

    def length(points):
        return sum((b-a).length for a, b in zip(points, points[1:]))

    def spiral(angle):
        winding = []
        for t in np.linspace(0, angle, 119)[1:]:
            radius = 101-10*t/tau
            winding.append(Vector((radius*cos(t), radius*sin(t), 2.7)))
        tip = winding[-1]
        tangent = Vector((-sin(angle), cos(angle), 0))
        inward = UP.cross(tangent)
        # Lead enters the plug on its long axis, above the floor.
        origin = tip + tangent*18 + inward*17 + UP*4.4
        winding.extend(bezier(tip, tip+tangent*12, origin-inward*10, origin, 9)[1:])
        return winding, inward

    # Fit the last turn without folding the cable backwards at the plug.
    low, high = 1.8*tau, 2.6*tau
    budget = 1600 - length(lead)
    for _ in range(22):
        angle = (low+high)/2
        winding, inward = spiral(angle)
        if length(tail+winding) < budget:
            low = angle
        else:
            high = angle
    tail.extend(winding)
    polymer.wire('Lead to switch', lead, 2.65, 10)
    polymer.wire('Coiled power lead', tail, 2.65, 10)
    axis = UP.cross(inward)
    polymer.add('Plug grip', [[tail[-1] + x*inward + w*cos(tau*j/16)*axis + h*sin(tau*j/16)*UP
                              for j in range(16)] for x, w, h in (
        (-1, 3.3, 3.3), (6, 3.5, 3.5), (10, 6, 5), (16, 13, 6.4), (30, 15, 6.5),
        (31, 16, 7), (35, 16, 7), (36, 15, 6.4))])
    for sign in (-1, 1):
        steel.turn('Plug contact', [(1.9, 35), (1.9, 54), (1.45, 55)], tail[-1]+sign*axis*9.5, 10, axis=inward)
    return round(.001*(length(lead)+length(tail)), 5)


def build(request, material):
    bpy.context.scene['t3FloorLamp'] = 'hm-1277534002'
    shell = shade(request, material)
    steel, polymer, pearl, bulbs = Parts(), Parts(), Parts(), Parts()
    frame(steel, polymer, pearl, bulbs)
    cable_length = cable(polymer, steel)
    parts = [
        shell,
        steel.mesh('BlackSteel', finish('Satin black powder coat', (.017, .015, .014), .34)),
        polymer.mesh('SwitchAndCable', finish('Graphite PVC', (.011, .010, .010), .53)),
        pearl.mesh('Binding', finish('Paper binding', (.84, .795, .695), .78)),
        bulbs.mesh('OpalBulbs', finish('Frosted glass', (.87, .851, .792), .43)),
    ]
    return parts, {
        'recipe': 'hm-rice-paper-1277534002', 'version': 1, 'seed': SEED,
        'pleats': RIBS, 'panels': PANELS, 'feet': 3, 'cordLength': cable_length,
        'exampleBulbHeights': [h/1000 for h in BULBS], 'socket': 'E14',
        'lightOffset': [0, BULBS[1]/1000, 0],
    }
