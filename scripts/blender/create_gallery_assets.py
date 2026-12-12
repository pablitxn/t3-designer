"""Rebuild only the three December gallery revisions from local, authored geometry.

Run with Blender in background mode. Original downloads and review history
remain available. No account data, private inputs or network access are used.
"""
import json
import math
from pathlib import Path
import runpy
import sys
import tempfile

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import create_current_assets as library
from current_finishes import field, finish, normal
from render_current_asset_previews import digest, render_asset

GALLERY = library.ROOT / 'apps/web/public/demo-assets'
REVISIONS = [
    ('strandmon-v1', 'strandmon-v2', 'gallery_wingback'),
    ('dyvlinge-v2', 'dyvlinge-v3', 'gallery_swivel'),
    ('fagelfjallet-v1', 'fagelfjallet-v2', 'gallery_bed'),
]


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


def main():
    if not bpy.app.background:
        raise RuntimeError('Gallery generation requires a separate background process.')
    path = GALLERY / 'catalog.json'
    catalog = json.loads(path.read_text(encoding='utf-8'))
    records = {row['id']: row for row in catalog['assets']}
    library.setup()
    install_finishes()
    # Finish all geometry before the preview renderer resets Blender for each view.
    with tempfile.TemporaryDirectory() as scratch:
        for original, revision, module in REVISIONS:
            source = records[original]
            build = runpy.run_path(str(library.MODULES / (module + '.py')))['build']
            directory = Path(scratch) / revision
            directory.mkdir()
            model = directory / 'model.glb'
            library.export_model(revision, source['dimensions'], lambda: build(vars(library)), model)
            records[revision] = {**source, 'id': revision, 'derivedFrom': original,
                                 'files': {'model.glb': {'bytes': model.stat().st_size, 'sha256': digest(model)}}}
        for _, revision, _ in REVISIONS:
            directory = Path(scratch) / revision
            for view in ('preview', 'front', 'side'):
                records[revision]['files'][view+'.png'] = render_asset(
                    directory / 'model.glb', directory, 512, 24, view_name=view)
        for _, revision, _ in REVISIONS:
            (GALLERY / revision).mkdir(exist_ok=True)
            for name in records[revision]['files']:
                (GALLERY / revision / name).write_bytes((Path(scratch) / revision / name).read_bytes())
    catalog['assets'] = list(records.values())
    catalog['curatedAt'] = '2026-12-12'
    path.write_text(json.dumps(catalog, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
