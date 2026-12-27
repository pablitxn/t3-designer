"""Lorena Canals C-MONSTERA. Original contours and seeded cotton finishes.

The plan follows the green Vertbaudet 341003745 photographs. Four clefts and
two islands expose the same ecru canvas. Only the pile stops at those edges.
The reverse, stitch spacing and distribution of the 15 mm height are inferred.
"""
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import math

import bpy
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt


SEED = 341003745
CANVAS = .0024
NAP_REPEAT = .18

# Hand-placed stations in the horizontal packshot, tip on the left. Alternating
# spans are outer lobes and cuts into the nap. The latter close across the
# mouth at canvas level. No part of the photograph is used in the textures.
OUTLINE = (
    [(317, 579), (328, 568), (363, 558), (415, 545), (458, 518), (492, 504),
     (526, 511), (585, 536), (619, 532), (674, 510), (710, 504), (749, 503)],
    [(749, 503), (781, 529), (805, 554), (832, 613), (853, 677), (866, 702),
     (879, 709), (889, 699), (891, 678), (884, 643), (865, 611), (842, 568),
     (809, 530), (783, 512), (783, 504)],
    [(783, 504), (843, 507), (889, 510), (929, 507), (974, 521), (1015, 534),
     (1069, 536), (1111, 549), (1140, 568), (1162, 608), (1175, 656),
     (1176, 694), (1169, 725), (1144, 766), (1098, 800), (1092, 817),
     (1102, 821), (1150, 822), (1195, 826), (1228, 837), (1232, 844),
     (1222, 872), (1216, 889), (1205, 889), (1151, 875), (1103, 871),
     (1057, 875), (1051, 883), (1060, 896), (1101, 931), (1125, 971),
     (1137, 1019), (1132, 1060), (1113, 1116), (1090, 1143), (1066, 1159),
     (1038, 1172), (998, 1218), (958, 1242), (909, 1254), (852, 1256),
     (782, 1254), (685, 1254)],
    [(685, 1254), (706, 1225), (748, 1181), (768, 1142), (785, 1104),
     (802, 1076), (824, 1055), (837, 1026), (834, 997), (825, 985),
     (815, 986), (806, 1002), (789, 1040), (773, 1100), (746, 1156),
     (728, 1178), (692, 1196), (650, 1248), (642, 1254)],
    [(642, 1254), (604, 1249), (552, 1236), (511, 1237), (486, 1227),
     (455, 1203), (380, 1175), (348, 1151), (330, 1126)],
    [(330, 1126), (356, 1124), (391, 1111), (433, 1078), (474, 1057),
     (525, 1016), (547, 985), (558, 961), (553, 954), (536, 958), (492, 989),
     (426, 1047), (389, 1072), (346, 1085), (291, 1090)],
    [(291, 1090), (231, 1055), (209, 1031), (182, 978), (160, 945),
     (136, 928), (95, 920), (88, 916), (96, 900), (129, 850), (154, 788),
     (176, 760), (237, 709), (270, 678), (303, 612)],
    [(303, 612), (344, 603), (394, 615), (448, 642), (490, 668), (541, 715),
     (567, 754), (590, 780), (606, 789), (611, 783), (601, 757), (581, 726),
     (527, 675), (496, 654), (411, 619), (360, 599), (317, 579)],
)
ISLANDS = (
    [(238, 732), (252, 727), (298, 723), (329, 729), (389, 767), (438, 790),
     (452, 809), (451, 817), (435, 812), (376, 781), (330, 771), (276, 746)],
    [(553, 1124), (589, 1085), (632, 1052), (665, 1004), (686, 986), (694, 988),
     (691, 1000), (670, 1018), (652, 1051), (631, 1078), (598, 1096)],
)
# Midrib, lateral veins and forks. The strands converge asymmetrically near
# the petiole. Their colour is continuous across the branch junctions.
RIBS = (
    [(88, 912), (198, 900), (347, 880), (426, 881), (503, 875), (606, 881),
     (730, 872), (820, 870), (902, 872), (975, 874), (1058, 879)],
    [(427, 880), (368, 848), (318, 818), (269, 799)],
    [(618, 880), (552, 808), (474, 730), (426, 690), (378, 661)],
    [(780, 871), (738, 802), (671, 726), (625, 675), (571, 633), (497, 582)],
    [(902, 872), (879, 807), (840, 753), (807, 698), (731, 610)],
    [(902, 872), (953, 784), (976, 725), (992, 671), (1002, 626), (1000, 571)],
    [(992, 671), (963, 613), (934, 581), (903, 552)],
    [(903, 872), (962, 824), (1025, 778), (1076, 722), (1124, 635)],
    [(905, 870), (955, 852), (1001, 842), (1052, 808), (1112, 768), (1163, 732)],
    [(1001, 842), (1044, 836), (1093, 816)],
    [(401, 880), (342, 915), (271, 972)],
    [(535, 877), (479, 921), (424, 971), (384, 1008)],
    [(724, 873), (681, 921), (620, 993), (582, 1035), (517, 1089), (473, 1119)],
    [(823, 871), (787, 944), (741, 1012), (688, 1081), (647, 1125)],
    [(901, 872), (921, 914), (929, 967), (917, 1065), (906, 1109), (858, 1180)],
    [(914, 872), (969, 928), (1011, 1001), (1031, 1076)],
    [(957, 874), (1012, 903), (1054, 932), (1104, 1006)],
)


