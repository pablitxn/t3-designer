"""Original textile studies. Outer dimensions follow the Spanish product pages.

The patchwork layout, yarn construction, binding and relief are interpretations.
All maps are generated from seeded fields, with no product imagery embedded.
"""
import math

import bpy
import numpy as np

import create_current_assets as library
from current_finishes import field, finish, normal


def _binding(name, tint):
    """A separate strip of wrapped yarn follows the edge, including each corner."""
    u, v, noise = field(128, 32, 112)
    fibre = noise(118, 23)
    thread = np.cos(math.tau*(16*u+.76*v+.05*noise(16, 2)))
    colour = np.array(tint)*(1+.12*thread+.09*fibre)[:, :, None]
    material = library.material(name, tint, roughness=.83)
    finish(material, name, library.OWNER, colour, normal(thread+.3*fibre, .25))
    return material


def _rug(name, width, length, thickness, edge, repeat, *, circular=False):
    """Use a closed profile with a recessed seam and a slightly raised selvedge."""
    def ring(inset, z):
        if circular:
            radius = width/2-inset
            return [(radius*math.cos(i*math.tau/192), radius*math.sin(i*math.tau/192), z)
                    for i in range(192)]
        points = []
        radius = .027-inset
        for corner, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
            for step in range(7):
                a = math.pi/2*(corner+step/6)
                points.append((sx*(width/2-.027)+radius*math.cos(a),
                               sy*(length/2-.027)+radius*math.sin(a), z))
        return points

    profile = ((.38, 0), (.10, .12), (0, .42), (.03, .74), (.25, .96),
               (.62, 1), (.94, .90), (1.06, .78), (1.24, .95))
    rings = [ring(inset*thickness, height*thickness) for inset, height in profile]
    size = len(rings[0])
    vertices = [point for outline in rings for point in outline]
    distance = [0]
    for index in range(size):
        distance.append(distance[-1]+math.dist(rings[2][index], rings[2][(index+1) % size]))
    repeats = round(distance[-1]/.068)
    faces, coords = [], []
    for i in range(len(rings)-1):
        a, b = i*size, (i+1)*size
        for j in range(size):
            k = (j+1) % size
            faces.append((a+j, a+k, b+k, b+j))
            coords.append([(distance[p]/distance[-1]*repeats, .03+.115*q)
                           for p, q in ((j, i), (j+1, i), (j+1, i+1), (j, i+1))])
    faces.extend((tuple(reversed(range(size))), tuple(range(len(vertices)-size, len(vertices)))))
    for face in faces[-2:]:
        coords.append([(.5+vertices[i][0]/repeat[0], .5+vertices[i][1]/repeat[1]) for i in face])
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    library.scene.collection.objects.link(obj)
    library.link_part(obj, name, name)
    mesh.materials.append(edge)
    if not circular:
        mesh.materials.append(library.material('Rubber backing', (.11, .096, .081), roughness=.91))
    uv = mesh.uv_layers.new()
    for face, mapping in zip(mesh.polygons, coords):
        if len(face.vertices) == 4:
            face.material_index = 1
            face.use_smooth = True
        elif not circular and face.normal.z < 0:
            face.material_index = 2
        for index, point in zip(face.loop_indices, mapping):
            uv.data[index].uv = point


def elsystem():
    """ELSYSTEM 305.809.22. Asymmetric patchwork in turmeric, ink, stone and cream."""
    u, v, noise = field(384, 576, 30580922)
    nap = noise(359, 544)
    x = u+.0018*nap+.002*noise(27, 23)
    y = v+.0015*noise(367, 526)
    ink, gold, ivory, stone, sand = range(5)
    palette = np.array([(.128, .119, .110), (.970, .716, .119), (.975, .940, .829),
                        (.490, .475, .423), (.858, .753, .587)])
    # Large grouped motifs stay legible at apartment scale. Each block has its
    # own stripe direction so that the silhouettes read across the joins.
    design = np.full(x.shape, ivory)
    checks = (np.floor(x*8)+np.floor(y*12)) % 2
    design[(x < .50) & (y < 1/3) & (checks == 0)] = ink
    design[(x >= .50) & (y < 1/3)] = gold
    design[(x >= .50) & (y < .15) & ((x*16) % 1 < .38)] = ink
    design[(y >= 1/3) & (x < .25)] = gold
    design[(y >= 1/3) & (y < 2/3) & (x >= .25)] = sand
    design[(y >= 1/3) & (y < 2/3) & (x >= .75)] = ink
    design[(x < .50) & (y >= 2/3)] = stone
    design[(x < .50) & (y >= 2/3) & ((y*21) % 1 < .54)] = ivory
    design[(x >= .50) & (y >= 2/3)] = gold
    # A broken wheel ties together the central colour panels.
    radius = np.hypot(x-.50, 1.5*(y-.50))
    design[(radius < .344) & (x < .50)] = ink
    design[(radius < .344) & (x >= .50)] = ivory
    design[(radius < .246) & (y < .50)] = gold
    design[(radius < .246) & (y >= .50) & (x < .50)] = ivory
    design[(radius < .246) & (y >= .50) & (x >= .50)] = ink
    design[radius < .117] = stone
    design[(radius < .117) & (x < .50)] = gold
    design[np.hypot(x-.75, 1.5*(y-5/6)) < .118] = ink

    pile = nap+.52*noise(270, 100)+.28*noise(38, 290)
    bloom = 1+.105*pile+.048*noise(21, 38)
    material = library.material('Elsystem', (.7, .55, .23), roughness=.84)
    finish(material, 'Cut pile', library.OWNER, palette[design]*bloom[:, :, None],
           normal(pile, .21), (.86-.062*pile)[::3, ::3])
    _rug('Elsystem', 1.33, 1.95, .007, _binding('Overlock', (.32, .271, .209)), (1.33, 1.95))


def lohals():
    """LOHALS 105.040.24. Flatwoven jute with heathered strands and a bound rim."""
    u, v, noise = field(320, 320, 10504024)
    # The slope reverses between pairs of yarns. Finer fibres follow the
    # same displacement, preserving their direction over and under each pick.
    row = 20*v + .085*noise(7, 15)
    along = 24*u + .38*np.abs((row % 2)-1) + .09*noise(16, 11)
    ridges = np.abs(np.sin(math.pi*row))**.46
    loops = np.abs(np.sin(math.pi*along))**.65
    fuzz = noise(316, 309)
    twist = np.cos(math.tau*(3*along+row+.085*fuzz))
    relief = ridges*(.58+.42*loops)+.082*twist+.071*fuzz
    shade = .74+.31*relief+.12*noise(6, 64)+.08*noise(31, 11)+.061*fuzz
    colour = np.array([.832, .697, .493])*shade[:, :, None]
    material = library.material('Lohals', (.55, .36, .21), roughness=.84)
    finish(material, 'Twisted jute', library.OWNER, colour, normal(relief, .72),
           (.93-.136*relief)[::2, ::2])
    _rug('Lohals', 2.30, 2.30, .014, _binding('Bound jute', (.693, .529, .332)),
         (.334, .304), circular=True)
