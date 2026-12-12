"""Third study of the beige swivel chair. All interior dimensions are inferred."""
import math
from mathutils import Vector


def build(api):
    bpy = api['bpy']
    sin, cos, exp = math.sin, math.cos, math.exp

    def surface(name, positions, faces, mat, uv=None, smooth=True):
        data = bpy.data.meshes.new(name)
        data.from_pydata([api['app_loc'](p) for p in positions], [], faces)
        data.update()
        if uv:
            layer = data.uv_layers.new(name='UVMap')
            for loop in data.loops:
                u, v = uv[loop.vertex_index]
                layer.data[loop.index].uv = (u / .16, v / .16)
        for p in data.polygons:
            p.use_smooth = smooth
        obj = bpy.data.objects.new(name, data)
        api['scene'].collection.objects.link(obj)
        return api['link_part'](obj, name, mat)

    def welt(path, up):
        verts, faces = [], []
        for i, p in enumerate(path):
            tangent = (path[(i+1) % len(path)] - path[i-1]).normalized()
            outward = up.cross(tangent).normalized()
            across = tangent.cross(outward)
            for k in range(6):
                a = k * math.tau / 6
                verts.append(p + .0031 * (cos(a) * outward + sin(a) * across))
                j = (i+1) % len(path)
                l = (k+1) % 6
                faces.append((6*i+k, 6*i+l, 6*j+l, 6*j+k))
        surface('Self-fabric welt', verts, faces, 'piping')

    def pillow(back):
        # Local Y is the outward normal. Local +Z points towards the front
        # of the seat and down the back, following the continuous fabric wale.
        angle = math.radians(73 if back else -4)
        origin = Vector((0, .477, -.231) if back else (0, .347, .097))
        up = Vector((0, cos(angle), sin(angle)))
        along = Vector((0, -sin(angle), cos(angle)))
        width, depth = (.299, .196) if back else (.312, .275)

        def place(x, y, z):
            # Bow the back around the sitter and deepen the seat at the hips.
            bend = .035*(x/width)**2 if back else .012*(x/width)**2 - .007*(1-z/depth)
            return origin + Vector((x, 0, 0)) + up*(y + bend) + along*z

        anchors = [(i*.106, j*(.058 if back else .083) - (.017 if back else 0))
                   for i in (-1, 1) for j in (-1, 1)]

        def loft(x, z):
            u, v = x / (width-.041), z / (depth-.041)
            # Rounded crowns meet the rolled margin under mild tension.
            h = .056 + .033*(1 - u**4)*(1 - v**4)
            for index, (cx, cz) in enumerate(anchors):
                dx, dz = x - cx, z - cz
                rr = dx*dx + dz*dz
                h -= .034*exp(-rr/.0018) + .009*exp(-rr/.00022)
                # Four short gathering folds end well before the seam.
                a = math.atan2(dz, dx) + .17*sin(index*3 + 22*dx)
                h -= .007 * exp(-rr/.0025) * sin(2*a)**8 * (1-exp(-rr/.00018))
            return h

        nx, nz = 60, 48
        verts, uv, faces = [], [], []
        for j in range(nz+1):
            v = 2*j/nz - 1
            for i in range(nx+1):
                u = 2*i/nx - 1
                x = (width-.041) * u * math.sqrt(1 - .25*v**6)
                z = (depth-.041) * v * math.sqrt(1 - .25*u**6)
                verts.append(place(x, loft(x, z), z))
                uv.append((x, -z))
                if i and j:
                    n = len(verts)-1
                    faces.append((n-nx-2, n-1, n, n-nx-1))

        # Carry the exact top boundary around a rolled edge. Gather underside
        # loops into a flat centre concealed by the continuous bucket shell.
        rim = list(range(nx)) + [nx + j*(nx+1) for j in range(nz)]
        rim += [nz*(nx+1) + nx-i for i in range(nx)] + [(nz-j)*(nx+1) for j in range(nz)]
        count = len(rim)
        previous = rim
        for offset, height in [(.016,.052), (.030,.042), (.038,.026), (.041,.011),
                               (.040,0), (.041,-.012), (.036,-.035), (.024,-.051),
                               (.003,-.059), (-.03,-.065), (-.095,-.067)]:
            row = []
            for i, k in enumerate(rim):
                x0, v0 = uv[k]
                x = x0 * (width-.041+offset)/(width-.041)
                z = -v0 * (depth-.041+offset)/(depth-.041)
                row.append(len(verts))
                verts.append(place(x, height, z))
                # Continue the grain around the front roll and down both sides.
                arc = (.056-height)*.85
                uv.append((x0*(1 + arc/(width-.041)), v0*(1 + arc/(depth-.041))))
            for i in range(count):
                j = (i+1) % count
                faces.append((previous[i], previous[j], row[j], row[i]))
            if height == 0:
                welt([verts[i] for i in row], up)
            previous = row
        centre = len(verts)
        verts.append(place(0, -.068, 0))
        uv.append((0, 0))
        for i in range(count):
            faces.append((previous[i], previous[(i+1) % count], centre))
        surface('Reclined cushion' if back else 'Seat cushion', verts, faces, 'corduroy', uv)

        # The buttons sit in the bottom of their gathers, following the local tilt.
        buttons, caps = [], []
        for x, z in anchors:
            y = loft(x, z)
            start = len(buttons)
            for row, (r, h) in enumerate([(.010, -.003), (.0115, .006), (.010, .010), (.007, .012)]):
                for i in range(16):
                    a = math.tau*i/16
                    buttons.append(place(x+r*cos(a), y+h, z+r*sin(a)))
                    if row:
                        p = start + (row-1)*16 + i
                        q = start + (row-1)*16 + (i+1)%16
                        caps.append((p, p+16, q+16, q))
            caps.append(tuple(range(start, start+16)))
            caps.append(tuple(range(len(buttons)-1, len(buttons)-17, -1)))
        surface('Cloth-covered buttons', buttons, caps, 'piping')

    def shell():
        # A continuous bent shell carries both cushions on the pivot. Sections
        # describe half-width, inner Y/Z, outer Y/Z, side lift and side wrap.
        sections = [
            (.210, .290, .298, .276, .302, .005, 0),
            (.258, .296, .283, .245, .289, .016, 0),
            (.286, .295, .244, .217, .251, .037, 0),
            (.294, .294, .168, .192, .173, .058, 0),
            (.295, .288, .046, .181, .042, .066, 0),
            (.294, .282,-.064, .182,-.082, .067, .009),
            (.293, .277,-.136, .187,-.157, .067, .020),
            (.292, .284,-.194, .209,-.222, .055, .029),
            (.291, .314,-.226, .256,-.267, .036, .036),
            (.289, .366,-.245, .327,-.292, .012, .038),
            (.288, .445,-.268, .422,-.319, 0, .036),
            (.285, .555,-.301, .539,-.352, 0, .034),
            (.277, .610,-.320, .602,-.369, 0, .033),
            (.255, .638,-.331, .630,-.374, 0, .030),
            (.210, .650,-.343, .649,-.368, 0, .026),
        ]
        verts, uv, faces = [], [], []
        steps = 40
        length = 0
        for row, (w, iy, iz, oy, oz, lift, wrap) in enumerate(sections):
            if row:
                length += math.hypot(oy-sections[row-1][3], oz-sections[row-1][4])
            for i in range(steps):
                a = i * math.tau / steps
                x = math.copysign(abs(sin(a))**.61, sin(a))
                t = .5 - .5*math.copysign(abs(cos(a))**.58, cos(a))
                verts.append((w*x, iy + t*(oy-iy) + lift*x*x*t, iz + t*(oz-iz) + wrap*x*x))
                uv.append((w*x, length))
                if row:
                    p = (row-1)*steps + i
                    q = (row-1)*steps + (i+1)%steps
                    faces.append((p, q, q+steps, p+steps))
        faces.append(tuple(reversed(range(steps))))
        faces.append(tuple(range(len(verts)-steps, len(verts))))
        cradle = surface('Upholstered bucket', verts, faces, 'corduroy', uv)
        refine = cradle.modifiers.new('Rolled shell edges', 'SUBSURF')
        refine.levels = refine.render_levels = 1

    def pedestal():
        cylinder = api['cylinder']
        for name, radius, lo, hi, mat in [
            ('Pressure plate', .102, .164, .192, 'steel-dark'),
            ('Bearing housing', .063, .146, .171, 'chrome'),
            ('Swivel stem', .029, .070, .151, 'steel-dark'),
            ('Collar', .034, .087, .102, 'chrome'),
            ('Hub', .043, .033, .089, 'chrome'),
        ]:
            cylinder(name, radius, hi-lo, (0, (hi+lo)/2, 0), mat, 'y', 32)

        for i in range(5):
            angle = i*math.tau/5 + .31
            x, z = sin(angle), cos(angle)
            # Taper the section and turn down the last few millimetres at the glide.
            rail, faces = [], []
            for r, y, w, h in [(.028,.062,.020,.013), (.11,.052,.017,.011),
                                (.270,.029,.013,.008), (.289,.026,.013,.009)]:
                for side, rise in [(-w,-h), (w,-h), (w,h), (-w,h)]:
                    rail.append((r*x + side*z, y+rise, r*z - side*x))
            for j in range(0, 12, 4):
                for k in range(4):
                    p, q = j+k, j+(k+1)%4
                    faces.append((p, q, q+4, p+4))
            faces.extend([(3,2,1,0), (12,13,14,15)])
            spoke = surface('Tapered spoke', rail, faces, 'chrome', smooth=False)
            api['bevel'](spoke, .0035, 3)
            cylinder('Rubber glide', .016, .018, (.272*x,.009,.272*z), 'rubber', 'y', 16)
            cylinder('Glide cap', .013, .008, (.272*x,.018,.272*z), 'silver', 'y', 16)

    pedestal()
    shell()
    pillow(False)
    pillow(True)
