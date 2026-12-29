"""Authenticate before creating files; never replace an existing target."""

import os
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

from cryptography.exceptions import InvalidTag

from snapshot import HEADER, cipher, digest, verify


def restore(archive, destination):
    data = archive.read_bytes()
    side = Path(str(archive) + '.sha256')
    if side.read_bytes() != digest(data).encode() + b'\n':
        raise SystemExit('checksum mismatch')
    if not data.startswith(HEADER) or len(data) < len(HEADER) + 28:
        raise SystemExit('invalid archive')
    body = data[len(HEADER):]
    try:
        payload = cipher().decrypt(body[:12], body[12:], HEADER)
    except InvalidTag:
        raise SystemExit('authentication failed') from None
    if destination is None:
        verify(payload)
        print('verified')
        return
    if os.path.lexists(destination):
        raise SystemExit('destination exists')
    with TemporaryDirectory(dir=destination.parent) as stage:
        path = Path(stage) / 'verified.sqlite'
        verify(payload, path)
        os.link(path, destination)
    print(destination)


if __name__ == '__main__':
    os.umask(0o077)
    if len(sys.argv) not in (2, 3):
        raise SystemExit('usage: restore.py ARCHIVE [NEW.sqlite]')
    restore(Path(sys.argv[1]), Path(sys.argv[2]) if len(sys.argv) == 3 else None)
