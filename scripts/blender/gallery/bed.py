"""Second study of the off-white FÅGELFJÄLLET frame, facing the foot end.

The three headboard fields, single low foot panel and open oak spine follow
the first study. Mouldings and concealed mounting details are interpretations.
"""


def build(api):
    """Build the bare frame in metres, reserving 1.4 × 2 m above the bearer."""
    box, cylinder = api['box'], api['cylinder']
    bpy = api['bpy']

    def moulding(name, rings, closed=False):
        """Join corresponding corners of a milled profile with mitered edges."""
        verts = [api['app_loc'](point) for ring in rings for point in ring]
        faces = []
        for i in range(len(rings) if closed else len(rings)-1):
            a, b = 4*i, 4*((i+1) % len(rings))
            for j in range(4):
                k = (j+1) % 4
                faces.append((a+j, a+k, b+k, b+j))
        if not closed:
            faces.extend(((3, 2, 1, 0), tuple(range(len(verts)-4, len(verts)))))
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(verts, [], faces)
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        api['scene'].collection.objects.link(obj)
        api['link_part'](obj, name, 'ivory')

    corners = ((1, 1), (-1, 1), (-1, -1), (1, -1))

    def crown(z, top):
        # A fine quirk below the bullnose separates the cap from the posts.
        path = [
            (.750, .013, -.023), (.754, .015, -.020), (.754, .015, -.017),
            (.752, .013, -.016), (.752, .013, -.014), (.756, .016, -.013),
            (.759, .017, -.011), (.760, .0175, -.008), (.760, .0175, -.005),
            (.759, .017, -.003), (.757, .015, -.001), (.754, .012, 0),
        ]
        moulding('Rolled top rail', [
            [(sx*w, top+level, z-sz*d) for sx, sz in corners]
            for w, d, level in path
        ])

    def inset(x, y, z, width, height):
        # Paired beads return into a shadow groove on both sides of the panel.
        box('Recessed field', (width-.023, height-.023, .011),
            (x, y, z), 'ivory-shade', .001)
        bead = [
            (0, .0135), (.002, .014), (.004, .0135), (.005, .0125),
            (.006, .010), (.007, .009), (.010, .008), (.0115, .008),
            (.013, .0065), (.013, .0045),
        ]
        path = bead + [(offset, -depth) for offset, depth in reversed(bead)]
        moulding('Ovolo panel bead', [
            [(x+sx*(width/2-offset), y+sy*(height/2-offset), z+depth)
             for sx, sy in corners]
            for offset, depth in path
        ], closed=True)

    def fastener(x, y, z, side):
        # A dark hex insert inside a satin head. The narrow dark washer
        # makes the fixing legible even under a broad diffuse studio light.
        cylinder('Cup washer', .009, .002, (x, y, z), 'steel-dark', 'x', 16)
        cylinder('Shoulder bolt', .007, .0025, (x+side*.0015, y, z), 'bronze', 'x', 16)
        cylinder('Hex socket', .0026, .0006, (x+side*.0027, y, z), 'steel-dark', 'x', 6)

    def shoe(end):
        # The spine nests in a folded steel saddle, below the mattress plane.
        if end > 0:
            box('Foot panel packing block', (.108, .060, .010),
                (0, .278, 1.0075), 'ivory-shade', .001)
        box('Hanger plate', (.109, .096, .004), (0, .260, end*1.001), 'silver', .001)
        box('Bearer seat', (.054, .004, .059), (0, .218, end*.971), 'silver', .001)
        for sign in (-1, 1):
            box('Saddle cheek', (.004, .069, .059), (sign*.025, .251, end*.971), 'silver', .001)
            for y in (.238, .286):
                cylinder('Hanger fixing', .005, .003, (sign*.041, y, end*.998),
                         'steel-dark', 'z', 12)

    for end, top in ((-1, 1.01), (1, .39)):
        z = end*1.0175
        shoulder = top-.023
        crown(z, top)
        for sign in (-1, 1):
            x = sign*.715
            box('Square upright', (.076, shoulder-.006, .032),
                (x, (shoulder+.006)/2, z), 'ivory', .003)
            box('Inset foot pad', (.064, .007, .026), (x, .0035, z), 'rubber', .001)
            # Inner brackets tie each bed side into its upright.
            box('Rail hanger', (.004, .103, .056),
                (sign*.6995, .257, end*.974), 'silver', .001)
            box('Hanger return', (.055, .103, .004),
                (sign*.725, .257, end*.9995), 'silver', .001)
            for y in (.229, .285):
                fastener(sign*.728, y, end*.966, sign)
        shoe(end)

    head, foot = -1.0175, 1.0175
    for bottom, top in ((.200, .320), (.400, .460), (.950, .987)):
        box('Headboard cross rail', (1.354, top-bottom, .029),
            (0, (top+bottom)/2, head), 'ivory', .002)
    for sign in (-1, 1):
        box('Panel stile', (.038, .49, .029), (sign*.232, .705, head), 'ivory', .002)
    for x in (-.464, 0, .464):
        inset(x, .705, head, .426, .49)

    box('Foot rail', (1.354, .048, .029), (0, .224, foot), 'ivory', .002)
    inset(0, .3075, foot, 1.354, .119)

    for sign in (-1, 1):
        # A stepped lower lip catches grazing light along the painted apron.
        box('Bed side', (.027, .154, 1.996), (sign*.7145, .293, 0), 'ivory', .003)
        box('Lower reveal', (.023, .007, 1.996), (sign*.714, .214, 0), 'ivory-shade', .001)
        box('Rounded lower lip', (.027, .012, 1.996), (sign*.7145, .206, 0), 'ivory', .002)
        box('Slat ledge', (.025, .025, 1.886), (sign*.689, .3075, 0), 'ivory-shade', .002)

    spine = box('Laminated oak centre bearer', (.046, .100, 1.998), (0, .270, 0), 'oak', .002)
    # Keep the timber fibres running from head to foot on both long faces.
    uv = spine.data.uv_layers.active
    for face in spine.data.polygons:
        if abs(face.normal.x) > .9:
            for li in face.loop_indices:
                vertex = spine.data.vertices[spine.data.loops[li].vertex_index]
                uv.data[li].uv = (.5+vertex.co.z*1.6, .5+vertex.co.y*1.6)
