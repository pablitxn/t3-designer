"""Headless asset worker: validated JSON -> GLB, blend, preview, manifest.

These authored recipes exercise the worker boundary; they do not read product
websites or call an AI model. Blender must run with --background. Every
job writes to a new directory, never into the preserved asset catalog.
"""
from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import re
import sys
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parents[2]
RECIPE_VERSION = 1
MONSTERA_PAGE = 'https://www.vertbaudet.fr/tapis-xl-coton-lavable-feuille-monstera-vert.htm'
TWINS_URL = 'https://www.maisonsdumonde.com/FR/fr/p/tables-gigognes-en-marbre-et-chene-twins-166089.htm'
TWINS_DIMENSIONS = {'large': [.50, .45, .50], 'small': [.40, .40, .40]}
KANA_PAGE = 'https://www.sklum.com/fr/acheter-lot-de-4-chaises/219117-pack-de-4-chaises-de-salle-a-manger-rembourrees-et-en-acier-kana.html'
LAIA_DIMENSIONS = {'vertical': [.58, 1.14, .05], 'horizontal': [1.14, .58, .05]}
COUCHIE_DIMENSIONS = {
    'sofa': [2, .72, 1], 'lounge': [2, .54, 2],
    'single': [2, .36, 1], 'double': [2, .18, 2],
}


def emit_event(kind, message, detail=None):
    """Bounded, explicit worker milestones, independent of Blender's raw logs."""
    event = {'kind': kind, 'message': message}
    if detail:
        event['detail'] = detail
    print('T3_ASSET_EVENT ' + json.dumps(event, ensure_ascii=False), flush=True)


def finite_number(value, label, minimum, maximum):
    if (isinstance(value, bool) or not isinstance(value, (int, float))
            or not math.isfinite(value) or value > maximum or value < minimum):
        raise ValueError(f'{label} must be a finite number in the allowed range')
    return value


