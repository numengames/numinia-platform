"""Export a read-only till snapshot to authenticated, encrypted SQL."""

import os
import sqlite3
import sys
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path

from snapshot import HEADER, cipher, digest, encode, inventory, verify


def save(path, data):
    with path.open('xb') as stream:
        stream.write(data)
        stream.flush()
        os.fsync(stream.fileno())


def backup(source, directory):
    box = cipher()
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    archive = directory / f'till-{stamp}.sql.enc'
    with closing(sqlite3.connect(source.resolve().as_uri() + '?mode=ro', uri=True)) as db:
        db.execute('PRAGMA temp_store=MEMORY')
        db.execute('BEGIN')
        metadata = inventory(db)
        sql = '\n'.join(db.iterdump()).encode()
    payload = encode(metadata) + b'\n' + sql
    verify(payload)
    nonce = os.urandom(12)
    data = HEADER + nonce + box.encrypt(nonce, payload, HEADER)
    save(archive, data)
    save(Path(str(archive) + '.sha256'), digest(data).encode() + b'\n')
    print(archive)


if __name__ == '__main__':
    os.umask(0o077)
    if len(sys.argv) != 3:
        raise SystemExit('usage: backup.py SOURCE.sqlite DIRECTORY')
    backup(Path(sys.argv[1]), Path(sys.argv[2]))
