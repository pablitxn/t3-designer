"""sweeek Cameron IBEDCAM140BCND, in metres with the foot toward web +Z.

The outer envelope and inner chest follow the specification. The upholstery
profile, exposed blade span, rear liner and linkage travel are photo estimates.
All moving groups have identity transforms at rest. The frame carries the
slats and sockets, while the two halves of each gas stay pivot independently.
"""
import importlib.util
import math
from pathlib import Path

from mathutils import Matrix, Vector
import bmesh
import bpy
import numpy as np


def finishes(cloth, request):
    path = Path(__file__).with_name('current') / 'finishes.py'
    spec = importlib.util.spec_from_file_location('finishes', path)
    maps = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(maps)

    def material(name, rgb, roughness, metallic=0):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        mat.diffuse_color = (*rgb, 1)
        shader = mat.node_tree.nodes.get('Principled BSDF')
        shader.inputs['Base Color'].default_value = mat.diffuse_color
        shader.inputs['Roughness'].default_value = roughness
        shader.inputs['Metallic'].default_value = metallic
        return mat

    # A 144 mm repeat of irregular open loops, flecks and finer flyaway fibres.
    # Warp the two yarn systems separately to avoid a regular dot pattern.
    u, v, noise = maps.field(384, 384, 140190)
    fibre = noise(371, 373)
    pile = noise(96, 93)
    loops = np.zeros_like(u)
    for x, y in ((u, v), (v, -u)):
        a = (x*39 + .27*noise(35, 38) + .09*pile) % 1 - .5
        b = (y*35 + .26*noise(39, 31) + .08*fibre) % 1 - .5
        r = np.hypot(a, b*.82)
        crest = np.exp(-((r - .275) / .123)**2)
        loops = np.maximum(loops, crest*(.70 + .30*noise(79, 81)))
    height = loops + .26*pile + .23*fibre
    yarn = 1 + .26*(height - height.mean()) + .055*noise(24, 21) + .04*fibre
    tint = np.array([int(request['material']['baseColor'][i:i+2], 16)/255 for i in (1, 3, 5)])
    cloth.name = 'Nude boucle'
    maps.finish(cloth, 'Boucle', request['id'], yarn[:, :, None]*tint, maps.normal(height, .83),
                (request['material']['roughness'] + .14*(1-yarn))[::3, ::3])
    shader = cloth.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Sheen Weight'].default_value = .11
    shader.inputs['Sheen Tint'].default_value = cloth.diffuse_color

    birch = material('Laminated slats', (.8, .68, .47), .53)
    u, v, n = maps.field(128, 256, 710)
    layers = u + .018*n(3, 2) + .003*n(10, 4)
    tone = .026*n(78, 4, layers) + .023*n(19, 3, layers) + .014*n(126, 111)
    maps.finish(birch, 'Laminate', request['id'], [.86, .745, .556] + tone[:, :, None])
    steel = material('Graphite powder coat', (.016, .017, .020), .45, .42)
    lining = material('Anthracite felt', (.014, .013, .015), .92)
    pins = material('Brushed fasteners', (.58, .50, .36), .32, .82)
    for mat in (cloth, birch, steel, lining, pins):
        mat.use_backface_culling = True
    return birch, steel, lining, pins


def xyz(point):
    x, y, z = point
    return Vector((x, -z, y))


def rounded(w, h, radius, steps=3):
    """Counterclockwise section, with a circular roll at each corner."""
    for quadrant, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for i in range(steps+1):
            t = math.pi/2*(quadrant+i/steps)
            yield (sx*(w/2-radius) + radius*math.cos(t), sy*(h/2-radius) + radius*math.sin(t))


