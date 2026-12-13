"""Original prints and tabletop objects for the public apartment."""
import math

import bpy
import numpy as np

import create_current_assets as lib
from current_finishes import field, finish, normal


def _paper(name, wave):
    """Screen-print studies. The designs and paper grain are original."""
    width, height = (384, 480) if wave else (384, 544)
    u, v, noise = field(width, height, 841 if wave else 729)
    x, y = u - .5, (v - .5) * height / width
    color = np.full((height, width, 3), [.978, .924, .809])

    def ink(mask, shade):
        color[mask] = shade

    blue = (.063, .166, .65)
    charcoal = (.085, .106, .139)
    orange = (1, .313, .111)
    if wave:
        # A yellow sun over a sea of alternating cobalt and sky-blue waves.
        color[:] = (.706, .854, .984)
        ink((x - .151)**2 + (y - .258)**2 < .256**2, (1., .887, .115))
        for i in range(15):
            crest = .088 - .055*i + .094*np.sin(6.9*x + .31*i) + .026*np.sin(9*x - .4*i)
            ink(y < crest, (blue, (.951, .949, .855), (.098, .201, .723))[i % 3])
        ink((x + .283)**2 + (y - .375)**2 < .082**2, orange)
    else:
        # Interlocking stepped arches, with a small suspended vermilion disc.
        r = np.hypot(x + .093, np.maximum(y - .044, 0))
        ink((r < .363) & (y > -.476), blue)
        for i in range(6):
            ink((abs(r - (.332 - .05*i)) < .007) & (y > -.476), (.982, .904, .774))
        ink((x - .16)**2 + (y + .198)**2 < .279**2, orange)
        ink((x - .2)**2 + (y - .398)**2 < .139**2, orange)
        ink((abs(x + .033) < .416) & (y < -.476) & (y > -.535), charcoal)
        ink((x - .16)**2 + (y + .198)**2 < .104**2, (.996, .755, .258))

    fibre = noise(width, height)
    flecks = noise(102, 107)
    color *= (1 + .029*fibre + .016*flecks)[:, :, None]
    paper = lib.material(name, (.8, .8, .8), roughness=.65)
    finish(paper, name, lib.OWNER, color, normal(fibre[::2, ::2], .026))
    # A weak clear coat stands in for the front protector, without an
    # additional transparent sheet that could obscure the ink in WebGL.
    bsdf = next(n for n in paper.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Coat Weight'].default_value = .12
    bsdf.inputs['Coat Roughness'].default_value = .24


def _frame(width, height, depth, rail, wood):
    frame = 'oak' if wood else 'graphite'
    if not wood:
        lib.material(frame, (.014, .016, .019), roughness=.39)
    label = 'Orbit' if wood else 'Tide'
    _paper(label, not wood)
    # Cut four mitres through the moulding, mapping grain down each rail.
    for index in range(4):
        side = index % 2
        length, cross = (height, width) if side else (width, height)
        bar = lib.box('Mitred rail', (length, rail, depth), (0, 0, 0), frame, .0007)
        for vert in bar.data.vertices:
            if vert.co.z < 0:
                vert.co.x -= math.copysign(rail, vert.co.x)
            vert.co.z += (cross - rail) / 2
        bar.rotation_euler.y = index * math.pi / 2
        bar.location.z = height/2

    opening = (width - 2*rail, height - 2*rail)
    inset = .009 if wood else .002
    front = depth/2 - inset
    lib.box('Backing', (*opening, .002), (0, height/2, -depth/2 + .001), 'oak-dark', .0003)
    if wood:
        lib.material('mat board', (.893, .866, .776), roughness=.81)
        lib.box('Recessed mount', (*opening, .0016), (0, height/2, front - .001), 'mat board', .0003)
        opening = (.39, .49)
    sheet = lib.box('Print', (*opening, .00045), (0, height/2, front + .0001), label, 0)
    for loop in sheet.data.loops:
        point = sheet.data.vertices[loop.vertex_index].co
        sheet.data.uv_layers.active.data[loop.index].uv = (.5 + point.x/opening[0], .5 + point.z/opening[1])


def rodalm():
    _frame(.52, .72, .03, .012, True)


def fiskbo():
    _frame(.43, .53, .01, .016, False)


def _lathe(name, material, profile, *, closed=False, lobes=0, amplitude=0, lift=0):
    """Turn an outer wall, rolled lip and inner wall from a continuous profile."""
    n = 88
    points, faces = [], []
    for radius, z in profile:
        for i in range(n):
            a = math.tau*i/n
            scallop = math.cos(a * lobes + .25 * math.sin(3*a))
            r = radius * (1 + amplitude * scallop * min(1, radius / .035))
            points.append((r*math.cos(a), r*math.sin(a), z + lift * (z/.1)**2 * math.sin(3*a)))
    count = len(points)
    for j in range(len(profile) if closed else len(profile)-1):
        for i in range(n):
            a, b = n*j+i, n*j+(i+1)%n
            faces.append((a, b, (b+n)%count, (a+n)%count))
    if not closed:
        faces.extend((tuple(reversed(range(n))), tuple(range(count-n, count))))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    mesh.update()
    for p in mesh.polygons:
        p.use_smooth = len(p.vertices) == 4
    obj = bpy.data.objects.new(name, mesh)
    lib.scene.collection.objects.link(obj)
    lib.link_part(obj, name, material)


def varmblixt():
    """A lit amber diffuser. The surface glows without adding a light to the apartment."""
    glass = lib.material('Amber diffuser', (.92, .103, .008), roughness=.175)
    bsdf = next(n for n in glass.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Emission Color'].default_value = (1, .124, .008, 1)
    bsdf.inputs['Emission Strength'].default_value = .51
    bsdf.inputs['Coat Weight'].default_value = .48
    bsdf.inputs['Coat Roughness'].default_value = .12
    _lathe('Blown glass ring', 'Amber diffuser', [
        (.094+.056*math.cos(t), .057+.053*math.sin(t))
        for t in (i * math.tau/36 for i in range(36))
    ], closed=True)
    lib.material('Amber base', (.41, .037, .004), roughness=.32)
    _lathe('Hidden annular base', 'Amber base', [
        (.096,0), (.112,0), (.116,.002), (.117,.011), (.112,.016),
        (.079,.016), (.073,.009), (.074,.002), (.077,0)
    ], closed=True)


def konstrunda():
    """An asymmetric bowl with an undulating rim and polished, dark glass finish."""
    glass = lib.material('Obsidian', (.012, .015, .021), roughness=.153)
    bsdf = next(n for n in glass.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Coat Weight'].default_value = .62
    bsdf.inputs['Coat Roughness'].default_value = .084
    _lathe('Scalloped bowl', 'Obsidian', [
        (.036,.003), (.042,0), (.054,0), (.057,.003), (.062,.007),
        (.079,.013), (.098,.025), (.112,.041), (.121,.06), (.123,.076),
        (.122,.084), (.120,.087), (.116,.088), (.113,.086),
        (.112,.082), (.111,.061), (.10,.043), (.089,.033),
        (.073,.024), (.050,.019), (.028,.018),
    ], lobes=5, amplitude=.081, lift=.014)


def parlhagg():
    glaze = lib.material('Rose glaze', (.843, .404, .413), roughness=.212)
    _, _, noise = field(96, 96, 30637)
    grain = noise(86, 86)
    finish(glaze, 'Rose glaze', lib.OWNER, relief=normal(grain, .021), roughness=.218+.035*grain)
    _lathe('Bud vase', 'Rose glaze', [
        (.024,.003), (.027,.001), (.029,0), (.032,0), (.034,.003),
        (.036,.01), (.044,.021), (.049,.033), (.05,.046), (.048,.056),
        (.043,.065), (.034,.072), (.028,.075), (.029,.079),
        (.038,.088), (.041,.095), (.040,.103), (.035,.11),
        (.022,.116), (.017,.12), (.016,.125), (.016,.138),
        (.015,.14), (.013,.14), (.011,.138), (.011,.119),
        (.014,.113), (.029,.102), (.03,.098), (.029,.093),
        (.022,.086), (.018,.078), (.019,.073), (.025,.068),
        (.036,.059), (.042,.049), (.042,.036), (.036,.025),
        (.025,.016), (.015,.014),
    ])
