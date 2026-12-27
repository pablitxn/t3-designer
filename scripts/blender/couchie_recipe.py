"""Couchie Wine, modelled from the Single product views, in metres.

The two pads and the two loose corner cushions are the same cuts in every
configuration. The pads split the published 36 cm stack equally. The bends,
seam allowances, rail returns and fabric repeat are estimates from photos.
"""
import importlib.util
import math
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector


TILE = .216
RAIL_HALF_SPAN = .227


def finishes(cloth, request):
    path = Path(__file__).with_name('current') / 'finishes.py'
    spec = importlib.util.spec_from_file_location('finishes', path)
    maps = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(maps)
    # The arm end has about 32 wales across it. Keep the grooves in the
    # normal map so that the texture filters down to velvet at room scale.
    u, v, noise = maps.field(320, 256, 52495)
    nap = noise(32, 7)
    lint = noise(314, 244)
    phase = 20 * u + .027 * nap + .012 * noise(5, 6)
    pile = (.5 + .5 * np.cos(math.tau * phase)) ** .38
    dye = .69 + .40 * pile + .063 * nap + .057 * noise(7, 5) + .19 * lint
    rgb = np.array([int(request['material']['baseColor'][i:i+2], 16) / 255 for i in (1, 3, 5)])
    cloth.name = 'Wine ribbed velour'
    cloth.use_backface_culling = True
    rough = request['material']['roughness'] + .06 - .095 * pile - .061 * nap - .045 * lint
    maps.finish(cloth, 'Wine', request['id'], rgb * dye[:, :, None],
                maps.normal(pile + .11 * lint, .63), rough[::2, ::2])
    bsdf = next(n for n in cloth.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Sheen Weight'].default_value = .09
    bsdf.inputs['Sheen Tint'].default_value = cloth.diffuse_color
    steel = bpy.data.materials.new('Bent stainless steel')
    steel.use_nodes = True
    steel.use_backface_culling = True
    shader = steel.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (.71, .69, .66, 1)
    shader.inputs['Metallic'].default_value = .81
    shader.inputs['Roughness'].default_value = .218
    return steel


def xyz(point):
    x, y, z = point
    return Vector((x, -z, y))


def piece(mesh):
    obj = bpy.data.objects.new(mesh.name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    # Keep one named vertex group per removable part in the editable file.
    obj.vertex_groups.new(name=mesh.name).add(list(range(len(mesh.vertices))), 1, 'REPLACE')
    return obj


def samples(half, radius, count):
    """Concentrate loops at the rolled edge and the sewn return."""
    shoulder = half - radius
    edge = [shoulder + radius * k for k in (.45, .78, 1)]
    return [-t for t in reversed(edge)] + list(np.linspace(-shoulder, shoulder, count + 1)) + edge


def atlas(panel, axis, high, xyz01):
    """Unfold all six panels in one quadrant, with gutters for mipmaps."""
    x, y, z = xyz01
    if panel < 2:
        # Two broad faces, two long edges and a shared row for the ends.
        u, v = ((.5 * (high + .96*z), .92 + .06*y),
                (.98*x, .37*high + .35*z), (.98*x, .74 + .09*high + .07*y))[axis]
    else:
        # The four long faces of a bolster have equal width.
        u, v = ((.8 + .18*z, .25*high + .23*y),
                (.78*x, .25*high + .23*z), (.78*x, .50 + .25*high + .23*y))[axis]
    return (panel % 2 + .01 + u) / 2, (panel // 2 + .01 + v) / 2


def cover(name, axes, radius, shape, uv, place, panel):
    """Tailor six panels on a common closed grid, splitting only the UVs.

    The deformers work on the unbent cutting pattern. Bending after mapping
    keeps the ribs parallel along the length of the arms and across the back.
    """
    core = [axis[-1] - radius for axis in axes]
    points, faces, coords, occlusion, vertices = [], [], [], [], {}

    def vertex(index):
        key = tuple(index)
        if key not in vertices:
            p = [axis[i] for axis, i in zip(axes, index)]
            center = [max(-r, min(r, t)) for r, t in zip(core, p)]
            length = math.dist(center, p)
            rounded = [a + radius * (b - a) / length for a, b in zip(center, p)]
            vertices[key] = len(points)
            points.append(xyz(place(*shape(*rounded))))
        return vertices[key]

    for axis in range(3):
        u, v = (axis + 1) % 3, (axis + 2) % 3
        for side in (0, len(axes[axis]) - 1):
            for i in range(len(axes[u]) - 1):
                for j in range(len(axes[v]) - 1):
                    quad = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                    if not side:
                        quad.reverse()
                    face = []
                    for a, b in quad:
                        idx = [0, 0, 0]
                        idx[axis], idx[u], idx[v] = side, a, b
                        face.append(vertex(idx))
                        x, y, z = (grid[k] for grid, k in zip(axes, idx))
                        s, t = uv(axis, x, y, z)
                        coords.extend((s / TILE, t / TILE))
                        normalized = [.5 + p / (2 * grid[-1]) for p, grid in zip((x, y, z), axes)]
                        occlusion.extend(atlas(panel, axis, int(bool(side)), normalized))
                    faces.append(face)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    # Each mirrored pattern has the opposite winding. Fix the complete shell
    # before export, keeping the per-loop UVs attached to their own vertices.
    mesh.uv_layers.new(name='UVMap').data.foreach_set('uv', coords)
    mesh.uv_layers.new(name='Occlusion').data.foreach_set('uv', occlusion)
    mesh.uv_layers[0].active_render = True
    mesh.polygons.foreach_set('use_smooth', [True] * len(faces))
    mesh.update()
    return piece(mesh)


def pose(x=0, y=0, z=0, turn=0):
    c, s = math.cos(turn), math.sin(turn)
    return lambda u, v, w: (x + u * c + w * s, y + v, z + w * c - u * s)


def pad(place, seed, rails):
    half, radius = .995, .025
    xs, zs = samples(half, radius, 24), samples(.495, radius, 14)
    # Sample both pressure lines even where the loose foam would normally
    # use a coarser grid. In the open pose one rail moves to a long edge.
    for nx, nz, center in rails:
        grid = zs if nx else xs
        for foot in (center - RAIL_HALF_SPAN, center + RAIL_HALF_SPAN):
            grid[:] = [t for t in grid if abs(t - foot) > .052]
            grid.extend(foot + t for t in (-.039, -.012, 0, .012, .039))
    axes = sorted(xs), samples(.09, radius, 5), sorted(zs)

    def shape(x, h, z):
        # A taut boxed cover. The front and side panels bow out just below
        # the crown. Leave the underside flat and settle the top near its hem.
        a, b, t = x / half, z / .495, h / .09
        waviness = math.sin(11 * x + 7 * z + seed) + .47 * math.sin(36 * x - 19 * z)
        hem = max(abs(a) ** 14, abs(b) ** 9)
        crown = -.003 * hem - .0006 * (1.45 - waviness)
        fullness = (1 - t * t) * (.004 + .00065 * waviness)
        ripple = .0013 * math.sin(18 * x + 3 * z + seed) * (1 - abs(t)) * b**10
        x, z = x + a * fullness, z + b * fullness
        y = .09 + h + max(0, t) * crown + ripple
        for nx, nz, center in rails:
            length = nx * x + nz * z
            edge = 1 if nx else .5
            if length < edge - .24:
                continue
            distance = abs((z if nx else x) - center) - RAIL_HALF_SPAN
            press = math.exp(-(distance / .030)**2)
            inset = max(0, length - edge + .035) * .46 * press
            x, z = x - nx * inset, z - nz * inset
            if seed == 1 or nz:
                lift = min(1, max(0, (length - edge + .24) / .04)) * press
                y += .016 * lift * max(0, -t)**3
        return x, y, z

    def uv(axis, x, h, z):
        u, v = ((z, h), (x, z), (h, x))[axis]
        return u + seed, v

    return cover('Mattress ' + str(seed), axes, radius, shape, uv, place, seed - 1)


def bolster(place, side):
    # Sweep a single bent cushion around each corner. The inner radius is
    # compressed where the two wings meet, while the outside stays rounded.
    radius = .211
    half = .604 + math.pi * radius / 4
    turn = math.pi * radius / 4
    along = [v for v in samples(half, .041, 40) if abs(v) > turn + .012]
    axes = sorted(along + list(np.linspace(-turn, turn, 19))), samples(.165, .041, 10), samples(.166, .041, 10)

    def shape(s, h, q):
        a, b = h / .165, q / .166
        end = half - abs(s)
        fold = math.exp(-((end - .055) / .021) ** 2)
        seam = math.exp(-end / .085)
        roll = math.sin(10 * s + side) + .48 * math.sin(24 * s + .7)
        wrinkle = math.sin(48 * s + 9 * q + side) + .45 * math.sin(83 * s - 19 * h)
        # Loose foam settles on the mattress. Pull in the corners just behind
        # the seam and gather the end panels into a slightly irregular box.
        q += b * ((1 - a * a) * (.019 + .005 * roll) - .006 * fold + .0028 * wrinkle)
        q += seam * (.006 * math.sin(21 * h + side) + .003 * math.sin(44 * h + 26 * s))
        q += .005 * b * math.sin(22 * h + 7 * s)
        h += a * (1 - b * b) * (.009 + .004 * roll) - abs(a) * .0035 * fold
        h += .0038 * a * roll + .0013 * wrinkle * (a + b) + .003 * math.sin(7 * s - 5 * q)
        h += seam * (.008 * math.cos(31 * q + side) + .004 * a * math.sin(67 * q + 21 * s))
        height = max(-.002, h + .170)
        if s < -turn:
            x, z = .604 + s + turn, -.314 + q
        elif s > turn:
            x, z = .815 - q, -.103 + s - turn
        else:
            t = (s + turn) / radius
            # The outside of the bend is boxier than the inside fold.
            power = 2 + 5 * max(0, (.10 - q) / .285)
            sx, cz = max(0, math.sin(t)), max(0, math.cos(t))
            r = (radius - q) / (sx**power + cz**power) ** (1 / power)
            x, z = .604 + r * sx, -.103 - r * cz
        # The outer face settles against the rail. Limit its bulge smoothly
        # to leave the full return visible with one or two pads below it.
        if x > .962:
            x = .962 + .0235 * math.tanh((x - .962) / .0235)
        return side * x, height, z * .983

    def uv(axis, s, h, q):
        # Ribs turn from horizontal on the inside to vertical on the outer
        # boxing. Allow for the longer outside arc on the unrolled pattern.
        if axis == 2 and q < 0:
            return s + 1.1 * min(turn, max(-turn, s)), h
        return ((q, h), (q, s), (h, s))[axis]

    obj = cover('Left arm' if side < 0 else 'Right arm', axes, .041, shape, uv, place, 2 if side < 0 else 3)
    if side == -1:
        obj.data.flip_normals()
    return obj


def retainer(place, side):
    """Continuous stainless rod with radiused corners and tucked feet."""
    x, w, top, bend = .9925, RAIL_HALF_SPAN, .443, .036
    path = [(side * .805, .0075, -w)]
    for sign in (-1, 1):
        feet, arch = [], []
        for i in range(8):
            angle = i * math.pi / 14
            offset, rise = bend * math.sin(angle), bend * (1 - math.cos(angle))
            feet.append((side * (x - bend + offset), .0075 + rise, sign * w))
            arch.append((side * x, top - bend + offset, sign * (w - rise)))
        path += feet + arch if sign < 0 else list(reversed(feet + arch))
    path.append((side * .805, .0075, w))
    line = [xyz(place(*p)) for p in path]
    points, faces = [], []
    count = 12
    normal = Vector((0, 0, 1))
    for i, point in enumerate(line):
        tangent = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized()
        normal = (normal - tangent * normal.dot(tangent)).normalized()
        other = tangent.cross(normal)
        for j in range(count):
            angle = j * math.tau / count
            points.append(point + .0075 * (math.cos(angle)*normal + math.sin(angle)*other))
            if i:
                a, b = (i-1)*count + j, (i-1)*count + (j+1) % count
                faces.append((a, b, b + count, a + count))
    faces += [list(reversed(range(count))), list(range(len(points) - count, len(points)))]
    mesh = bpy.data.meshes.new('Left rail' if side < 0 else 'Right rail')
    mesh.from_pydata(points, [], faces)
    mesh.polygons.foreach_set('use_smooth', [True] * (len(faces) - 2) + [False, False])
    mesh.update()
    return piece(mesh)


def batch(name, parts, material):
    """Keep the original disconnected shells but draw once per finish."""
    bpy.ops.object.select_all(action='DESELECT')
    for part in parts:
        part.select_set(True)
    result = parts[0]
    bpy.context.view_layer.objects.active = result
    bpy.ops.object.join()
    result.name = result.data.name = name
    result.data.materials.append(material)
    return result


def bake_contacts(obj, cloth, has_arms):
    """Bake only short-range ambient visibility. Never shade the dye map."""
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 1
    scene.cycles.seed = 52495
    size = 768 if has_arms else 512
    image = bpy.data.images.new('Couchie contact', width=size, height=size, alpha=False)
    image.colorspace_settings.name = 'Non-Color'
    tree = cloth.node_tree
    target = tree.nodes.new('ShaderNodeTexImage')
    target.image = image
    target.location = (-850, -560)
    ambient = tree.nodes.new('ShaderNodeAmbientOcclusion')
    ambient.samples = 32
    ambient.inputs['Distance'].default_value = .18
    emission = tree.nodes.new('ShaderNodeEmission')
    output = tree.nodes.get('Material Output').inputs['Surface']
    original = output.links[0].from_socket
    tree.links.new(ambient.outputs['AO'], emission.inputs['Color'])
    tree.links.new(emission.outputs[0], output)
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    tree.nodes.active = target
    bpy.ops.object.bake(type='EMIT', target='IMAGE_TEXTURES', uv_layer='Occlusion',
                        margin=3, margin_type='EXTEND', use_clear=True)
    tree.links.new(original, output)
    tree.nodes.remove(emission)
    tree.nodes.remove(ambient)
    # Filter sampling noise before quantizing a single visibility channel.
    rgba = np.empty((size, size, 4), dtype=np.float32)
    image.pixels.foreach_get(rgba.ravel())
    values = rgba[:, :, 0]
    for axis in (0, 1, 0, 1):
        values = (2 * values + np.roll(values, 1, axis) + np.roll(values, -1, axis)) / 4
    rgba[:, :, 0] = .19 + .81 * values
    rgba[:, :, 1:] = 1
    image.pixels.foreach_set(rgba.ravel())
    image.pack()
    uv = tree.nodes.new('ShaderNodeUVMap')
    uv.uv_map, uv.location = 'Occlusion', (-1130, -560)
    tree.links.new(uv.outputs[0], target.inputs['Vector'])
    channels = tree.nodes.new('ShaderNodeSeparateColor')
    channels.location = (-480, -560)
    tree.links.new(target.outputs['Color'], channels.inputs[0])
    gltf = tree.nodes.new('ShaderNodeGroup')
    gltf.node_tree = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    gltf.node_tree.interface.new_socket(name='Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    gltf.location = (-240, -560)
    tree.links.new(channels.outputs[0], gltf.inputs['Occlusion'])
    obj.data.uv_layers[0].active_render = True


def build(request, cloth):
    mode = request['parameters']['mode']
    steel = finishes(cloth, request)
    spread = mode in ('lounge', 'double')
    pair = [(-1, 0, 0), (1, 0, 0)] if mode == 'sofa' else []
    soft = [pad(pose(z=-.5 if spread else 0), 1, [(1, 0, 0)] if mode == 'lounge' else pair),
            pad(pose(y=0 if spread else .18, z=.5 if spread else 0), 2,
                [(0, 1, -.5)] if mode == 'lounge' else pair)]
    bars = []
    for side in (-1, 1) if mode in ('sofa', 'lounge') else ():
        # In the open photograph the left cushion turns onto the long edge
        # of the front mattress. The other remains on the far right corner.
        if spread:
            transform = dict(z=-.5) if side > 0 else dict(x=-.5, turn=math.pi / 2)
        else:
            transform = {}
        soft.append(bolster(pose(y=.18 if spread else .36, **transform), side))
        bars.append(retainer(pose(**transform), side))

    parts = [batch('Upholstery', soft, cloth)]
    if bars:
        parts.append(batch('Retainers', bars, steel))
    # Bake the measured envelope into the vertices. The origin remains on
    # the floor, centred between the outer faces, in every configuration.
    coords = np.array([v.co[:] for obj in parts for v in obj.data.vertices])
    low, high = coords.min(axis=0), coords.max(axis=0)
    origin = (low + high) / 2
    origin[2] = low[2]
    width, height, depth = request['dimensions']
    scale = np.array([width, depth, height]) / (high - low)
    for obj in parts:
        for v in obj.data.vertices:
            v.co = (v.co[:] - origin) * scale
        obj.data.update()
    bake_contacts(parts[0], cloth, bool(bars))
    return parts, {'recipe': 'couchie-wine', 'version': 1, 'mode': mode,
                   'mattresses': 2, 'cornerCushions': len(bars), 'retainers': len(bars)}
