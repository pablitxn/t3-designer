"""One SKLUM Kana 219117-616528, in metres with the front along -Y.

The listing specifies the envelope, leg and seat heights. The developed
pattern, foam sections, seam, finish and hidden brackets are estimates.
"""
import importlib.util
import math
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector


def material(name, color, roughness):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Roughness'].default_value = roughness
    return mat


def finishes(request, velvet):
    path = Path(__file__).with_name('current') / 'finishes.py'
    spec = importlib.util.spec_from_file_location('finishes', path)
    maps = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(maps)
    velvet.name = 'Kana · Fir green velvet'
    velvet.use_backface_culling = True
    shader = velvet.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Sheen Weight'].default_value = .24
    shader.inputs['Sheen Roughness'].default_value = .53
    shader.inputs['Sheen Tint'].default_value = (.30, .42, .385, 1)
    rgb = np.array([int(request['material']['baseColor'][i:i+2], 16)/255 for i in (1, 3, 5)])
    # Short, directional pile, with longer marks from brushing across the nap.
    u, v, noise = maps.field(384, 384, 616528)
    brush = noise(9, 4) + .58*noise(35, 7) + .37*noise(85, 17)
    lint = noise(360, 304, u + .003*noise(17, 26)) + .43*noise(248, 116)
    tone = 1 + .029*brush + .079*lint
    gloss = request['material']['roughness'] - .045*brush - .035*lint
    maps.finish(velvet, 'Kana_nap', request['id'], rgb*tone[:, :, None],
                maps.normal(lint, .134), gloss[::3, ::3])

    # The grain is printed on the steel rather than carved into it.
    steel = material('Kana · Natural wood print on steel', (.65, .42, .24), .39)
    u, v, noise = maps.field(256, 512, 219117)
    drift = u + .009*noise(6, 2) + .0018*noise(21, 4)
    line = 23*drift + .84*noise(7, 3, drift) + .26*noise(19, 5, drift)
    latewood = (.5 + .5*np.cos(math.tau*line))**6
    pores = noise(156, 17, drift) + .62*noise(222, 44, drift)
    tone = .043*noise(13, 3, drift) + .054*pores - .107*latewood*(.8 + .5*noise(137, 11))
    color = np.array([.85, .705, .536]) + tone[:, :, None]*[.76, .97, 1]
    maps.finish(steel, 'Kana_grain', request['id'], color)
    return steel, material('Kana · Graphite glides', (.012, .012, .014), .69)


def part(name, points, faces, mat, uv, flat=()):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    mesh.update()
    mesh.materials.append(mat)
    layer = mesh.uv_layers.new(name='Surface') if uv else None
    for face in mesh.polygons:
        face.use_smooth = face.index not in flat
        if layer:
            for loop in face.loop_indices:
                idx = mesh.loops[loop].vertex_index
                layer.data[loop].uv = uv(idx, face.index)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.vertex_groups.new(name=name).add(list(range(len(points))), 1, 'REPLACE')
    return obj


def cubic(a, b, c, d, t):
    s = 1 - t
    return s**3*a + 3*s*s*t*b + 3*s*t*t*c + t**3*d


