"""Job boundary checks run without importing Blender or requiring a display."""
import copy
import importlib.util
import json
import math
from pathlib import Path
import tempfile
import unittest

SCRIPTS = Path(__file__).resolve().parents[3] / 'scripts' / 'blender'
spec = importlib.util.spec_from_file_location('generate_asset', SCRIPTS / 'generate_asset.py')
worker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(worker)


class GenerateAssetTest(unittest.TestCase):
    def test_studio_fits_metric_envelope_in_front_side_and_oblique_views(self):
        bench = [1.2, .463, .44]
        self.assertAlmostEqual(worker.studio_scale(bench, (1, 0, 0), (0, 0, 1)), 1.14 * 1.2)
        self.assertAlmostEqual(worker.studio_scale(bench, (0, 1, 0), (0, 0, 1)), 1.14 * .463)
        self.assertAlmostEqual(worker.studio_scale(bench, (-.8, .6, 0), (0, 0, 1)),
                               1.14 * (.8 * 1.2 + .6 * .44))
        self.assertAlmostEqual(worker.studio_scale([.2, 2, .5], (1, 0, 0), (0, 0, 1)), 1.14 * 2)

    def test_monstera_requires_the_original_thickness_and_matching_green_variant(self):
        rug = json.loads((SCRIPTS / 'fixtures/monstera-job.json').read_text())
        self.assertEqual(worker.validate_request(rug)['dimensions'], [1.2, .015, 1.6])
        self.assertEqual(worker.support_surfaces(rug), [])
        url = rug['source']['url']
        worker.validate_request({**rug, 'source': {**rug['source'], 'url': url + '&cmpid=test'}})
        for invalid in [url.replace('341003745', '00'), url.replace('1321', '1322'), url + '&FiltreTaille=XL',
                        url + '&ProductId=341003745', url.replace('www.', 'other.'), None]:
            with self.assertRaises(ValueError):
                worker.validate_request({**rug, 'source': {**rug['source'], 'url': invalid}})
        for patch in [{'dimensions': [1.2, .05, 1.6]}, {'dimensions': [1.2, .015, 1.8]},
                      {'parameters': {'sku': 'C-MON-OLV'}}, {'parameters': {**rug['parameters'], 'scale': 2}}]:
            with self.assertRaises(ValueError):
                worker.validate_request({**rug, **patch})
        with self.assertRaises(ValueError):
            worker.validate_request({**self.request, 'dimensions': rug['dimensions']})

    def setUp(self):
        self.request = json.loads((SCRIPTS / 'fixtures/table-job.json').read_text())

    def test_job_is_metric_and_retains_provenance(self):
        request = worker.validate_request(self.request)
        self.assertEqual(request['dimensions'], [1.2, .75, .7])
        self.assertEqual(request['source']['dimensionalStatus'], 'estimated')

    def test_selje_top_is_narrower_than_the_splayed_feet(self):
        job = json.loads((SCRIPTS / 'fixtures/selje-job.json').read_text())
        self.assertEqual(worker.validate_request(job)['dimensions'], [.46, .555, .37])
        surface, = worker.support_surfaces(job)
        self.assertEqual(surface['position'], [0, .555, 0])
        self.assertEqual(surface['polygon'], [[-.167, -.182], [.167, -.182], [.167, .182], [-.167, .182]])
        link = job['source']['url']
        for url in (link + '?ref=elp_anchor_listing', 'https://etsy.com/uk/listing/4512025014/'):
            shared = {**job, 'source': {**job['source'], 'url': url}}
            self.assertEqual(worker.validate_request(shared), shared)
        for patch in [{'dimensions': [.34, .555, .37]}, {'parameters': {'model': 'selje-blue'}},
                      {'source': {**job['source'], 'url': link.replace('5014', '50140')}},
                      {'source': {**job['source'], 'url': link.replace('etsy.com', 'etsy.com.example.org')}},
                      {'source': None}]:
            with self.subTest(patch=patch), self.assertRaisesRegex(ValueError, 'SELJE'):
                worker.validate_request({**job, **patch})

    def test_rice_lamp_keeps_the_product_envelope_and_coiled_cord(self):
        job = json.loads((SCRIPTS / 'fixtures/hm-rice-lamp-job.json').read_text())
        self.assertEqual(worker.validate_request(job)['dimensions'], [.369, 1.214, .369])
        self.assertEqual(worker.support_surfaces(job), [])
        for patch in [{'dimensions': [.369, 1.214, 1.6]}, {'dimensions': [.369, 1.22, .369]},
                      {'parameters': {'sku': '1277534001'}}, {'parameters': {**job['parameters'], 'scale': 2}},
                      {'source': {**job['source'], 'url': 'https://example.com/another-lamp'}}, {'source': None}]:
            with self.subTest(patch=patch), self.assertRaisesRegex(ValueError, '1277534002'):
                worker.validate_request({**job, **patch})

    def test_brimnes_uses_the_combination_number_and_closed_frame_size(self):
        job = json.loads((SCRIPTS / 'fixtures/brimnes-job.json').read_text())
        self.assertEqual(worker.validate_request(job)['dimensions'], [1.86, .47, 2.06])
        url = job['source']['url']
        for link in (url.rstrip('/'), url + '?utm_source=share&utm_medium=share_PIP'):
            shared = {**job, 'source': {**job['source'], 'url': link}}
            self.assertEqual(worker.validate_request(shared), shared)
        for patch in [{'dimensions': [1.80, .47, 2]}, {'dimensions': [2.68, .47, 2.06]},
                      {'parameters': {'sku': '102.287.19'}}, {'parameters': {'sku': 'IBEDCAM140BCND'}},
                      {'source': {**job['source'], 'url': url.replace('19928288', '19928289')}},
                      {'source': {**job['source'], 'url': url.replace('www.ikea.com', 'example.com')}}]:
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                worker.validate_request({**job, **patch})

    def test_cameron_requires_the_matching_variant_and_frame_envelope(self):
        request = json.loads((SCRIPTS / 'fixtures/cameron-job.json').read_text())
        self.assertEqual(worker.validate_request(request)['dimensions'], [1.535, 1.02, 2.06])
        self.assertEqual(worker.support_surfaces(request), [])
        for field, value in [('dimensions', [1.40, 1.02, 1.90]), ('parameters', {'sku': 'OTHER'}),
                             ('source', {**request['source'], 'url': 'https://example.com/another-bed'})]:
            with self.subTest(field=field), self.assertRaisesRegex(ValueError, 'Cameron'):
                worker.validate_request({**request, field: value})

    def test_laia_dimensions_match_the_product_and_mounting_orientation(self):
        job = json.loads((SCRIPTS / 'fixtures/laia-job.json').read_text())
        self.assertEqual(worker.validate_request(job)['dimensions'], [.58, 1.14, .05])
        self.assertEqual(worker.support_surfaces(job), [])
        link = job['source']['url'] + '&queryID=' + 'a'*32
        worker.validate_request({**job, 'source': {**job['source'], 'url': link}})
        horizontal = {**job['parameters'], 'orientation': 'horizontal'}
        landscape = {**job, 'parameters': horizontal, 'dimensions': [1.14, .58, .05]}
        self.assertEqual(worker.validate_request(landscape)['dimensions'], [1.14, .58, .05])
        for patch in [{'parameters': horizontal}, {'dimensions': [.58, 1.14, .06]},
                      {'parameters': {**horizontal, 'orientation': []}},
                      {'parameters': {**job['parameters'], 'model': 'other'}},
                      {'parameters': {**job['parameters'], 'extra': True}},
                      {'source': {**job['source'], 'url': 'https://example.com/another-mirror'}}]:
            with self.subTest(patch=patch), self.assertRaisesRegex(ValueError, 'Laia'):
                worker.validate_request({**job, **patch})

    def test_orane_drop_includes_the_example_bulb_but_keeps_the_shade_diameter(self):
        job = json.loads((SCRIPTS / 'fixtures/orane-job.json').read_text())
        self.assertEqual(worker.validate_request(job)['dimensions'], [.78, .85, .78])
        self.assertEqual(worker.support_surfaces(job), [])
        link = job['source']['url']
        for height in (.30, .85, 1):
            worker.validate_request({**job, 'dimensions': [.78, height, .78],
                                     'source': {**job['source'], 'url': link + '?utm_source=shopping#details'}})
        for patch in [{'dimensions': [.78, .12, .78]}, {'dimensions': [.78, 1.01, .78]},
                      {'dimensions': [.75, .85, .78]}, {'dimensions': [.78, .85, .79]},
                      {'parameters': {'sku': '202689'}}, {'parameters': {**job['parameters'], 'scale': 1}},
                      {'source': {**job['source'], 'url': link + '/another'}}, {'source': None}]:
            with self.subTest(patch=patch), self.assertRaisesRegex(ValueError, 'Orane'):
                worker.validate_request({**job, **patch})

    def test_rejects_nonfinite_dimensions_units_and_unsafe_ids(self):
        for key, value in [('dimensions', [1, math.nan, 1]), ('dimensions', [1, True, 1]),
                           ('dimensions', [1, -1, 1]), ('dimensions', [1, 1]),
                           ('units', 'centimeters'), ('id', '../catalog'),
                           ('schemaVersion', True), ('kind', 'arbitrary-python')]:
            request = copy.deepcopy(self.request)
            request[key] = value
            with self.subTest(key=key, value=value), self.assertRaises(ValueError):
                worker.validate_request(request)

    def test_kana_uses_one_chair_and_requires_the_selected_four_pack_variant(self):
        job = json.loads((SCRIPTS / 'fixtures/kana-job.json').read_text())
        self.assertEqual(worker.validate_request(job)['dimensions'], [.49, .79, .51])
        self.assertEqual(worker.support_surfaces(job), [])
        source = job['source']
        link = source['url']
        shared = {**job, 'source': {**source, 'url': link + '&gad_source=1#details'}}
        self.assertEqual(worker.validate_request(shared), shared)
        for url in (link.split('?')[0], link.replace('616528', '616529'), link + '&id_c=',
                    link + '&id_c=616528', link.replace('sklum.com', 'example.com')):
            with self.subTest(url=url), self.assertRaisesRegex(ValueError, 'Kana'):
                worker.validate_request({**job, 'source': {**source, 'url': url}})
        for patch in [{'dimensions': [.51, .79, .49]}, {'dimensions': [1.96, .79, .51]},
                      {'parameters': {'sku': '516394-005'}}, {'parameters': {'sku': '219117-616529'}},
                      {'parameters': {**job['parameters'], 'count': 4}}, {'source': None}]:
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                worker.validate_request({**job, **patch})

    def test_anna_matches_one_pine_green_chair_and_uses_overall_depth(self):
        job = json.loads((SCRIPTS / 'fixtures/anna-job.json').read_text())
        self.assertEqual(worker.validate_request(job)['dimensions'], [.54, .81, .565])
        self.assertEqual(worker.support_surfaces(job), [])
        source = job['source']
        link = source['url']
        worker.validate_request({**job, 'source': {**source, 'url': link + '&gad_source=1'}})
        for invalid in [link.split('?')[0], link.replace('516394-005', '516394-006'),
                        link.replace('.com/', '.com.example.org/'), link.replace('621382e', '621382ee'),
                        link + '&variant=', link + '&variant=516394-005', None]:
            with self.subTest(url=invalid), self.assertRaisesRegex(ValueError, 'ANNA'):
                worker.validate_request({**job, 'source': {**source, 'url': invalid}})
        for patch in [{'dimensions': [.54, .81, .47]}, {'parameters': {'sku': '516394-006'}},
                      {'parameters': {**job['parameters'], 'count': 4}}]:
            with self.subTest(patch=patch), self.assertRaisesRegex(ValueError, 'ANNA'):
                worker.validate_request({**job, **patch})

    def test_gaia_has_a_curved_support_polygon_and_exact_source(self):
        job = json.loads((SCRIPTS / 'fixtures/gaia-job.json').read_text())
        self.assertEqual(worker.validate_request(job)['dimensions'], [1.1, .75, 1])
        surface, = worker.support_surfaces(job)
        self.assertEqual(surface['position'], [0, .75, 0])
        polygon = surface['polygon']
        self.assertTrue(all(abs(x) < .55 and abs(z) < .5 for x, z in polygon))
        # With the single leg at -Z the wide side must face +Z.
        self.assertTrue(all(abs(x) < .22 for x, z in polygon if z < -.35))
        self.assertTrue(any(x > .5 and z > .3 for x, z in polygon))
        area = sum(x*b - z*a for (x, z), (a, b) in zip(polygon, polygon[1:] + polygon[:1])) / 2
        self.assertTrue(.73 < area < .78)
        url = 'https://www.amazon.fr/IDMarket-Table-Manger-Personnes-Plateau/dp/B0DSR63V1T/ref=asc_df_B0DSR63V1T?psc=1'
        worker.validate_request({**job, 'source': {**job['source'], 'url': url}})
        for patch in [{'dimensions': [1, .75, 1.1]}, {'parameters': {'sku': 'OTHER'}},
                      {'parameters': {'sku': '16481', 'legs': 4}},
                      {'source': {**job['source'], 'url': url.replace('V1T/', 'V1TX/')}},
                      {'source': {**job['source'], 'url': url.replace('amazon.fr', 'example.com')}}]:
            with self.subTest(patch=patch), self.assertRaisesRegex(ValueError, 'GAIA'):
                worker.validate_request({**job, **patch})

    def test_twins_sizes_have_independent_round_support_surfaces(self):
        for size, dimensions in [('large', [.5, .45, .5]), ('small', [.4, .4, .4])]:
            job = json.loads((SCRIPTS / f'fixtures/twins-{size}-job.json').read_text())
            self.assertEqual(worker.validate_request(job)['dimensions'], dimensions)
            source = job['source']
            worker.validate_request({**job, 'source': {**source, 'url': source['url'] + '?ref=store'}})
            surface, = worker.support_surfaces(job)
            self.assertEqual(surface['position'], [0, dimensions[1], 0])
            self.assertEqual(surface['normal'], [0, 1, 0])
            self.assertEqual(len(surface['polygon']), 64)
            for x, z in surface['polygon']:
                self.assertAlmostEqual(math.hypot(x, z), dimensions[0]/2 - .003)
            for patch in [{'dimensions': [.5, .4, .5]},
                          {'parameters': {**job['parameters'], 'sku': '166088'}},
                          {'parameters': {**job['parameters'], 'size': []}},
                          {'parameters': {**job['parameters'], 'extra': 0}},
                          {'source': {**source, 'url': source['url'] + '.invalid'}}]:
                with self.subTest(size=size, patch=patch), self.assertRaisesRegex(ValueError, 'Twins'):
                    worker.validate_request({**job, **patch})

    def test_legs_cannot_overlap_or_escape_top(self):
        self.request['parameters']['legInset'] = .3
        with self.assertRaisesRegex(ValueError, 'Legs overlap'):
            worker.validate_request(self.request)

    def test_invalid_material_and_provenance_rejected(self):
        for key, value in [('material', {'baseColor': 'wood', 'roughness': .5}),
                           ('material', {'baseColor': '#ffffff', 'roughness': math.inf}),
                           ('source', {'url': 'file:///etc/passwd', 'description': 'Example', 'dimensionalStatus': 'estimated'}),
                           ('source', {'url': 'https://name:secret@example.com/a', 'description': 'Example', 'dimensionalStatus': 'estimated'})]:
            request = copy.deepcopy(self.request)
            request[key] = value
            with self.subTest(key=key), self.assertRaises(ValueError):
                worker.validate_request(request)

    def test_output_never_replaces_reference_or_prior_job(self):
        with self.assertRaisesRegex(ValueError, 'preserved sources'):
            worker.output_path(worker.ROOT / 'assets/blender/new-output')
        with tempfile.TemporaryDirectory() as temporary:
            with self.assertRaisesRegex(ValueError, 'already exists'):
                worker.output_path(temporary)
            self.assertEqual(worker.output_path(Path(temporary) / 'new-job'), (Path(temporary) / 'new-job').resolve())

    def test_support_surface_matches_the_top_in_web_axes(self):
        surface = worker.support_surfaces(self.request)[0]
        self.assertEqual(surface['position'], [0, .75, 0])
        self.assertEqual(surface['normal'], [0, 1, 0])
        self.assertAlmostEqual(surface['polygon'][0][0], -.596)
        self.assertAlmostEqual(surface['polygon'][0][1], -.346)

    def test_actual_export_validator_rejects_corrupt_glb(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / 'model.glb'
            path.write_bytes(b'not-a-glb')
            with self.assertRaisesRegex(ValueError, 'Export validation failed'):
                worker.audit_export(path, self.request['dimensions'])

    def test_chair_preserves_conflicting_source_measurements(self):
        request = json.loads((SCRIPTS / 'fixtures/strandmon-job.json').read_text())
        self.assertEqual(worker.validate_request(request)['dimensions'], [.82, 1.01, .96])
        self.assertEqual(request['source']['measurementPolicy'], 'source-text-provisional')
        self.assertEqual(request['source']['conflicts'][0]['illustrationWidthHeightDepth'], [.5, .43, .54])
        self.assertEqual(worker.support_surfaces(request), [])
        request['parameters']['seatDimensions'][0] = .9
        with self.assertRaises(ValueError):
            worker.validate_request(request)

    def test_couchie_configuration_is_bound_to_the_single_wine_geometry(self):
        for mode, expected in [('sofa', [2, .72, 1]), ('lounge', [2, .54, 2]),
                               ('single', [2, .36, 1]), ('double', [2, .18, 2])]:
            job = json.loads((SCRIPTS / f'fixtures/couchie-{mode}-job.json').read_text())
            with self.subTest(mode=mode):
                self.assertEqual(worker.validate_request(job)['dimensions'], expected)
                self.assertEqual(job['parameters']['mode'], mode)
                self.assertEqual(worker.support_surfaces(job), [])
                job['source']['url'] += '&country=AT&currency=EUR'
                self.assertEqual(worker.validate_request(job)['dimensions'], expected)
                for patch in [{'dimensions': [3, .72, 2]},
                              {'parameters': {**job['parameters'], 'mode': 'corner'}},
                              {'parameters': {**job['parameters'], 'mode': []}},
                              {'parameters': {**job['parameters'], 'variant': 'other'}},
                              {'parameters': {**job['parameters'], 'extra': 1}},
                              {'source': {**job['source'], 'url': job['source']['url'] + '&variant=other'}},
                              {'source': {**job['source'], 'url': 'https://example.com/other'}}]:
                    with self.assertRaisesRegex(ValueError, 'Couchie Wine'):
                        worker.validate_request({**job, **patch})

    def test_procedural_recipe_accepts_data_and_bounds_geometry_complexity(self):
        self.request['kind'] = 'procedural'
        part = {'name': 'Screen', 'shape': 'box', 'dimensions': [1.2, .7, .04],
                'position': [0, .4, 0], 'rotation': [0, 0, 0], 'color': '#121212',
                'roughness': .4, 'metallic': .1, 'bevel': .004}
        self.request['parameters'] = {'parts': [part]}
        self.assertEqual(worker.validate_request(self.request)['kind'], 'procedural')
        for key, value in [('shape', 'python'), ('rotation', [0, math.nan, 0]),
                           ('dimensions', [1, 0, 1]), ('bevel', 2), ('color', 'exec(code)')]:
            request = copy.deepcopy(self.request)
            request['parameters']['parts'][0][key] = value
            with self.subTest(key=key), self.assertRaises(ValueError):
                worker.validate_request(request)
        self.request['parameters']['parts'] = [part] * 129
        with self.assertRaises(ValueError):
            worker.validate_request(self.request)


if __name__ == '__main__':
    unittest.main()
