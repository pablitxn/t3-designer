"""Office studies in metres. Joinery and component profiles are estimates."""
import math

import bpy

import create_current_assets as library
from create_current_assets import bevel, box, cylinder, tube
from current.finishes import field, finish, normal


def _profile(name, rings, material, *, closed=True):
    """Bridge matching outlines around a hole or between two flat caps."""
    count = len(rings[0])
    vertices = [point for ring in rings for point in ring]
    faces = []
    for i in range(len(rings) if closed else len(rings) - 1):
        a, b = i * count, (i + 1) * count % len(vertices)
        for j in range(count):
            k = (j + 1) % count
            faces.append((a+j, a+k, b+k, b+j))
    if not closed:
        faces.append(tuple(reversed(range(count))))
        faces.append(tuple(range(len(vertices)-count, len(vertices))))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    library.scene.collection.objects.link(obj)
    return library.link_part(obj, name, material)


def _circle(radius, height, y=0, segments=80):
    return [(radius*math.cos(a), y+radius*math.sin(a), height)
            for a in (math.tau*i/segments for i in range(segments))]


def _bore(part, x, y, height, radius, segments):
    """Drill before edge finishing so the hole has a real return and a soft lip."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=segments, radius=radius, depth=.08,
                                       location=(x, y, height))
    tool = bpy.context.object
    cut = part.modifiers.new('Through bore', 'BOOLEAN')
    cut.operation = 'DIFFERENCE'
    cut.object = tool
    bpy.context.view_layer.objects.active = part
    bpy.ops.object.modifier_apply(modifier=cut.name)
    bpy.data.objects.remove(tool, do_unlink=True)


def _end_frame():
    # Rolled corners continue around the underside of the powder-coated hoop.
    def outline(x, radius):
        points = []
        for i, (y, z) in enumerate(((.215, .027), (.215, .500),
                                    (-.215, .500), (-.215, .027))):
            for step in range(6):
                angle = (i - 1 + step/5)*math.pi/2
                points.append((x, y+radius*math.cos(angle), z+radius*math.sin(angle)))
        return points
    frame = _profile('Steel end frame', [
        outline(.492, .027), outline(.523, .027),
        outline(.523, .011), outline(.492, .011),
    ], 'micke-powder')
    bevel(frame, .0018)
    for depth in (-.210, .210):
        cylinder('Frame fixing', .007, .003, (.5075, .510, depth), 'silver', vertices=16)
        cylinder('Hex socket', .003, .0006, (.5075, .5085, depth), 'steel-dark', vertices=6)


def _drawer(x, width):
    # A rolled upper edge on the pull, recessed tray and runners under each side.
    box('Drawer front', (width, .105, .017), (x, .654, .241), 'micke-lacquer', .003)
    box('Drawer floor', (width-.014, .006, .343), (x, .608, .061), edge=.001)
    box('Drawer back', (width-.014, .114, .012), (x, .658, -.117), edge=.001)
    for side in (-1, 1):
        box('Drawer cheek', (.012, .083, .343),
            (x+side*(width/2-.013), .6525, .061), edge=.001)
        box('Folded runner', (.009, .014, .332),
            (x+side*(width/2-.0025), .610, .060), 'micke-powder', .0014)


def micke():
    """MICKE 802.130.74, with storage on the left and the cable shelf at the back."""
    library.material('micke-powder', (.676, .700, .724), roughness=.34)
    lacquer = library.material('micke-lacquer', (.821, .824, .802), roughness=.25)
    # Very fine stipple in the acrylic clear coat catches only grazing light.
    _, _, noise = field(128, 128, 80213074)
    finish(lacquer, 'Acrylic', library.OWNER, roughness=.25+.035*noise(112, 112))
    top = box('Writing surface', (1.05, .031, .50), (0, .7335, 0), 'micke-lacquer', 0)
    _bore(top, 0, .19, .734, .041, 64)
    bevel(top, .002)
    rim = _profile('Cable grommet', [
        _circle(radius, height, .19, 64) for radius, height in (
            (.0409, .718), (.0409, .749), (.046, .749), (.046, .7495),
            (.045, .750), (.038, .750), (.036, .748), (.036, .718),
        )
    ], 'silver')
    bevel(rim, .00018)

    for x in (-.507, -.191):
        box('Cabinet side', (.036, .714, .50), (x, .361, 0), edge=.0015)
        for depth in (-.207, .207):
            box('Glide', (.021, .004, .052), (x, .002, depth), 'micke-powder', .001)
    box('Cabinet base', (.280, .033, .50), (-.349, .0205, 0), edge=.0015)
    box('Door', (.274, .541, .017), (-.349, .311, .241), 'micke-lacquer', .0025)
    for height in (.220, .397):
        box('Adjustable shelf', (.280, .016, .420), (-.349, height, .005), edge=.001)
    for height in (.106, .516):
        box('Hinge cup', (.037, .049, .005), (-.462, height, .230), 'silver', .0014)
        box('Hinge arm', (.030, .017, .054), (-.474, height, .201), 'silver', .002)
    box('Upper end panel', (.035, .191, .50), (.5075, .6225, 0), edge=.0015)
    _end_frame()
    _drawer(-.349, .275)
    _drawer(.1585, .658)
    box('Cable shelf', (.663, .015, .121), (.1585, .535, -.184), edge=.001)
    box('Cable rail', (.663, .132, .015), (.1585, .608, -.135), edge=.001)


def marius():
    """MARIUS 101.356.59, a perforated seat on two crossed bent steel tubes."""
    plastic = library.material('marius-seat', (.020, .021, .023), roughness=.45)
    _, _, noise = field(128, 128, 10135659)
    speckle = noise(112, 112)
    finish(plastic, 'Moulded polypropylene', library.OWNER,
           relief=normal(speckle, .018), roughness=.45+.05*speckle)
    library.material('marius-steel', (.012, .013, .015), roughness=.25)
    # The seat dips in the centre and rolls over a shallow underside rim.
    seat = _profile('Seat', [_circle(r, h) for r, h in (
        (.114, .438), (.128, .440), (.155, .434), (.156, .430),
        (.159, .430), (.160, .431), (.160, .436), (.159, .439),
        (.157, .440), (.138, .448), (.130, .450), (.124, .450),
        (.119, .448), (.114, .446),
    )], 'marius-seat', closed=False)
    for i in range(8):
        angle = math.tau*(i+.5)/8
        _bore(seat, .087*math.cos(angle), .087*math.sin(angle), .442, .017, 24)
    uv = seat.data.uv_layers.new()
    for face in seat.data.polygons:
        face.use_smooth = len(face.vertices) == 4
        for index in face.loop_indices:
            x, y, z = seat.data.vertices[seat.data.loops[index].vertex_index].co
            uv.data[index].uv = ((x+.25*z)*12, (y+.25*z)*12)
    bevel(seat, .0013)

    # Leave room for the lower tube to pass beneath the upper one at the bolt.
    for dx, dz in ((1, 0), (0, 1)):
        arc = [(.14+.034*math.cos(i*math.pi/16), .395+.034*math.sin(i*math.pi/16))
               for i in range(9)]
        leg = [(.190, .006), *arc, (.049, .429), (.040, .429-.002*dz),
               (.022, .429-.016*dz), (.013, .429-.018*dz)]
        points = [(-r*dx, h, -r*dz) for r, h in leg]
        points.extend((r*dx, h, r*dz) for r, h in reversed(leg))
        frame = tube('Bent frame', points, .009, 'marius-steel')
        # Converting a capped Blender curve leaves duplicate vertices at each end.
        frame.modifiers.new('Weld end caps', 'WELD').merge_threshold = .000001
        for sign in (-1, 1):
            cylinder('Foot plug', .010, .007, (sign*.190*dx, .0035, sign*.190*dz),
                     'marius-seat', vertices=16)
            x, z = sign*.118*dx, sign*.118*dz
            cylinder('Stacking buffer', .008, .006, (x, .418, z), 'marius-seat', vertices=16)
            cylinder('Seat fixing', .004, .001, (x, .4148, z), 'steel-dark', vertices=16)
    cylinder('Washer', .009, .002, (0, .402, 0), 'steel-dark', vertices=16)
    cylinder('Crossing nut', .007, .007, (0, .398, 0), 'silver', vertices=6)
    cylinder('Bolt end', .0035, .003, (0, .393, 0), 'steel-dark', vertices=16)
