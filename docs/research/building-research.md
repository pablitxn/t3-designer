# Building context: reusable geometry and provenance

The public dataset is a **generalized demonstration**, prepared on 2026-10-04.
Its local building and road geometry is retained so existing authored scenes,
shadow studies, models and exports remain reusable. It is not an official
property record or a survey of the demonstration location.

## What is preserved

`apps/web/src/data/building-site.ts` holds 99 building footprints, 27 road
segments, a demonstration parcel, roof ranges, heights and uncertainty metadata.
Courtyard holes remain holes. The apartment uses the same local registration,
wall dimensions and room-area values as before generalization. No geometry was
scaled, moved relative to other geometry, or discarded during this separation.

The frame uses metres: X east, Y up, Z south. Polygons are open rings without a
repeated closing vertex. Height describes the modeled eaves/perimeter; the roof
range is a separate vertical difference and does not determine a roof shape.
Ground altitude and relative ground offset have different meanings. The current
renderer uses a flat ground plane, so this is not a terrain survey.

## What was generalized

External building, road, address and cadastral identifiers were replaced with
local `demo-*` identifiers. Street names, postal address, direct map links and
case-specific source responses were removed from the public dataset. The solar
origin is an **approximate regional reference at 48° N, 4° W**, with the
`Europe/Paris` time zone. It does not geolocate the preserved footprints.

Preserving distinctive geometry means this is **not a guarantee of anonymity**
against geometric matching. The separation removes direct lookup associations;
it does not claim to make an identifiable shape unrecognizable.

## Source attribution and transformations

Original geographic research was consulted on 2026-09-26 and 2026-09-27.
Retained derived geometry is adapted from **© IGN · BD TOPO / BAN · DGFiP
cadastre · RNB — Licence Ouverte 2.0**. Keep the attribution, original retrieval
dates, transformation description and applicable dataset terms with copies.
The public demo replaces identifiers and geolocation, not upstream ownership.

