"""Rebuild authored gallery revisions from local geometry.

Run with Blender in background mode. Original downloads and review history
remain available. No account data, private inputs or network access are used.
"""
import argparse
import json
import math
from pathlib import Path
import sys
import tempfile

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import create_current_assets as library
import gallery_bed
import gallery_decor
import gallery_living
import gallery_office
import gallery_plants
import gallery_playful
import gallery_storage
import gallery_swivel
import gallery_tables
import gallery_textiles
import gallery_wingback
from current_finishes import field, finish, normal
from render_current_asset_previews import digest, render_asset

GALLERY = library.ROOT / 'apps/web/public/demo-assets'
BUILDERS = {
    'strandmon-v2': lambda: gallery_wingback.build(vars(library)),
    'dyvlinge-v3': lambda: gallery_swivel.build(vars(library)),
    'fagelfjallet-v2': lambda: gallery_bed.build(vars(library)),
    'klippan-v2': gallery_living.klippan,
    'gladom-v2': gallery_tables.gladom,
    'lisabo-v2': gallery_tables.lisabo,
    'kallax-v2': gallery_storage.kallax,
    'micke-v2': gallery_office.micke,
    'marius-v2': gallery_office.marius,
    'hemnes-v2': gallery_storage.hemnes,
    'ekrar-v2': gallery_living.ekrar,
    'lomsk-v1': gallery_playful.lomsk,
    'ps2026-v1': gallery_playful.ps2026,
    'mammut-v1': gallery_playful.mammut,
    'monstera-v1': gallery_plants.monstera,
    'sansevieria-v1': gallery_plants.sansevieria,
    'rodalm-v1': gallery_decor.rodalm,
    'fiskbo-v1': gallery_decor.fiskbo,
    'elsystem-v1': gallery_textiles.elsystem,
    'lohals-v1': gallery_textiles.lohals,
    'varmblixt-v1': gallery_decor.varmblixt,
    'parlhagg-v1': gallery_decor.parlhagg,
    'konstrunda-v1': gallery_decor.konstrunda,
}

# Azimuth and elevation in degrees. Look across the upholstery and through
# the open storage bays, while keeping the tray edge and separate feet visible.
STUDIO_ANGLES = {
    'klippan-v2': (26, 17), 'gladom-v2': (19, 26), 'lisabo-v2': (31, 24),
    'kallax-v2': (26, 16), 'micke-v2': (28, 20), 'marius-v2': (22, 28),
    'hemnes-v2': (28, 19), 'ekrar-v2': (13, 12),
    'lomsk-v1': (29, 17),
    'ps2026-v1': (30, 23),
    'mammut-v1': (19, 23),
    'monstera-v1': (25, 18),
    'sansevieria-v1': (24, 14),
    'rodalm-v1': (18, 7),
    'fiskbo-v1': (16, 7),
    'elsystem-v1': (18, 65),
    'lohals-v1': (22, 60),
    'varmblixt-v1': (24, 37),
    'parlhagg-v1': (23, 16),
    'konstrunda-v1': (37, 32),
}

def fabric(name, rgb, height, yarn, roughness, strength):
    mat = library.material(name, (.5, .5, .5), 0, roughness)
    color = np.array(rgb) * yarn[:, :, None]
    finish(mat, name.title(), library.OWNER, color, normal(height, strength),
           (roughness - .14*(yarn-1))[::2, ::2])
    bsdf = next(node for node in mat.node_tree.nodes if node.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Sheen Weight'].default_value = .18
    bsdf.inputs['Sheen Tint'].default_value = (*[value**2.2 for value in rgb], 1)


def install_finishes():
    library.material('ivory', (.825, .784, .703), 0, .39)
    library.material('ivory-shade', (.705, .651, .562), 0, .48)
    library.material('welt', (.036, .038, .044), 0, .79)
    library.material('piping', (.445, .322, .211), 0, .81)

    # A 16 cm tile gives 5 mm cord ribs and a much finer charcoal basket weave.
    u, v, n = field(256, 256, 120)
    fuzz = n(248, 248)
    nap = n(34, 8)
    ridge = (.5 + .5*np.cos(math.tau*(32*u + .021*nap)))**.4
    fabric('corduroy', (.833,.738,.608), ridge + .06*fuzz,
           .762 + .305*ridge + .054*fuzz + .025*nap, .84, .37)

    warp = np.cos(math.tau*64*u)
    weft = np.cos(math.tau*64*v)
    pattern = np.where(warp*weft > 0, warp, weft)
    yarn = 1 + .098*pattern + .15*fuzz + .078*n(132, 9) + .064*n(9, 132)
    fabric('tweed', (.311,.317,.333), pattern + .35*fuzz, yarn, .87, .105)

    u, v, noise = field(256, 256, 174)
    warp = np.cos(math.tau * (u * 66 + .022 * noise(6, 23)))
    weft = np.cos(math.tau * (v * 68 + .028 * noise(27, 8)))
    weave = np.where(warp * weft > 0, warp, weft)
    fiber = noise(230, 230)
    yarn = 1 + .19 * fiber + .16 * weave + .12 * noise(13, 118) + .12 * noise(118, 13)
    fabric('vissle', (.288, .281, .302), weave + .4 * fiber, yarn, .83, .135)


def main():
    if not bpy.app.background:
        raise RuntimeError('Gallery generation requires a separate background process.')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--asset', action='append', choices=BUILDERS, help='Revision to rebuild (repeatable)')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    revisions = list(dict.fromkeys(args.asset or BUILDERS))
    path = GALLERY / 'catalog.json'
    catalog = json.loads(path.read_text(encoding='utf-8'))
    records = {row['id']: row for row in catalog['assets']}
    library.setup()
    install_finishes()
    # Finish all geometry before the preview renderer resets Blender for each view.
    with tempfile.TemporaryDirectory() as scratch:
        for revision in revisions:
            record = records[revision]
            directory = Path(scratch) / revision
            directory.mkdir()
            model = directory / 'model.glb'
            library.export_model(revision, record['dimensions'], BUILDERS[revision], model)
            record['files'] = {'model.glb': {'bytes': model.stat().st_size, 'sha256': digest(model)}}
        for revision in revisions:
            directory = Path(scratch) / revision
            for view in ('preview', 'front', 'side'):
                angle = STUDIO_ANGLES.get(revision) if view == 'preview' else None
                if view == 'front' and revision in ('elsystem-v1', 'lohals-v1'):
                    angle = (0, 90)
                samples = 36 if revision in STUDIO_ANGLES and revision.endswith('-v2') else 24
                records[revision]['files'][view+'.png'] = render_asset(
                    directory / 'model.glb', directory, 512, samples, view_name=view, studio_angle=angle)
        for revision in revisions:
            (GALLERY / revision).mkdir(exist_ok=True)
            for name in records[revision]['files']:
                (GALLERY / revision / name).write_bytes((Path(scratch) / revision / name).read_bytes())
    catalog['assets'] = list(records.values())
    path.write_text(json.dumps(catalog, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
