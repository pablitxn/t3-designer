"""Render compact catalog thumbnails from the existing GLBs, without reauthoring.

Run from the repository root (substitute your Blender executable as needed):
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
    --disable-autoexec --python-exit-code 1 \
    --python scripts/blender/render_current_asset_previews.py

Optional arguments after `--`: --asset toilet --resolution 256 --samples 32.
The default run renders every current GLB to /models/current/previews/<id>.png.
PNG backgrounds are transparent; authored materials and geometry are preserved.
Only PNG previews and an audit report are written. No .blend or GLB is saved.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'apps/web/public/models/current'
OUTPUT = SOURCE / 'previews'


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def studio_floor(height: float, size: float) -> None:
    """Render contact on transparent film without cutting off a long cast shadow."""
    bpy.ops.mesh.primitive_plane_add(size=size * 12, location=(0, 0, height - .0001))
    floor = bpy.context.object
    floor.visible_shadow = floor.visible_diffuse = floor.visible_glossy = False
    mat = bpy.data.materials.new('Studio contact')
    mat.use_nodes = True
    floor.data.materials.append(mat)
    nodes, links = mat.node_tree.nodes, mat.node_tree.links

    def math_node(operation, a, b):
        node = nodes.new('ShaderNodeMath')
        node.operation = operation
        for socket, value in zip(node.inputs, (a, b)):
            if isinstance(value, (int, float)):
                socket.default_value = value
            else:
                links.new(value, socket)
        return node.outputs[0]

    # Short rays resolve individual glides. Longer rays soften the open
    # space under the seat. The floor never contributes to the GLB material.
    def contact(distance, weight):
        ao = nodes.new('ShaderNodeAmbientOcclusion')
        ao.samples = 6
        ao.inputs['Distance'].default_value = distance * size
        return math_node('MULTIPLY', weight, math_node('SUBTRACT', 1, ao.outputs['AO']))

    occlusion = math_node('ADD', contact(.05, .48), contact(.42, .49))
    coords = nodes.new('ShaderNodeSeparateXYZ')
    links.new(nodes.new('ShaderNodeTexCoord').outputs['Window'], coords.inputs[0])
    u, v = coords.outputs[:2]
    def edge(t):
        return math_node('MINIMUM', t, math_node('SUBTRACT', 1, t))

    feather = nodes.new('ShaderNodeMapRange')
    feather.interpolation_type = 'SMOOTHSTEP'
    feather.inputs['From Max'].default_value = .085
    links.new(math_node('MINIMUM', edge(u), edge(v)), feather.inputs[0])
    shadow = nodes.new('ShaderNodeEmission')
    shadow.inputs['Color'].default_value = (.014, .011, .009, 1)
    mix = nodes.new('ShaderNodeMixShader')
    links.new(math_node('MULTIPLY', occlusion, feather.outputs[0]), mix.inputs[0])
    links.new(nodes.new('ShaderNodeBsdfTransparent').outputs[0], mix.inputs[1])
    links.new(shadow.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], nodes.get('Material Output').inputs['Surface'])


def render_asset(source: Path, output: Path, resolution: int, samples: int, *, view_name=None,
                 studio_angle: tuple[float, float] | None = None) -> dict:
    before = digest(source)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source))
    scene = bpy.context.scene
    bpy.context.view_layer.update()
    meshes = [obj for obj in scene.objects if obj.type == 'MESH']
    if not meshes:
        raise ValueError(f'{source.name}: no mesh geometry')
    corners = [obj.matrix_world @ Vector(corner) for obj in meshes for corner in obj.bound_box]
    lower = Vector(tuple(min(corner[axis] for corner in corners) for axis in range(3)))
    upper = Vector(tuple(max(corner[axis] for corner in corners) for axis in range(3)))
    target = (lower + upper) / 2
    size = max(upper - lower)
    if size <= 0:
        raise ValueError(f'{source.name}: empty bounding box')

    # The imported catalog uses Blender +Z up and -Y front (web +Y up, +Z front).
    camera_data = bpy.data.cameras.new('Catalog preview camera')
    camera = bpy.data.objects.new(camera_data.name, camera_data)
    scene.collection.objects.link(camera)
    # Lower the horizon on tall uprights. Lift the eye to see inset bowls,
    # etched cooking zones and the moulded slope of the shower tray.
    elevation = {
        'fridge-freezer': .83, 'glass-block-screen': .73, 'towel-rail': .78,
        'wall-mirror': .73, 'electrical-panel': .85, 'boiler': .87,
        'shower-tray': 2.45, 'sink-cabinet': 1.93, 'bathroom-vanity': 1.83,
        'oven-cooktop': 1.72, 'low-table': 1.94,
    }.get(source.stem, 1.18)
    angles = {'front': (0, -1, 0), 'side': (1, 0, 0), 'preview': (1.95, -2.9, 1.53)}
    direction = angles[view_name] if view_name else (1.38, -2.9, elevation)
    if studio_angle:
        azimuth, altitude = map(math.radians, studio_angle)
        direction = (math.sin(azimuth), -math.cos(azimuth), math.tan(altitude))
    camera.location = target + Vector(direction).normalized() * size * 4
    camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
    if studio_angle == (0, 90):
        camera.rotation_euler = (0, 0, 0)
    rotation = camera.rotation_euler.to_quaternion()
    view = rotation.inverted()
    projected = [view @ (obj.matrix_world @ v.co - target) for obj in meshes for v in obj.data.vertices]
    min_x, max_x = min(p.x for p in projected), max(p.x for p in projected)
    min_y, max_y = min(p.y for p in projected), max(p.y for p in projected)
    camera.location += rotation @ Vector(((min_x + max_x) / 2, (min_y + max_y) / 2, 0))
    camera_data.type = 'ORTHO'
    camera_data.ortho_scale = max(max_x - min_x, max_y - min_y) * 1.13
    if view_name in ('front', 'side'):
        # Match the orthographic measurement overlay in PublicAssetsExplorer.
        camera_data.ortho_scale = size * 1.3
    if studio_angle and view_name == 'preview':
        # Long-lens product shot. Frame the projected mesh at its true depth
        # and reserve room for the contact shadow below the nearest foot.
        distance = 4 * size
        frame = [p * (distance / (distance - p.z)) for p in projected]
        x0, x1 = min(p.x for p in frame), max(p.x for p in frame)
        y0, y1 = min(p.y for p in frame), max(p.y for p in frame)
        span = max(x1 - x0, y1 - y0) * 1.17
        camera.location = target + Vector(direction).normalized() * distance
        camera_data.type = 'PERSP'
        camera_data.lens = camera_data.sensor_width * distance / span
        camera_data.shift_x = (x0 + x1) / (2 * span)
        camera_data.shift_y = (y0 + y1) / (2 * span) - .024
        studio_floor(lower.z, size)
    camera_data.clip_start = .001
    camera_data.clip_end = size * 20
    scene.camera = camera

    world = bpy.data.worlds.new('Neutral catalog studio')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (.24, .26, .30, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = .7
    scene.world = world
    for name, offset, power, width, height, tint in [
        ('Window', (-2.4, -3.1, 3.9), 470, 3, 3.8, (1, .92, .81)),
        ('Reflector', (3, -1.6, 1.6), 82, 2.1, 3, (.78, .88, 1)),
        ('Edge', (.7, 2.5, 2.4), 330, 2.8, 1, (1, .96, .91)),
        ('Strip', (-2.72, -3.9, .6), 57, .68, 4, (.85, .92, 1)),
    ]:
        light_data = bpy.data.lights.new(f'Catalog {name}', 'AREA')
        light_data.energy = power * size * size
        light_data.shape = 'RECTANGLE'
        light_data.size = size * width
        light_data.size_y = size * height
        light_data.color = tint
        light = bpy.data.objects.new(light_data.name, light_data)
        scene.collection.objects.link(light)
        light.location = target + Vector(offset) * size
        light.rotation_euler = (target - light.location).to_track_quat('-Z', 'Y').to_euler()

    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.seed = 0
    scene.cycles.use_animated_seed = False
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.render.resolution_x = resolution
    scene.render.resolution_y = resolution
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.color_depth = '8'
    scene.render.image_settings.compression = 90
    scene.render.film_transparent = True
    scene.render.use_stamp = False
    destination = output / f'{view_name or source.stem}.png'
    scene.render.filepath = str(destination)
    bpy.ops.render.render(write_still=True)
    if digest(source) != before:
        raise RuntimeError(f'{source.name}: source changed during preview generation')
    if view_name:
        return {'bytes': destination.stat().st_size, 'sha256': digest(destination)}
    return {
        'id': source.stem,
        'source': f'/models/current/{source.name}',
        'sourceSha256': before,
        'preview': f'/models/current/previews/{destination.name}',
        'previewSha256': digest(destination),
        'bytes': destination.stat().st_size,
        'meshCount': len(meshes),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--asset', action='append', help='Render only this asset ID; repeatable')
    parser.add_argument('--resolution', type=int, default=384)
    parser.add_argument('--samples', type=int, default=32)
    parser.add_argument('--report', type=Path, default=ROOT / 'artifacts/current-asset-previews/report.json')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    if not bpy.app.background:
        raise RuntimeError('Run in a separate Blender --background process')
    if not 64 <= args.resolution <= 1024 or not 1 <= args.samples <= 256:
        parser.error('Resolution must be 64–1024 and samples 1–256')
    sources = {path.stem: path for path in sorted(SOURCE.glob('*.glb'))}
    selected = args.asset or list(sources)
    if not selected or set(selected) - sources.keys():
        parser.error('Choose existing current GLB asset IDs')
    OUTPUT.mkdir(parents=True, exist_ok=True)
    entries = []
    for asset_id in dict.fromkeys(selected):
        entries.append(render_asset(sources[asset_id], OUTPUT, args.resolution, args.samples))
        print(f'T3_PREVIEW_READY {asset_id}', flush=True)
    report = {
        'blenderVersion': bpy.app.version_string,
        'scriptSha256': digest(Path(__file__)),
        'engine': 'Cycles CPU',
        'resolution': args.resolution,
        'samples': args.samples,
        'transparent': True,
        'assets': entries,
    }
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    print(f'T3_PREVIEWS_READY {len(entries)} assets; report: {args.report}', flush=True)


if __name__ == '__main__':
    main()
