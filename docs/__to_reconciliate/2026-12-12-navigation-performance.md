# Navigation and rendering performance, 12 December 2026

The public 3D viewers are the focus of the 3× target. This is a local comparison on one Mac under variable load. It does not establish a speedup for every operation, device or deployment.

## Browser measurements

Both pairs used production Vite builds in full mode. Other work was in progress on top of `4630d64`. Each control came from the same working files as its optimized build with the public viewer, planting and route optimizations removed. A clean checkout of HEAD lacks the scene and navigation changes present in both builds. The second pair includes the newer landscape, room dimensions and shader preparation on both sides. The two snapshots are reported separately.

Each experiment used Chromium 153.0.8010.12 on Apple M4 with ANGLE Metal, 1440 × 900, DPR 1, the same daylight study and local HTTP. The two builds alternated starting order across five pairs, with a fresh browser context each time. The browser process and GPU shader caches can warm up. All runs are included in the [sample data](2026-12-12-navigation-samples.json), including outliers. A build fingerprint hashes sorted relative file paths, each followed by a zero byte and the SHA-256 digest of its content.

### Results with the updated scene

| Median | Control | Optimized | Control / optimized |
| --- | ---: | ---: | ---: |
| Return to building from objects | 1,262 ms | 121 ms | 10.43× |
| Return to apartment from building | 636 ms | 99 ms | 6.42× |
| Building camera frame interval | 63.97 ms | 18.51 ms | 3.46× |
| Apartment camera frame interval | 36.77 ms | 15.97 ms | 2.30× |
| Building camera p95 | 67 ms | 29 ms | 2.31× |
| Apartment camera p95 | 47 ms | 18 ms | 2.61× |
| Building draws per moving frame | 4,463 | 596 | 7.49× |
| Apartment draws per moving frame | 2,820 | 371 | 7.60× |
| Initial building frame | 1,394 ms | 1,447 ms | 0.96× |
| First apartment frame | 643 ms | 653 ms | 0.98× |
| First walkthrough frame | 818 ms | 873 ms | 0.94× |
| Property details | 62 ms | 75 ms | 0.83× |
| Objects | 32 ms | 31 ms | 1.03× |

Both revisits and building camera motion exceeded 3× in both snapshots. In the earlier scene, building and apartment returns went from 1,614 to 137 ms and 866 to 114 ms, respectively. Camera intervals went from 67.91 to 20.11 ms and 45.77 to 15.97 ms. The first load went from 1,920 to 1,844 ms. First opens and HTML views varied in both directions. The later control had a 10,383 ms walkthrough outlier. Five pairs are insufficient to establish small changes in startup or non-3D navigation.

Times run from navigation start or a programmatic click through a new draw to the visible canvas framebuffer and the following animation callback. HTML-only pages require a visible content container and the following callback. This measures frame submission. GPU completion, loading every model, physical input latency and remote networking are outside the measurement. Fields ending in `UI` measure just the appearance of the workspace container.

The sequence visits the building, apartment, walkthrough, property details, objects, building and apartment. Camera tests send 40 small wheel inputs per scene after settling. The first five are discarded. Only intervals with new draws count, with at least 25 samples required. Frame rows use the median of each run's mean or 95th percentile. Draw counts include reflections and shadow passes. WebGL instrumentation adds overhead proportional to draw count, so the reduction in draw calls cannot be read as a frame rate multiplier.

## Implementation and trade-offs

- The building and apartment keep at most one renderer each. A detached canvas stops rendering and expires after 30 seconds. This trades temporary GPU memory for faster revisits. Devices without a fine pointer and devices reporting up to 4 GB bypass retention. Leaving active furniture editing drops the apartment renderer. Account pages and walkthroughs are outside the cache.
- Camera changes reuse full-size shadow maps. Changes to the sun, lamp, shadow crop, geometry, late models and editing invalidate them. A restored WebGL context rebuilds shadow and environment targets. Fixed opaque boxes share instanced geometry. Neighbors share wall and roof buffers. Textured surfaces, glass and interactive objects remain separate.
- The walkthrough checks nearby blockers for short pathfinding steps and keeps full checks for long shortcuts. Planting rejects distant bounds before precise distance checks. The private foundation preview switches cameras in a single canvas.

## Reproduction

