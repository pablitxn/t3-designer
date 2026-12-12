"""Seamless, metric finish maps shared by the authored Blender and glTF materials."""
import math

import bpy
import numpy as np


def field(width, height, seed):
    """Tileable smoothstep value noise with independent along/across-grain frequencies."""
    v, u = np.indices((height, width)) / np.array([height, width])[:, None, None]
    rng = np.random.default_rng(seed)

    def noise(cols, rows, x=u, y=v):
        grid = rng.uniform(-1, 1, (rows, cols))
        def axis(t, size):
            f = (t * size) % 1
            return np.floor(t * size).astype(int) % size, f*f*(3-2*f)
        i, a = axis(x, cols)
        j, b = axis(y, rows)
        def row(k):
            return grid[k, i]*(1-a) + grid[k, (i+1) % cols]*a
        return row(j)*(1-b) + row((j+1) % rows)*b

    return u, v, noise


def texture(name, rgb, owner, data=False):
    height, width, _ = rgb.shape
    image = bpy.data.images.new('T3 · ' + name, width=width, height=height, alpha=False)
    image['owner'] = owner
    image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
    pixels = np.ones((height, width, 4), dtype=np.float32)
    pixels[:, :, :3] = np.clip(rgb, 0, 1)
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    return image


def normal(height, strength):
    """Central differences wrap at the tile boundaries. Positive green points up."""
    dx, dy = [(np.roll(height, 1, axis) - np.roll(height, -1, axis))*strength for axis in (1, 0)]
    vectors = np.stack((dx, dy, np.ones_like(dx)), axis=2)
    return .5 + .5 * vectors / np.linalg.norm(vectors, axis=2, keepdims=True)


def finish(mat, name, owner, color=None, relief=None, roughness=None, metallic=0):
    tree = mat.node_tree
    bsdf = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')

    def image_node(suffix, pixels, row):
        node = tree.nodes.new('ShaderNodeTexImage')
        node.image = texture(name+'_'+suffix, pixels, owner, data=suffix != 'Color')
        node.location = (-850, row)
        return node.outputs['Color']

    if color is not None:
        tree.links.new(image_node('Color', color, 520), bsdf.inputs['Base Color'])
    if relief is not None:
        bump = tree.nodes.new('ShaderNodeNormalMap')
        bump.location = (-480, -230)
        tree.links.new(image_node('Normal', relief, -200), bump.inputs['Color'])
        tree.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    if roughness is not None:
        # glTF uses green for roughness and blue for metallic. Keep red unoccluded.
        packed = np.stack((np.ones_like(roughness), roughness, np.full_like(roughness, metallic)), axis=2)
        channels = tree.nodes.new('ShaderNodeSeparateColor')
        channels.location = (-480, 150)
        tree.links.new(image_node('ORM', packed, 160), channels.inputs[0])
        tree.links.new(channels.outputs[1], bsdf.inputs['Roughness'])
        tree.links.new(channels.outputs[2], bsdf.inputs['Metallic'])


def install(materials, owner):
    # Sawn oak. Distort the annual rings and the open pores together. The long
    # axis follows V at a 625 mm repeat, with a different cut for each board.
    u, v, n = field(512, 512, 81)
    crown = np.sin(math.tau*(v + .10*n(3, 2)))*(.4 + .6*n(6, 1))
    grain = u + .011*n(5, 2) + .004*n(11, 3) + .002*n(20, 7)
    rings = 71*grain + 1.65*crown + 1.1*n(19, 2, grain) + .23*n(52, 4, grain)
    latewood = (.5 + .5*np.cos(math.tau*rings))**4
    fibers = n(255, 13, grain) + .6*n(430, 50, grain)
    pores = latewood*(.55 + .45*n(175, 40, grain))
    figure = .067*n(10, 2, grain) + .05*n(48, 4, grain) + .041*fibers - .123*pores
    color = np.array([.744, .595, .425]) + figure[:, :, None] * [ .74, .92, 1.0 ]
    # The lower-frequency height and gloss fields survive mip filtering.
    relief = normal((.45*fibers-pores)[::2, ::2], .042)
    roughness = (.425 + .16*pores - .05*fibers)[::4, ::4]
    finish(materials['oak'], 'Oak', owner, color, relief, roughness)
    finish(materials['oak-dark'], 'Fumed_oak', owner, color[::2, ::2] * [.58,.50,.44])

    # The narrow mineral seams travel through a quieter graphite aggregate.
    u, v, n = field(256, 256, 477)
    strata = n(3, 4) + .31*n(9, 8) + .1*n(28, 21) + .035*n(80, 68)
    veins = np.exp(-np.abs(strata)*54)
    aggregate = n(155, 155)
    tone = .186 + .02*strata + .035*aggregate + .07*veins
    finish(materials['stone'], 'Basalt', owner, tone[:, :, None]*[.95, .98, 1],
           normal(aggregate+veins, .018), (.31-.04*aggregate-.07*veins)[::2, ::2])

    # Brushing is visible chiefly in grazing reflections. Filters preserve the
    # broad satin sheen at room distance even after the fine lines disappear.
    u, v, n = field(64, 256, 152)
    brush = .65*n(4, 246) + .35*n(21, 198)
    finish(materials['metal'], 'Brushed_steel', owner, relief=normal(brush, .018),
           roughness=.36+.029*brush, metallic=.95)

    u, v, n = field(128, 128, 17)
    ripple = n(4, 4) + .32*n(9, 9) + .08*n(17, 15)
    finish(materials['glass-block'], 'Pressed_glass', owner, relief=normal(ripple, 1.12))
