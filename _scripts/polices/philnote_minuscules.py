# Minuscules « i » et « v » des polices PhilNote (harmonies en convention
# minuscules, #504) : « i » = celui du mot « mi » de la police (glyphe
# « e »), « v » dessiné à la hauteur des minuscules, pointe fine comme V.
#
#   fontforge -lang=py -script _scripts/polices/philnote_minuscules.py \
#       assets/fonts/PhilNote7-Regular.otf assets/fonts/PhilNote7-Regular.otf
#   (idem PhilNote7-it, PhilNote7-us, PhilNote2-Bold)
import fontforge, psMat, sys

SRC, OUT = sys.argv[1], sys.argv[2]
f = fontforge.open(SRC)

def poly(*pts):
    c = fontforge.contour()
    for x, y in pts: c += fontforge.point(x, y)
    c.closed = True
    l = fontforge.layer(); l += c; return l

# « i » : point et fût du « i » de « mi »
mi = list(f['e'].foreground)
dot, stem = mi[0], mi[2]
assert [int(v) for v in dot.boundingBox()] == [908, 683, 1024, 798], 'point du « i » de « mi »'
assert [int(v) for v in stem.boundingBox()] == [927, 0, 1004, 540], 'fût du « i » de « mi »'
i = fontforge.layer(); i += dot; i += stem
i.transform(psMat.translate(40 - 908, 0))

GLYPHS = {
    'i': (i, 1024 - 908 + 80)
  , 'v': (poly((200,0),(20,540),(100,540),(200,117),(300,540),(380,540)), 400)
}
for name, (lay, w) in GLYPHS.items():
    g = f[name]
    g.foreground = lay
    g.width = w
    g.removeOverlap(); g.correctDirection(); g.round()

f.generate(OUT)
print('ok', OUT)