def validate_request(data):
    if not isinstance(data, dict):
        raise ValueError('Asset request must be an object')
    if type(data.get('schemaVersion')) is not int or data['schemaVersion'] != 1:
        raise ValueError('Unsupported asset request schemaVersion')
    if data.get('kind') not in ('table', 'nightstand', 'nesting-table', 'dining-table', 'dining-chair', 'wingback-chair', 'storage-bed', 'modular-sofa', 'wall-mirror', 'pendant-light', 'floor-lamp', 'rug', 'procedural') or data.get('units') != 'meters':
        raise ValueError('Supported recipes are table/nightstand/nesting-table/dining-table/dining-chair/wingback-chair/storage-bed/modular-sofa/wall-mirror/pendant-light/floor-lamp/rug/procedural with units=meters')
    if not isinstance(data.get('id'), str) or not re.fullmatch(r'[a-z][a-z0-9-]{0,63}', data['id']):
        raise ValueError('Asset id must be a safe lowercase identifier')
    if not isinstance(data.get('label'), str) or not data['label'].strip():
        raise ValueError('Asset label is required')
    dimensions = data.get('dimensions')
    if not isinstance(dimensions, list) or len(dimensions) != 3:
        raise ValueError('dimensions must contain width, height, depth in metres')
    for axis, value in enumerate(dimensions):
        finite_number(value, 'dimensions', .015 if axis == 1 and data['kind'] == 'rug' else .05, 20)
    width, height, depth = dimensions
    parameters = data.get('parameters')
    if not isinstance(parameters, dict):
        raise ValueError('Recipe parameters are required')
    if data['kind'] == 'table':
        top = finite_number(parameters.get('topThickness'), 'topThickness', .005, height / 2)
        leg = finite_number(parameters.get('legWidth'), 'legWidth', .005, min(width, depth) / 4)
        inset = finite_number(parameters.get('legInset'), 'legInset', 0, min(width, depth) / 2)
        if 2 * (inset + leg) >= min(width, depth):
            raise ValueError('Legs overlap; reduce legInset or legWidth')
        if height - top < .02:
            raise ValueError('Table legs must have positive usable height')
    elif data['kind'] == 'rug':
        link = data['source'].get('url') if isinstance(data.get('source'), dict) else None
        if not isinstance(link, str) or not link.startswith(MONSTERA_PAGE + '?'):
            raise ValueError('The Monstera Leaf rug requires its Vertbaudet reference')
        query = parse_qs(urlparse(link).query, keep_blank_values=True)
        if (parameters != {'sku': 'C-MONSTERA'} or dimensions != [1.2, .015, 1.6]
                or query.get('ProductId') != ['341003745'] or query.get('FiltreCouleur') != ['1321']
                or query.get('FiltreTaille', ['TU']) != ['TU']):
            raise ValueError('The green Monstera Leaf rug must match product 341003745 at its published size')
    elif data['kind'] == 'nesting-table':
        size = parameters.get('size')
        link = data['source'].get('url') if isinstance(data.get('source'), dict) else None
        if (not isinstance(size, str) or dimensions != TWINS_DIMENSIONS.get(size)
                or parameters != {'sku': '166089', 'size': size}
                or not isinstance(link, str) or re.split('[?#]', link, maxsplit=1)[0] != TWINS_URL):
            raise ValueError('The Twins table must match reference 166089 and its selected size')
    elif data['kind'] == 'nightstand':
        link = data['source'].get('url') if isinstance(data.get('source'), dict) else None
        if (parameters != {'model': 'selje-white'} or dimensions != [.46, .555, .37]
                or not isinstance(link, str) or not re.fullmatch(
                    r'https://(?:www\.)?etsy\.com/(?:[a-z]{2}(?:-[a-z]{2})?/)?listing/4512025014(?:/[a-zA-Z0-9-]+)?/?(?:[?#].*)?', link)):
            raise ValueError('The white SELJE nightstand must match listing 4512025014 and its footprint')
    elif data['kind'] == 'dining-chair':
        link = data['source'].get('url') if isinstance(data.get('source'), dict) else None
        if parameters.get('sku') == '219117-616528':
            if (parameters != {'sku': '219117-616528'} or dimensions != [.49, .79, .51]
                    or not isinstance(link, str) or not link.startswith(KANA_PAGE + '?')
                    or parse_qs(urlparse(link).query, keep_blank_values=True).get('id_c') != ['616528']):
                raise ValueError('The SKLUM Kana chair must match variant 219117-616528 and its individual dimensions')
        elif (parameters != {'sku': '516394-005'} or dimensions != [.54, .81, .565]
              or not isinstance(link, str)
              or not link.startswith('https://sostrenegrene.com/fr/produits/mobilier/chaise-en-velours-p-621382e?')
              or parse_qs(urlparse(link).query, keep_blank_values=True).get('variant') != ['516394-005']):
            raise ValueError('ANNA requires the Pine Green variant 516394-005 and the full 56.5 cm depth')
    elif data['kind'] == 'dining-table':
        link = data['source'].get('url') if isinstance(data.get('source'), dict) else None
        if (parameters != {'sku': '16481'} or dimensions != [1.1, .75, 1]
                or not isinstance(link, str) or not re.fullmatch(
                    r'https://www\.amazon\.fr/(?:IDMarket-Table-Manger-Personnes-Plateau/)?dp/B0DSR63V1T(?:/ref=[^?#]*)?/?(?:[?#].*)?', link)):
            raise ValueError('This dining table recipe requires the IDMarket GAIA 110 cm in white')
    elif data['kind'] == 'pendant-light':
        source = data.get('source')
        url = source.get('url') if isinstance(source, dict) else None
        if (parameters != {'sku': '202688'} or width != .78 or depth != .78 or not .30 <= height <= 1
                or not isinstance(url, str)
                or re.split('[?#]', url, maxsplit=1)[0] != 'https://www.atmosphera.com/fr/p/suspension--orane--92365.html'):
            raise ValueError('The Orane pendant needs a 78 cm shade and a total drop of 30 to 100 cm')
    elif data['kind'] == 'wingback-chair':
        seat = parameters.get('seatDimensions')
        if not isinstance(seat, list) or len(seat) != 3:
            raise ValueError('seatDimensions must contain nominal width, top height, depth')
        for value, limit in zip(seat, dimensions):
            finite_number(value, 'seatDimensions', .10, limit)
    elif data['kind'] == 'modular-sofa':
        mode = parameters.get('mode')
        source = data.get('source')
        link = source.get('url') if isinstance(source, dict) else None
        if (not isinstance(mode, str) or dimensions != COUCHIE_DIMENSIONS.get(mode)
                or parameters != {'variant': '52495204876626', 'mode': mode}
                or not isinstance(link, str) or not link.startswith('https://couchies.eu/products/couchie?')
                or parse_qs(urlparse(link).query, keep_blank_values=True).get('variant') != ['52495204876626']):
            raise ValueError('The Couchie Wine configuration must match its variant and dimensions')
    elif data['kind'] == 'storage-bed':
        link = data['source'].get('url') if isinstance(data.get('source'), dict) else None
        if parameters == {'sku': '199.282.88'}:
            if (dimensions != [1.86, .47, 2.06] or not isinstance(link, str)
                    or re.split('[?#]', link, maxsplit=1)[0].removesuffix('/') != 'https://www.ikea.com/fr/fr/p/brimnes-cadre-lit-avec-rangement-blanc-luroey-s19928288'):
                raise ValueError('The BRIMNES frame requires the white 180 x 200 LURÖY combination')
        elif (parameters != {'sku': 'IBEDCAM140BCND'} or dimensions != [1.535, 1.02, 2.06]
              or link != 'https://www.sweeek.fr/product/lit-coffre-sommier-a-lattes-et-tete-de-lit-nude-1'):
            raise ValueError('This storage bed recipe is specific to the Cameron 140 x 190 in nude')
    elif data['kind'] == 'floor-lamp':
        if (parameters != {'sku': '1277534002'} or dimensions != [.369, 1.214, .369]
                or not isinstance(data.get('source'), dict)
                or data['source'].get('url') != 'https://www2.hm.com/fr_fr/productpage.1277534002.html'):
            raise ValueError('The H&M HOME rice paper floor lamp requires article 1277534002 at its published size')
    elif data['kind'] == 'wall-mirror':
        orientation = parameters.get('orientation')
        link = data['source'].get('url') if isinstance(data.get('source'), dict) else None
        if (not isinstance(orientation, str) or dimensions != LAIA_DIMENSIONS.get(orientation)
                or parameters != {'model': 'laia', 'orientation': orientation}
                or not isinstance(link, str) or not re.fullmatch(
                    r'https://www\.atmosphera\.com/fr/p/miroir-corde-organique--laia--87883\.html(?:[?&]queryID=[a-fA-F0-9]{32})?', link)):
            raise ValueError('The Laia mirror must match the product and mounting orientation')
    else:
        parts = parameters.get('parts')
        if not isinstance(parts, list) or not 1 <= len(parts) <= 128:
            raise ValueError('Procedural assets require 1 to 128 parts')
        for part in parts:
            if not isinstance(part, dict) or part.get('shape') not in ('box', 'ellipsoid', 'cylinder', 'cone', 'cushion'):
                raise ValueError('Unsupported procedural shape')
            if not isinstance(part.get('name'), str) or not 1 <= len(part['name']) <= 100:
                raise ValueError('Part name is required (up to 100 characters)')
            for key, minimum, maximum in [('dimensions', .005, 20), ('position', -20, 20), ('rotation', -180, 180)]:
                values = part.get(key)
                if not isinstance(values, list) or len(values) != 3:
                    raise ValueError(f'Part {key} must contain three numbers')
                for value in values:
                    finite_number(value, key, minimum, maximum)
            if not isinstance(part.get('color'), str) or not re.fullmatch(r'#[a-fA-F0-9]{6}', part['color']):
                raise ValueError('Part color must be a six-digit sRGB hex color')
            for key, limit in [('roughness', 1), ('metallic', 1), ('bevel', .1)]:
                finite_number(part.get(key), key, 0, limit)
            upholstery = part.get('upholstery')
            if upholstery is not None:
                if not isinstance(upholstery, dict) or set(upholstery) != {'roundness', 'tuftRows', 'tuftColumns', 'texture'}:
                    raise ValueError('Invalid upholstery options')
                finite_number(upholstery['roundness'], 'roundness', .15, 1)
                for key in ['tuftRows', 'tuftColumns']:
                    if type(upholstery[key]) is not int or not 0 <= upholstery[key] <= 4:
                        raise ValueError('Tuft counts must be integers between 0 and 4')
                if upholstery['texture'] not in ('plain', 'woven', 'corduroy'):
                    raise ValueError('Invalid upholstery texture')
    material = data.get('material')
    if not isinstance(material, dict):
        raise ValueError('Material is required')
    if not isinstance(material.get('baseColor'), str) or not re.fullmatch(r'#[a-fA-F0-9]{6}', material['baseColor']):
        raise ValueError('baseColor must be a six-digit sRGB hex color')
    finite_number(material.get('roughness'), 'roughness', 0, 1)
    source = data.get('source')
    if not isinstance(source, dict) or not isinstance(source.get('description'), str) or not source['description'].strip():
        raise ValueError('Source description is required')
    if source.get('dimensionalStatus') not in ('estimated', 'user-supplied', 'manufacturer-specified'):
        raise ValueError('Source dimensionalStatus is required')
    url = source.get('url')
    if url is not None:
        if not isinstance(url, str):
            raise ValueError('Source URL must be an HTTP(S) URL or null')
        parsed = urlparse(url)
        if parsed.scheme not in ('http', 'https') or not parsed.hostname or parsed.username or parsed.password:
            raise ValueError('Source URL must be an HTTP(S) URL without credentials')
    return data


