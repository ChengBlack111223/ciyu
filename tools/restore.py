"""Restore only the versioned build inputs omitted from the Git checkout.

Python 3.10+. Use --archive PATH for a previously downloaded source bundle.
Existing files are verified, never replaced. No external commands are run.
"""
from argparse import ArgumentParser
from contextlib import contextmanager
from hashlib import sha256
from pathlib import Path, PurePosixPath
import json
import shutil
import sys
import tempfile
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'src'
LOCK = json.loads((ROOT / 'tools' / 'resources.json').read_text(encoding='utf-8'))
BLOCK = 1024 * 1024


def digest(source):
    h = sha256()
    while block := source.read(BLOCK):
        h.update(block)
    return h.hexdigest()


def verified(path, info):
    if not path.is_file() or path.stat().st_size != info['bytes']:
        return False
    with path.open('rb') as source:
        return digest(source) == info['sha256']


def target(name):
    relative = PurePosixPath(name)
    if (not relative.parts or '..' in relative.parts or relative.is_absolute()
            or '\\' in name or ':' in name or SRC.is_symlink()):
        raise ValueError('Unsafe path in manifest')
    path = SRC.joinpath(*relative.parts)
    if path.resolve() != path or not path.is_relative_to(SRC):
        raise ValueError(f'Invalid destination: {path}')
    return path


@contextmanager
def local_bundle(arg):
    if arg is not None:
        yield arg
        return
    print('Downloading', LOCK['url'], flush=True)
    req = urllib.request.Request(LOCK['url'], headers={'User-Agent': 'Ciyu-Resource-Restore'})
    with tempfile.TemporaryDirectory(prefix='ciyu-source-') as temp:
        local = Path(temp) / 'archive.zip'
        with urllib.request.urlopen(req, timeout=120) as response, local.open('xb') as handle:
            while chunk := response.read(BLOCK):
                handle.write(chunk)
                if handle.tell() > LOCK['bytes']:
                    raise ValueError('Bundle exceeds pinned size')
        yield local


def restore(local, missing):
    if not verified(local, LOCK):
        raise ValueError(f'Source bundle does not match the release: {local.name}')
    with zipfile.ZipFile(local) as archive:
        for name in missing:
            destination = target(name)
            info = LOCK['files'][name]
            record = archive.getinfo('Ciyu/' + name)
            if record.file_size != info['bytes']:
                raise ValueError(f'Unexpected file size in archive: {name}')
            destination.parent.mkdir(parents=True, exist_ok=True)
            with tempfile.TemporaryDirectory(dir=destination.parent, prefix='.ciyu-') as temp:
                partial = Path(temp) / 'partial'
                with archive.open(record) as data, partial.open('xb') as output:
                    shutil.copyfileobj(data, output, length=BLOCK)
                if not verified(partial, info):
                    raise ValueError(f'Resource checksum mismatch: {name}')
                # Exclusive create also protects a file added during the download.
                with destination.open('xb') as out, partial.open('rb') as source:
                    shutil.copyfileobj(source, out, length=BLOCK)
            if not verified(destination, info):
                raise ValueError(f'Failed to write: {name}')


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--archive', type=Path, help='Use a local Ciyu source ZIP instead of downloading')
    parser.add_argument('--check', action='store_true', help='Check for missing or modified resources only')
    args = parser.parse_args()
    missing = []
    for name, info in LOCK['files'].items():
        path = target(name)
        if not path.exists():
            missing.append(name)
        elif not verified(path, info):
            raise ValueError(f'Local file differs from release, refusing to overwrite: {path}')
    if missing:
        print(f'{len(missing)} resources missing', flush=True)
        if args.check:
            return 1
        with local_bundle(args.archive) as local:
            restore(local, missing)
    print(f'OK: {len(LOCK["files"])} resources verified, {len(missing)} restored.')
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except (OSError, ValueError, KeyError, zipfile.BadZipFile) as exc:
        print(f'Restore failed. {exc}', file=sys.stderr)
        print('For a local copy run python tools/restore.py --archive PATH', file=sys.stderr)
        sys.exit(1)
