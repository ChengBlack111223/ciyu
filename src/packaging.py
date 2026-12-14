"""Build and verify a source archive containing only the declared inputs.

Usage: python packaging.py dest.zip [new-empty-directory]
Run 'node build.cjs' once first to update the bundled notices.
"""
from pathlib import Path, PurePosixPath
import json
import sys
import zipfile

root = Path(__file__).resolve().parent
manifest = json.loads((root / "srcfiles.json").read_text(encoding="utf8"))
if len(manifest) != len(set(manifest)):
    raise ValueError("Duplicate entry in source manifest")
files = []
for name in manifest:
    rel = PurePosixPath(name)
    if not rel.parts or "\\" in name or ".." in rel.parts or ":" in name or rel.is_absolute():
        raise ValueError(name)
    src = (root / rel).resolve(strict=True)
    if not src.is_relative_to(root) or not src.is_file():
        raise ValueError(name)
    files.append((src, "Ciyu/" + str(rel)))
target = Path(sys.argv[1]).resolve()
if any(target == src for src, _ in files):
    raise ValueError("Cannot replace a source file")
with zipfile.ZipFile(target, "x", compression=zipfile.ZIP_DEFLATED, compresslevel=7) as z:
    for src, name in files:
        z.write(src, name)
with zipfile.ZipFile(target) as z:
    if z.testzip() is not None or len(z.infolist()) != len(files):
        raise ValueError("Unable to verify archived sources")
    if len(sys.argv) > 2:
        dest = Path(sys.argv[2]).resolve()
        dest.mkdir(parents=True, exist_ok=False)
        z.extractall(dest)
    print("Verified files", len(files), "bytes", target.stat().st_size)