Use separate output folders and identical dependencies for both inputs. Build each snapshot in its own web directory with `pnpm exec vite build --mode full --outDir <absolute-output-directory>`. Then run the following in `apps/web` with the two builds and a copy of the previous route implementation.

```sh
node ../../tests/evals/web/navigation.bench.mjs "$BASELINE_BUILD" 5 metal "$OPTIMIZED_BUILD"
node ../../tests/evals/web/benchmark-walkthrough.ts "$BASELINE_WALKTHROUGH_DIR"
pnpm exec playwright test viewer-performance.spec.ts --workers=1
```

The browser script also accepts `software` for SwiftShader and `fallback` for HTML-only navigation. Keep results from each renderer separate. The regression test checks actual shadow updates and the paused renderer lifecycle. Timing thresholds are deliberately outside CI because the host and GPU change the result.

## CPU and visual checks

- The Node 26.15.0 route benchmark sweeps eight rooms, warms up three times, alternates planners for 15 timed runs and checks every returned waypoint against the earlier implementation. On the earlier public preview, median route sweeps from the entrance and living room improved from 175.41 to 30.59 ms and 229.86 to 38.35 ms. On the later geometry under heavy concurrent load they changed from 1,352.94 to 151.57 ms and 589.39 to 53.08 ms. These are separate CPU workloads. A further differential check covered 2,000 horizontal moves, 4,000 vertical steps and 50 routes on the earlier geometry.
- The planting benchmark changed from 177.62 to 12.08 ms over 15 paired runs. Five seeds retained the same plant attributes and ordering. The benchmark covers placement only.
- Two sets of nine 1280 × 840 screenshots compared district, river, building, apartment, plan, lamp, morning and both returns with fixed time and reduced motion. At most 0.006% of pixels in any earlier pair and 0.0027% in any later pair exceeded a summed absolute RGB difference of 30. The comparisons found no page errors. This is a sample of settled views, with no coverage of every animation frame or camera angle.
- A local private preview fixture reused one canvas over 12 viewpoint switches, down from 13 canvases. The two viewpoints had matching before/after PNG hashes. The private WebGL regression passed on a frozen local full build after a development server reload interrupted the first run.

## Validation and English audit

- The final live checkout passed all nine cases across `demo-layout.spec.ts`, `workspace-loading.spec.ts` and `viewer-performance.spec.ts` in Chromium. Twelve non-database tests in `apps/api/test/foundation-scenes.test.ts` also passed. The database-backed account and cloning case was excluded from that focused run.
- `node --test --test-concurrency=2 test/*.test.ts` in the web package passed 265 tests. An earlier run failed three geometry and reachability assertions during concurrent preview edits. The same three failed with the previous navigation and route modules. The updated working tree passed without changes to those assertions from this optimization work.
- Targeted browser coverage included apartment controls, building studies, solar timeline, settings, workspace switching, editing and model placement. The initial fallback run passed 24 of 27. Three keyboard cases and both WebGL drag cases compared stored reference coordinates with displayed preview coordinates. All five failed identically on the control. The checks now cover both the saved coordinates and the visible step size, and compare fixed installations with their installed preview position. The placement implementation and storage format were unchanged by this work. Both drag cases, all three keyboard cases and the renderer regression passed together on the isolated updated scene using Chromium. The isolated drag run used Metal and a larger resource timing buffer instead of the default software launcher.
- The renderer regression observed a 4096 × 4096 daylight shadow map, camera motion without a new shadow pass, a new shadow pass after switching the lamp, and pause and resume across navigation. A separate local check forced WebGL loss and restoration, checked the environment texture and shadow update, observed context release after expiry and verified a different canvas on return.
- Web type checking, ESLint, demo and full builds, `git diff --check`, `pnpm audit:english` and the public artifact audit on the isolated demo build passed. The latter checked 1,044 artifacts. Vite still warns about large WebGL and map chunks. Browsers also report a Three.js Clock deprecation.
- Reviewed the new comments, test descriptions and report in English. Localized selectors and existing product copy keep their original languages. The phrase scan only checks selected patterns and does not cover all newly created files or validate meaning. No remote pull request was authored or reviewed.

The live checkout continued changing after measurement, including work on asset previews, the editor and walkthrough. Results describe the frozen pairs. No mobile GPU test, full cross-browser suite, deployment or production traffic measurement was performed.
