"""qa-zip: puts a rebuilt QA Range template into the world zip and writes its manifest again. Usage: qa-zip.py template_dir in.zip out.zip"""
import hashlib, json, pathlib, re, sys, zipfile

src, old, out = map(pathlib.Path, sys.argv[1:4])
PARTS = ("datos/", "aventura/", "entorno/", "apps/")
files = {p.relative_to(src).as_posix(): p.read_bytes() for p in sorted(src.rglob("*")) if p.is_file()}
files = {n: b for n, b in files.items() if n.startswith(PARTS)}
named = b"".join(b for n, b in files.items() if n.endswith((".json", ".jsonl", ".ts"))).decode()
sha = re.compile(r"datos/activos/(?:.*/)?([0-9a-f]{64})")
unused = [n for n in files if (m := sha.match(n)) and m[1] not in named]  # the old signs and marks do not travel
for n in unused:
    del files[n]
tmp = out.with_suffix(".tmp")
with zipfile.ZipFile(old) as a, zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as b:
    manifest = json.loads(a.read("mundo.json"))
    manifest["ficheros"] = [{"ruta": n, "bytes": len(d), "sha256": hashlib.sha256(d).hexdigest()} for n, d in files.items()]
    b.writestr("mundo.json", json.dumps(manifest, indent=1, ensure_ascii=False) + "\n")
    for i in a.infolist():
        if i.filename != "mundo.json" and not i.filename.startswith(PARTS):
            own = src / i.filename  # a rewritten LEEME.txt travels too
            b.writestr(i, own.read_bytes() if i.filename == "LEEME.txt" and own.is_file() else a.read(i))
    for n, d in files.items():
        b.writestr(n, d)
tmp.replace(out)
print(f"{len(files)} files in the manifest, {len(unused)} unused assets left out")
