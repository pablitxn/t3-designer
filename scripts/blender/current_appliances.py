"""Reconstruct the apartment appliances in metres, with the fronts facing +Z.

The visible signatures are the stainless split doors, white front loader, black
oven and hob, black microwave, chimney hood and ivory boiler cover. Rear panels,
undersides, fine control printing and display readings are design estimates.
"""
import math

import bmesh


def register(api):
    """Use the library's live scene and finish palette, including in MCP sessions."""
    bpy = api['bpy']
    box, cylinder, tube = api['box'], api['cylinder'], api['tube']

    def mesh(name, verts, faces, mat, smooth=False):
        data = bpy.data.meshes.new(name)
        data.from_pydata([api['app_loc'](v) for v in verts], [], faces)
        data.update()
        if smooth:
            for poly in data.polygons:
                poly.use_smooth = True
        obj = bpy.data.objects.new(name, data)
        api['scene'].collection.objects.link(obj)
        return api['link_part'](obj, name, mat)

    def turned(name, x, y, profile, mat, steps=48):
        """Spin (radius, absolute depth) from the back rim to the front centre."""
        verts, faces = [], []
        for i, (radius, depth) in enumerate(profile):
            if radius == 0:
                verts.append((x, y, depth))
            for j in range(steps):
                if radius:
                    angle = j * math.tau / steps
                    verts.append((x + radius * math.cos(angle), y + radius * math.sin(angle), depth))
                if i:
                    a = (i - 1) * steps + j
                    b = (i - 1) * steps + (j + 1) % steps
                    faces.append((a, b, b + steps, a + steps) if radius else (a, b, len(verts) - 1))
        mesh(name, verts, faces, mat, smooth=True)

    def print_marks(name, depth, lines, mat='ink', horizontal=False):
        """Batch fine screen-printed strokes in a single plane, with no side walls."""
        verts, faces = [], []
        for x, y, w, h, angle in lines:
            a = len(verts)
            for u, v in [(-w, -h), (w, -h), (w, h), (-w, h)]:
                px = x + (u * math.cos(angle) - v * math.sin(angle)) / 2
                py = y + (u * math.sin(angle) + v * math.cos(angle)) / 2
                verts.append((px, depth, -py) if horizontal else (px, py, depth))
            faces.append((a, a + 1, a + 2, a + 3))
        mesh(name, verts, faces, mat)

    def clock(x, y, z, height, reading):
        segments = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgecd', 'abc',
                    'abcdefg', 'abcdfg']
        strokes = []
        for i, digit in enumerate(reading):
            offset = x + height * (i - 1.5) * .74
            for tag, dx, dy in zip('abcdefg', [0, 1, 1, 0, -1, -1, 0], [2, 1, -1, -2, -1, 1, 0]):
                if tag in segments[int(digit)]:
                    strokes.append((offset + dx * height / 4, y + dy * height / 4,
                                    height * .403, height * .086, math.pi / 2 if dx else 0))
        for sign in (-1, 1):
            strokes.append((x, y + sign * .165 * height, height * .10, height * .10, 0))
        print_marks('Segment display', z, strokes, 'led')

    def dial(x, y, z, r):
        turned('Dial socket', x, y, [(r * a, z + r * b) for a, b in
               [(1.26, -.05), (1.26, .06), (1.2, .14), (.88, .14)]], 'rubber', 32)
        turned('Machined dial', x, y, [(r * a, z + r * b) for a, b in
               [(1, .10), (1, .74), (.97, .81), (.89, .86), (.85, .86), (0, .86)]], 'silver', 32)
        print_marks('Dial index', z + .86 * r + .00035, [(x, y + .55*r, .09*r, .45*r, 0)], 'rubber')
        ticks = []
        for i in range(-6, 7):
            angle = i * math.pi / 7.5
            ticks.append((x + 1.48*r*math.sin(angle), y + 1.48*r*math.cos(angle),
                          .05*r, (.20 if i % 3 == 0 else .10)*r, -angle))
        print_marks('Selection scale', z + .0004, ticks, 'charcoal')

    def grip(x, y, z, length, vertical=False, mat='silver'):
        # A continuous rail extends past both standoffs, leaving finger clearance.
        def part(name, width, height, depth, offset, reach, finish, bevel):
            dims = (height, width, depth) if vertical else (width, height, depth)
            pos = (x, y + offset, z + reach) if vertical else (x + offset, y, z + reach)
            box(name, dims, pos, finish, bevel)

        for sign in (-1, 1):
            offset = sign * (length / 2 - .022)
            part('Handle shoe', .032, .026, .006, offset, .002, 'rubber', .002)
            part('Handle standoff', .024, .019, .032, offset, .019, mat, .004)
        part('Pull rail', length, .023, .019, 0, .037, mat, .006)

    def pads(w, d, h):
        for x in (-w/2, w/2):
            for z in (-d/2, d/2):
                cylinder('Levelling foot', .019, h, (x, h/2, z), 'rubber', 'y', 16)

    def fridge_freezer():
        box('Insulated shell', (.596, 1.802, .554), (0, .928, -.042), 'silver', .012)
        box('Rear service cover', (.541, .296, .012), (0, .198, -.319), 'steel-dark', .004)
        box('Compressor plinth', (.558, .047, .10), (0, .051, .214), 'steel-dark', .005)
        for i in range(3):
            box('Toe louvre', (.488, .005, .006), (0, .041 + i*.010, .264), 'rubber', 0)
        pads(.475, .446, .032)
        for bottom, top, length, handle_y in [(.075, .629, .387, .382), (.640, 1.838, .492, .946)]:
            y, h = (top + bottom) / 2, top - bottom
            box('Compression seal', (.575, h - .014, .014), (0, y, .241), 'rubber', .005)
            door = box('Brushed door', (.60, h, .042), (0, y, .266), 'metal', .012)
            # A very shallow crown rolls the window reflection across the steel.
            surface = bmesh.new()
            surface.from_mesh(door.data)
            across = [edge for edge in surface.edges if abs((edge.verts[0].co - edge.verts[1].co).x) > .5]
            bmesh.ops.subdivide_edges(surface, edges=across, cuts=11, use_grid_fill=True)
            for v in surface.verts:
                v.co.y += .004 * (v.co.x / .3) ** 2
            for face in surface.faces:
                face.smooth = True
            surface.to_mesh(door.data)
            surface.free()
            grip(-.246, handle_y, .284, length, vertical=True)
            box('Concealed hinge', (.047, .012, .064), (.245, top + .003, .216), 'silver', .003)
        box('Folded top cap', (.592, .019, .535), (0, 1.835, -.048), 'silver', .005)
        box('Satin badge', (.048, .014, .002), (0, 1.619, .287), 'silver', .001)

    def washing_machine():
        pads(.477, .436, .036)
        box('Enamel shell', (.592, .785, .524), (0, .423, -.038), 'white', .010)
        box('Top seam', (.586, .01, .534), (0, .817, -.031), 'rubber', .003)
        box('Folded top cap', (.60, .03, .555), (0, .835, -.022), 'white', .006)
        box('Front panel', (.586, .653, .024), (0, .356, .231), 'white', .007)
        box('Fascia', (.59, .129, .03), (0, .7495, .234), 'white', .005)
        box('Detergent drawer seam', (.188, .092, .003), (-.18, .749, .25), 'charcoal', .001)
        box('Drawer face', (.185, .089, .008), (-.18, .749, .254), 'white', .003)
        box('Recessed finger cup', (.130, .016, .003), (-.18, .732, .258), 'silver', .004)
        box('Drawer lip', (.134, .009, .014), (-.18, .741, .263), 'white', .003)
        dial(.004, .751, .249, .031)
        programs = []
        for side in (-1, 1):
            for row in range(6):
                w = [.021, .016, .019, .012, .018, .023][row]
                programs.append((.004 + side * (.05 + w/2), .790 - .015*row, w, .0014, 0))
        print_marks('Program guide', .2494, programs, 'charcoal')
        box('Timer bezel', (.173, .074, .008), (.176, .761, .252), 'rubber', .004)
        box('Timer glass', (.167, .067, .004), (.176, .761, .257), 'dark-glass', .002)
        clock(.186, .765, .2594, .024, '0130')
        for i in range(4):
            box('Option key', (.034, .012, .007), (.114 + .041*i, .706, .252), 'silver', .003)
        # Rolled bezel, deep bellows and a convex lens share a common centre.
        y = .389
        turned('Porthole reveal', 0, y, [(.220, .241), (.218, .25), (.197, .262)], 'rubber', 72)
        turned('Spun bezel', 0, y, [(.215, .246), (.214, .262), (.210, .276), (.204, .283),
               (.194, .289), (.170, .294), (.165, .293), (.159, .29), (.157, .281)], 'silver', 72)
        turned('Polished edge', 0, y, [(.202, .285), (.199, .288), (.196, .287)], 'chrome', 72)
        turned('Porthole gasket', 0, y, [(.162, .275), (.159, .288), (.153, .288),
               (.145, .276), (.143, .263), (.131, .258)], 'rubber', 72)
        turned('Lens rim', 0, y, [(.145, .267), (.142, .269), (.139, .265)], 'steel-dark', 72)
        turned('Smoked convex lens', 0, y, [(.141, .263), (.134, .273), (.118, .282),
               (.10, .287), (.07, .291), (.036, .293), (0, .294)], 'dark-glass', 72)
        box('Latch recess', (.033, .101, .012), (.180, y, .289), 'rubber', .006)
        box('Porthole catch', (.023, .094, .013), (.186, y, .294), 'silver', .006)
        box('Service seam', (.157, .092, .003), (.183, .099, .244), 'silver', .001)
        box('Service hatch', (.153, .088, .005), (.183, .099, .247), 'white', .002)
        box('Service tab', (.027, .004, .003), (.183, .138, .249), 'silver', .001)
        for side in (-1, 1):
            for i in range(3):
                box('Pressed side rib', (.008, .525, .045), (side*.296, .408, -.192 + i*.15),
                    'white', .004)

    def oven_cooktop():
        pads(.47, .415, .035)
        box('Insulated case', (.584, .797, .494), (0, .43, -.049), 'charcoal', .008)
        box('Lower kick plate', (.584, .083, .034), (0, .081, .208), 'steel-dark', .003)
        box('Steel threshold', (.593, .057, .045), (0, .153, .219), 'metal', .003)
        box('Door reveal', (.59, .526, .030), (0, .447, .210), 'rubber', .004)
        box('Black glass door', (.59, .510, .022), (0, .440, .235), 'dark-glass', .005)
        box('Frit border', (.495, .354, .003), (0, .416, .247), 'rubber', .001)
        box('Smoked viewing pane', (.47, .334, .004), (0, .416, .250), 'dark-glass', .002)
        print_marks('Cavity shelf edges', .2524, [
            (0, .315 + row*.074, .418, .002, 0) for row in range(4)
        ], 'charcoal')
        grip(0, .651, .246, .556)
        box('Stainless control panel', (.594, .108, .042), (0, .771, .22), 'metal', .004)
        for x in (-.188, .188):
            dial(x, .771, .241, .023)
        box('Timer', (.154, .045, .007), (0, .779, .243), 'dark-glass', .003)
        clock(0, .779, .247, .021, '1248')
        for x in (-.03, 0, .03):
            box('Timer key', (.026, .008, .005), (x, .742, .243), 'silver', .002)
        box('Stone header', (.60, .045, .56), (0, .847, -.02), 'stone', .003)
        box('Edge-sealed hob', (.579, .01, .513), (0, .8745, -.018), 'hob', .004)
        # Two-dimensional ceramic printing stays flat against the glass.
        rings, faces, controls = [], [], []
        for x, z, r in [(-.143, -.14, .080), (.141, -.139, .098), (-.143, .085, .097), (.141, .087, .069)]:
            for radius in (r, r - .007):
                start = len(rings)
                for i in range(64):
                    angle = math.tau*i/64
                    for offset in (-.00075, .00075):
                        rings.append((x + (radius + offset)*math.cos(angle), .8799,
                                      z - (radius + offset)*math.sin(angle)))
                    j, k = start + i*2, start + ((i + 1) % 64)*2
                    faces.append((j, j+1, k+1, k))
            controls.extend([(x, -z, .024, .0014, 0), (x, -z, .0014, .024, 0)])
        mesh('Printed cooking zones', rings, faces, 'burner')
        controls.extend([(-.06 + i*.012, -.206, .007, .0025 + i*.0005, 0) for i in range(11)])
        print_marks('Hob controls', .8799, controls, 'ink', horizontal=True)

    def microwave():
        pads(.373, .241, .016)
        box('Powder-coated wrap', (.48, .276, .302), (0, .152, -.039), 'charcoal', .007)
        box('Door seal', (.468, .26, .014), (0, .152, .117), 'rubber', .004)
        box('Glazed door', (.352, .264, .022), (-.060, .152, .134), 'dark-glass', .006)
        box('Frit perimeter', (.275, .17, .003), (-.083, .153, .1455), 'rubber', .001)
        box('Viewing pane', (.259, .155, .003), (-.083, .153, .148), 'dark-glass', .001)
        print_marks('Screen mesh', .1499, [
            (-.083, .085 + i*.004, .244, .0012, 0) for i in range(35)
        ], 'charcoal')
        grip(.083, .152, .145, .213, vertical=True, mat='charcoal')
        box('Control frame', (.115, .264, .022), (.179, .152, .134), 'rubber', .005)
        box('Control glass', (.108, .253, .004), (.179, .152, .146), 'dark-glass', .002)
        clock(.179, .242, .1484, .017, '0030')
        for row in range(3):
            for side in (-1, 1):
                box('Membrane key', (.034, .014, .003), (.179 + side*.022, .201 - row*.026, .149),
                    'charcoal', .001)
        print_marks('Key legends', .1509, [
            (.179 + side*.022, .201 - row*.026, .013, .0015, 0)
            for row in range(3) for side in (-1, 1)
        ])
        dial(.179, .089, .148, .021)
        for row in range(6):
            for side in (-1, 1):
                box('Cooling slot', (.001, .004, .099), (.240*side, .088 + row*.014, -.104), 'rubber', 0)
        box('Rear cover', (.446, .240, .006), (0, .146, -.191), 'rubber', .003)

    def extractor_hood():
        box('Canopy', (.60, .059, .48), (0, .046, 0), 'metal', .003)
        box('Folded lower lip', (.591, .010, .468), (0, .014, 0), 'silver', .002)
        box('Chimney collar', (.274, .009, .236), (0, .077, -.122), 'silver', .002)
        box('Lower chimney', (.26, .337, .228), (0, .244, -.126), 'metal', .004)
        box('Sliding chimney', (.252, .262, .222), (0, .519, -.129), 'metal', .004)
        for side in (-1, 1):
            for i in range(7):
                box('Chimney vent', (.001, .067, .011), (side*.126, .593, -.193 + .021*i),
                    'steel-dark', 0)
            box('Grease filter frame', (.258, .011, .311), (.134*side, .007, -.054), 'silver', .003)
            box('Grease filter mesh', (.239, .003, .291), (.134*side, .002, -.054), 'steel-dark', .001)
            for i in range(16):
                box('Filter rib', (.231, .002, .003), (.134*side, .0005, -.183 + i*.017), 'silver', 0)
            box('Filter pull', (.050, .006, .021), (.134*side, .002, .067), 'charcoal', .002)
            cylinder('Lamp trim', .033, .009, (side*.205, .007, .165), 'steel-dark')
            cylinder('Diffuser', .027, .006, (side*.205, .004, .165), 'white')
        box('Button recess', (.129, .017, .004), (0, .046, .24), 'steel-dark', .002)
        for i in range(5):
            box('Hood key', (.021, .012, .005), (-.048 + i*.024, .046, .244), 'silver', .002)

    def boiler():
        box('Wall plate', (.368, .607, .026), (0, .429, -.135), 'steel-dark', .004)
        box('Enamel jacket', (.40, .657, .239), (0, .4215, -.012), 'white', .012)
        box('Fascia joint', (.389, .645, .009), (0, .4215, .111), 'silver', .003)
        box('Enamel front', (.398, .655, .026), (0, .4215, .127), 'white', .011)
        box('Service recess', (.191, .105, .006), (0, .214, .141), 'steel-dark', .003)
        box('Ivory cover', (.186, .100, .009), (0, .214, .147), 'cream', .004)
        box('Finger notch', (.022, .008, .003), (0, .261, .151), 'steel-dark', .001)
        cylinder('Pilot bezel', .012, .006, (0, .32, .142), 'silver', 'z', 24)
        cylinder('Pilot lens', .006, .005, (0, .32, .146), 'red', 'z', 20)
        for x in (-.105, -.045, .015, .075):
            cylinder('Pipe', .008, .10, (x, .05, -.074), 'copper', 'y', 16)
            cylinder('Coupling', .014, .025, (x, .08, -.074), 'silver', 'y', 6)
            cylinder('Collar', .011, .006, (x, .063, -.074), 'copper', 'y', 16)
        points = [(.04, .096, -.025)]
        for i in range(13):
            angle = math.pi*i/12
            points.append((.097 - .057*math.cos(angle), .066 - .057*math.sin(angle), -.025))
        tube('Service loop', points + [(.154, .096, -.025)], .004, 'white')

    return {
        'fridge-freezer': fridge_freezer,
        'washing-machine': washing_machine,
        'oven-cooktop': oven_cooktop,
        'microwave': microwave,
        'extractor-hood': extractor_hood,
        'boiler': boiler,
    }
