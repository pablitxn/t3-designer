"""Storage drafts after IKEA ES 202.758.14 and 506.107.39.

The product drawings give the outer dimensions, cubby openings and shelf
clearance. Board thicknesses, fasteners, stains and rear details are estimates.
All positions use the asset library's (width, height, depth) coordinates.
"""
import math

import bpy
import numpy as np

from create_current_assets import OWNER, app_loc, box, cylinder, link_part, material
from current.finishes import field, finish, normal


def _laminated_panel(name, dimensions, location):
    # Slightly glossier edge banding on both open faces. A recessed glue
    # line and the rounded ends of adjacent bands leave a real joint.
    w, h, d = dimensions
    x, y, z = location
    box(name, (w, h, d - .004), location, 'Soft white acrylic', .001)
    for end in (-1, 1):
        box('Satin edge band', (w - .0006, h - .0006, .002),
            (x, y, z + end * (d / 2 - .001)), 'White edging', .0007)


def kallax():
    """Four through openings of 335 mm with a continuous horizontal divider."""
    lacquer = material('Soft white acrylic', (.817, .815, .782), roughness=.41)
    material('White edging', (.85, .847, .814), roughness=.28)
    _, _, noise = field(128, 128, 202)
    stipple = noise(116, 116) + .36 * noise(57, 57)
    finish(lacquer, 'Acrylic', OWNER, relief=normal(stipple, .009),
           roughness=.41 + .022 * stipple[::2, ::2])
    _laminated_panel('Bottom rail', (.765, .0385, .390), (0, .02125, 0))
    _laminated_panel('Top rail', (.765, .0375, .390), (0, .74525, 0))
    _laminated_panel('Centre shelf', (.686, .016, .388), (0, .3835, 0))
    for height in (.208, .559):
        _laminated_panel('Divider', (.016, .335, .388), (0, height, 0))
    for x in (-.36275, .36275):
        _laminated_panel('Upright', (.0395, .686, .390), (x, .3835, 0))
        for depth in (-.159, .159):
            box('Floor pad', (.036, .002, .036), (x, .001, depth), 'charcoal', .0006)
            cylinder('Fastener', .0065, .0009, (x, .76445, depth), 'silver', vertices=16)
            cylinder('Hex socket', .0024, .0002, (x, .7649, depth), 'steel-dark', vertices=6)


def _pine():
    # Warp longitudinal grain around small elliptical knots in the clear stain.
    u, v, noise = field(512, 256, 506)
    cut = u + .008 * noise(6, 2) + .003 * noise(17, 4)
    knots = np.zeros_like(u)
    for across, along in ((.34, .63), (.57, .22), (.69, .78)):
        r2 = ((u - across) / .011)**2 + ((v - along) / .024)**2
        cut -= .72 * (u - across) * np.exp(-r2 / 9)
        knots += np.exp(-r2)
    rings = 67 * cut + .48 * noise(16, 3, cut) + .23 * noise(35, 2, cut)
    latewood = (.5 + .5 * np.cos(math.tau * rings))**4
    fibres = noise(396, 17, cut) + .36 * noise(487, 51, cut)
    grain = (.04 * noise(16, 2, cut) + .033 * fibres - .064 * latewood
             - .29 * knots + .037 * np.sin(21 * knots))
    # The partially opaque stain mutes the knots and levels raised growth rings.
    for name, tint, opacity, roughness in (
        ('Honey pine', (.79, .664, .51), 1, .37),
        ('Sage pine', (.558, .646, .579), .36, .45),
    ):
        mat = material(name, tuple(channel**2.2 for channel in tint), roughness=roughness)
        relief = normal((latewood + .43 * fibres)[::2, ::2], .055 * opacity)
        gloss = roughness + opacity * (.063 * latewood - .034 * fibres)[::4, ::4]
        color = np.array(tint) + opacity * grain[:, :, None]
        finish(mat, name, OWNER, color, relief, gloss)


def _board(name, dims, loc, mat='Sage pine'):
    board = box(name, dims, loc, mat, .0015)
    # The library maps V vertically on faces and front-to-back on top.
    # Rotate the cut on faces parallel to a horizontal board's long axis.
    across = dims[0] > dims[2]
    for face in board.data.polygons:
        if (across and not face.normal.x) or (not across and face.normal.x):
            for index in face.loop_indices:
                loop = board.data.uv_layers.active.data[index]
                loop.uv = loop.uv.y, loop.uv.x


def _turned_knob():
    # Depth and radius in mm. The narrow cove flares into a flat-faced pull
    # with a rolled lip. The cut across the end follows the neck grain.
    sections = [(154, 8.3), (156, 8.3), (157, 7.8), (159, 6.5),
                (161.5, 6.2), (164, 6.5), (165.5, 7.7), (167, 11.4),
                (168, 12.2), (169, 12.5), (173, 12.5), (174.4, 11.9),
                (175, 10.7), (175, 9.6)]
    n = 32
    vertices, faces, uvs = [], [], []
    for depth, radius in sections:
        for i in range(n):
            a = i * math.tau / n
            x, y = radius * math.cos(a), radius * math.sin(a)
            vertices.append(app_loc((x / 1000, .6425 + y / 1000, depth / 1000)))
            uvs.append((.4 + .0028 * (x - y), .5 + .002 * (x + y + depth - 175)))
    for j in range(0, len(vertices) - n, n):
        for i in range(n):
            a, b = j + i, j + (i + 1) % n
            faces.append((a, b, b + n, a + n))
    faces.extend((tuple(reversed(range(n))), tuple(range(len(vertices) - n, len(vertices)))))
    mesh = bpy.data.meshes.new('Turned pine pull')
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    for face in mesh.polygons:
        face.use_smooth = len(face.vertices) == 4
    uv = mesh.uv_layers.new()
    for loop in mesh.loops:
        uv.data[loop.index].uv = uvs[loop.vertex_index]
    knob = bpy.data.objects.new(mesh.name, mesh)
    bpy.context.scene.collection.objects.link(knob)
    link_part(knob, 'Turned pull', 'Honey pine')


def hemnes():
    """Grey-green stained pine, clear-stained overhanging top and turned knob."""
    _pine()
    _board('Top', (.46, .017, .35), (0, .6915, 0), 'Honey pine')
    # Seat the shelf and aprons a few mm into the taper on each post.
    _board('Lower shelf', (.327, .016, .306), (0, .258, 0))
    for side in (-1, 1):
        _board('Side apron', (.016, .097, .256), (side * .167, .6345, 0))
        _board('Runner', (.017, .020, .242), (side * .1505, .618, 0), 'Honey pine')
        for end in (-1, 1):
            leg = box('Tapered post', (.031, .683, .031),
                      (side * .1695, .3415, end * .1395), 'Sage pine', .0015)
            # Keep the outer faces plumb. Inner faces taper to 20 mm feet.
            for vertex in leg.data.vertices:
                p = vertex.co
                if p.z < 0:
                    if p.x * side < 0:
                        p.x += side * .011
                    if p.y * end > 0:
                        p.y -= end * .011
    _board('Rear apron', (.316, .097, .016), (0, .6345, -.139))
    _board('Lower front rail', (.316, .016, .024), (0, .594, .140))
    _board('Drawer box', (.284, .068, .246), (0, .642, .016), 'Honey pine')
    _board('Drawer front', (.302, .075, .016), (0, .6425, .147))
    _turned_knob()
