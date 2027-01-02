"""qa-signs: draws the QA Range signs (house palette, look «Nocturno») as PNG named by sha256. Usage: qa-signs.py signs.json out_dir"""
import hashlib, io, json, pathlib, sys
from PIL import Image, ImageDraw, ImageFont

F = pathlib.Path("apps/plaza/public/fuentes")
INK, PANEL, LINE, CREAM, SAND, TEAL = "#14110F", "#1E1A17", "#3A332D", "#F9EBDC", "#C4B5A6", "#A6DAD5"
BIG, TEXT, MONO = "BebasNeue-Regular.woff2", "Geist-Variable.woff2", "GeistMono-Variable.woff2"


def font(name, size):
    return ImageFont.truetype(io.BytesIO((F / name).read_bytes()), size)


def fit(d, text, name, size, width):
    while size > 14 and d.textlength(text, font=font(name, size)) > width:
        size -= 2
    return font(name, size)


def panel(w, h, color):
    im = Image.new("RGB", (w, h), INK)
    d = ImageDraw.Draw(im)
    d.rectangle((6, 6, w - 7, h - 7), fill=PANEL, outline=LINE, width=4)
    d.rectangle((0, 0, w, 16), fill=color)
    return im, d


def draw(s):
    if s["kind"] == "map":
        im, d = panel(1024, 768, s["color"])
        d.text((56, 44), "QA RANGE", font=font(BIG, 110), fill=CREAM)
        d.text((430, 92), "FOLLOW THE COLOUR", font=font(MONO, 32), fill=TEAL)
        for i, z in enumerate(s["zones"]):
            y = 180 + i * 70
            d.rectangle((56, y, 112, y + 56), fill=z["color"])
            d.text((84, y + 30), str(z["n"]), font=font(BIG, 52), fill=INK, anchor="mm")
            t = z["en"]
            d.text((136, y + 28), t, font=fit(d, t, TEXT, 40, 700), fill=CREAM, anchor="lm")
            d.text((970, y + 28), f'{z["dist"]} m', font=font(MONO, 32), fill=SAND, anchor="rm")
        return im
    if s["kind"] == "plate":  # the auditorium's plates: a line on top, a title, some text
        w, h = s["w"], s["h"]
        im = Image.new("RGB", (w, h), INK)
        d = ImageDraw.Draw(im)
        d.rectangle((24, 24, w - 25, h - 25), fill=PANEL, outline="#EFA517", width=5)
        y = 120
        d.ellipse((96, y - 14, 124, y + 14), fill="#018EA1")
        d.text((146, y), s["top"], font=font(MONO, 48), fill="#EFA517", anchor="lm")
        d.text((92, y + 120), s["title"], font=fit(d, s["title"], TEXT, 124, w - 190), fill=CREAM, anchor="lm")
        for i, t in enumerate(s["text"]):
            d.text((96, y + 250 + i * 84), t, font=fit(d, t, TEXT, 58, w - 190), fill=CREAM, anchor="lm")
        return im
    w, h = (1152, 512) if s["kind"] == "zone" else (768, 320)
    k = h / 320
    im, d = panel(w, h, s["color"])
    b = int(190 * k)
    d.rectangle((int(24 * k), int(44 * k), b, int(h - 28 * k)), fill=s["color"])
    d.text(((24 * k + b) / 2, (h + 16 * k) / 2), str(s["n"]), font=font(BIG, int(210 * k)), fill=INK, anchor="mm")
    x, room = b + 28 * k, w - b - 56 * k
    d.text((x, 125 * k), s["en"].upper(), font=fit(d, s["en"].upper(), BIG, int(124 * k), room), fill=CREAM, anchor="lm")
    d.rectangle((x, 196 * k, x + room, 200 * k), fill=s["color"])
    d.text((x, 248 * k), s["sub"], font=fit(d, s["sub"], TEXT, int(36 * k), room), fill=CREAM, anchor="lm")
    return im


out, shas = pathlib.Path(sys.argv[2]), []
for s in json.loads(pathlib.Path(sys.argv[1]).read_text()):
    buf = io.BytesIO()
    draw(s).quantize(64).save(buf, "PNG", optimize=True)
    sha = hashlib.sha256(buf.getvalue()).hexdigest()
    (out / f"{sha}.png").write_bytes(buf.getvalue())
    shas.append(sha)
print(json.dumps(shas))