def output_path(path):
    resolved = Path(path).resolve()
    if resolved.is_relative_to(ROOT) and not resolved.is_relative_to(ROOT / 'artifacts'):
        raise ValueError('Repository output must be inside artifacts/, outside preserved sources')
    if resolved.exists():
        raise ValueError('Output directory already exists; use a new job/version directory')
    return resolved


def load_recipe(name):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(name + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def support_surfaces(request):
    if request['kind'] not in ('table', 'nightstand', 'nesting-table', 'dining-table'):
        return []
    width, height, depth = request['dimensions']
    if request['kind'] == 'nesting-table':
        # Inscribe the usable area inside the eased marble edge.
        radius = width / 2 - .003
        polygon = [[radius * math.cos(i * math.tau / 64), radius * math.sin(i * math.tau / 64)]
                   for i in range(64)]
    elif request['kind'] == 'nightstand':
        polygon = load_recipe('selje_recipe').support_polygon()
    elif request['kind'] == 'dining-table':
        polygon = load_recipe('gaia_recipe').support_polygon()
    else:
        # Bevelled edges are excluded from the usable planar support area.
        margin = min(.004, request['parameters']['topThickness'] / 4)
        x, z = width / 2 - margin, depth / 2 - margin
        polygon = [[-x, -z], [x, -z], [x, z], [-x, z]]
    return [{'id': 'tabletop', 'position': [0, height, 0], 'normal': [0, 1, 0],
             'polygon': polygon,
             'usage': 'placement-only; no load-bearing claim'}]


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def audit_export(path, dimensions):
    spec = importlib.util.spec_from_file_location('t3_asset_audit', Path(__file__).with_name('validate_assets.py'))
    auditor = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(auditor)
    report = auditor.audit_glb(path, path.parent, set(),
                              {'dimensions': dict(zip(('x', 'y', 'z'), dimensions))})
    if report['errors']:
        raise ValueError('Export validation failed: ' + '; '.join(report['errors']))
    return report


def studio_scale(dimensions, right, up):
    """Fit the projected metric box inside a square frame with a clear border."""
    width, height, depth = dimensions
    bounds = (width, depth, height)
    return 1.14 * max(sum(abs(axis[i]) * bounds[i] for i in range(3)) for axis in (right, up))


def generate(request, output, resolution, samples, preview):
    import bpy
    from mathutils import Vector

    if not bpy.app.background:
        raise RuntimeError('Asset generation requires Blender --background')
    emit_event('modeling', 'Construyendo la geometría', request['label'])
    output.mkdir(parents=True, exist_ok=False)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.name = 'T3 generated asset: ' + request['id']
    scene.unit_settings.system = 'METRIC'
    scene.unit_settings.scale_length = 1
    scene['asset_id'] = request['id']
    scene['recipe_version'] = RECIPE_VERSION
    scene['dimensional_status'] = request['source']['dimensionalStatus']
    material = bpy.data.materials.new('Asset finish')
    material.use_nodes = True
    srgb = [int(request['material']['baseColor'][index:index + 2], 16) / 255 for index in (1, 3, 5)]
    linear = [value / 12.92 if value <= .04045 else ((value + .055) / 1.055) ** 2.4 for value in srgb]
    material.diffuse_color = (*linear, 1)
    bsdf = material.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*linear, 1)
    bsdf.inputs['Roughness'].default_value = request['material']['roughness']
    parts = []

    def box(name, dimensions, position, bevel_width):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(position[0], -position[2], position[1]))
        obj = bpy.context.object
        obj.name = name
        obj.dimensions = (dimensions[0], dimensions[2], dimensions[1])
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        obj.data.materials.append(material)
        modifier = obj.modifiers.new('Soft edges', 'BEVEL')
        modifier.width = bevel_width
        modifier.segments = 3
        bpy.ops.object.modifier_apply(modifier=modifier.name)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        parts.append(obj)

    width, height, depth = request['dimensions']
    recipe = {'recipe': 'parametric-table', 'version': RECIPE_VERSION}
    if request['kind'] == 'table':
        top, leg, inset = (request['parameters'][key] for key in ('topThickness', 'legWidth', 'legInset'))
        box('Tabletop', (width, top, depth), (0, height - top / 2, 0), min(.004, top / 4))
        for x in (-1, 1):
            for z in (-1, 1):
                box(f'Leg {x} {z}', (leg, height - top, leg),
                    (x * (width / 2 - inset - leg / 2), (height - top) / 2,
                     z * (depth / 2 - inset - leg / 2)), min(.002, leg / 4))
    else:
        recipe_name = {'wingback-chair': 'strandmon_recipe',
                       'rug': 'monstera_recipe',
                       'nightstand': 'selje_recipe',
                       'storage-bed': 'brimnes_recipe' if request['parameters'].get('sku') == '199.282.88' else 'cameron_recipe',
                       'nesting-table': 'twins_recipe',
                       'pendant-light': 'orane_recipe',
                       'dining-table': 'gaia_recipe',
                       'dining-chair': 'kana_recipe' if request['parameters'].get('sku') == '219117-616528' else 'anna_recipe',
                       'wall-mirror': 'laia_recipe',
                       'floor-lamp': 'hm_rice_lamp_recipe',
                       'modular-sofa': 'couchie_recipe', 'procedural': 'procedural_recipe'}[request['kind']]
        module = load_recipe(recipe_name)
        parts, recipe = module.build(request, material)
        recipe['recipeSha256'] = sha256(Path(module.__file__))
    bpy.ops.object.select_all(action='DESELECT')
    for obj in parts:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    piece_count = len(parts)
    if request['kind'] == 'modular-sofa':
        piece_count = recipe['mattresses'] + recipe['cornerCushions'] + recipe['retainers']
    emit_event('modeling', 'Geometría creada', f'{piece_count} piezas; exportando model.glb')
    glb = output / 'model.glb'
    articulated = request['kind'] in ('storage-bed', 'nightstand')
    animation = dict(export_animation_mode='SCENE', export_anim_scene_split_object=False,
                     export_frame_range=True, export_current_frame=True) if articulated else {}
    bpy.ops.export_scene.gltf(filepath=str(glb), export_format='GLB', use_selection=True,
                              use_active_scene=True, export_yup=True, export_apply=not articulated,
                              export_extras=articulated or request['kind'] in ('wall-mirror', 'pendant-light', 'floor-lamp'),
                              export_materials='EXPORT', export_cameras=False, export_lights=False, **animation)
    emit_event('validation', 'Comprobando el modelo exportado', 'Dimensiones, origen y recursos del GLB')
    validation = audit_export(glb, request['dimensions'])
    emit_event('validation', 'Dimensiones y estructura verificadas',
               ' × '.join(f'{value * 100:.1f}' for value in validation['dimensions']) + ' cm (ancho × alto × fondo)')

    # These studio objects are added after GLB export, so the web asset stays clean.
    world = bpy.data.worlds.new('Asset studio')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (.3, .3, .3, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = .6
    scene.world = world
    size = max(width, height, depth)
    target = Vector((0, 0, height / 2))
    camera_data = bpy.data.cameras.new('Preview camera')
    camera = bpy.data.objects.new(camera_data.name, camera_data)
    scene.collection.objects.link(camera)
    camera.location = target + Vector((1.8 * size, -2.5 * size, 1.6 * size))
    camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
    camera_data.type = 'ORTHO'
    camera_data.ortho_scale = size * 1.8
    lights = [('Key', (1, -2, 3), 350), ('Fill', (-2, -1, 1.5), 150)]
    generic_studio = request['kind'] in ('table', 'procedural')
    if generic_studio:
        # A lower view keeps the leg joints visible. Adapt to the envelope
        # instead of leaving most of a long bench's profile empty.
        offset = Vector((1.56, -3.2, 1.18)) * size
        camera.location = target + offset
        rotation = (-offset).to_track_quat('-Z', 'Y')
        camera.rotation_euler = rotation.to_euler()
        camera_data.ortho_scale = studio_scale(request['dimensions'], rotation @ Vector((1, 0, 0)),
                                               rotation @ Vector((0, 1, 0)))
        scene.view_settings.look = 'AgX - Medium High Contrast'
        world.node_tree.nodes['Background'].inputs[1].default_value = .38
        lights = [('Window', (-1.6, -2, 2.35), 185), ('Fill', (2, -1.3, .9), 65),
                  ('Rim', (.8, 1.8, 1.6), 98)]
    if request['kind'] == 'rug':
        # A steep oblique preserves the leaf shape while showing the rolled pile.
        camera.location = target + Vector((1.36, -1.84, 3.32))
        camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
        camera_data.ortho_scale = size * 1.08
        lights = [('Window', (-1.65, -.8, 1.15), 64), ('Return', (1.4, .75, 2.1), 23)]
        world.node_tree.nodes['Background'].inputs[1].default_value = .38
        scene.view_settings.view_transform = 'Standard'
    if request['kind'] == 'nesting-table':
        # Opposite viewpoints keep the three tapered legs apart in each thumbnail.
        side = -1 if request['parameters']['size'] == 'large' else 1
        camera.location = target + Vector((.55*side, -3.2, 1.39)) * size
        camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
        camera_data.ortho_scale = size * (1.42 if side < 0 else 1.52)
        lights = [('Key', (-1.6, -2, 2.8), 155), ('Fill', (2, -1, 1.4), 65), ('Rim', (1, 2, 2), 95)]
    if request['kind'] == 'pendant-light':
        # A low view reveals the underside while keeping the entire cord in frame.
        world.node_tree.nodes['Background'].inputs[1].default_value = .58
        lights = [('Window', (-1.6, -2, 1.3), 98), ('Return', (1.7, -1, -.6), 38), ('Rim', (1, 2, 1.5), 86)]
        camera.location = target + Vector((0, -3.2, -.095)) * size
        camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
        camera_data.ortho_scale = size * 1.15
        module.studio()
    if request['kind'] == 'floor-lamp':
        camera.location = target + Vector((.72, -3.4, .38))
        camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
        camera_data.ortho_scale = size * 1.14
        lights = [('Window', (-1.6, -1.5, 1.1), 105), ('Bounce', (1.7, -1, .2), 34), ('Rim', (1, 1.5, 1.5), 74)]
    if request['kind'] == 'wall-mirror':
        camera.location = target + Vector((1.05, -3.4, .49))
        camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
        camera_data.ortho_scale = size * 1.16
        lights = [('Key', (-1.9, -1.6, 1.7), 120), ('Fill', (2, -1, 1.1), 46), ('Rim', (-1, 2, 2), 80)]
        module.studio(target)
    if request['kind'] == 'dining-chair' and request['parameters']['sku'] == '219117-616528':
        camera.location = target + Vector((-1.52, -2.62, .76)) * size
        camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
        camera_data.ortho_scale = size * 1.28
        scene.view_settings.look = 'AgX - Medium High Contrast'
        world.node_tree.nodes['Background'].inputs[1].default_value = .32
        lights = [('Key', (1.9, -1.7, 1.3), 130), ('Fill', (-2, -1, 1.4), 24), ('Rim', (-1, 2, 2), 78)]
    elif request['kind'] == 'dining-chair':
        # A long lens keeps the open seat and all four glides visible.
        scene.view_settings.look = 'AgX - Medium High Contrast'
        scene.view_settings.exposure = .17
        offset = Vector((1.49, -2.99, .65))
        camera.location = target + offset
        camera.rotation_euler = (-offset).to_track_quat('-Z', 'Y').to_euler()
        camera_data.type = 'PERSP'
        camera_data.lens = camera_data.sensor_width * offset.length / 1.04
        lights = [('Window', (-1.6, -2, 1.23), 144), ('Return', (1.8, -1.6, .52), 43), ('Rim', (.5, 1.6, 2), 88)]
    if request['kind'] == 'dining-table':
        camera.location = target + Vector((.72, -3.1, 1.06))
        camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
        camera_data.ortho_scale = 1.37
        camera_data.shift_x = -.049
        lights = [('Key', (-1, -2, 2.6), 174), ('Fill', (2, -1, 1.4), 74), ('Rim', (-1, 2, 2), 95)]
    if request['kind'] == 'modular-sofa':
        # A low key across the wales and a narrow highlight on the rails.
        world.node_tree.nodes['Background'].inputs[1].default_value = .38
        lights = [('Key', (-1, -2, 2.4), 108), ('Fill', (2, -1, 1.5), 44), ('Rim', (-1, 2, 2.5), 60)]
        camera.location = target + Vector((-1.55, -3, .79) if depth == 1 else (1.95, -3, 1.76)) * size
        camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
        camera_data.ortho_scale = size * (1.29 if depth == 1 else 1.56)
    if request['kind'] == 'nightstand':
        # Match the closed three-quarter photograph and keep the opening readable.
        scene.frame_set(scene.frame_start)
        scene.view_settings.look = 'AgX - Medium High Contrast'
        scene.view_settings.exposure = .34
        target.z = .255
        offset = Vector((1.12, -2.72, .79))
        camera.location = target + offset
        camera.rotation_euler = (-offset).to_track_quat('-Z', 'Y').to_euler()
        camera_data.type = 'PERSP'
        camera_data.lens = camera_data.sensor_width * offset.length / .768
        world.node_tree.nodes['Background'].inputs[1].default_value = .38
        lights = [('Window', (-1.6, -2.2, 2.45), 184), ('Bounce', (2, -.8, 1.15), 23), ('Rim', (.6, 2, 2.1), 91)]
    if request['kind'] == 'storage-bed':
        drawers = recipe['sku'] == '199.282.88'
        if drawers:
            scene.view_settings.look = 'AgX - Medium High Contrast'
            scene.view_settings.exposure = .31
            lights = [('Window', (-1.9, -1.3, 2.1), 135), ('Bounce', (1.6, -.7, .8), 36), ('Rim', (.4, 1.8, 2), 86)]
            target.z = .21
        else:
            target.z = .65
        offset = Vector((-3.65, -5.2, 2.82) if drawers else (-3.25, -4.95, .98))
        camera.location = target + offset
        camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
        camera_data.type = 'PERSP'
        camera_data.lens = camera_data.sensor_width * offset.length / (size * (1.81 if drawers else 1.47))
    scene.camera = camera
    for name, offset, power in lights:
        light_data = bpy.data.lights.new(name, 'AREA')
        light_data.energy = power * size * size
        light_data.size = size * 2
        light = bpy.data.objects.new(name, light_data)
        scene.collection.objects.link(light)
        light.location = target + Vector(tuple(value * size for value in offset))
        light.rotation_euler = (target - light.location).to_track_quat('-Z', 'Y').to_euler()
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = request['kind'] != 'rug'
    scene.render.resolution_x = resolution
    scene.render.resolution_y = resolution
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.film_transparent = True
    scene.render.use_stamp_filename = False
    scene.render.filepath = '//preview.png'
    source_text = json.dumps(request, ensure_ascii=False, indent=2) + '\n'
    (output / 'request.json').write_text(source_text, encoding='utf-8')
    bpy.data.texts.new('asset-request.json').write(source_text)
    bpy.ops.wm.save_as_mainfile(filepath=str(output / 'source.blend'), compress=True)
    emit_event('modeling', 'Fuente editable guardada', 'source.blend y request.json')
    views = []
    if preview:
        emit_event('render', 'Renderizando la vista principal', f'Cycles CPU · {resolution} px · {samples} muestras')
        if request['kind'] == 'storage-bed':
            scene.frame_set(scene.frame_end)
        bpy.ops.render.render(write_still=True)
        if articulated or request['kind'] == 'dining-chair':
            scene.frame_set(scene.frame_start)
            target.z = height / 2
            camera_data.type = 'ORTHO'
        emit_event('render', 'Vista principal lista', 'preview.png')
        if preview:
            camera_data.shift_x = 0
            front = (0, 0, 3*size) if request['kind'] == 'rug' else (0, -3*size, height / 2)
            for name, position in [('front', front), ('side', (3*size, 0, height / 2))]:
                camera.location = position
                camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
                camera_data.ortho_scale = size * 1.3
                if generic_studio:
                    camera_data.ortho_scale = max(height, width if name == 'front' else depth) * 1.14
                if request['kind'] == 'rug':
                    if name == 'front':
                        camera.rotation_euler = (0, 0, 0)
                    else:
                        # A full 15 mm profile is only a few pixels high. Inspect a
                        # return and the exposed weave under shallow raking light.
                        target = Vector((.405, -.28, .007))
                        camera.location = target + Vector((1, -.28, .39))
                        camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
                        camera_data.ortho_scale = .39
                scene.render.filepath = str(output / f'{name}.png')
                emit_event('render', 'Renderizando otra vista', 'Frontal' if name == 'front' else 'Lateral')
                bpy.ops.render.render(write_still=True)
                emit_event('render', 'Vista lista', f'{name}.png')
                views.append(f'{name}.png')
    files = ['model.glb', 'source.blend', 'request.json'] + (['preview.png'] if preview else []) + views
    manifest = {
        'schemaVersion': 1, 'status': 'validated', 'id': request['id'], 'label': request['label'],
        'kind': request['kind'], 'units': 'meters', 'dimensions': validation['dimensions'],
        'origin': 'floor-center', 'upAxis': '+Y', 'frontAxis': '+Z',
        'source': request['source'], 'supportSurfaces': support_surfaces(request),
        'generator': {**recipe, 'scriptSha256': sha256(Path(__file__)), 'blenderVersion': bpy.app.version_string},
        'artifacts': {name: {'path': name, 'bytes': (output / name).stat().st_size,
                             'sha256': sha256(output / name)} for name in files},
        'validation': validation,
    }
    (output / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    emit_event('validation', 'Archivos y manifiesto preparados', ', '.join(files))
    return manifest


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input', type=Path, required=True)
    parser.add_argument('--output-dir', type=Path, required=True)
    parser.add_argument('--resolution', type=int, default=384)
    parser.add_argument('--samples', type=int, default=16)
    parser.add_argument('--skip-preview', action='store_true')
    args = parser.parse_args(argv)
    if not 64 <= args.resolution <= 1024 or not 1 <= args.samples <= 256:
        parser.error('Resolution must be 64–1024 and samples 1–256')
    request = validate_request(json.loads(args.input.read_text(encoding='utf-8')))
    output = output_path(args.output_dir)
    generate(request, output, args.resolution, args.samples, not args.skip_preview)
    print(f'T3_GENERATED_ASSET_OK: {output / "manifest.json"}')


if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