- [IGN BD TOPO documentation](https://geoservices.ign.fr/bdtopo)
- [RNB data governance](https://rnb.beta.gouv.fr/gouvernance-donnee)
- [Open cadastral data](https://cadastre.data.gouv.fr/)
- [BDNB documentation](https://bdnb.io/documentation/accueil_documentation/)

The contextual year, dwelling count and material values are retained only as
illustrative dossier values. They no longer claim to describe a publicly
identified building. BDNB and cadastral entities are different from apartments,
legal lots or ownership. Visual reconstruction details remain authored estimates.
No Google Maps/Earth meshes or textures are redistributed.

## Odet riverfront in the Building view

The riverfront is an illustrative extension of the 99-building scene. Its
position and distance from the fictional residence are design choices.
The source is [© IGN BD TOPO®, Licence Ouverte 2.0](https://www.data.gouv.fr/datasets/bd-topo-r),
retrieved on 2026-12-12 through the [Géoplateforme WFS](https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetCapabilities).
The `BDTOPO_V3` layers were `surface_hydrographique`, `troncon_hydrographique`,
`construction_lineaire`, `batiment` and `troncon_de_route`.

We converted coordinates to local metres relative to Place Saint-Corentin,
the existing public map reference, then rotated the scenery 73° and translated
it to fit the demo. We rounded coordinates to 0.1 m and removed source IDs
and addresses. Source horizontal accuracy ranges from 2.5 to 5 m.
`odet-blocks.ts` retains 194 footprints with courtyard rings where present
and 96 clipped street and path segments. We adjusted streets by hand and
added short links and promenades in `riverside.ts`. In `odet.ts` we redrew
the bend from sampled bank sections and fitted nine illustrative crossings.
Water level, bridge profiles, planting and roof shapes are estimates.

Quimper's [project renderings](https://www.quimper.bzh/2062-presentation-du-projet.htm),
[quay photographs](https://www.quimper.bzh/1998-reamenagement-des-quais-de-l-odet.htm),
[landscape guide, p. 4](https://www.quimper.bzh/cms_viewFile.php?idtf=16450&path=Le-guide-de-la-gestion-differenciee.pdf#page=4)
and [planning report, p. 21](https://www.quimper.bzh/cms_viewFile.php?idtf=51095&path=Rapport-de-presentation.pdf#page=21)
guided the visual treatment. Project renderings show proposals. The demo
reuses no image pixels.

### Extended Quimper blocks · 13 December 2026

The second scenery pass adds 518 footprints and 164 street and path
segments in `odet-extension.ts`. It uses the same
[© IGN BD TOPO®, Licence Ouverte 2.0](https://www.data.gouv.fr/datasets/bd-topo-r)
through Géoplateforme WFS 2.0.0, retrieved on 2026-12-13. The public
city-center query covered longitude −4.1115 to −4.0940, latitude 47.9895 to
48.0015. The `BDTOPO_V3:batiment` and `BDTOPO_V3:troncon_de_route` responses
contained 3,325 buildings and 922 lines. The web app ships only local
metric derivatives, without the source feature IDs, addresses or WFS calls.

The alignment used 188 matched outlines from the earlier **outer** blocks.
For longitude and latitude differences in degrees from Place Saint-Corentin,
the fitted coordinates in metres are approximately
`x = 21817.287 Δlon + 106331.495 Δlat − 32.671` and
`z = 71365.296 Δlon − 32508.535 Δlat − 183.084`. The median vertex residual
was 0.051 m against the previous rounded scenery. Source planimetric
accuracy is 2.5–5 m. The inner 99 study buildings played no part in this fit.

The selection uses an ellipse centered at (−15, −26) with radii 340 and
330 m. It excludes light construction, footprints below 14 m², buildings
under 2 m, the central 52 m and conflicts with existing streets, water or
buildings. Rounding to 0.1 m required snapping a few shared walls. Eight
courtyard rings survive. Eave heights use IGN `hauteur`. Roof relief uses
the difference between the maximum and minimum roof elevations when
available. Missing ranges and complex or courtyard outlines use flat caps.
Façade openings, materials, ridge directions and lighting are illustrative.
New road segments are clipped at the district boundary and around existing
surfaces. Street widths are bounded for display. One approach to the
square was adjusted to clear the cathedral.

The [Saint-Corentin landmark](https://www.quimper.bzh/624-la-cathedrale-saint-corentin.htm)
is a separate, authored approximation. The original IGN outline would
cross an existing demo road. The adapted plan fits the square and uses
the [diocesan inventory, p. 22](https://www.diocese-quimper.fr/wp-content/uploads/2021/01/Quimper.pdf#page=22)
for the 92.45 m length, 36 m transept, 34 m front, 40 m towers and 35.4 m
spires. The choir is simplified, and the precise location, ornament,
windows and distant wooded ridges are artistic choices.

With neighbors enabled, the viewer contains 812 buildings including the
landmark. Only the original 99 are part of the solar study and export.
The map continues to use the independent public square reference.

## Optional local neighborhood

The development server can display a private, preprocessed neighborhood
around the preserved site. Keep the input in `~/.config/t3-designer/site.json`
outside the repository, readable only by the operator. Set `T3_LOCAL_SITE=1`
in the ignored `apps/web/.env.demo.local` and use `pnpm dev` on 127.0.0.1.
Remove the flag to return to the illustrative neighborhood. The switch
has no effect on builds, static previews or the full application.

The file contains an `address` string and a `scene` matching the survey in
`apps/web/src/data/local-site.ts`. Use the original local metre frame for
every layer. Supply only additional blocks, a complete street network,
two banks ordered in the same direction, island and canopy rings, bridge
endpoints, a river label and camera points. Omit absolute coordinates,
source IDs, parcel records and raw survey responses. Validate the original
buildings against the survey before placing adjacent blocks. Check for
overlaps and street intersections after rounding.

The map uses the same local geometry as the viewer and requests the address
only when the operator chooses to reveal it. It makes no tile or geocoding
requests. The region used for solar calculations and public export remains
unchanged. The loopback server is intended for a trusted workstation.
Anyone with access to that session can reveal the address. Do not tunnel
the server or publish screenshots of private geometry.

The local plan optionally loads an orthophoto on demand. Place the original
JPEG in `aerial.jpg` beside the private survey. In `aerial.json`, specify its
upper-left corner (`x`, `z`), its extent (`width`, `depth`) in local metres
and its acquisition `year`. The image must be north-up. The current reference
uses the [IGN WMS-R service](https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/diffusion/wms-raster/),
BD ORTHO®, Licence Ouverte 2.0. Do not copy third-party panoramas into the
viewer. Optional paving, paths, parking bays, vehicles and low walls use
the `LocalGrounds` fields in a separate private `grounds.json`. These visual
details do not participate in the solar study.

An optional private `landscape.json` replaces illustrative planting in the
local viewer. The plan and 3D view share the same local metres. Supply
`trees` and `shrubs` as arrays of `[x, z, crownRadius, height]`, `beds` and
`gravel` as arrays of polygon rings, and `crossings` as pairs of endpoints.
The preview validates the file against `landscapeSchema` at server start.
The photo remains optional and loads separately on request.

The local example uses the green contrast and texture of the IGN orthophoto
to locate clusters of foliage and estimate crown widths. Positions near
the entrance, parking islands and banks were adjusted to clear structures,
paths, parking spaces and water. Plant heights, individual trunks, species,
ground finishes and small riverbank features are illustrative. Tree shade
is a visual projection on land and does not change the solar calculation.
Keep this derived geometry outside the repository alongside the survey.

## Applying the method to another authorized dataset

1. Establish the permissions and publication scope before collecting references.
2. Keep address, building, parcel, group and legal-lot identities distinct.
3. Record source, retrieved date, original record date, field and uncertainty.
4. Project geographic geometry into a metric local frame and preserve holes.
5. Record inferred openings, roof form, materials and placement as estimates.
6. Keep private documents and raw location-specific responses outside the public
   software repository and static frontend. Publish only reviewed derivatives.
7. Validate polygon topology, metre scale, source meanings and rendering; a
   correct mesh does not certify its correspondence with a real property.

`pnpm scene:snapshot` regenerates the demo snapshots; `pnpm scene:verify` checks
that the exported geometry, dossier and solar inputs match canonical sources.
