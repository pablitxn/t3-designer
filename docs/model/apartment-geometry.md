# Apartment geometry — current visual reconstruction

The proportional source image reports room areas, not surveyed wall lengths.
Historical photos and videos informed the topology and observed details.
The [evidence inventory](../reference/evidence.md) explains the limits of
the demonstration. All lengths, heights and object placements are estimates.

## Geometry

| Room | Reference area (m²) | Estimated clear span X × Z (m) |
| --- | ---: | ---: |
| Bedroom 1 | 11.81 | 3.374 × 3.500 |
| Bedroom 2 | 9.32 | 2.663 × 3.500 |
| Living room | 16.39 | 3.194–3.234 × 5.118 |
| Entrance | 2.26 | 2.200 × 0.996–1.036 |
| WC | 0.87 | 0.720 × 1.208 |
| Bathroom | 3.21 | 2.200 × 1.946 bounding rectangle |
| Kitchen | 4.26 | 2.200 × 1.936 |
| Closet | 1.06 | 1.100 × 0.964 |

The model fits the eight areas between wall faces, before skirting and
furnishings, with thresholds excluded. Their sum is 49.18 m². Floor finish
polygons extend to the wall axes for continuous coverage through openings.
Use `reportedArea` for demo room labels. Summing polygon areas would count
partitions and part of the exterior walls.

The clear bedroom depth, service width, WC width and closet width anchor
the reconstruction. The L-shaped bathroom wraps the WC and both partitions.
The entrance and living room each have a 4 cm step where a 10 cm partition
meets an 18 cm exterior wall. Their dimensions are solved together because
the position of the bedroom corner depends on the living room width.
The wall height is 2.70 m. The two nominal 60 cm kitchen runs leave about
74 cm before allowances for gaps, handles and the deeper refrigerator.

The balcony starts at the outer facade and adds 1.26 m². The separate 8.54 m²
basement has no known footprint or location and remains unmodeled.

## Openings and evidence

- Bedroom portals and hall/living/bath passages have visible profiled casings.
- The WC leaf opens outward, supported by P03. Its 55 cm estimate fits this narrow
  reconstructed zone; actual width must be measured.
- The closet panel has an irregular hole based on P09.
- V04 confirms a cased kitchen passage and white glazed balcony access.
- Two bedroom casements, kitchen casement and balcony French doors are modeled.
  Presence/type is observed; offsets, widths, heights and sill levels are inferred.
- Doorway dimensions and exact hidden hinge sides remain provisional.

## Coordinate and asset contract

Plan +X points right and +Z points down. +Y is height. A separate rigid
transform aligns the plan with the illustrative building site.
One unit is one meter. Blender position is (web X, -web Z, web Y).
Edit apartment dimensions and openings in `t3-geometry.ts`. The `t3.ts` module
adds metadata and validates the apartment. The fixture library and instances
live in `current-state.ts`.
JSON files are generated exports for review and Blender assembly.

## Unresolved calibration

Exact dimensions, true room shapes, wall thicknesses and ceiling heights require
a survey. Bathroom vanity/washer adjacency is observed, but the old plan does not
constrain the shower/glass-block arrangement well enough for an exact replica.
The modeled partition is provisional and has been placed without intersecting
fixture volumes; do not infer a verified circulation layout from it. Window guard
and balcony rail spacing are estimated. Materials and wear are visual approximations.

## Verification

Automated checks cover valid IDs/units, area tiling, aperture bounds and overlap,
wall solid-area conservation, JSON serialization, asset GLB structure/catalog
dimensions, fixture references/heights and nominal fixture-volume intersections.
These establish software consistency, not photographic or survey accuracy.
