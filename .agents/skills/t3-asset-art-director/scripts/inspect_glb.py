"""Inspect T3 catalog GLBs and compare a candidate without writing to the project."""

import argparse
import json
from pathlib import Path
import sys


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("asset_id", nargs="?", help="Fixture ID or demo revision ID")
    parser.add_argument("--candidate", type=Path, help="Local GLB to compare to this ID")
    args = parser.parse_args()
    if args.candidate and not args.asset_id:
        parser.error("--candidate requires an asset ID")

    root = Path.cwd()
    blender = root / "scripts/blender"
    if not (blender / "validate_assets.py").is_file():
        parser.error("Run from the T3 Designer repository root")
    sys.path.insert(0, str(blender))
    from validate_assets import audit_glb, tracked_files

    public = root / "apps/web/public"
    current = public / "models/current"
    demo = public / "demo-assets"
    entries = {}
    for folder, catalog in [(current, "manifest.json"), (demo, "catalog.json")]:
        for item in json.loads((folder / catalog).read_text(encoding="utf-8"))["assets"]:
            key = item["id"]
            if key in entries:
                parser.error(f"Ambiguous asset ID {key}")
            if folder == current:
                entries[key] = (current / f"{key}.glb", item, None)
            else:
                entries[key] = (demo / key / "model.glb", None, item["files"]["model.glb"])

    if args.asset_id and args.asset_id not in entries:
        parser.error(f"Unknown ID. Available IDs include {', '.join(sorted(entries))}")

    tracked = set(tracked_files(root))
    results = {}
    failed = False
    for key in [args.asset_id] if args.asset_id else sorted(entries):
        source, fixture, archive = entries[key]
        row = {}
        for role, path in [("original", source), ("candidate", args.candidate)]:
            if path is None:
                continue
            path = path.resolve()
            base = root if path.is_relative_to(root) else path.parent
            report = audit_glb(path, base, tracked if base == root else set(), fixture)
            if fixture and report.get("externalResources"):
                report["errors"].append("Current fixture resources must be embedded")
            if archive and role == "original" and any(
                report.get(field) != archive[field] for field in ("sha256", "bytes")
            ):
                report["errors"].append("Original GLB differs from the demo catalog")
            failed |= bool(report["errors"])
            row[role] = report
        if args.candidate:
            row["delta"] = {
                field: row["candidate"][field] - row["original"][field]
                for field in ("bytes", "triangles", "meshes", "materials", "images")
                if all(field in row[role] for role in ("original", "candidate"))
            }
        results[key] = row
    print(json.dumps(results, indent=2))
    return int(failed)


if __name__ == "__main__":
    sys.exit(main())
