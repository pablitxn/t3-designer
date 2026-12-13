"""Oak joinery, inset sinks and vanity fittings for the existing apartment.

The framed oak fronts, single steel basins and square table follow the catalog.
Profiles, hardware, plinths, backs and underside construction are design estimates.
"""
import math


def register(api):
    bpy, app_loc = api['bpy'], api['app_loc']
    box, cylinder, tube = api['box'], api['cylinder'], api['tube']

    def surface(name, verts, faces, mat):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([app_loc(v) for v in verts], [], faces)
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        api['scene'].collection.objects.link(obj)
        api['link_part'](obj, name, mat)
        return mesh

    def outline(w, h, radius, steps):
        """Counterclockwise rounded rectangles with matching vertices for every section."""
        if not radius:
            return [(w/2, h/2), (-w/2, h/2), (-w/2, -h/2), (w/2, -h/2)]
        if radius == w/2 == h/2:
            angles = [(i+.5)*math.tau/(4*steps) for i in range(4*steps)]
            return [(radius*math.cos(a), radius*math.sin(a)) for a in angles]
        points = []
        for side, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
            for i in range(steps):
                angle = math.pi/2 * (side + i/(steps-1))
                points.append((sx*(w/2-radius) + radius*math.cos(angle),
                               sy*(h/2-radius) + radius*math.sin(angle)))
        return points

    def profile(name, loc, sections, mat, *, front=False, steps=4, hollow=False,
                grain='board', smooth=False):
        """Loft sections (width, height, radius, level, optional lateral offset).

        A hollow profile turns back on itself, making both sides of the opening
        physical. The local positive normal points up, or forward for a facade.
        """
        x, y, z = loc
        verts, faces = [], []
        for w, h, radius, level, *offset in sections:
            ring = outline(w, h, radius, steps)
            for u, v in ring:
                px = x + u + (offset[0] if offset else 0)
                verts.append((px, y+v, z+level) if front else (px, y+level, z-v))
        n = len(ring)
        for j in range(len(sections) if hollow else len(sections)-1):
            a, b = j*n, ((j+1) % len(sections))*n
            for i in range(n):
                k = (i+1) % n
                faces.append((a+i, a+k, b+k, b+i))
        if not hollow:
            faces.extend((tuple(reversed(range(n))), tuple(range(len(verts)-n, len(verts)))))
        mesh = surface(name, verts, faces, mat)
        if smooth:
            for face in mesh.polygons:
                face.use_smooth = len(face.vertices) == 4
        if mat not in ('oak', 'oak-dark', 'stone'):
            return
        # Mitered trim has long grain along each piece. Slabs keep one grain
        # direction continuously across the cutout, including the bevel.
        uv = mesh.uv_layers.new(name='UVMap')
        for face in mesh.polygons:
            for li in face.loop_indices:
                px, py, pz = verts[mesh.loops[li].vertex_index]
                if grain == 'frame':
                    a, b = (py, px) if face.index % 2 == 0 else (px, py)
                    a += pz-z
                else:
                    a, b = pz+py-y, px
                    if abs(face.normal.x) > .9:
                        a, b = py, pz
                uv.data[li].uv = (.5+1.6*a, .5+1.6*b)

    def frame(name, loc, w, h, path, mat):
        """Mitered extrusion with a common inset on all four sides."""
        sections = [(w-2*inset, h-2*inset, 0, depth) for inset, depth in path]
        profile(name, loc, sections, mat, front=True, hollow=True, grain='frame')

    def pull(x, y, z, length, vertical=False):
        """Brushed bar, turned stand-offs and thin champagne mounting roses."""
        for sign in (-1, 1):
            along = sign * (length/2-.022)
            px, py = (x, y+along) if vertical else (x+along, y)
            cylinder('Backplate', .010, .003, (px, py, z+.001), 'bronze', 'z', 16)
            cylinder('Pull post', .0055, .026, (px, py, z+.014), 'metal', 'z', 12)
        cylinder('Satin pull', .0065, length, (x, y, z+.026), 'silver',
                 'y' if vertical else 'x', 20)

    def shaker(x, y, z, w, h):
        # A small bead rolls inward from the flat stile to the recessed field.
        frame('Raised oak frame', (x, y, z), w, h, [
            (0, -.024), (0, -.002), (.002, 0), (.037, 0),
            (.039, -.0015), (.041, -.005), (.044, -.006),
            (.046, -.006), (.048, -.008), (.048, -.024),
        ], 'oak')
        box('Inset panel', (w-.094, h-.094, .013), (x, y, z-.017), 'oak', .0015)

    def double_doors(width, low, high, front, handle_y):
        w = (width-.012)/2
        for sign in (-1, 1):
            shaker(sign*(w/2+.002), (low+high)/2, front, w, high-low)
            pull(sign*.023, handle_y, front, .211, True)

    def case(w, top, front, rear, mat):
        """Open carcass with the top clear for either pressed basin."""
        back, lip = rear+.008, front-.027
        depth, mid = lip-back, (back+lip)/2
        height = top-.098
        box('Recessed plinth', (w-.066, .089, depth-.057),
            (0, .0515, mid-.028), 'oak-dark', .001)
        box('Plinth shoe', (w-.073, .009, depth-.064), (0, .0045, mid-.028), 'steel-dark', 0)
        box('Bottom shelf', (w-.02, .019, depth), (0, .1035, mid), mat, .001)
        box('Carcass back', (w-.043, height, .014), (0, top-height/2, back+.007), mat, .001)
        for side in (-1, 1):
            box('Cabinet side', (.018, height, depth), (side*(w/2-.015), top-height/2, mid), mat, .002)
        box('Shadow behind fronts', (w-.016, height, .007),
            (0, top-height/2, lip), 'oak-dark', 0)

    def counter(w, d, y, mat, cutout=None):
        # The eased edge and underside chamfer continue all the way around.
        sections = [(w-.014, d-.014, .004, -.036), (w, d, .010, -.029),
                    (w, d, .010, -.003), (w-.002, d-.002, .009, -.001),
                    (w-.006, d-.006, .007, 0)]
        if cutout:
            width, radius, dx = cutout
            sections.extend([(width, width, radius, 0, dx), (width, width, radius, -.036, dx)])
        profile('Continuous worktop', (0, y, 0), sections, mat, hollow=bool(cutout),
                steps=12 if cutout else 4)

    def base_cabinet():
        case(.60, .864, .2675, -.30, 'oak')
        counter(.60, .60, .90, 'stone')
        for bottom, top in ((.102, .379), (.384, .658), (.663, .858)):
            mid = (bottom+top)/2
            shaker(0, mid, .2675, .59, top-bottom)
            pull(0, mid, .257, .302)

    def wall_cabinet():
        box('Wall cabinet shell', (.80, .70, .257), (0, .35, -.0315), 'oak', .003)
        box('Door reveal', (.791, .692, .007), (0, .35, .100), 'oak-dark', .001)
        double_doors(.80, .005, .695, .1275, .176)
        box('Recessed lower edge', (.775, .006, .017), (0, .0035, .105), 'oak', .001)

    def mixer(x, base, z, reach, height, angle=0):
        """Quarter bends meet the stem, horizontal bridge and aerator tangentially."""
        radius = .034
        crown = base+height-.010
        shoulder = crown-radius
        cylinder('Foot ring', .027, .006, (x, base+.003, z), 'metal', 'y', 24)
        cylinder('Mixer body', .019, .052, (x, base+.031, z), 'chrome', 'y', 24)
        cylinder('Cartridge', .014, .030, (x+.019, base+.037, z), 'silver', 'x', 20)
        cylinder('Lever cap', .015, .009, (x+.037, base+.037, z), 'chrome', 'x', 20)
        cylinder('Lever', .0035, .053, (x+.037, base+.069, z), 'chrome', 'y', 12)

        def point(offset, y):
            return (x+math.sin(angle)*offset, y, z+math.cos(angle)*offset)

        path = [point(0, base+.050)]
        for center, start in ((radius, 0), (reach-radius, math.pi/2)):
            for i in range(9):
                a = start + i*math.pi/16
                path.append(point(center-radius*math.cos(a), shoulder+radius*math.sin(a)))
        path.append(point(reach, shoulder-.010))
        tube('Arched spout', path, .010, 'chrome')
        cylinder('Aerator sleeve', .0115, .014, point(reach, shoulder-.013), 'silver', 'y', 20)
        cylinder('Aerator screen', .008, .002, point(reach, shoulder-.020), 'steel-dark', 'y', 16)

    def waste(x, y):
        cylinder('Drain flange', .033, .005, (x, y, 0), 'chrome', 'y', 32)
        cylinder('Drain recess', .026, .003, (x, y+.002, 0), 'steel-dark', 'y', 24)
        cylinder('Pop-up waste', .020, .005, (x, y+.004, 0), 'silver', 'y', 24)

    def sink_cabinet():
        case(.90, .864, .2675, -.30, 'oak')
        double_doors(.90, .102, .858, .2675, .689)
        counter(.90, .60, .90, 'stone', (.358, .050, .20))
        # One pressed stainless sheet runs from the drainer into the bowl.
        # Section offsets keep the drainboard to the left of the only basin.
        profile('Inset sink and drainboard', (0, .9, 0), [
            (.814, .414, .027, -.001), (.814, .414, .027, .002),
            (.810, .410, .025, .005), (.798, .398, .019, .006),
            (.786, .386, .014, .003), (.372, .372, .058, .003, .20),
            (.352, .352, .053, .002, .20), (.340, .340, .050, -.004, .20),
            (.332, .332, .048, -.012, .20), (.316, .316, .044, -.113, .20),
            (.310, .310, .042, -.125, .20), (.298, .298, .040, -.135, .20),
            (.276, .276, .038, -.141, .20), (.248, .248, .035, -.143, .20),
            (.058, .058, .029, -.151, .20), (.058, .058, .029, -.153, .20),
            (.254, .254, .035, -.145, .20), (.304, .304, .040, -.136, .20),
            (.320, .320, .044, -.114, .20), (.341, .341, .049, -.012, .20),
            (.352, .352, .052, -.001, .20),
        ], 'silver', steps=10, hollow=True, smooth=True)
        for i in range(9):
            box('Pressed drain rib', (.021, .009, .304), (-.349+i*.039, .905, 0), 'silver', .004)
        waste(.20, .749)
        mixer(.20, .9, -.245, .175, .15)

    def reeded_panel(y, h):
        """A low-relief continuous enamel surface with one strip per flute."""
        verts, faces = [], []
        count = 34
        for i in range(count*6+1):
            x = .512 * (i/(count*6)-.5)
            z = .2065-.0016*math.cos(i*math.tau/6)
            verts.extend(((x, y-h/2, z), (x, y+h/2, z)))
            if i:
                j = 2*i
                faces.append((j-2, j, j+1, j-1))
        mesh = surface('Reeded enamel field', verts, faces, 'white')
        for face in mesh.polygons:
            face.use_smooth = True

    def bathroom_vanity():
        case(.60, .729, .2175, -.25, 'white')
        for low, high in ((.104, .495), (.501, .724)):
            y, h = (low+high)/2, high-low
            box('Enamel front', (.586, h, .011), (0, y, .199), 'white', .002)
            frame('Lacquered edge', (0, y, .2175), .586, h, [
                (0, -.015), (0, -.003), (.003, 0), (.032, 0),
                (.036, -.002), (.039, -.008), (.039, -.015),
            ], 'white')
            reeded_panel(y, h-.076)
            pull(0, high-.016, .2175, .146)
        counter(.60, .50, .765, 'oak', (.357, .1785, 0))
        sections = [(2*r, 2*r, r, level) for r, level in [
            (.191, -.001), (.191, .003), (.189, .006), (.183, .007),
            (.177, .005), (.173, .001), (.170, -.009), (.164, -.028),
            (.154, -.048), (.141, -.067), (.123, -.083), (.101, -.096),
            (.078, -.105), (.050, -.111), (.029, -.112),
            (.029, -.114), (.078, -.107), (.125, -.086), (.156, -.051),
            (.173, -.010), (.176, -.001),
        ]]
        profile('Spun steel washbasin', (0, .765, 0), sections, 'silver',
                steps=14, hollow=True, smooth=True)
        waste(0, .653)
        mixer(.173, .765, -.165, .143, .115, -math.pi/4)

    def low_table():
        # Four broad posts pass through the top. Their end grain and square
        # shoulder lines are visible in the balcony still at 00:44.
        box('Central oak slab', (.402, .044, .650), (0, .458, 0), 'oak', .0015)
        for sign in (-1, 1):
            box('Edge board', (.124, .044, .402), (sign*.263, .458, 0), 'oak', .0015)
            box('Apron rail', (.402, .053, .041), (0, .410, sign*.283), 'oak', .002)
            box('Apron stile', (.041, .053, .402), (sign*.283, .410, 0), 'oak', .002)
            for side in (-1, 1):
                box('Square through post', (.124, .476, .124),
                    (sign*.263, .242, side*.263), 'oak', .002)
                box('Recessed glide', (.105, .005, .105),
                    (sign*.263, .0025, side*.263), 'oak-dark', .001)

    def wall_mirror():
        center = (0, .50, 0)
        box('Sealed mirror back', (1.186, .986, .010), (0, .50, -.0125), 'oak-dark', .002)
        frame('Mitered oak surround', center, 1.20, 1, [
            (.003, -.016), (0, -.013), (0, .013), (.0015, .016),
            (.005, .0175), (.017, .0175), (.022, .014), (.024, .010), (.024, -.016),
        ], 'oak')
        frame('Champagne inner lip', center, 1.154, .954, [
            (0, -.006), (0, .009), (.002, .011), (.005, .011), (.006, .009), (.006, -.006),
        ], 'bronze')
        frame('Polished facet', center, 1.145, .945, [
            (0, -.005), (0, .004), (.019, .009), (.019, -.005),
        ], 'chrome')
        box('Silvered mirror', (1.108, .908, .017), (0, .50, .0005), 'mirror', .0006)

    return {
        'base-cabinet': base_cabinet,
        'wall-cabinet': wall_cabinet,
        'sink-cabinet': sink_cabinet,
        'bathroom-vanity': bathroom_vanity,
        'low-table': low_table,
        'wall-mirror': wall_mirror,
    }