class Batch:
    """Closed solids batched by finish and motion, with no per-slat draws."""
    def __init__(self, name, mat):
        self.name, self.mat = name, mat
        self.vertices, self.faces = [], []

    def sweep(self, sections):
        first = len(self.vertices)
        for i, section in enumerate(sections):
            ring = list(section)
            count = len(ring)
            start = len(self.vertices)
            self.vertices.extend(map(xyz, ring))
            if i:
                for j in range(count):
                    k = (j+1) % count
                    self.faces.append((start-count+j, start-count+k, start+k, start+j))
        self.faces += [tuple(reversed(range(first, first+count))), tuple(range(start, start+count))]

    def box(self, center, size, radius=0, taper=1):
        cx, cy, cz = center
        w, h, d = size
        section = list(rounded(w, d, radius, 2)) if radius else [
            (-w/2, -d/2), (w/2, -d/2), (w/2, d/2), (-w/2, d/2)]
        self.sweep([[(cx+x*scale, y, cz+z*scale) for x, z in section]
                    for y, scale in ((cy-h/2, taper), (cy+h/2, 1))])

    def rod(self, a, b, radius, n=10):
        start, end = Vector(a), Vector(b)
        axis = (end - start).normalized()
        u = axis.orthogonal().normalized()
        v = axis.cross(u)
        ring = [(u*math.cos(i*math.tau/n) + v*math.sin(i*math.tau/n))*radius for i in range(n)]
        self.sweep([[p+r for r in ring] for p in (start, end)])

    def object(self, tile=None):
        data = bpy.data.meshes.new(self.name)
        data.from_pydata(self.vertices, [], self.faces)
        bm = bmesh.new()
        bm.from_mesh(data)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        for edge in bm.edges:
            edge.smooth = edge.calc_face_angle() < .85
        bm.to_mesh(data)
        bm.free()
        data.update()
        for face in data.polygons:
            face.use_smooth = True
        if tile:
            layer = data.uv_layers.new(name='Metric')
            for face in data.polygons:
                axis = max(range(3), key=lambda i: abs(face.normal[i]))
                for loop in face.loop_indices:
                    x, y, z = data.vertices[data.loops[loop].vertex_index].co
                    # The blade grain runs across the bed. The cloth repeat
                    # stays metric on the front, back and rounded returns.
                    a, b = ((y, z), (x, z), (x, y))[axis]
                    if self.name == 'CameronSlats':
                        a, b = b, a
                    layer.data[loop].uv = (a/tile, b/tile)
        obj = bpy.data.objects.new(self.name, data)
        bpy.context.scene.collection.objects.link(obj)
        data.materials.append(self.mat)
        return obj


def upholstery(shell):
    # Front seam tucked inside the roll. The centre of the face is
    # slightly proud of both the seam and the tightly wrapped corners.
    profile = [(.010, -.040), (.003, -.038), (.000, -.032), (.000, .013),
               (.001, .020), (.004, .026), (.008, .030), (.011, .031),
               (.013, .029), (.015, .032), (.022, .035), (.050, .038), (.11, .040)]

    def arch(inset, depth):
        w = .7675-inset
        bottom, spring = .045+inset, .475
        yield -w, bottom, -.99+depth
        yield w, bottom, -.99+depth
        for i in range(65):
            t = math.pi*i/64
            yield w*math.cos(t), spring + (.545-inset)*math.sin(t), -.99+depth
    shell.sweep([list(arch(*step)) for step in profile])

    # The sides terminate behind a continuous foot panel. Leave 3 mm at
    # the outer end of the bed for the fabric pull to fall over the edge.
    for sign in (-1, 1):
        shell.sweep([[(sign*.73775 + x, .2025+y, z)
                      for x, y in rounded(.0595-2*inset, .315-2*inset, .014-inset, 5)]
                     for z, inset in ((-.953, .007), (-.949, .001), (-.940, 0),
                                      (.968, 0), (.976, .001), (.980, .006))])
    shell.sweep([[(x, .2025+y, z) for x, y in rounded(1.535-2*i, .315-2*i, .015-i, 6)]
                 for z, i in ((.980, .009), (.983, .003), (.989, .0005), (.998, 0),
                              (1.014, 0), (1.020, .001), (1.024, .004),
                              (1.0255, .009), (1.0265, .014))])


