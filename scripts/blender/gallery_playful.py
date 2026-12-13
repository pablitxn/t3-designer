"""Static, independently modelled studies of three IKEA Spain designs.

Profiles, hinges, hood folds, hidden supports and colour matches are estimates.
All parts use Blender coordinates in metres, with the front facing -Y.
"""
from math import cos, pi, sin, tau

import bmesh
import numpy as np

import create_current_assets as library
from current_finishes import field, finish, normal
from gallery_tables import _loft, _rounded


def _ring(r, z, n=48, x=0, y=0):
    return [(x + r * cos(i * tau / n), y + r * sin(i * tau / n), z) for i in range(n)]


def _satin(name, color, roughness, seed):
    mat = library.material(name, color, roughness=roughness)
    _, _, noise = field(64, 64, seed)
    grain = noise(59, 59)
    finish(mat, name, library.OWNER, roughness=roughness + .032 * grain,
           relief=normal(grain, .017))


def _tube(name, path, radius, material):
    """Weld the coincident end-cap vertices from Blender's curve conversion."""
    mesh = library.tube(name, path, radius, material).data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=.000001)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()


def mammut():
    """A low circular seat on three exaggerated, flaring trumpet feet."""
    paint = 'mammut-sun'
    _satin(paint, (.99, .615, .006), .36, 20382324)
    _loft('Rolled seat', [_ring(r, z, 64) for r, z in (
        (.119, .256), (.137, .256), (.145, .259), (.149, .265),
        (.150, .272), (.149, .284), (.146, .291), (.139, .296),
        (.123, .298), (.090, .2995), (.047, .300)
    )], paint)
    for i in range(3):
        angle = tau * i / 3 + pi / 12
        # Keep the moulded feet level as the leg sweeps outwards.
        def section(z, r):
            offset = .096 + .050 * (1 - z / .26) ** 1.25
            return _ring(r, z, 28, offset * cos(angle), offset * sin(angle))

        _loft('Flared foot', [section(z, r) for z, r in (
            (0, .039), (.002, .045), (.006, .049), (.013, .050),
            (.038, .048), (.093, .041), (.162, .034), (.210, .033),
            (.235, .035), (.249, .039), (.254, .041), (.260, .042)
        )], paint)


def ps2026():
    """Open position with a continuous bent handle and scissor frame."""
    paint = 'ps-oxblood'
    _satin(paint, (.434, .015, .026), .37, 80621067)
    _loft('Radiused worktop', [
        _rounded(0, -.010, z, .250 - inset, .190 - inset, .040 - inset, 8)
        for z, inset in ((.490, .003), (.491, .001), (.493, 0),
                         (.507, 0), (.509, .001), (.510, .003))
    ], paint)
    for side in (-1, 1):
        # Fold the underframe in two parallel planes with a captive pivot.
        for sign in (-1, 1):
            x = side * (.180 + sign * .010)
            _tube('Crossed steel leg', [(x, .008, -.165 * sign), (x, .481, .165 * sign)], .009, paint)
            library.cylinder('Foot glide', .010, .008, (x, .004, -.165 * sign), 'rubber', vertices=16)
            library.box('Folding cleat', (.036, .023, .042), (x, .480, .165 * sign), paint, .006)
        library.cylinder('Hinge barrel', .014, .047, (.18 * side, .2445, 0), paint, 'x', 20)
        library.cylinder('Hinge pin', .008, .003, (.204 * side, .2445, 0), 'silver', 'x', 16)
        library.cylinder('Cross rail', .009, .38, (0, .48, .165 * side), paint, 'x', 16)
        library.box('Handle socket', (.033, .028, .045), (.19 * side, .475, -.173), paint, .004)

    bow = [(-.19, .475, -.19)]
    for side in (-1, 1):
        for j in range(11):
            angle = (10 - j if side < 0 else j) * pi / 20
            bow.append((side * (.132 + .058 * sin(angle)), .642 + .058 * cos(angle), -.19))
    bow.append((.19, .475, -.19))
    _tube('Rounded carry handle', bow, .010, paint)


def lomsk():
    """Swivel pod with an inclined rolled shell and a half-open woven hood."""
    shell, seat, cloth = 'lomsk-shell', 'lomsk-red', 'lomsk-linen'
    _satin(shell, (.854, .820, .734), .34, 30609237)
    library.material(seat, (.74, .014, .013), roughness=.38)
    mat = library.material(cloth, (.79, .735, .635), roughness=.84)
    u, v, noise = field(96, 96, 30609238)
    weave = np.sin(32 * tau * u) * np.cos(32 * tau * v) + .42 * noise(95, 95)
    finish(mat, 'Canopy', library.OWNER, relief=normal(weave, .12), roughness=.80 - .06 * weave)
    _loft('Low swivel base', [_ring(r, z, 64) for r, z in (
        (.253, 0), (.263, .004), (.269, .012), (.269, .019), (.265, .025),
        (.245, .031), (.195, .038), (.145, .049), (.120, .061), (.111, .079),
        (.108, .098), (.092, .115)
    )], shell)
    library.cylinder('Pivot seam', .115, .007, (0, .078, 0), seat)

    # The outside and lining share a rolled edge. The normal to the opening
    # points up and forward, so the body cradles the seat from underneath.
    def bowl(scale, depth):
        return [(.28 * scale * cos(t), -.032 + .248 * scale * sin(t) - .74 * depth,
                 .465 + .285 * scale * sin(t) + .673 * depth)
                for t in (i * tau / 64 for i in range(64))]

    outer = [bowl(sin(j * pi / 32), -.361 * cos(j * pi / 32)) for j in range(1, 17)]
    edge = [bowl(.993, .006), bowl(.978, .009), bowl(.959, .006)]
    liner = [bowl(.949 * sin(j * pi / 32), -.341 * cos(j * pi / 32)) for j in range(16, 0, -1)]
    _loft('Egg shell and lining', outer + edge + liner, shell)
    _loft('Red seat insert', [_ring(r, z, 56, y=-.059) for r, z in (
        (.105, .126), (.146, .142), (.165, .154), (.177, .170), (.176, .181),
        (.166, .186), (.143, .184), (.098, .174), (.053, .170)
    )], seat)

    # Pleats gather towards both pivot caps. Return along the underside
    # with a small thickness to keep the interior visible in the web viewer.
    def canopy(t, j, inset=0):
        theta = .71 - j * 1.18 / 25
        r = (.372 - .020 * sin(j * pi / 5) ** 2 - inset) * cos(t)
        return ((.279 - inset) * sin(t), -.032 + r * sin(theta), .465 + r * cos(theta))

    angles = [(i / 40 - .5) * 3.015 for i in range(41)]
    sections = [[canopy(t, j) for j in range(26)] +
                [canopy(t, j, .003) for j in reversed(range(26))] for t in angles]
    fabric = _loft('Gathered folding hood', sections, cloth)
    uv = fabric.uv_layers.new()
    for loop in fabric.loops:
        i, j = divmod(loop.vertex_index, 52)
        uv.data[loop.index].uv = (i / 5, min(j, 51 - j) / 5)
    for j in range(0, 26, 5):
        points = [(x, z, -y) for x, y, z in (canopy(t, j) for t in angles)]
        _tube('Stitched hood rib', points, .005 if j == 25 else .003, cloth)
    for side in (-1, 1):
        library.cylinder('Hood hinge', .039, .025, (.276 * side, .465, .032), shell, 'x', 24)
        library.cylinder('Hinge cap', .027, .009, (.2905 * side, .465, .032), seat, 'x', 24)
