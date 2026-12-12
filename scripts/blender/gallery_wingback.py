"""Independent wingback study for the gallery. The arm contours, grain,
button tension and seat compression are inferred from the archived draft.
"""
import math

import bmesh
import bpy
from mathutils import Vector


def build(api):
    """Build the upholstered chair using the generator's shared finish palette."""

    def skin(name, sections, finish='tweed', loop=False):
        """Stitch successive cross sections, keeping folds continuous across joins."""
        count = len(sections[0])
        points = [api['app_loc'](p) for ring in sections for p in ring]
        faces = []
        for i in range(len(sections) if loop else len(sections) - 1):
            a, b = i * count, ((i + 1) % len(sections)) * count
            for j in range(count):
                k = (j + 1) % count
                faces.append((a + j, a + k, b + k, b + j))
        if not loop:
            faces.extend((tuple(reversed(range(count))), tuple(range(len(points) - count, len(points)))))
        data = bpy.data.meshes.new(name)
        data.from_pydata(points, [], faces)
        # Mirrored side panels and turned legs share the same construction.
        bm = bmesh.new()
        bm.from_mesh(data)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        bm.to_mesh(data)
        bm.free()
        data.update()
        for face in data.polygons:
            face.use_smooth = True
        if finish in ('tweed', 'oak-dark'):
            uv = data.uv_layers.new(name='UVMap')
            tile = .16 if finish == 'tweed' else .625
            for face in data.polygons:
                major = max(range(3), key=lambda k: abs(face.normal[k]))
                for li in face.loop_indices:
                    x, y, z = data.vertices[data.loops[li].vertex_index].co
                    u, v = ((y, z), (x, z), (x, y))[major]
                    uv.data[li].uv = (u / tile, v / tile)
        obj = bpy.data.objects.new(name, data)
        api['scene'].collection.objects.link(obj)
        return api['link_part'](obj, name, finish)

    def cord(name, path, normal, radius=.0026, loop=False):
        rings = []
        for i, point in enumerate(path):
            before = path[i - 1] if i or loop else point
            after = path[(i + 1) % len(path)] if i + 1 < len(path) or loop else point
            tangent = (Vector(after) - Vector(before)).normalized()
            u = tangent.cross(normal).normalized()
            v = u.cross(tangent)
            rings.append([Vector(point) + radius * (math.cos(a) * u + math.sin(a) * v)
                          for a in angles(6)])
        skin(name, rings, 'welt', loop)

    def angles(n):
        return (i * math.tau / n for i in range(n))

    # The legs splay from under the apron. Each tenon and rubber pad meets
    # the next section, with a small shoulder visible below the upholstery.
    for sx in (-1, 1):
        for sz in (-1, 1):
            def leg_ring(y, r):
                x, z = sx * (.292 - y * .118), sz * (.343 - y * .162) + .014
                return [(x + r * math.cos(a), y, z + r * math.sin(a)) for a in angles(16)]
            skin('Floor glide', [leg_ring(0, .013), leg_ring(.002, .015), leg_ring(.007, .015)], 'rubber')
            skin('Splayed stained leg', [leg_ring(h, r) for h, r in (
                (.006, .015), (.008, .016), (.147, .024), (.155, .025),
                (.159, .026), (.160, .029), (.165, .029), (.190, .028))], 'oak-dark')

    def cushion_ring(y, a, b, center, crown=0):
        # Equal samples on straight sections and radiused corners let the
        # cushion bulge between seams without waviness at the corners.
        corners = []
        radius = min(a, b) * .165
        for i, (sx, sz) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
            for j in range(6):
                t = (i + j / 5) * math.pi / 2
                corners.append(((a - radius) * sx + radius * math.cos(t),
                                (b - radius) * sz + radius * math.sin(t)))
            for j in range(1, 7):
                slide = 1 - 2 * j / 7
                corners.append((sx * (a - radius) * slide, sz * b)
                               if i % 2 == 0 else (sx * a, sz * (b - radius) * slide))
        return [(x, y + crown * (1 - (x / a) ** 2), z + center) for x, z in corners]

    apron = [cushion_ring(y, x, z, .045) for y, x, z in (
        (.161, .281, .388), (.164, .295, .402), (.173, .305, .412),
        (.193, .309, .417), (.247, .312, .419), (.314, .310, .417),
        (.330, .305, .413), (.336, .298, .408), (.339, .282, .394))]
    skin('Low wrapped apron', apron)
    cord('Apron seam', apron[2], (0, 1, 0), .0021, True)

    # The usable seat sits between the arm rolls. The wider outer cushion
    # tucks below them, as in the draft. The seat extends 54 cm front to back.
    seat = [cushion_ring(y, x, z, .210, rise) for y, x, z, rise in (
        (.329, .261, .240, 0), (.334, .278, .256, 0), (.344, .285, .264, 0),
        (.350, .287, .265, .001), (.357, .290, .268, .001), (.381, .294, .270, .002),
        (.406, .293, .269, .002), (.420, .289, .265, .003), (.425, .287, .264, .003),
        (.431, .282, .259, .004), (.439, .269, .248, .004), (.445, .243, .227, .004),
        (.447, .198, .181, .003), (.446, .143, .131, 0), (.443, .082, .076, 0),
        (.442, .041, .039, 0))]
    skin('Crowned loose cushion', seat)
    for section in (3, 8):
        cord('Cushion piping', seat[section], (0, 1, 0), .003, True)

    # A shallow draw around each button gathers into four short diagonal folds.
    # Keep the sampling dense across the tuft band and sparse behind the chair.
    buttons = [-.20, -.10, 0, .10, .20]
    button_y = .707

    def front(x, y):
        z = -.055 - .378 * (y - .45) - .020 * ((y - .65) / .35) ** 2
        z += .023 * (x / .26) ** 2 + .010 * math.exp(-((y - .505) / .066) ** 2)
        for i, bx in enumerate(buttons):
            dx, dy = x - bx, y - button_y
            pull = (dx / .034) ** 2 + (dy / .049) ** 2
            z -= .034 * math.exp(-pull) + .004 * math.exp(-pull * .23)
            for slope in (-1, 1):
                fold = dx + slope * dy * (.58 + .04 * math.cos(i * 3 + slope))
                z -= .004 * math.exp(-((fold / .008) ** 2 + .46 * pull))
        return z

    def back_ring(y, scale, retreat=0):
        half = .260 * scale
        # The curved rear shell runs down to the apron, behind the cushion.
        rear = max(-.480, -.358 - .202 * (y - .30)) + .060 * (1 - scale)
        rim = front(half, y) - retreat
        shape = [(x, y, front(x, y) - retreat) for x in
                 (half * i / 26 for i in range(-26, 27))]
        side = [(.012, rim - .001), (.024, rim - .008), (.034, rim - .022),
                (.042, rim - .047), (.044, (rim + rear) / 2), (.043, rear + .039),
                (.038, rear + .021), (.024, rear + .010), (.007, rear + .005)]
        shape.extend((half + x * scale, y, z) for x, z in side)
        shape.extend((half * j / 9, y, rear + .005 * (j / 9) ** 2) for j in range(9, -10, -1))
        shape.extend((-half - x * scale, y, z) for x, z in reversed(side))
        return shape

    sections = [back_ring(.256, .84, .230), back_ring(.281, .93, .192),
                back_ring(.322, 1, .143), back_ring(.349, 1, .079),
                back_ring(.374, 1, .043), back_ring(.402, 1, .020)]
    sections.extend(back_ring(y, 1) for y in (.435, .463, .490, .513, .539, .565, .586))
    sections.extend(back_ring(button_y + i * .006, 1) for i in range(-17, 18))
    sections.extend(back_ring(y, 1) for y in (.831, .857, .887, .917, .943))
    sections.extend(back_ring(y, scale, retreat) for y, scale, retreat in (
        (.964, .990, .004), (.981, .965, .014), (.993, .932, .027),
        (1.002, .878, .044), (1.007, .811, .060), (1.010, .735, .078)))
    skin('Tufted high back', sections)
    for x in buttons:
        z = front(x, button_y)
        button = []
        for depth, radius in ((-.002, .008), (.006, .012), (.012, .0125), (.015, .010), (.017, .005)):
            button.append([(x + radius * math.cos(a), button_y + radius * math.sin(a),
                            z + depth - .378 * radius * math.sin(a)) for a in angles(16)])
        skin('Fabric covered button', button)

    # A single padded surface from hem to crest. The forearm roll flares
    # toward the front, then narrows through the waist and rises into a wing.
    # Each station describes depth, lower hem, crest and panel fullness.
    stations = [
        (-.470, .535, .910, .25), (-.465, .456, .949, .58),
        (-.453, .387, .974, .83), (-.434, .324, .986, .97),
        (-.405, .264, .995, 1), (-.365, .219, 1.001, 1),
        (-.329, .192, 1.002, 1), (-.298, .179, .998, 1),
        (-.269, .174, .983, 1), (-.243, .172, .959, 1),
        (-.221, .171, .921, 1), (-.198, .170, .868, 1),
        (-.171, .169, .796, 1), (-.144, .168, .724, 1),
        (-.117, .167, .671, 1), (-.085, .167, .636, 1),
        (-.049, .167, .617, 1), (-.008, .167, .609, 1),
        (.041, .167, .608, 1), (.095, .167, .612, 1),
        (.153, .167, .620, 1), (.217, .168, .632, 1),
        (.278, .169, .646, 1), (.334, .171, .659, 1),
        (.380, .176, .664, 1), (.412, .184, .661, .97),
        (.435, .199, .650, .89), (.449, .217, .632, .74),
        (.457, .244, .611, .51), (.461, .273, .593, .27),
    ]

    def panel_ring(sign, z, base, crest, fullness):
        arm = min(1, max(0, (z + .235) / .47))
        axis = .313 + .014 * arm
        roll = .052 + .031 * arm
        neck = crest - .130
        side = [(-.036, base), (.025, base), (.036, base + .005), (.044, base + .016),
                (.048, base + .038), (.051, base * .75 + neck * .25),
                (.053, base * .5 + neck * .5), (.053, base * .25 + neck * .75),
                (.053, neck), (roll * .89, crest - .107), (roll, crest - .084),
                (roll, crest - .060), (roll * .93, crest - .039),
                (roll * .75, crest - .020), (roll * .47, crest - .006),
                (0, crest), (-roll * .45, crest - .006), (-roll * .76, crest - .021),
                (-roll * .96, crest - .043), (-roll, crest - .066),
                (-roll * .92, crest - .090), (-roll * .75, crest - .110),
                (-.046, neck), (-.043, base * .25 + neck * .75),
                (-.042, base * .5 + neck * .5), (-.044, base * .75 + neck * .25),
                (-.045, base + .040), (-.043, base + .015)]
        # Carry the front roll beyond the apron and draw the toe back.
        return [(sign * (axis + x * fullness), y, z - max(0, z - .275) * max(0, .535 - y) * .52)
                for x, y in side]

    for sign in (-1, 1):
        panel = [panel_ring(sign, *station) for station in stations]
        skin('Wing and rolled arm', panel)
        # Both ends meet the front welt. Carry the piping around the rear
        # shoulder rather than leaving cut ends visible from behind.
        seam = [s[12] for s in reversed(panel[2:27])]
        seam.extend(reversed(panel[2][4:12]))
        seam.extend(s[3] for s in panel[2:27])
        cord('Outside seam', seam, (sign, 0, 0), .0024)
        cord('Arm end piping', panel[26], (0, 0, 1), .0028, True)