def slat_frame(frame, blades, rivets):
    for x in (-.680, 0, .680):
        frame.box((x, .298, .015), (.030, .030, 1.845), .002)
    for z in (-.9225, .9525):
        frame.box((0, .298, z), (1.39, .03, .03), .003)
        for x in (-.666, -.33, .33, .666):
            rivets.rod((x, .312, z), (x, .315, z), .005)
    for sign in (-1, 1):
        # The nominal 710 mm blades sit in paired sockets. Only the bowed
        # central portion between the socket shoulders is exposed.
        for row in range(12):
            z = .015 + (row-5.5)*.155
            sections = []
            for step in range(11):
                u = step/10
                y = .321 + .016*4*u*(1-u)
                sections.append([(sign*(.018 + .644*u), y+dy, z+dz)
                                 for dy, dz in rounded(.012, .052, .0018, 1)])
            blades.sweep(sections)
            for x in (.018, .662):
                frame.box((sign*x, .322, z), (.032, .018, .060), .004)
        # Mattress retention hoops at the head end.
        x = sign*.293
        path = [(x-.017, .31, -.931)] + [
            (x-.017*math.cos(i*math.pi/8), .37+.017*math.sin(i*math.pi/8), -.931)
            for i in range(9)] + [(x+.017, .31, -.931)]
        for a, b in zip(path, path[1:]):
            frame.rod(a, b, .0028, 8)
    rivets.rod((0, .298, .966), (0, .298, .969), .005)


def pull_tab(lining):
    """Unroll the webbing over the footboard, then let it hang vertically."""
    path = [(.302, .966), (.351, .969), (.364, .977), (.364, .998),
            (.364, 1.017), (.360, 1.026), (.345, 1.0285), (.272, 1.0285)]
    def ribbon(points):
        tab = Batch('CameronPull', lining)
        sections = []
        for i, (y, z) in enumerate(points):
            tangent = Vector(points[min(i+1, len(points)-1)]) - Vector(points[max(i-1, 0)])
            dy, dz = tangent.normalized() * .0015
            sections.append([(x, y+sign*dz, z-sign*dy)
                             for x, sign in ((-.016, -1), (-.016, 1), (.016, 1), (.016, -1))])
        tab.sweep(sections)
        return tab

    obj = ribbon(path).object()
    obj.shape_key_add(name='Wrapped')
    lengths = [math.dist(a, b) for a, b in zip(path, path[1:])]
    poses = [(4, [82, 48, 12, 0, -13, -65, -86]),
             (7, [35, 18, 0, -26, -60, -80, -89]),
             (10, [2, -3, -12, -29, -58, -75, -90]),
             (13, [-32, -47, -54, -63, -79, -90, -97]),
             (16, [-77, -84, -87, -89, -92, -90, -89])]
    for frame, angles in poses:
        points = [Vector(path[0])]
        for length, angle in zip(lengths, angles):
            a = math.radians(angle)
            points.append(points[-1] + length * Vector((math.sin(a), math.cos(a))))
        key = obj.shape_key_add(name=f'Unroll {frame}')
        for point, position in zip(key.data, ribbon(points).vertices):
            point.co = position
        for sample in (0, *(f for f, _ in poses)):
            key.value = float(sample == frame)
            key.keyframe_insert(data_path='value', frame=sample)
    return obj