def smooth_path(anchors, step, closed=False):
    """Chord-length cubic interpolation keeps short returns from overshooting."""
    points = np.asarray(anchors, dtype=float)
    previous = np.roll(points, 1, axis=0)
    following = np.roll(points, -1, axis=0)
    if not closed:
        previous[0] = 2*points[0] - points[1]
        following[-1] = 2*points[-1] - points[-2]
    def unit(v):
        return v / np.linalg.norm(v, axis=1)[:, None]
    tangent = (unit(points-previous) + unit(following-points)) / 2
    pieces = []
    for i in range(len(points) if closed else len(points)-1):
        j = (i+1) % len(points)
        delta = points[j]-points[i]
        length = np.linalg.norm(delta)
        count = max(2, math.ceil(length/step))
        t = np.arange(count)[:, None] / count
        pieces.append(points[i] + delta*t*t*(3-2*t)
                      + length*t*(1-t)*((1-t)*tangent[i]-t*tangent[j]))
    if not closed:
        pieces.append(points[-1:])
    return np.concatenate(pieces)


def nap_boundary():
    """Return one outer ring plus the indices of its four canvas bridges."""
    profile, gaps = [], []
    for i, span in enumerate(OUTLINE):
        part = smooth_path(span, 7.5)[:-1]
        if i % 2:
            gaps.append((len(profile), len(profile)+len(part)))
        profile.extend(part)
    return np.array(profile), gaps


def contours():
    outline, gaps = nap_boundary()
    center = (outline.max(axis=0)+outline.min(axis=0)) / 2
    factors = np.array([1.6, 1.2]) / np.ptp(outline, axis=0)
    def metric(points):
        return ((points-center)*factors)[:, ::-1].copy()
    loops = [metric(outline)] + [metric(smooth_path(loop, 6, True)) for loop in ISLANDS]
    # Walk around the material so that the raised pile is always on the left.
    for i, loop in enumerate(loops):
        area = np.sum(loop[:, 0]*np.roll(loop[:, 1], -1)-loop[:, 1]*np.roll(loop[:, 0], -1))
        if (area > 0) != (i == 0):
            if i == 0:
                gaps = [(len(loop)-1-b, len(loop)-1-a) for a, b in reversed(gaps)]
            loops[i] = loop[::-1]
    ribs = [metric(smooth_path(rib, 7)) for rib in RIBS]
    return loops, gaps, ribs


def shoulder(loop):
    """Inward normals limited by the local radius at the tip and tight turns."""
    edges = np.roll(loop, -1, axis=0)-loop
    lengths = np.linalg.norm(edges, axis=1)
    unit = edges/lengths[:, None]
    previous = np.roll(unit, 1, axis=0)
    tangent = unit + previous
    normal = tangent[:, ::-1] * (-1, 1) / np.linalg.norm(tangent, axis=1)[:, None]
    radius = np.minimum(lengths, np.roll(lengths, 1)) / np.maximum(.001, np.linalg.norm(unit-previous, axis=1))
    tight = np.minimum.reduce([np.roll(radius, i) for i in range(-2, 3)])
    return normal * np.minimum(1, .55*tight/.0085)[:, None]


