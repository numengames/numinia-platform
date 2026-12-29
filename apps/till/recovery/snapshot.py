"""Shared checks for offline till snapshots."""

import hashlib
import json
import os
import re
import sqlite3
from contextlib import closing

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

HEADER = b'till-sql-v1\n'


def cipher():
    value = os.environ.get('TILL_BACKUP_KEY', '')
    if not re.fullmatch('[0-9a-fA-F]{64}', value):
        raise SystemExit('expected a 32-byte hex key')
    return AESGCM(bytes.fromhex(value))


def digest(data):
    return hashlib.sha256(data).hexdigest()


def encode(value):
    return json.dumps(value, default=lambda blob: {'blob': blob.hex()},
                      allow_nan=False, separators=(',', ':')).encode()


def inventory(db):
    if db.execute('PRAGMA integrity_check').fetchall() != [('ok',)]:
        raise SystemExit('integrity check failed')
    if db.execute('PRAGMA foreign_key_check').fetchone():
        raise SystemExit('foreign key check failed')
    schema = db.execute("SELECT type,name,sql FROM sqlite_schema "
                        "WHERE sql IS NOT NULL ORDER BY type,name").fetchall()
    tables = {}
    for kind, name, _ in schema:
        if kind != 'table':
            continue
        quoted = name.replace('"', '""')
        rows = sorted(encode(row) for row in db.execute(f'SELECT * FROM "{quoted}"'))
        tables[name] = [len(rows), digest(b'\n'.join(rows))]
    required = {'accounts', 'ledger_lines', 'closure_refunds', 'close_reports'}
    if not required.issubset(tables):
        raise SystemExit('not a supported till database')
    return {'schema': digest(encode(schema)), 'tables': tables}


def verify(payload, target=None):
    manifest, sql = payload.split(b'\n', 1)
    expected = json.loads(manifest)
    with closing(sqlite3.connect(':memory:')) as memory:
        memory.execute('PRAGMA temp_store=MEMORY')
        memory.execute('PRAGMA foreign_keys=OFF')
        memory.executescript(sql.decode())
        if memory.in_transaction or inventory(memory) != expected:
            raise SystemExit('snapshot mismatch')
        if target is not None:
            with closing(sqlite3.connect(target)) as db:
                memory.backup(db)
                if inventory(db) != expected:
                    raise SystemExit('restored database mismatch')