def build(request, cloth):
    # Instances in an apartment can add the right mattress without relying on
    # a personal asset ID, its translated title or its authenticated file URL.
    bpy.context.scene['t3Bedding'] = 'cameron-140x190'
    birch, steel, lining, pins = finishes(cloth, request)
    shell, liner = Batch('CameronUpholstery', cloth), Batch('Chest', lining)
    base, frame = Batch('FeetAndCrossTie', steel), Batch('CameronDeck', steel)
    blades, rivets = Batch('CameronSlats', birch), Batch('FramePins', pins)
    upholstery(shell)
    slat_frame(frame, blades, rivets)
    liner.box((0, .075, .015), (1.416, .016, 1.932))
    base.box((0, .241, .015), (1.416, .025, .028), .002)
    for sign in (-1, 1):
        for z in (-.978, 1.002):
            base.box((.709*sign, .0225, z), (.065, .045, .030), .002, .84)
        # Keep the inside lining proud of the shell to avoid coplanar faces.
        liner.box((0, .210, .015+sign*.96575), (1.415, .254, .002))
        liner.box((sign*.709, .183, .015), (.003, .20, 1.930))
        base.box((sign*.692, .27, .015), (.031, .026, 1.906))
    parts = [shell.object(.144), liner.object(), base.object()]
    deck = [frame.object(), blades.object(.37), rivets.object()]
    parts.extend(deck)
    pull = pull_tab(lining)
    parts.append(pull)
    animate(parts, deck, pull)
    return parts, {'recipe': 'cameron-140-nude', 'version': 1, 'sku': request['parameters']['sku'],
                   'slats': 24, 'mattress': [1.40, 1.90], 'chest': [1.415, .20, 1.93],
                   'liftDegreesEstimated': 29}


def animate(parts, deck, pull):
    """Sample rigid motion around the side-link pins, without scaling the stays."""
    links, jacks = Batch('SwingArms', deck[0].data.materials[0]), Batch('GasTubes', deck[0].data.materials[0])
    pistons = Batch('PistonRods', deck[2].data.materials[0])
    lower = Vector((0, .14, -.69))
    rear = Vector((0, .298, -.89))
    front = Vector((0, .298, -.341))
    anchor = Vector((0, .302, .966))
    axis = (front-lower).normalized()
    for sign in (-1, 1):
        offset = Vector((sign*.659, 0, 0))
        links.rod(lower+offset, rear+offset, .012)
        for pin in (lower, rear):
            links.rod(pin+Vector((sign*.645, 0, 0)), pin+Vector((sign*.702, 0, 0)), .007)
        pistons.rod(lower+offset, lower+offset+axis*.35, .005)
        jacks.rod(front+offset, front+offset-axis*.335, .012)
        jacks.rod(front+offset-axis*.335, front+offset-axis*.325, .014)
        jacks.rod(front+Vector((sign*.645, 0, 0)), front+Vector((sign*.69, 0, 0)), .007)
    arm, tube, rod = links.object(), jacks.object(), pistons.object()
    parts.extend([arm, tube, rod])

    scene = bpy.context.scene
    scene.frame_start, scene.frame_end = 0, 36
    scene.render.fps = 24

    def turn(obj, angle, start, end):
        obj.rotation_euler.x = -angle
        obj.location = xyz(end) - Matrix.Rotation(-angle, 3, 'X') @ xyz(start)
        obj.keyframe_insert(data_path='rotation_euler')
        obj.keyframe_insert(data_path='location')

    def rotate(v, angle):
        return Matrix.Rotation(-angle, 3, 'X') @ v

    for frame in range(scene.frame_start, scene.frame_end+1):
        scene.frame_set(frame)
        t = .5 - .5*math.cos(math.pi*frame/36)
        lift = math.radians(29)*t
        swing = -math.radians(38)*t
        hinge = lower + rotate(rear-lower, swing)
        tip = hinge + rotate(front-rear, lift)
        reach = tip-lower
        tilt = math.atan2(reach.y, reach.z) - math.atan2(axis.y, axis.z) if t else 0
        if not .35 < reach.length < .685:
            raise ValueError('Gas stay outside travel')
        for part in deck:
            turn(part, lift, rear, hinge)
        pull.location = xyz(hinge + rotate(anchor-rear, lift) - anchor)
        pull.keyframe_insert(data_path='location')
        turn(arm, swing, lower, lower)
        turn(tube, tilt, front, tip)
        turn(rod, tilt, lower, lower)
    scene.frame_set(0)
