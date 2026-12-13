# T3 design skills audit

Local installation on 2026-12-12 against T3 revision `ae0632d`. The ten skills
live under `.agents/skills/`. No product assets, application dependencies,
global skill settings, deployment files or published revisions changed.

## Sources and adaptations

- [Blender Skills](https://github.com/arjun988/blender-skills/tree/7b6c2b12b00c9774d4e504f785db32ce9761f250/.claude/skills)
  supplies `prop-artist`, `archviz`, `materials`, `texture-workflow` and
  `asset-optimization`, with three shared references and `LICENSE-blender`.
- [Three.js graphics skills](https://github.com/scottstts/Threejs-Awesome-Graphics-Agent-Skills/tree/9384ecd3073733427b21748eb07d10b288142392/skills)
  supplies `threejs-reference-reading`, `threejs-lighting-and-gi`,
  `threejs-procedural-materials` and `threejs-visual-validation` with
  `LICENSE-threejs`. Individual examples retain their own notices, including
  GPL-3.0-only denim code and data. Examples stay outside the application.
- All 179 source files matched the pinned Git blob IDs before adaptation.
  The original procedural materials description had 1,217 characters and
  failed the 1,024-character validator limit. The local copy uses a shorter
  description and two pinned links for examples in uninstalled sibling skills.
  The remaining 178 files matched upstream after installation.
- [T3 Asset Art Director](../../.agents/skills/t3-asset-art-director/SKILL.md)
  and its read-only catalog inspector are local additions. The inspector
  reuses the repository GLB audit. It has no third-party dependencies.

## Verification

| Check | Result and coverage |
| --- | --- |
| Codex CLI 0.177.3 app server `skills/list` with an isolated home | Ten enabled repository skills, zero repository discovery errors. An already-running conversation may have a cached catalog. |
| `quick_validate.py` and local link checks | All ten entry points passed. The director links to all nine specialists. All 59 local Markdown links resolved. |
| `python3 -B .agents/skills/t3-asset-art-director/scripts/inspect_glb.py` | All 18 fixture and four demo GLBs passed. Comparing an identical candidate produced zero deltas. A mismatched fixture, missing file, unknown ID and missing ID were rejected. |
| `sun-sky.mjs`, `scan-stats.py` and `measure.py` with `--self-test` | All passed. A comparison of the low-table preview against itself returned zero frame deltas. The texture reader opened the oak WebP. Python checks used temporary Python 3.12 dependencies, including NumPy 2.5.5 and Pillow 13.0.0. |
| `pnpm scene:verify` | Five scene snapshots matched. |
| `pnpm audit:public` and `pnpm audit:english` | Both passed. The English check inspected 8,960 tracked technical lines and omits new untracked files. A separate bounded phrase scan covered the new text files. |

The local instructions, metadata and audit use English. Third-party prose,
identifiers, license notices and source attributions retain their original
form. The phrase checks cannot establish meaning or translation quality.
There was no new commit or pull request to review. These checks cover skill
discovery and local tools. They do not establish visual improvements, Blender
version parity, WebGL performance or deployment status.