def backrest(velvet):
    """Roll a closed, sewn pattern around the seat after shaping both faces."""
    points, faces, uv = [], [], []
    steps = 28
    cols = steps*2 + 1
    # Developed distance along the arc, height and thickness remain independent.
    # This keeps the nap upright, even where the wings turn through 90 degrees.
    def vertex(s, h, depth):
        angle = s / .242
        rise = (h-.413)/.377
        x = (.245-depth)*math.sin(angle)
        y = -.028 + .074*rise + (.208-depth)*math.cos(angle)
        points.append((x, y, h))
        uv.append((s/.205, (h+.78*depth)/.205))
        return len(points)-1

    def stitch(row, following, reverse=False):
        if reverse:
            row, following = following, row
        for a, b, c, d in zip(row, row[1:], following, following[1:]):
            faces.append(tuple(dict.fromkeys((a, b, d, c))))

    # From the rear panel through the two lips of the recessed top seam
    # to the softer, fuller return on the inside. Distances are in mm.
    rolls = [(0, 14), (1, 7.5), (3, 3.2), (5, 1.15), (7.5, .42),
             (8.5, .57), (9.3, 1.25), (10.1, .34), (11.4, 0), (14, .3),
             (18, 1.65), (22, 4.3), (26, 9.4), (29, 16), (31, 25), (32, 38)]
    top, bottom = [], []
    for depth, inset in rolls:
        hi, lo = [], []
        for i in range(-steps, steps+1):
            t = abs(i) / steps
            s = math.copysign(cubic(0, .215, .343, .387, t) - inset*.001*t, i)
            h = cubic(.790, .790, .685, .424, t) - .001*inset*(1-t**4)
            low = .413 + min(inset*.00038, .005) + .002*t**8
            if abs(i) == steps:
                tip = vertex(s, .418, depth*.001)
                hi.append(tip)
                lo.append(tip)
            else:
                hi.append(vertex(s, h, depth*.001))
                lo.append(vertex(s, low, depth*.001))
        if top:
            stitch(hi, top[-1])
            stitch(bottom[-1], lo)
        top.append(hi)
        bottom.append(lo)

    # Fill the panel with horizontal cuts. A single polygon would bridge the
    # arc. The inner face has a small lumbar swell above the seat.
    for side in (0, -1):
        previous = bottom[side]
        depth, inset = rolls[side]
        for k in range(1, 11):
            f = k/11
            row = []
            for i in range(cols):
                if i in (0, cols-1):
                    row.append(bottom[side][i])
                    continue
                t = abs(i-steps)/steps
                s = uv[top[side][i]][0]*.205
                h = (1-f)*points[bottom[side][i]][2] + f*points[top[side][i]][2]
                fullness = .009*math.sin(math.pi*f)**.75*(1.35-f) if side else 0
                row.append(vertex(s, h, depth*.001 + fullness*(1-t**5)))
            stitch(previous, row, reverse=not side)
            previous = row
        stitch(previous, top[side], reverse=not side)
    # Compensate for the foam roundover and recline at the extrema.
    width = max(x for x, _, _ in points)
    rear = max(y for _, y, _ in points)
    points = [(x*.245/width, y*.255/rear, h) for x, y, h in points]
    # A short raised topstitch follows the outside lip. Seat each thread
    # inside the roll at both ends so the needle holes read in grazing light.
    seam = top[2]
    for i, (a, b) in enumerate(zip(seam, seam[1:])):
        p, q = Vector(points[a]), Vector(points[b])
        across = Vector(points[top[3][i]]) - Vector(points[top[1][i]])
        tangent = (q-p).normalized()
        normal = across.cross(tangent).normalized()
        lateral = tangent.cross(normal)
        count = round((q-p).length/.0046)
        for k in range(count):
            center = p.lerp(q, (k+.5)/count)
            if center.z < .433:
                continue
            start = len(points)
            for delta in (-.0018*tangent, .0018*tangent, -.00025*lateral,
                          .00024*normal, .00025*lateral, -.0003*normal):
                points.append(tuple(center+delta))
                uv.append((uv[a][0] + delta.dot(tangent)/.205, uv[a][1] + delta.dot(lateral)/.205))
            for j in range(4):
                first, second = start+2+j, start+2+(j+1) % 4
                faces.extend([(start, second, first), (start+1, first, second)])
    return part('Wraparound back', points, faces, velvet, lambda idx, _: uv[idx])