def build_mesh(loops, gaps, ribs, materials):
    """Sew the nap into a single closed skin. Shared edges avoid coplanar caps."""
    vertices, faces, slots, maps = [], [], [], []
    def add(xy, z):
        start = len(vertices)
        vertices.extend(zip(xy[:, 0], xy[:, 1], np.broadcast_to(z, len(xy))))
        return list(range(start, len(vertices)))

    def face(indices, slot, uv=None):
        faces.append(indices)
        slots.append(slot)
        maps.append(uv)

    def join(lower, upper, slot, v0, v1, repeat):
        lengths = [math.dist(vertices[a][:2], vertices[b][:2]) for a, b in zip(lower, lower[1:]+lower[:1])]
        u = np.cumsum([0]+lengths) / sum(lengths) * round(sum(lengths)/repeat)
        for i in range(len(lower)):
            j = (i+1) % len(lower)
            face((lower[i], lower[j], upper[j], upper[i]), slot,
                 [(u[i], v0), (u[i+1], v0), (u[i+1], v1), (u[i], v1)])

    def cap(rings, slot, extra=()):
        # Request face provenance so the two internal windows stay unfilled.
        ids = []
        constraints = []
        for i, ring in enumerate(rings):
            indices = list(range(len(ids), len(ids)+len(ring)))
            constraints.append(indices if i == 0 else indices[::-1])
            ids.extend(ring)
        ids.extend(extra)
        xy = [Vector(vertices[i][:2]) for i in ids]
        _, _, triangles, origins, _, regions = delaunay_2d_cdt(xy, [], constraints, 1, 1e-7)
        for tri, region in zip(triangles, regions):
            if region != [0]:
                continue
            # Adjacent ribs can share a station at a branch junction.
            if any(not origins[i] for i in tri):
                raise ValueError('Intersecting Monstera contours')
            mapped = tuple(ids[origins[i][0]] for i in tri)
            face(mapped[::-1] if slot == 2 else mapped, slot)

    bases, crowns = [], []
    for loop in loops:
        inward = shoulder(loop)
        x, y = loop.T
        shoulder_wave = .00062*np.sin(106*x+13*y)*np.sin(183*y-4*x) + .00051*np.sin(243*x-64*y)
        lower = add(loop+inward*.0028, CANVAS)
        bases.append(lower)
        v = 0
        for offset, level, noise in ((.0008, .004, .4), (0, .0064, 1), (.0012, .00985, 1),
                                     (.0037, .01265, 1), (.0085, .01433, .55)):
            drift = .58*shoulder_wave[:, None] if offset else 0
            upper = add(loop+inward*(offset+drift), level+shoulder_wave*noise)
            end = v + math.hypot(level-vertices[lower[0]][2], .002)/NAP_REPEAT
            join(lower, upper, 0, v, end, NAP_REPEAT)
            v, lower = end, upper
        crowns.append(lower)

    # The walkthrough rolls the tip beyond local +Z = 435 mm (Blender -Y).
    # Long flat triangles across the backing would take a chord through the
    # pile. Sample all three layers to follow the same 125 mm radius arc.
    pitch = .018
    tip = np.mgrid[-.59:.6:pitch, -.795:-.395:pitch].reshape(2, -1).T

    def canvas_cap(ring, underside=False):
        bounds = np.array([vertices[i][:2] for i in ring])
        samples = tip[np.all((tip >= bounds.min(axis=0)) & (tip <= bounds.max(axis=0)), axis=1)]
        cap([ring], 2 if underside else 1, add(samples, 0 if underside else CANVAS))

    # Close all six windows with canvas. Share the vertices across each
    # mouth with the binding so a lifted corner cannot split along the seam.
    outer = bases[0]
    border = list(outer)
    for start, end in reversed(gaps):
        indices = [outer[i % len(outer)] for i in range(start, end+1)]
        a, b = vertices[indices[0]][:2], vertices[indices[-1]][:2]
        steps = math.ceil(math.dist(a, b) / pitch)
        bridge = add(np.linspace(a, b, steps+1)[1:-1], CANVAS)
        canvas_cap(indices[::-1]+bridge)
        if start < 0:
            border = border[end:]+bridge
        else:
            border[start+1:end] = bridge
    for hole in bases[1:]:
        canvas_cap(hole[::-1])
    bottom = add(np.array([vertices[i][:2] for i in border]), 0)
    join(bottom, border, 1, 0, CANVAS/.055, .055)
    canvas_cap(bottom, underside=True)

    # A shallow raised stitch follows each rib, with staggered samples for
    # low-frequency nap compression between them. The matted pile stays level
    # to within a millimetre where furniture rests on it.
    grid = np.mgrid[-.59:.6:.033, -.795:.8:.033].reshape(2, -1).T
    grid[::2, 0] += .011
    grid = np.vstack((grid[grid[:, 1] > -.398], tip))
    extra = add(grid, .01428 + .00031*np.sin(47*grid[:, 0])*np.sin(71*grid[:, 1]))
    for rib in ribs:
        extra.extend(add(rib, .015))
        for sign in (-1, 1):
            tangents = np.gradient(rib, axis=0)
            across = tangents[:, ::-1]*(-1, 1)/np.linalg.norm(tangents, axis=1)[:, None]
            extra.extend(add(rib[::2]+sign*.0065*across[::2], .01423))
    cap(crowns, 0, extra)

    used = sorted({i for f in faces for i in f})
    remap = {old: new for new, old in enumerate(used)}
    mesh = bpy.data.meshes.new('Leaf · cotton pile and woven foundation')
    mesh.from_pydata([vertices[i] for i in used], [], [[remap[i] for i in f] for f in faces])
    mesh.update()
    for material in materials:
        mesh.materials.append(material)
    plan = mesh.uv_layers.new(name='Embroidery')
    fibre = mesh.uv_layers.new(name='Cotton')
    for poly, slot, side_uv in zip(mesh.polygons, slots, maps):
        poly.material_index = slot
        poly.use_smooth = slot == 0
        for j, index in enumerate(poly.loop_indices):
            x, y, _ = mesh.vertices[mesh.loops[index].vertex_index].co
            stitch = side_uv[j] if side_uv else (x/NAP_REPEAT, y/NAP_REPEAT)
            if slot == 0:
                uv = (.5+x/1.23, .5+y/1.64)
            else:
                uv = side_uv[j] if side_uv else (x/.055, y/.055)
            plan.data[index].uv = uv
            fibre.data[index].uv = stitch
    obj = bpy.data.objects.new('MonsteraLeaf', mesh)
    bpy.context.scene.collection.objects.link(obj)
    for slot, name in enumerate(('Emerald pile', 'Exposed canvas', 'Reverse')):
        group = obj.vertex_groups.new(name=name)
        group.add(sorted({i for f in mesh.polygons if f.material_index == slot for i in f.vertices}), 1, 'REPLACE')
    return obj


