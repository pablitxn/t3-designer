---
name: t3-asset-art-director
description: Design, refine or visually review T3 Designer furniture, appliance GLBs, architectural finishes and apartment lighting in Blender and Three.js. Use for photo matching, higher fidelity assets, catalog previews, and in-room WebGL comparisons while preserving scale, placement and performance.
---

# T3 Asset Art Director

Work from the T3 Designer repository root. Read only the specialist guides relevant to the request. The project contracts take priority over generic naming, polygon targets, renderer suggestions and optional handoffs to other skills.

## Establish the target

- Trace the object from its ID to the input that owns its geometry. Capture the original at the intended distance. Match camera pose, FOV, viewport, pixel ratio, finish, time of day, open doors and exposure when comparing variants.
- Use [reference reading](../threejs-reference-reading/SKILL.md) with the supplied photos, drawings or product views. Pick two or three distinctive construction details and explain what the image actually supports. Keep estimated dimensions marked as estimates. Record an inferred back or underside separately. Keep private reference imagery out of public files and textures.
- For a room, use [archviz](../archviz/SKILL.md). Judge the object from the doorway and a seated or standing eye height. Check clearance, scale against adjacent pieces and the visual hierarchy across the room.

## Choose the correct source

| Target | Source and constraints |
| --- | --- |
| Current apartment fixtures | Match `scripts/blender/create_current_assets.py`, `apps/web/public/models/current/manifest.json` and `apps/web/src/data/current-state.ts`. Preserve ID, evidence, placement, mobility and the nominal envelope unless a change was requested. |
| Curated demo furniture | Match the revision in `apps/web/src/data/public-assets.ts` with `apps/web/public/demo-assets/catalog.json`. Preserve intentional comparison versions, review flags and source provenance. Check file sizes, hashes and previews together when changing a revision. |
| Workshop output | Trace the recipe through `scripts/blender/generate_asset.py`, `procedural_recipe.py`, `upholstery.py` and the relevant model builder. Keep experiments isolated from existing user projects and published revisions. |
| Surfaces or lighting | Start in `apps/web/src/materials/surfaces.ts`, `lib/design-lighting.ts`, `components/InteriorSunlight.tsx` or `walkthrough/interior-light.ts` under the same source root. Distinguish viewer shading from exported materials. |

Use the background pipeline in `docs/workflows/blender.md` for reproducible edits. Check the installed Blender and the worker version in `Dockerfile.api` before using version-specific nodes. The full `pnpm blender:assets` batch rewrites the library and catalog. For a single asset, build a candidate in a scratch directory with isolated outputs and review its diff first. Keep unrelated work intact.

## Direct the design

1. **Shape and construction.** Use [prop modeling](../prop-artist/SKILL.md). Check a plain clay silhouette from several sides. Resolve support, thickness and joinery before small details. A cabinet needs a believable reveal around the door, a handle with finger clearance and an inset plinth. For upholstery, establish cushion compression, piping that follows panel seams and subtle fabric tension at contact points.
2. **Response to light.** Use [Blender materials](../materials/SKILL.md) and [texture baking](../texture-workflow/SKILL.md). Match the grain to the cut of each board, brushing to the metal finish and weave to the panel scale. Use bevels where the profile catches light. Bake finer relief that will survive at viewing distance. Keep color in sRGB and data maps linear. Reopen the GLB to catch missing procedural detail.
3. **Web rendering.** Use [procedural materials](../threejs-procedural-materials/SKILL.md) for surface variation and [lighting](../threejs-lighting-and-gi/SKILL.md) for exposure, reflections and contact shadows. Preserve WebGL 2 support, the project sun direction and adjustable time. Inspect neutral, side-lit and in-room views. Avoid a second sun or permanent shadows in the albedo. Treat bundled examples as references and check their individual licenses before reuse.
4. **Cost.** Use [optimization](../asset-optimization/SKILL.md). Compare bytes, triangles, material slots and images with the original. Check actual draw calls and frame time while moving through a furnished room under identical conditions. Prefer a shared finish or a normal map where extra geometry has no visible effect. Explain measured tradeoffs.

## Verify the delivered object

For a read-only inventory, run the [catalog inspector](scripts/inspect_glb.py) from the repository root. Omit the ID to inspect all current fixtures and demo revisions. Pass a candidate path to compare it against the named original.

```sh
python3 -B .agents/skills/t3-asset-art-director/scripts/inspect_glb.py low-table
python3 -B .agents/skills/t3-asset-art-director/scripts/inspect_glb.py low-table --candidate artifacts/low-table.glb
```

Current fixtures use metres, a floor-centred pivot, baked transforms, embedded resources and no studio cameras or lights. Blender +Z up and -Y front become glTF +Y up and +Z front. Check wall mounts at the placed height. Confirm the facing direction visually. The inspector checks the current fixture envelope and the archived GLB hash for demo originals. It cannot measure GPU cost or judge appearance.

Use [visual validation](../threejs-visual-validation/SKILL.md) for a full orbit, including rear joins, underneath and grazing angles. Compare matched before/after crops in the catalog and the apartment. Walk past the object to catch flicker, shimmering seams and floating contacts. Check selection and movement where applicable. When using the optional Python image tools, run them with NumPy and Pillow in an isolated environment.

Run `pnpm scene:verify` for scene changes, `pnpm blender:validate` for tracked asset integrity, and the relevant WebGL tests for viewer changes. The fixture preview script writes catalog PNGs and a report. Use its `--asset` selector for targeted updates. Report the edited sources, exported files, comparison views, performance deltas and any unverified modes separately.