def cushion(velvet):
    """A flatter seat pan beneath the foam and a broad rolled front edge."""
    path = []
    for i in range(17):
        t = i/17
        path.append((cubic(0, .167, .221, .221, t), cubic(-.255, -.255, -.248, -.080, t)))
    for i in range(20):
        t = i/20
        path.append((cubic(.221, .221, .216, 0, t), cubic(-.080, .063, .154, .154, t)))
    outline = path + [(0, .154)] + [(-x, y) for x, y in path[:0:-1]]
    n = len(outline)
    rings = [(.80, .414), (.90, .414), (.953, .415), (.982, .419),
             (.997, .426), (1, .433), (.994, .441), (.975, .448),
             (.94, .453), (.885, .456), (.81, .458), (.68, .4593),
             (.50, .46), (.32, .4596), (.15, .4587)]
    points, faces = [], [tuple(reversed(range(n)))]
    for j, (scale, height) in enumerate(rings):
        for i, (x, y) in enumerate(outline):
            # A shallow dish with a higher leading edge, under 46 cm in all poses.
            dip = .0032*(1-scale**3)*max(0, (y+.21)*scale/.37) if j > 6 else 0
            points.append((scale*x, -.043 + scale*(y+.043), height-dip))
            if j:
                a, b = (j-1)*n+i, (j-1)*n+(i+1) % n
                faces.append((a, b, b+n, a+n))
    tip = len(points)
    points.append((0, -.043, .4585))
    for i in range(n):
        faces.append((tip-n+i, tip-n+(i+1) % n, tip))

    def uv(idx, _):
        x, y, h = points[idx]
        # Feed extra cloth into the roll without flattening the leading edge.
        factor = 1 + .12*max(0, (.45-h)/.036)
        return x*factor/.205, (y+.043)*factor/.205
    return part('Seat pad', points, faces, velvet, uv, flat=(0,))


def foot(index, steel, rubber):
    """Level-cut coated tube, recessed mounting flange and a short plug."""
    sign = -1 if index % 2 == 0 else 1
    front = index < 2
    toe = Vector((sign*(.181 if front else .172), -.200 if front else .223))
    joint = Vector((sign*.137, -.149 if front else .099))
    n = 20
    def tube(name, mat, sections):
        points, faces = [], [tuple(reversed(range(n)))]
        for j, (height, radius) in enumerate(sections):
            center = toe.lerp(joint, height/.414)
            for i in range(n):
                theta = math.tau*i/n + math.atan2(-toe.y, -toe.x)
                points.append((center.x + radius*math.cos(theta), center.y + radius*math.sin(theta), height))
                if j:
                    a, b = (j-1)*n+i, (j-1)*n+(i+1) % n
                    faces.append((a, b, b+n, a+n))
        faces.append(tuple(range(len(points)-n, len(points))))
        def grain(idx, face):
            x, y, z = points[idx]
            if face in (0, len(faces)-1):
                return x/.095, y/.095
            u = 1 if idx % n == 0 and (face-1) % n == n-1 else (idx % n)/n
            return u + index*.21, z/.48 + index*.163
        return part(f'{name} {index+1}', points, faces, mat, grain if mat == steel else None,
                    flat=(0, len(faces)-1))
    pad = tube('Glide', rubber, [(0, .0058), (.0008, .0069), (.0038, .0071), (.0058, .0069)])
    leg = tube('Steel leg', steel, [(.0053, .0070), (.0057, .00765), (.007, .0077),
                                    (.400, .0144), (.407, .0147), (.412, .0142)])
    flange = tube('Socket', steel, [(.409, .015), (.410, .021), (.411, .023), (.4145, .023)])
    return leg, flange, pad


def batch(name, pieces):
    bpy.ops.object.select_all(action='DESELECT')
    for piece in pieces:
        piece.select_set(True)
    bpy.context.view_layer.objects.active = pieces[0]
    bpy.ops.object.join()
    pieces[0].name = pieces[0].data.name = name
    return pieces[0]


def build(request, velvet):
    steel, rubber = finishes(request, velvet)
    upholstery = batch('Kana · Upholstery', [backrest(velvet), cushion(velvet)])
    legs, sockets, pads = zip(*(foot(i, steel, rubber) for i in range(4)))
    frame = batch('Kana · Splayed legs', legs+sockets)
    glides = batch('Kana · Floor pads', pads)
    return [upholstery, frame, glides], {
        'recipe': 'sklum-kana', 'version': 1, 'sku': request['parameters']['sku'],
        'seatHeight': .46, 'legHeight': .42, 'legs': 4, 'glides': 4, 'packSize': 4,
    }
