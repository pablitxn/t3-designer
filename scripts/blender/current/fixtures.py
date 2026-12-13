"""Moulded sanitaryware, heating and service fittings for the current apartment.

The visible forms follow the existing catalogue. Concealed connections, profiles
and fittings are illustrative. All dimensions below are in metres.
"""
import math

import bpy


def register(api):
    tube, link_part, app_loc = api['tube'], api['link_part'], api['app_loc']

    def box(name, size, center, mat, edge):
        obj = api['box'](name, size, center, mat, edge)
        if edge <= .002:
            for modifier in obj.modifiers:
                if modifier.type == 'BEVEL':
                    modifier.segments = 1
        return obj

    def cylinder(name, radius, depth, center, mat, axis='y', vertices=32):
        obj = api['cylinder'](name, radius, depth, center, mat, axis, vertices)
        for modifier in obj.modifiers:
            if modifier.type == 'BEVEL':
                modifier.width = min(modifier.width, .4 * depth)
                if depth < .01 or radius < .016:
                    modifier.segments = 1
        return obj

    def loft(name, mat, center, rings, *, closed=False, glass=False):
        """Join counterclockwise sections, optionally closing the last to the first."""
        count = len(rings[0])
        points = [app_loc(point) for ring in rings for point in ring]
        faces = []
        for i in range(len(rings) if closed else len(rings) - 1):
            lower = i * count
            upper = (i + 1) % len(rings) * count
            for j in range(count):
                k = (j + 1) % count
                faces.append((lower + j, lower + k, upper + k, upper + j))
        if not closed:
            faces.extend((tuple(reversed(range(count))), tuple(range(len(points) - count, len(points)))))
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(points, [], faces)
        mesh.update()
        for face in mesh.polygons:
            face.use_smooth = closed or face.index < len(faces) - 2
        if glass:
            # One tile per glass face. Project the near-vertical edges separately.
            layer = mesh.uv_layers.new()
            for face in mesh.polygons:
                major = max(range(3), key=lambda k: abs(face.normal[k]))
                for li in face.loop_indices:
                    x, y, z = points[mesh.loops[li].vertex_index]
                    u, v = ((y, z), (x, z), (x, y))[major]
                    layer.data[li].uv = (u / .192 + .5, v / .192 + .5)
        obj = bpy.data.objects.new(name, mesh)
        api['scene'].collection.objects.link(obj)
        obj.location = app_loc(center)
        return link_part(obj, name, mat)

    def rounded(a, b, radius, steps=3):
        """Rounded rectangle given half-extents and a constant corner radius."""
        for i, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
            for j in range(steps + 1):
                angle = (i + j / steps) * math.pi / 2
                yield ((a - radius) * sx + radius * math.cos(angle),
                       (b - radius) * sy + radius * math.sin(angle))

    def oval(a, b, n=48):
        for j in range(n):
            angle = j * math.tau / n
            yield a * math.cos(angle), b * math.sin(angle)

    def toilet():
        # A continuous casting rolls over the rim and into the hollow bowl.
        # The footprint extends behind the neck to carry the cistern shelf.
        profile = [
            (.000, .118, .210, -.056), (.004, .124, .216, -.056),
            (.015, .125, .217, -.056), (.023, .123, .215, -.056),
            (.040, .116, .207, -.056), (.105, .099, .184, -.057),
            (.178, .095, .180, -.054), (.214, .102, .189, -.037),
            (.238, .115, .209, -.005), (.262, .132, .235, .026),
            (.295, .150, .244, .048), (.338, .169, .238, .074),
            (.365, .178, .230, .090), (.387, .181, .226, .099),
            (.394, .179, .224, .099), (.398, .174, .219, .099),
            (.398, .152, .197, .099), (.395, .146, .191, .099),
            (.387, .144, .189, .099), (.372, .144, .189, .099),
            (.361, .148, .193, .099), (.338, .142, .185, .099),
            (.308, .129, .168, .095), (.277, .108, .139, .078),
            (.255, .079, .098, .048), (.237, .060, .070, .035),
            (.212, .052, .063, .023), (.175, .050, .060, .017),
        ]
        loft('Vitreous china casting', 'ceramic', (0, 0, 0),
             [[(x, y, z - v) for x, v in oval(a, b)] for y, a, b, z in profile])
        box('Rear ceramic bridge', (.278, .078, .209), (0, .357, -.208), 'ceramic', .025)
        box('Cistern coupling', (.260, .012, .126), (0, .398, -.236), 'cream', .005)
        box('Close coupled cistern', (.364, .340, .159), (0, .572, -.240), 'ceramic', .028)
        box('Lid reveal', (.349, .008, .144), (0, .743, -.240), 'cream', .003)
        box('Cistern lid', (.380, .029, .170), (0, .760, -.240), 'ceramic', .012)
        cylinder('Flush bezel', .028, .004, (.085, .775, -.233), 'chrome')
        cylinder('Button recess', .024, .002, (.085, .777, -.233), 'steel-dark')
        cylinder('Flush plate', .0225, .002, (.085, .778, -.233), 'silver')
        cylinder('Half flush', .011, .002, (.094, .779, -.233), 'chrome', vertices=20)

        seat = [(.405, .169, .207), (.409, .175, .213), (.418, .175, .213),
                (.424, .170, .208), (.426, .159, .197), (.425, .143, .181),
                (.420, .128, .166), (.412, .123, .161), (.405, .127, .165)]
        loft('Contoured seat', 'cream', (0, 0, .100),
             [[(x, y, -v) for x, v in oval(a, b)] for y, a, b in seat], closed=True)
        # The lid leans back against the tank. Bump stops share the same plane.
        tilt = math.radians(-6)
        lid = [(-.009, .155, .164), (-.007, .168, .173), (.000, .172, .176),
               (.007, .169, .174), (.009, .162, .167), (.009, .154, .159),
               (.005, .150, .155), (.004, .143, .148)]
        cover = loft('Raised moulded cover', 'cream', (0, .593, -.122),
                     [[(x, y, z) for x, y in oval(a, b)] for z, a, b in lid])
        cover.rotation_euler.x = tilt
        cylinder('Hinge pin', .007, .196, (0, .422, -.106), 'chrome', 'x', 16)
        for side in (-1, 1):
            x = side * .074
            cylinder('Seat mount', .014, .014, (x, .401, -.111), 'chrome', vertices=16)
            box('Hinge cleat', (.032, .022, .038), (x, .414, -.101), 'cream', .005)
            cylinder('Hinge barrel', .011, .038, (x, .422, -.106), 'cream', 'x', 16)
            for height in (.533, .681):
                z = -.122 + math.tan(tilt) * (height - .593) + .008
                pad = cylinder('Cover buffer', .008, .010, (x, height, z), 'white', 'z', 12)
                pad.rotation_euler.x = tilt
            for z in (-.032, .232):
                cylinder('Seat buffer', .010, .009, (side * .112, .402, z), 'white', vertices=12)
        tube('Supply elbow', [(.154, .435, -.248), (.154, .301, -.248),
                             (.154, .286, -.263), (.154, .286, -.325)], .006, 'silver')
        cylinder('Wall escutcheon', .019, .008, (.154, .286, -.321), 'chrome', 'z', 20)
        cylinder('Union nut', .012, .020, (.154, .394, -.248), 'chrome', vertices=6)

    def shower_tray():
        # One uninterrupted rolled lip with a recessed deck and offset waste.
        profile = [
            (.000, .381, .024), (.004, .386, .026), (.077, .386, .026),
            (.082, .389, .027), (.085, .397, .029), (.090, .400, .030),
            (.110, .400, .030), (.117, .397, .030), (.120, .390, .030),
            (.120, .359, .035), (.118, .350, .039), (.112, .344, .042),
            (.082, .335, .054), (.071, .327, .060), (.065, .315, .064),
            (.063, .300, .069),
        ]
        loft('Cast shower receptor', 'ceramic', (0, 0, 0),
             [[(x, y, -v) for x, v in rounded(r, r, corner, 6)] for y, r, corner in profile])
        for side in (-1, 1):
            for i in range(-4, 5):
                # Shallow, half-round tread bars with a central run-off gap.
                length = .175 - .004 * i ** 2
                x = side * (.018 + length / 2)
                box('Anti-slip rib', (length, .005, .011), (x, .063, i * .046), 'ceramic', .0024)
        cylinder('Drain bezel', .048, .004, (.235, .064, -.235), 'chrome', vertices=48)
        cylinder('Drain shadow', .042, .002, (.235, .066, -.235), 'steel-dark', vertices=48)
        cylinder('Waste insert', .039, .002, (.235, .067, -.235), 'silver', vertices=48)
        for i in range(16):
            a = i * math.tau / 16
            x, z = .235 + .025 * math.cos(a), -.235 + .025 * math.sin(a)
            slot = box('Waste slot', (.016, .0005, .004), (x, .0681, z), 'steel-dark', 0)
            slot.rotation_euler.z = -a
        cylinder('Retainer', .006, .002, (.235, .0685, -.235), 'chrome', vertices=16)
        box('Screw drive', (.008, .0005, .001), (.235, .0695, -.235), 'steel-dark', 0)

    def radiator():
        # The slots are the spaces between the rolled horizontal grille blades.
        box('Convector body', (.850, .535, .047), (0, .293, -.013), 'white', .010)
        box('Air outlet', (.838, .010, .043), (0, .564, -.012), 'steel-dark', .003)
        box('Rear lip', (.840, .033, .006), (0, .578, -.036), 'white', .002)
        for i in range(6):
            box('Grille louvre', (.838, .023, .003), (0, .580, -.029 + i * .006), 'white', .001)
        fin = [(-.003, .025, .281), (.001, .030, .286), (.009, .031, .293),
               (.035, .031, .293), (.044, .030, .286), (.049, .026, .278),
               (.050, .021, .264)]
        for i in range(13):
            x = (i - 6) * .065
            loft('Pressed vertical element', 'white', (x, .307, 0),
                 [[(u, v, z) for u, v in rounded(a, b, .008)] for z, a, b in fin])
        for i in range(14):
            box('Outlet rib', (.0035, .027, .046), ((i - 6.5) * .065, .581, -.013), 'white', .001)
        for side in (-1, 1):
            x = side * .420
            box('End cheek', (.011, .559, .059), (x, .305, -.008), 'white', .005)
            for y in (.072, .539):
                cylinder('Header boss', .017, .024, (x, y, -.009), 'white', 'x', 16)
                cylinder('Blanking nut', .012, .010, (side * .436, y, -.009), 'chrome', 'x', 6)
                cylinder('Valve cap', .009, .012, (side * .444, y, -.009), 'silver', 'x', 16)
                box('Wall bracket', (.036, .064, .022), (side * .321, y, -.039), 'white', .003)
            cylinder('Flow stub', .009, .043, (side * .361, .0215, -.016), 'silver', vertices=16)
            cylinder('Union', .014, .017, (side * .361, .022, -.016), 'chrome', vertices=6)

    def towel_rail():
        for side in (-1, 1):
            x = side * .205
            cylinder('Enamel collector', .016, .655, (x, .368, -.006), 'white', vertices=24)
            cylinder('Bleed cap', .013, .007, (x, .6965, -.006), 'silver', vertices=16)
            cylinder('Valve body', .020, .033, (x, .035, -.006), 'white', vertices=20)
            cylinder('Compression fitting', .016, .019, (x, .016, -.006), 'chrome', vertices=6)
            cylinder('Feed', .010, .017, (x, .0085, -.006), 'silver', vertices=16)
            for y in (.158, .565):
                cylinder('Wall plate', .020, .009, (x, y, -.0455), 'white', 'z', 20)
                cylinder('Stand-off', .011, .033, (x, y, -.027), 'white', 'z', 16)
                cylinder('Collar', .018, .024, (x, y, -.006), 'white', vertices=20)
        # Sweep round sections normal to a gently bowed rail, with tangent bends.
        path = []
        for i in range(5):
            angle = (1 - i / 4) * math.pi * .5
            path.append((-.163 - .037 * math.sin(angle), -.006 + .037 * math.cos(angle), angle))
        path += [(x, .040 - .009 * (x / .163) ** 2, -.018 * x / .163 ** 2) for x in (-.09, 0, .09)]
        path += [(-x, z, -a) for x, z, a in reversed(path[:5])]
        for y in (.100, .145, .190, .235, .345, .390, .435, .480, .590, .635, .680):
            loft('Bowed round rail', 'white', (0, y, 0),
                 [[(x - v * math.sin(a), u, z + v * math.cos(a)) for u, v in oval(.010, .010, 16)]
                  for x, z, a in path])

    def glass_block_screen():
        # Moulded rolled shoulders and recessed faces in one shell per block.
        # This avoids coplanar transmission layers and separate trim objects.
        half = [(.026, .096, .010), (.033, .094, .012), (.037, .089, .014),
                (.039, .084, .014), (.039, .081, .013), (.036, .077, .013),
                (.033, .074, .013), (.032, .067, .015)]
        profile = [(-depth, r, corner) for depth, r, corner in reversed(half)] + half
        rings = [[(u, v, depth) for u, v in rounded(r, r, corner)] for depth, r, corner in profile]
        box('Mortar plinth', (.80, .080, .080), (0, .040, 0), 'cream', .003)
        box('Coping', (.80, .016, .080), (0, 2.092, 0), 'cream', .003)
        for i in range(4):
            x = (i - 1.5) * .20
            for j in range(10):
                loft('Pressed glass block', 'glass-block', (x, .184 + j * .20, 0), rings, glass=True)
        for i in range(5):
            width = .004 if i in (0, 4) else .008
            x = max(-.398, min(.398, (i - 2) * .20))
            box('Vertical grout', (width, 2.004, .053), (x, 1.082, 0), 'cream', 0)
        for j in range(11):
            box('Bed joint', (.792, .008, .054), (0, .084 + j * .20, 0), 'cream', 0)

    def electrical_panel():
        box('Back box', (.364, .503, .053), (0, .260, -.0185), 'cream', .008)
        box('Perimeter seam', (.371, .512, .005), (0, .260, .009), 'steel-dark', .002)
        box('Ivory cover', (.380, .520, .021), (0, .260, .021), 'cream', .010)
        for y in (.164, .369):
            box('Bus recess', (.333, .101, .006), (0, y, .031), 'steel-dark', .003)
            box('Index rail', (.332, .032, .006), (0, y - .073, .032), 'white', .002)
            for i in range(11):
                x = (i - 5) * .0295
                box('Breaker housing', (.028, .092, .010), (x, y, .035), 'white', .001)
                box('Switch well', (.021, .033, .002), (x, y, .040), 'steel-dark', 0)
                box('Toggle', (.018, .013, .006), (x, y + .008, .0415), 'charcoal', .001)
                box('Toggle highlight', (.015, .0015, .001), (x, y + .005, .0445), 'silver', 0)
                box('Rating stripe', (.020, .004, .001), (x, y + .030, .040), 'blue', 0)
                box('Index card', (.028, .025, .001), (x, y - .073, .035), 'paper', 0)
                for row in range(2):
                    width = .010 + ((i + 2 * row) % 4) * .003
                    box('Index marking', (width, .0015, .0005),
                        (x - .010 + width / 2, y - .069 - row * .006, .0356), 'charcoal', 0)
        for x in (-.163, .163):
            for y in (.027, .493):
                cylinder('Cover screw', .0055, .004, (x, y, .032), 'silver', 'z', 12)
                box('Screw slot', (.007, .001, .001), (x, y, .034), 'steel-dark', 0)

    return {
        'toilet': toilet, 'radiator': radiator, 'towel-rail': towel_rail,
        'glass-block-screen': glass_block_screen, 'shower-tray': shower_tray,
        'electrical-panel': electrical_panel,
    }
