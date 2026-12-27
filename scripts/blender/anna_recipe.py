"""Søstrene Grene ANNA 516394-005. Pattern dimensions below are in millimetres.

The published envelope and seat dimensions constrain a photograph-based model.
The shell follows two bent cutting lines, with an eased rollover and two darts.
The supports have the photographed timber finish. The core is unspecified.
"""
import importlib.util
import math
from pathlib import Path

import numpy as np


def unit(v):
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


def spline(points, samples):
    """Cubic Hermite interpolation with shared tangents at each station."""
    knots = np.array(points, dtype=float)
    slopes = np.gradient(knots, axis=0)
    slopes[0, 1:] = 0  # Mirror plane at the centre of the back.
    k = np.minimum(samples.astype(int), len(knots) - 2)
    t = (samples - k)[:, None]
    return (knots[k] * (1-t)**2 * (1+2*t) + knots[k+1] * t**2 * (3-2*t)
            + slopes[k] * t * (1-t)**2 - slopes[k+1] * (1-t) * t**2)


class Surface:
    """Closed solids with one vertex group per detail and metric pattern UVs."""

    def __init__(self):
        self.points, self.uv, self.faces, self.groups = [], [], [], {}
        self.cuts, self.pile = [], []

    def cut(self, ring, face_offset, values):
        """A stitched pattern edge can have two UVs at one welded vertex."""
        self.cuts.append((len(self.faces)+face_offset, len(self.points)+ring, np.array(values)))

    def add(self, name, points, uv, faces):
        start = len(self.points)
        self.groups[name] = range(start, start + len(points))
        self.points.extend(points)
        self.uv.extend(uv)
        self.faces.extend(tuple(start + int(i) for i in face) for face in faces)

    def mesh(self, name, material):
        import bpy

        data = bpy.data.meshes.new(name)
        data.from_pydata(np.array(self.points) / 1000, [], self.faces)
        data.materials.append(material)
        data.polygons.foreach_set('use_smooth', [len(face) <= 4 for face in self.faces])
        data.update()
        if self.uv:
            coords = np.array(self.uv)
            indices = np.empty(len(data.loops), dtype=np.int32)
            data.loops.foreach_get('vertex_index', indices)
            for i, layer in enumerate(('UVMap', 'Contact')[:coords.shape[1]//2]):
                uv = coords[indices, 2*i:2*i+2]
                if i == 0:
                    for face, start, patch in self.cuts:
                        offset = data.polygons[face].loop_start
                        ids = indices[offset:] - start
                        use = (ids >= 0) & (ids < len(patch))
                        uv[offset:][use] = patch[ids[use]]
                if name == 'AnnaLegs':
                    # Split each grain wrap on the hidden, inward meridian.
                    for face in data.polygons:
                        loops = slice(face.loop_start, face.loop_start + face.loop_total)
                        u = uv[loops, 0]
                        if face.loop_total > 4:
                            # The end grain is cut across the shaft.
                            uv[loops] = np.array([self.points[i][:2] for i in indices[loops]]) / 80
                        elif np.ptp(u) > .5:
                            u[u < .5] += 1
                data.uv_layers.new(name=layer).data.foreach_set('uv', uv.ravel())
            data.uv_layers[0].active_render = True
        if self.pile:
            tint = data.color_attributes.new(name='Pile', type='BYTE_COLOR', domain='POINT')
            for pixel, level in zip(tint.data, self.pile, strict=True):
                pixel.color = (level, level, level, 1)
        obj = bpy.data.objects.new(name, data)
        bpy.context.scene.collection.objects.link(obj)
        for group, indices in self.groups.items():
            obj.vertex_groups.new(name=group).add(list(indices), 1, 'REPLACE')
        return obj


def bridge(faces, a, b):
    for i in range(len(a)):
        face = (a[i-1], a[i], b[i], b[i-1])
        faces.append(tuple(dict.fromkeys(face)))


def shell(cloth):
    # Centre to right arm. The lower seam tucks behind the pad. The upper
    # stations follow the shoulder, then turn down towards the front return.
    lower = [(0, 188, 417), (54, 186, 417), (103, 180, 417), (150, 169, 417),
             (191, 148, 418), (221, 117, 419), (237, 80, 421), (243, 44, 423),
             (246, 9, 425), (247, -21, 427), (248, -47, 428), (248, -68, 429),
             (248, -87, 430)]
    upper = [(0, 266, 794), (56, 263, 794), (110, 255, 793), (157, 241, 788),
             (193, 218, 780), (218, 185, 767), (232, 143, 749), (239, 96, 730),
             (243, 47, 715), (245, 0, 690), (247, -39, 655), (248, -67, 605),
             (248, -79, 549)]
    # Tighten the inside cover along two narrow vertical seam allowances.
    stations = np.sort(np.r_[np.linspace(0, 12, 31), 3.6 + np.array([-.13, -.05, -.018, .018, .05, .13])])
    low, high = (spline(line, stations) for line in (lower, upper))
    def mirror(line):
        return np.vstack((line[:0:-1] * [-1, 1, 1], line))
    t = np.array([0, .025, .064, .11, .16, .225, .31, .412, .53, .65, .76, .86, .93, .97, 1])[:, None, None]
    p = (1-t) * mirror(low) + t * mirror(high)
    # Swell is a function of height, not of the shortened rows near each
    # arm. This keeps the tangent continuous around the declining shoulder.
    drift = np.sin(math.pi * (p[:, :, 2]-395)/415)
    p[:, :, 0] += drift * 5 * (p[:, :, 0] / 250)**3
    p[:, :, 1] -= drift * 5 * (p[:, :, 1] / 245)**2
    # At seat height the centre of the inside face is 470 mm from the nose.
    p[:, :, 1] += 7.0 * np.exp(-((p[:, :, 2]-468)/65)**2) * (p[:, :, 1] / 197)**3
    rows, cols = p.shape[:2]
    h, w = rows-1, cols-1
    dv, du = np.gradient(p, t.ravel(), np.r_[-stations[:0:-1], stations], axis=(0, 1))
    normal = unit(np.cross(du, dv))
    seam = np.abs(np.r_[stations[:0:-1], stations][None, :] - 3.6)
    dart = np.exp(-(seam/.034)**2)
    crown = np.sin(math.pi * t[:, :, 0])
    crown = crown * np.clip((mirror(high)[:, 2]-520)/230, 0, 1)
    inner = 16 + 5.4*crown - 1.42*dart
    outer = 16 + 1.6*crown
    points = list((p + normal*inner[:, :, None]).reshape(-1, 3))
    points += list((p - normal*outer[:, :, None]).reshape(-1, 3))
    u = np.cumsum(np.linalg.norm(np.diff(p[6], axis=0), axis=1))
    u = np.r_[0., u] - u[len(u)//2-1]
    plane = np.stack(np.broadcast_arrays(u, p[:, :, 2]), axis=2)
    # A separate visibility coordinate keeps recesses out of the dye map.
    gap = p[:, :, 2] - (461 + 18 * (p[:, :, 0]/235)**2)
    visibility = (1 - .68*np.exp(-np.maximum(gap, 0)/19)) * (1-.42*dart)
    uv = [(s/320, z/320, a, .5) for (s, z), a in zip(plane.reshape(-1, 2), visibility.ravel())]
    uv += [(s/320, z/320, 1, .5) for s, z in plane.reshape(-1, 2)]
    # The nap of the pressed velvet changes direction approaching the roll.
    # These are fibre variations in the cutting pattern, independent of light.
    roll = np.clip((p[:, :, 2]-495) / 300, 0, 1)
    brushed = 1 - .43*roll**3 - .16*dart
    cloth.pile.extend(brushed.ravel())
    cloth.pile.extend((1 - .32*roll**6).ravel())
    back = rows*cols
    faces = []
    for j in range(h):
        for i in range(w):
            a = j*cols+i
            face = (a, a+1, a+1+cols, a+cols)
            faces.extend((face, tuple(k+back for k in reversed(face))))

    # Walk the cutting line once. Fan the bevel around the corners, keeping
    # the long inner and outer panels welded to the turned-over rim.
    outline = (list(range(w)) + [j*cols+w for j in range(h)]
               + list(range(back-1, h*cols, -1)) + [j*cols for j in range(h, 0, -1)])
    rim = p.reshape(-1, 3)[outline]
    along = unit(np.roll(rim, -1, axis=0) - rim)
    flat = plane.reshape(-1, 2)[outline]
    flat_along = unit(np.roll(flat, -1, axis=0) - flat)
    samples = []
    for i, k in enumerate(outline):
        n = normal.reshape(-1, 3)[k]
        corner = k in (0, w, back-1, back-cols)
        for f in (np.linspace(0, 1, 6) if corner else [.5]):
            tangent = unit((1-f)*along[i-1]+f*along[i])
            across = unit(np.cross(tangent, n))
            dx, dz = unit((1-f)*flat_along[i-1]+f*flat_along[i])
            samples.append((k, n, across, np.array([dz, -dx])))
    previous = [k for k, *_ in samples]
    # Distance out, distance towards the sitter, and ambient visibility.
    for out, inward, shade in [(6, 14.9, 1), (11.4, 11.6, 1), (14.8, 6, 1), (16, 0, 1),
                               (15.1, -6.1, 1), (12.2, -11.2, 1), (8.3, -14.1, 1),
                               (6.4, -14.7, .94), (5.5, -14.15, .55), (4.6, -15.36, .91),
                               (3, -15.9, 1)]:
        row, allowance = [], []
        for k, n, across, delta in samples:
            row.append(len(points))
            points.append(p.reshape(-1, 3)[k] + inward*n + out*across)
            j, i = divmod(k, cols)
            # Measure *around* the roll to avoid stretching the pile at
            # grazing angles. The two panels part at the outside seam.
            length = 16*math.atan2(out, inward) if out >= 5.5 else out
            s, z = (plane[j, i] + length * delta)/320
            if out == 5.5:
                allowance.append((plane[j, i] + out * delta)/320)
            a = 1 - (1-visibility[j, i])*max(0, inward/16)
            uv.append((s, z, a*shade, .5))
            pile = brushed[j, i] if inward > 0 else 1 - .32*roll[j, i]**6
            cloth.pile.append(shade * (.95 + (pile-.95)*abs(inward)/16))
        bridge(faces, row, previous)
        if allowance:
            cloth.cut(row[0], len(faces), allowance)
        previous = row
    bridge(faces, [k+back for k, *_ in samples], previous)
    xyz = np.array(points)
    # The upholstered bottom sweeps up at the tips and wraps under at
    # the rear corners instead of ending in a squared box.
    hem = np.clip((486 - xyz[:, 2])/70, 0, 1)
    xyz[:, 0] *= 1 - .043 * hem**2
    xyz[:, 2] += hem * (10 + 3*np.clip(-xyz[:, 1]/92, 0, 1))
    xyz[:, 0] *= 270 / xyz[:, 0].max()
    xyz[:, 1] += (282.5 - xyz[:, 1].max()) * np.clip((xyz[:, 2]-480)/300, 0, 1)
    xyz[:, 2] += (810 - xyz[:, 2].max()) * np.clip((xyz[:, 2]-480)/300, 0, 1)
    cloth.add('Continuous back and arms', xyz, uv, faces)


def pad_outline():
    """Rounded front corners and a narrower return into the padded shell."""
    spans = [
        [(0, -282.5), (142, -282.5), (234, -241), (234, -123)],
        [(234, -123), (234, -46), (235, 51), (212, 105)],
        [(212, 105), (188, 165), (120, 203), (0, 203)],
    ]
    half = []
    for control, steps in zip(spans, (20, 12, 16)):
        for t in np.arange(steps)/steps:
            half.append(np.array([(1-t)**3, 3*t*(1-t)**2, 3*t*t*(1-t), t**3]) @ control)
    return np.vstack((half, spans[-1][-1], np.array(half[:0:-1])*[-1, 1]))


def seat(cloth):
    outline = pad_outline()
    n = len(outline)
    points, uv, faces = [], [], []
    # The upper and lower patterns turn around the same waterfall edge.
    # Each ring is a radial fraction, a height, and an unfolded UV fraction.
    sections = [(.15, 409, -2.05), (.50, 409, -1.7), (.75, 409, -1.45),
                (.87, 410, -1.33), (.91, 411, -1.29), (.954, 415, -1.245),
                (.98, 421, -1.21), (.996, 431, -1.16), (1, 439, -1.125),
                (.995, 449, -1.08), (.979, 458, -1.04), (.95, 466, -1),
                (.906, 472, -.95), (.84, 477, -.88), (.74, 480, -.77),
                (.62, 481, -.64), (.48, 481, -.49), (.32, 481, -.32), (.16, 481, -.16)]
    for j, (r, z, cut) in enumerate(sections):
        x, y = (np.array([0, -43]) + r*(outline-[0, -43])).T
        a, b = x/234, (y+43)/237
        top = np.clip((z-410)/65, 0, 1)
        # A shallow transverse saddle and a drop into the back. The lower
        # pan stays straight between the four mounting points.
        height = z - .039*(y+21)
        height += top*(12*a*a - 10*b*b - 3*b + .68)
        height += (1-top)*12*a**4
        points.extend(zip(x, y, height))
        if j == 4:
            cloth.cut(j*n, len(faces)+n, -cut*(outline-[0, -43])/320)
        for (u, v), sy in zip(outline, y):
            contact = 1 - .64 * math.exp(-max(0, .991-r)*24) * np.clip((sy+150)/67, 0, 1)
            scale = r if j <= 4 else -cut
            uv.append((scale*u/320, scale*(v+43)/320, contact, .5))
            cloth.pile.append(1 - .57*top)
        if j:
            bridge(faces, range((j-1)*n, j*n), range(j*n, (j+1)*n))
    for j, direction, z in [(0, -1, 409.86), (len(sections)-1, 1, 482.54)]:
        center = len(points)
        points.append((0, -43, z))
        uv.append((0, 0, 1, .5))
        cloth.pile.append(.43 if direction > 0 else 1)
        for i in range(n):
            faces.append((center, j*n+i, j*n+(i+direction) % n))
    cloth.add('Waterfall cushion', points, uv, faces)


def base(wood, trim):
    # Web coordinates have the opposite depth sign. Each glide has a flat
    # floor contact and a shoulder wider than the toe of its leg.
    count = 24
    angles = np.arange(count)*math.tau/count

    def turn(target, name, center, rings, phase=0, cut=0):
        points, uv, faces = [], [], [tuple(reversed(range(count)))]
        for j, (z, radius) in enumerate(rings):
            x, y = center(z)
            for i, angle in enumerate(angles+phase):
                points.append((x + radius*math.cos(angle), y + radius*math.sin(angle), z))
                if target is wood:
                    uv.append((i/count, z/470 + cut*.237))
            if j:
                bridge(faces, range((j-1)*count, j*count), range(j*count, (j+1)*count))
        faces.append(tuple(range(len(points)-count, len(points))))
        target.add(name, points, uv, faces)

    for i, (side, end) in enumerate(((-1, -1), (1, -1), (-1, 1), (1, 1))):
        front = end < 0
        name = ('Front' if front else 'Rear') + (' L' if side < 0 else ' R')
        foot = np.array([side * (199 if front else 206), -227 if front else 207])
        mount = np.array([side * (138 if front else 143), -148 if front else 121])
        h = 409 if front else 398

        def axis(z):
            return foot + (mount-foot)*z/h

        turn(wood, name + ' leg', axis,
             [(7.6, 7.25), (7.95, 7.92), (9, 8.18), (h-2, 14.85), (h, 15)],
             math.atan2(-foot[1], -foot[0]), i)
        turn(trim, name + ' glide', axis,
             [(0, 5.2), (.4, 6.35), (1.8, 7.3), (6.6, 7.65), (7.8, 7.35)])
        turn(trim, name + ' socket', lambda z: mount,
             [(h-2, 15.1), (h-1, 16.7), (h+1, 17.5), (h+3, 26), (h+4, 27), (h+14, 27)])

    # A recessed dust cover under the foam hides the mounting plate.
    outline = pad_outline()[::2]
    n = len(outline)
    points, faces = [], []
    for j, (r, lift) in enumerate(((.804, 0), (.82, .6), (.83, 2), (.83, 8))):
        x, y = (np.array([0, -43]) + r*(outline-[0, -43])).T
        points.extend(zip(x, y, 406 - .039*(y+21) + lift))
        if j:
            bridge(faces, range((j-1)*n, j*n), range(j*n, (j+1)*n))
    faces.extend((tuple(reversed(range(n))), tuple(range(3*n, 4*n))))
    trim.add('Dust cover', points, [], faces)


def materials(cloth, request):
    import bpy

    path = Path(__file__).with_name('current') / 'finishes.py'
    spec = importlib.util.spec_from_file_location('finishes', path)
    maps = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(maps)
    owner = request['id']
    cloth.name = 'Pine Green velvet'
    cloth.use_backface_culling = True
    # One 32 cm cut. Low frequency changes in nap remain legible as the
    # fine directional pile filters down in the apartment walkthrough.
    u, v, noise = maps.field(512, 512, 516394)
    bend = u + .027*noise(4, 3) + .008*noise(9, 6) + .002*noise(36, 24)
    nap = .72*noise(9, 5, bend) + .43*noise(27, 16, bend) + .26*noise(69, 43, bend)
    lint = noise(506, 456) + .44*noise(262, 159)
    tuft = np.sin(math.tau*(208*u + .13*noise(87, 67))) * (.5+.4*noise(250, 93))
    swatch = request['material']['baseColor']
    dye = np.array([int(swatch[i:i+2], 16)/255 for i in (1, 3, 5)])
    tips = .057 + .042*nap + .067*lint + .016*tuft
    color = dye + tips[:, :, None] * [1.12, .98, 1]
    normal = maps.normal(.58*lint + .42*tuft + nap, .114)
    roughness = request['material']['roughness'] - .084*nap - .045*lint
    maps.finish(cloth, 'Anna_velvet', owner, color, normal, roughness[::2, ::2])
    tree = cloth.node_tree
    bsdf = tree.nodes.get('Principled BSDF')
    fibers = tree.nodes.new('ShaderNodeVertexColor')
    fibers.layer_name = 'Pile'
    fibers.location = (-820, 810)
    multiply = tree.nodes.new('ShaderNodeMix')
    multiply.data_type = 'RGBA'
    multiply.blend_type = 'MULTIPLY'
    multiply.inputs[0].default_value = 1
    multiply.location = (-470, 560)
    base_color = bsdf.inputs['Base Color']
    tree.links.new(base_color.links[0].from_socket, multiply.inputs[6])
    tree.links.new(fibers.outputs[0], multiply.inputs[7])
    tree.links.new(multiply.outputs[2], base_color)
    bsdf.inputs['Sheen Weight'].default_value = .17
    bsdf.inputs['Sheen Tint'].default_value = (.29, .375, .26, 1)
    bsdf.inputs['Sheen Roughness'].default_value = .58

    # Store only local contact visibility in a second UV set. A tiny ramp
    # interpolates the visibility independently of the continuous pile UVs.
    ramp = np.ones((4, 128, 3))
    ramp[:, :, 0] = np.linspace(0, 1, 128)
    lookup = tree.nodes.new('ShaderNodeTexImage')
    lookup.image = maps.texture('Anna_contact', ramp, owner, data=True)
    lookup.extension = 'EXTEND'
    lookup.location = (-850, -560)
    uv = tree.nodes.new('ShaderNodeUVMap')
    uv.uv_map, uv.location = 'Contact', (-1130, -560)
    tree.links.new(uv.outputs[0], lookup.inputs['Vector'])
    red = tree.nodes.new('ShaderNodeSeparateColor')
    red.location = (-475, -560)
    tree.links.new(lookup.outputs[0], red.inputs[0])
    output = tree.nodes.new('ShaderNodeGroup')
    output.node_tree = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    output.node_tree.interface.new_socket(name='Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    output.location = (-240, -560)
    tree.links.new(red.outputs[0], output.inputs['Occlusion'])

    wood = bpy.data.materials.new('Honey wood grain')
    wood.use_nodes = wood.use_backface_culling = True
    u, v, noise = maps.field(192, 512, 516395)
    grain = u + .013*noise(5, 2) + .005*noise(11, 3)
    fiber = noise(189, 29, grain) + .44*noise(96, 7, grain)
    rings = (.5 + .5*np.cos(math.tau*(21*grain + .31*noise(9, 2))))**4
    tone = .063*fiber + .038*noise(35, 3, grain) - .081*rings
    color = np.array([.742, .479, .283]) + tone[:, :, None]*[.78, .99, 1.04]
    maps.finish(wood, 'Anna_grain', owner, color, maps.normal(.65*fiber-rings, .047),
                (.40+.06*rings-.045*fiber)[::2, ::2])
    trim = bpy.data.materials.new('Charcoal glides and liner')
    trim.use_nodes = trim.use_backface_culling = True
    shader = trim.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (.018, .014, .012, 1)
    shader.inputs['Roughness'].default_value = .63
    return wood, trim


def build(request, material):
    velvet, wood, trim = Surface(), Surface(), Surface()
    shell(velvet)
    seat(velvet)
    base(wood, trim)
    grain, liner = materials(material, request)
    parts = [velvet.mesh('AnnaVelvet', material), wood.mesh('AnnaLegs', grain), trim.mesh('AnnaTrim', liner)]
    return parts, {'recipe': 'sostrene-grene-anna', 'version': 1, 'sku': '516394-005',
                   'seatHeight': .48, 'seatDepth': .47}