def embroidery(ribs, width, height):
    """Distance to the nearest stitch, evaluated just inside each segment's box."""
    unit = 1.23/width
    distance = np.full((height, width), .012, dtype=np.float32)
    for i, rib in enumerate(ribs):
        for k, (a, b) in enumerate(zip(rib, rib[1:])):
            x0, y0 = np.maximum(0, ((np.minimum(a, b)-.014)/unit + [width/2, height/2]).astype(int))
            x1, y1 = np.minimum([width, height], ((np.maximum(a, b)+.014)/unit + [width/2, height/2]).astype(int))
            x = (np.arange(x0, x1)-width/2+.5)*unit-a[0]
            y = (np.arange(y0, y1)[:, None]-height/2+.5)*unit-a[1]
            dx, dy = b-a
            t = np.clip((x*dx+y*dy)/(dx*dx+dy*dy), 0, 1)
            progress = (k+t)/(len(rib)-1)
            radius = .0054 if i == 0 else .00485-.00165*progress**2
            region = distance[y0:y1, x0:x1]
            np.minimum(region, np.hypot(x-dx*t, y-dy*t)-radius, out=region)
    return distance


def cotton(material, request, ribs):
    """Unique dye pattern, with a much finer, tileable normal map for cut yarn."""
    path = Path(__file__).with_name('current') / 'finishes.py'
    spec = spec_from_file_location('finishes', path)
    maps = module_from_spec(spec)
    spec.loader.exec_module(maps)
    owner = request['id']
    material.name = 'Monstera · Emerald and mint cut pile'
    material.use_backface_culling = True
    tree = material.node_tree
    bsdf = tree.nodes.get('Principled BSDF')
    bsdf.inputs['Specular IOR Level'].default_value = .18
    bsdf.inputs['Sheen Weight'].default_value = .065
    bsdf.inputs['Sheen Roughness'].default_value = .82
    bsdf.inputs['Sheen Tint'].default_value = (.085, .34, .18, 1)

    # Work in sRGB for the dyed yarn. Randomly interleave both colours along
    # a stitch margin rather than using a printed, perfectly straight stripe.
    base = np.array(list(bytes.fromhex(request['material']['baseColor'][1:]))) / 255
    mint = np.array([.525, .765, .62])
    width, height = 768, 1024
    _, _, noise = maps.field(width, height, SEED)
    fibre = noise(732, 986)
    clump = noise(370, 475)
    ripple = noise(104, 132)
    distance = embroidery(ribs, width, height)
    stitch = np.clip(.5 - (distance+.0026*fibre+.0016*clump+.0012*ripple)/.0023, 0, 1)
    tone = .061*noise(8, 10)+.064*noise(29, 34)+.10*ripple+.24*clump+.29*fibre
    # More variation at the scale of a yarn bundle than between large areas.
    tone = np.round((tone + .13*noise(209, 277))*32)/32
    dye = base + (mint-base)*stitch[:, :, None]
    color = dye*(1+tone[:, :, None]) + (tone*.129)[:, :, None]

    # Cotton forms small curled bundles. Warp their axes by the local lay and
    # break them up with fine ends so gloss does not follow a regular grid.
    u, v, tuft = maps.field(384, 384, SEED+1)
    a = u+.009*tuft(23, 28)+.003*tuft(85, 79)
    b = v+.008*tuft(27, 24)+.003*tuft(83, 87)
    bundle = tuft(58, 60, a, b)
    loop = np.sin(math.tau*(105*a+36*b))*np.sin(math.tau*(99*b-18*a))
    ends = tuft(365, 363)
    lift = .65*bundle+.27*loop+.63*ends+.42*tuft(154, 168)
    relief = maps.normal(lift, .91)
    roughness = request['material']['roughness'] - .045*bundle[::3, ::3]-.03*ends[::3, ::3]
    maps.finish(material, 'Leaf', owner, color, relief, roughness)

    # UV0 carries the one-off embroidery, UV1 follows the cut pile around
    # every rolled edge. The two scales remain independent after glTF export.
    uv = tree.nodes.new('ShaderNodeUVMap')
    uv.uv_map = 'Cotton'
    uv.location = (-1120, -180)
    for node in tree.nodes:
        if node.type == 'TEX_IMAGE' and node.image.colorspace_settings.name == 'Non-Color':
            tree.links.new(uv.outputs[0], node.inputs['Vector'])
        if node.type == 'NORMAL_MAP':
            node.uv_map = 'Cotton'

    def cloth(name, reverse):
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        mat.use_backface_culling = True
        node = mat.node_tree.nodes.get('Principled BSDF')
        node.inputs['Roughness'].default_value = .93
        node.inputs['Specular IOR Level'].default_value = .16
        s, t, n = maps.field(192, 192, SEED+2)
        warp = np.sin(math.tau*(44*s+.11*n(33, 5)))
        weft = np.sin(math.tau*(38*t+.12*n(7, 42)))
        fuzz = n(178, 181)
        thread = warp*weft+.28*(warp+weft)+.33*fuzz
        ground = np.array([.884, .858, .77]) + (.043*thread+.045*fuzz)[:, :, None]
        if reverse:
            course = np.cos(math.tau*(12*s+.23*n(5, 3)+.062*n(11, 40)))
            stitch = np.clip(.57+1.6*course+.16*fuzz, 0, 1)
            ground *= 1-stitch[:, :, None]*[.795, .596, .711]
            thread = .57*thread+1.3*course
        maps.finish(mat, 'Reverse' if reverse else 'Canvas', owner, ground, maps.normal(thread, .26))
        return mat

    return [material, cloth('Monstera · Natural canvas', False), cloth('Monstera · Green reverse stitching', True)]


def build(request, material):
    loops, gaps, ribs = contours()
    obj = build_mesh(loops, gaps, ribs, cotton(material, request, ribs))
    return [obj], {'recipe': 'monstera-leaf', 'version': 1, 'sku': 'C-MONSTERA',
                   'seed': SEED, 'canvasThickness': CANVAS, 'edgeClefts': len(gaps),
                   'innerWindows': len(loops)-1, 'veinPaths': len(ribs)}
