# Public furniture review · 13 December 2026

The demo now offers eleven movable gallery pieces with 23 saved revisions.
The eight new models are original Blender studies. No IKEA photos, official 3D
files or private workshop data are included. The seven earlier records and
their file hashes match the local base at `4630d64`. The existing apartment and
all earlier fixture IDs retain their initial placement.

## Product evidence

IKEA Spain pages checked on 13 December. Measurements use width × height × depth
in centimetres. These are static visual drafts. Fasteners, hidden construction
and material response are approximations.

| Source | Envelope | Interpretation |
| --- | --- | --- |
| [KLIPPAN](https://www.ikea.com/es/es/p/klippan-sofa-2-plazas-vissle-gris-s79010614/) | 180 × 66 × 88 | The continuous seat is 43 cm high. The curvature, weave and seam profiles are estimated. |
| [GLADOM](https://www.ikea.com/es/es/p/gladom-mesa-bandeja-gris-verdoso-oscuro-70578451/) | 45 × 53 × 45 | The round tray sets the footprint. The rim and brace profiles are estimated. |
| [LISABO](https://www.ikea.com/es/es/p/lisabo-mesa-chapa-fresno-70294339/) | 140 × 74 × 78 | Ash veneer and splayed legs. Grain and underside bevels are approximations. |
| [KALLAX](https://www.ikea.com/es/es/p/kallax-estanteria-blanco-20275814/) | 76.5 × 76.5 × 39 | The detailed dimensions take precedence over the rounded 77 cm label. |
| [MICKE](https://www.ikea.com/es/es/p/micke-escritorio-blanco-80213074/) | 105 × 75 × 50 | The cabinet is on the left. Cable opening placement and drawer reveals are estimated. |
| [MARIUS](https://www.ikea.com/es/es/p/marius-taburete-negro-10135659/) | 40 × 45 × 40 | The seat diameter is 32 cm. Depth follows the published width by symmetry. |
| [HEMNES](https://www.ikea.com/es/es/p/hemnes-mesita-noche-verde-grisaceo-tinte-marron-claro-50610739/) | 46 × 70 × 35 | One drawer and an open shelf with 25 cm of floor clearance. The stain is approximate. |
| [EKRAR](https://www.ikea.com/es/es/p/ekrar-perchero-blanco-10415594/) | 63 × 169 × 63 | The stated diameter sets a square envelope for the tripod. The hook spacing is estimated. |

## Second edition and visual review

The eight new products open on version 2 in the gallery and the apartment.
Version 1 remains available in each product's history. The 15 previous catalog
records, including their hashes, were compared against the first build. Their
contents are identical. Reusing the original fixture keys keeps saved positions
and rotations independent of the selected mesh revision.

- KLIPPAN has a continuous textile wrap, rolled end seams, a shaped seat and
  recessed foot mounts. EKRAR has enamel relief, sleeves and hub fasteners.
- LISABO has directional ash veneer, open pores, tapered birch legs and socket
  fittings. GLADOM has a satin coating with rolled edges and a braced frame.
- KALLAX uses satin edge bands and matte panels. HEMNES has a turned knob and
  grain with separate relief and gloss maps for the two pine finishes.
- MICKE distinguishes lacquer, metal and recessed drawer hardware. MARIUS has
  moulded surface relief, steel bends, buffers and an underside fastener.
- The first studio shadow test clipped at the image edge. A transparent Cycles
  floor now combines two distances of ambient occlusion and fades at the frame
  boundary. The stage uses a cooler backdrop for white products. Front and side
  measurements keep their original orthographic projection.

| Eight models | GLB bytes | Triangles | Material groups | Images | Bytes including views |
| --- | ---: | ---: | ---: | ---: | ---: |
| Version 1 | 1,481,072 | 29,482 | 19 | 8 | 3,711,412 |
| Version 2 | 2,769,904 | 45,602 | 26 | 23 | 5,857,750 |

The direct GLB check covered each revised envelope, floor pivot, embedded
resources and digest. The inspector covered all 41 current and gallery models.
Blender reported shared sampler selection on packed texture channels. The
imported GLBs retained separate color and normal slots and all eleven latest
models have a roughness texture. The second edition passed the same isolated
WebGL view sweep below. Median local deviation ranged from 3.13 to 28.07.
At most two pixels crossed the red-channel diagnostic threshold on MARIUS.

An additional Chrome Metal run used the same cutaway camera and motion as
the baseline below. It recorded 563 calls, 372,694 triangles, 65 textures and
16.5 ms before adding any gallery piece. After saving and reloading the eight
new pieces it recorded 615 calls, 463,898 triangles, 88 textures and 16.8 ms.
The default view requested no optional GLBs. Each of the eight selected models
loaded its v2 file and had mesh geometry in both the apartment and walkthrough.

## First edition rendering and placement

- Built the eight GLBs and 24 transparent 512 px views in Blender 5.3.1 using
  the [gallery exporter](../workflows/blender.md#catalog-models-and-previews).
  Inspection caught a swapped height and depth axis and reversed end faces on
  the first sofa candidate. Rebuilt and checked the seat, arm caps and feet.
- The eight GLBs total 1,481,072 bytes, 29,482 triangles, 19 material groups
  and eight embedded images. Including previews adds 3,711,412 bytes in total.
  No optional GLB was requested on the untouched apartment route.
- A local Three.js inspection used a fixed orthographic camera, five single-sided
  clay views including rear and underside, one albedo view and two lit views
  without post-processing per model. For 148 px square views, a 0.3 px shift
  changed at most one pixel per view by over 110 red-channel levels, on MARIUS.
  Median 8 × 8 foreground luminance deviation ranged from 3.3 to 27.85 in the
  lit design views. These are diagnostics, not a measure of physical accuracy.
- Compared the same cutaway camera on Chrome, Apple M4, ANGLE Metal, DPR 1,
  1120 × 646 canvas before adding the eight pieces and after reloading with
  them present. Draw calls rose from 563 to 601, rendered triangles from
  372,694 to 431,658 and textures from 65 to 73. Median frame interval was
  16.7 ms in both samples of 26 frames with a ±6 cm camera shift. This includes
  scheduling and does not measure GPU time. The editing overlay was closed.
- The initial footprints fit their rooms. An additional local bounding-box
  check found no new overlaps with other fixtures in either the reference or
  preview layout. This does not certify clearances, door swings, installation
  or the feasibility of user edits.

## Local checks and limitations

- Web lint, type checking and all 265 web unit tests passed. The tests check
  metric bounds, floor pivots, file hashes, revision history and saved layouts.
  All 35 Blender Python tests passed. `pnpm scene:verify` verified five snapshots.
- `pnpm blender:validate` covered four tracked Blender files and 27 tracked GLBs.
  The catalog inspector covered 33 current and gallery models in the initial
  run and 41 after revision. Direct `audit_glb` checks with expected dimensions
  also passed for each new file.
- Three compiled demo tests passed on the first edition. Targeted Playwright checks covered
  selection, reload, tab synchronization, undo, reset, 3D and plan dragging,
  and the loaded geometry of all eleven pieces in the apartment and walkthrough.
  Twelve anonymous gallery checks passed across desktop and two emulated touch
  widths. Narrow English and French views preserved the KALLAX half-centimetre
  measurement and the separate October and December product dates.
- One initial software WebGL run timed out on the original low table. Another
  reached the walkthrough but could not locate its renderer in the module
  timing entries. The test now retains more resource entries to inspect both
  renderers. The isolated rerun passed with the original timeouts and assertions.
  Vite reported large chunks and Three.js reported its Clock deprecation.
- On version 2, the three targeted layout and narrow gallery tests passed.
  The broader `pnpm test:demo` run passed two of three cases. A concurrent
  solar control change affected the building step after the furniture checks.
  The first build lacked the expected timeline attribute. The next build had
  the attribute but timed out waiting for the Sun arc option. No solar code
  or assertions were changed for this work.
- An isolated Chromium test served the compiled demo files offline. It checked
  all 23 gallery versions, decoded each perspective image at 512 px, verified
  the GLB links and restored all eleven choices after a reload. All 92 built
  files matched their catalog digests. The standalone comparison sheet also
  passed revision switching and a 375 px horizontal overflow check.
- `pnpm audit:public`, the compiled demo artifact scan, `pnpm audit:english`
  and `git diff --check` cover their configured inputs. The English check only
  detects selected phrases. Manual review included the new scripts and notes.
  Product names, external URLs, translated interface copy and localized test
  inputs retain their original languages.
- Local working tree only. No physical mobile device, remote PR, production
  deployment or private generation service was tested.
