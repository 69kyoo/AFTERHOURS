"""Engines. Origin: the middle of the engine at crank height. Cylinders run along z, the inlet side is +x, the exhaust side -x."""
import math
from kit import Part, lerp, TAU


def pulleys(p, z, L, items, belt='rubber'):
    """Front drive: pulleys from (x, y, radius) and one belt around them."""
    for x, y, r in items:
        p.lathe((x, y, z), (0, 0, 1), [(0, r), (.028, r), (.028, r * .74), (.016, r * .66), (.016, .014), (.032, .011), (.032, 0)], 'steel', 16)
    # belt: the convex hull of the pulleys
    P = [(x + math.cos(i / 24 * TAU) * r, y + math.sin(i / 24 * TAU) * r) for x, y, r in items for i in range(24)]; P = sorted(set(P)); H = []
    for seq in (P, P[::-1]):
        h = []
        for q in seq:
            while len(h) > 1 and (h[-1][0] - h[-2][0]) * (q[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (q[0] - h[-2][0]) <= 0: h.pop()
            h.append(q)
        H += h[:-1]
    n = len(H); p.grid(n, 4, lambda i, j: (H[i % n][0] * (1.0), H[i % n][1], z + [.009, .021, .021, .009, .009][j]) if j in (0, 1, 4) else (H[i % n][0] + (H[i % n][0] - H[(i - 1) % n][0]) * .0, H[i % n][1] + .004, z + [0, 0, .021, .009][j]), belt, wrap=True)


def bottom(p, L, w=.2, iron='iron', sump='black'):
    p.box((0, .09, 0), (w, .3, L), iron, .008)
    for i in range(int(L / .09)):  # core plugs and webs down both sides
        z = -L / 2 + .06 + i * .09
        for s in (1, -1): p.box((s * w / 2, .08, z + .03), (.018, .24, .014), iron, .003); p.cyl((s * w * .49, .13, z - .012), (s * (w * .5 + .004), .13, z - .012), .02, 'steel', 12)
    p.box((0, -.1, -.02), (w * 1.02, .12, L * .94), sump, .012, 2, top=1.12); p.box((0, -.17, -L * .18), (w * .9, .07, L * .5), sump, .012, 2)
    for i in range(int(L / .07)):
        for s in (1, -1): p.bolt((s * w * .5, -.045, -L * .44 + i * .07), (0, 1, 0), .005)
    p.lathe((w * .5, .02, L * .2), (1, .0, .1), [(0, 0), (0, .036), (.05, .038), (.075, .034), (.08, 0)], 'blue', 14)  # oil filter
    p.cyl((-w * .5, -.02, -L * .3), (-w * .5 - .07, -.02, -L * .3), .034, 'black', 14); p.box((-w * .5 - .05, .03, -L * .3), (.05, .04, .08), 'steel')  # starter


def headers(p, zs, x, y, col, mat='cast', r=.021, end=None):
    """Exhaust runners into one collector. Returns where the turbo or the down pipe bolts on."""
    e = end or (x - .13, y - .06, 0)
    for z in zs: p.box((x - .006, y, z), (.014, .055, .062), 'steel', .003); p.sweep([(x, y, z), (x - .05, y + .004, z), (x - .1, y - .02, lerp(z, col, .45)), (e[0], e[1] + .015, lerp(z, col, .92))], r, mat, 8, 4)
    p.cyl((e[0], e[1] + .03, col), (e[0], e[1] - .03, col), r * 1.7, mat, 14); p.flange((e[0], e[1] - .03, col), (0, -1, 0), .048); return e


def inlet(p, zs, x, y, px, py, L, plen='alu', r=.022, inj=True, style='log', front=1):
    for z in zs:
        p.box((x + .006, y, z), (.014, .055, .062), 'steel', .003); p.sweep([(x, y, z), (x + .05, y + .012, z), (lerp(x, px, .75), lerp(y, py, .8), z), (px, py, z)], r, plen, 8, 3)
        if inj: p.cyl((x + .02, y + .02, z), (x + .035, y + .072, z), .009, 'green', 8)
    if inj: p.cyl((x + .038, y + .078, zs[0] - .05), (x + .038, y + .078, zs[-1] + .05), .011, 'chrome', 10)
    if style == 'log': p.lathe((px + .02, py, min(zs) - .06), (0, 0, 1), [(0, 0), (0, .035), (.02, .052), (max(zs) - min(zs) + .1, .052), (max(zs) - min(zs) + .14, .036), (max(zs) - min(zs) + .14, 0)], plen, 16)
    z1 = (max(zs) + .08) * front; p.lathe((px + .02, py, z1), (0, 0, front), [(0, .034), (.02, .034), (.02, .042), (.05, .042), (.05, .036), (.075, .036), (.075, .028), (.03, .026), (.03, 0)], 'alu', 16); p.box((px + .07, py, z1 + front * .035), (.03, .04, .045), 'black'); p.anchor('intake', px + .02, py, z1 + front * .075)


def cap(p, x, y, z, mat='black'): p.lathe((x, y, z), (0, 1, 0), [(0, .026), (.012, .026), (.014, .022), (.024, .021), (.026, 0)], mat, 10); p.box((x, y + .03, z), (.036, .012, .008), mat, .002)


def ribs(p, x, y, z0, z1, n, w, mat, h=.008):
    for i in range(n): p.box((x + lerp(-w / 2, w / 2, i / max(1, n - 1)), y, (z0 + z1) / 2), (.007, h, z1 - z0), mat, .002)


def leads(p, zs, x, y, dx, dy, dz, mat='blue'):
    for i, z in enumerate(zs): p.cyl((x, y, z), (x, y + .025, z), .011, 'black', 8); p.sweep([(x, y + .02, z), (x + dx * .3, y + .05, z), (x + dx, y + dy + i * .004, lerp(z, dz, .4)), (x + dx, y + dy, dz)], .0045, mat, 6, 5)


def label(p, s, y, z, size, mat, x=0, turn=0):
    """Lettering lying on the cover, read from the inlet side unless turned."""
    p.push(x, y, z, 0, turn, 0); p.push(0, 0, 0, -math.pi / 2, 0, 0); p.push(0, 0, 0, 0, 0, math.pi / 2); p.text(s, size, mat); p.pop(); p.pop(); p.pop()


def inline(name, n, pitch, cover, w=.2, hood=0, diesel=False, exh=None, scale=1):
    p = Part(name); L = n * pitch + .05; zs = [(i - (n - 1) / 2) * pitch for i in range(n)]; bottom(p, L, w); y0 = .24
    p.box((0, y0 + .045, 0), (w * 1.12, .1, L * .99), 'cast', .006)
    p.box((0, .12, L / 2 + .008), (w * .95, .32, .02), 'cast', .006); pulleys(p, L / 2 + .02, L, [(0, 0, .07), (w * .62, .13, .034), (-w * .66, .12, .042), (0, .17, .05)])
    p.cyl((w * .62, .13, L / 2 - .1), (w * .62, .13, L / 2 + .015), .052, 'alu', 14); p.cyl((-w * .66, .12, L / 2 - .09), (-w * .66, .12, L / 2 + .015), .04, 'black', 14)  # alternator, steering pump
    p.anchor('top', 0, .42, 0); p.anchor('crank', 0, 0, 0); p.anchor('back', 0, .02, -L / 2); p.anchor('front', 0, .12, L / 2 + .05); p.anchor('valve', w * .9, .34, L / 2 - .02)
    cover(p, zs, L, y0 + .095, w); e = headers(p, zs, -w * .56, y0 + .05, 0, 'cast' if not exh else exh); p.anchor('turbo', e[0], e[1] - .042, 0); p.anchor('head', 0, y0, 0)
    p.sweep([(w * .35, y0 + .06, L / 2 + .01), (w * .4, y0 + .09, L / 2 + .05), (w * .2, y0 + .06, L / 2 + .12)], .022, 'rubber', 10); p.anchor('coolant', w * .2, y0 + .06, L / 2 + .12)
    p.sweep([(w * .52, .3, -L * .3), (w * .6, .42, -L * .32), (w * .52, .45, -L * .32)], .004, 'steel', 6); p.lathe((w * .52, .45, -L * .32), (0, 0, 1), [(-.004, .008), (.004, .008), (.004, .014), (-.004, .014), (-.004, .008)], 'yellow', 10)
    return p, zs, L


def cams(p, L, y, x, r, mat, n=0):
    """One long cam cover with rounded top, ribs and screws."""
    pts = [(-r, 0)] + [(math.cos(math.pi - i / 8 * math.pi) * r, .012 + math.sin(i / 8 * math.pi) * r * .8) for i in range(9)] + [(r, 0)]
    p.push(x, y, -L / 2); p.prism(pts, L, mat, .004); p.pop()
    for i in range(6):
        for s in (1, -1): p.bolt((x + s * (r + .003), y, -L * .45 + i * L * .18), (0, 1, 0), .006)
    for i in range(n): p.box((x, y + .014 + r * .8, 0), (.004, .004, L * .9), mat, .001) if i == 0 else [p.box((x + s * i * .012, y + .012 + r * .76, 0), (.004, .005, L * .9), mat, .001) for s in (1, -1)]


def rb26(p, zs, L, y, w):
    for s in (1, -1): cams(p, L * .98, y, s * .066, .044, 'red', 3)
    p.box((0, y + .018, 0), (.05, .03, L * .9), 'black', .005, 2)
    for z in zs: p.box((0, y + .036, z), (.034, .012, .05), 'gloss', .003)
    label(p, 'TWIN CAM 24V', y + .049, .02, .03, 'chrome', .066); label(p, 'NISSAN', y + .049, .1, .032, 'chrome', -.066, math.pi); cap(p, .066, y + .04, L * .38, 'chrome'); p.box((0, y + .01, L / 2 + .01), (.2, .07, .05), 'black', .012, 2)
    for z in zs: p.lathe((w * .62 + .1, y - .01, z), (1, .15, 0), [(0, .024), (.05, .024), (.055, .032), (.06, .032), (.06, .02), (0, .018)], 'alu', 12)


def m52(p, zs, L, y, w):
    p.box((0, y + .03, 0), (w * 1.1, .07, L * .97), 'black', .018, 3, top=.94)
    for s in (1, -1): p.box((s * .062, y + .068, 0), (.055, .012, L * .84), 'gloss', .005, 2); ribs(p, s * .062, y + .076, -L * .38, L * .1, 5, .04, 'black', .005)
    p.lathe((0, y + .066, L * .3), (0, 1, 0), [(0, .03), (.006, .03), (.008, .027), (.008, 0)], 'chrome', 20)
    for k, m in ((0, 'blue'), (1, 'white'), (2, 'blue'), (3, 'white')): p.push(0, y + .0745, L * .3, 0, k * math.pi / 2, 0); p.push(0, 0, 0, -math.pi / 2); p.prism([(0, 0)] + [(math.cos(i / 6 * math.pi / 2) * .02, math.sin(i / 6 * math.pi / 2) * .02) for i in range(7)], .001, m, 0); p.pop(); p.pop()
    label(p, 'BMW  2.8', y + .076, L * .3 - .09, .024, 'alu', .062); cap(p, -.05, y + .066, L * .42)


def b18(p, zs, L, y, w):
    p.box((0, y + .02, 0), (w * 1.16, .05, L * .98), 'red', .014, 2, top=.96); ribs(p, 0, y + .047, -L * .42, L * .42, 9, .17, 'red', .006); p.box((0, y + .05, 0), (.045, .014, L * .92), 'black', .005, 2)
    label(p, 'HONDA', y + .053, L * .2, .034, 'chrome', .064); label(p, 'DOHC VTEC', y + .053, -L * .2, .022, 'chrome', .064); cap(p, -.062, y + .045, L * .36, 'alu'); p.cyl((0, y - .02, -L / 2), (0, y - .02, -L / 2 - .07), .035, 'black', 14)
    for i, z in enumerate(zs): p.sweep([(0, y + .058, z), (.0 + i * .006, y + .072, z - .03), (.004 * i, y + .062, -L * .4), (0, y, -L / 2 - .06)], .0045, 'red', 6, 5)


def sr20(p, zs, L, y, w):
    p.box((0, y + .02, 0), (w * 1.14, .05, L * .98), 'gloss', .012, 2, top=.95); p.box((0, y + .046, .01), (.07, .02, L * .86), 'black', .006, 2)
    for s in (1, -1): ribs(p, s * .078, y + .046, -L * .4, L * .4, 3, .026, 'gloss', .006)
    label(p, 'NISSAN', y + .058, 0, .04, 'chrome'); label(p, '16 VALVE', y + .05, -L * .24, .018, 'red', .076); cap(p, .07, y + .044, L * .34, 'chrome')


def suzuki(mat, txt, tcol):
    def f(p, zs, L, y, w):
        p.box((0, y + .02, 0), (w * 1.05, .05, L * .97), mat, .012, 2, top=.95); ribs(p, -.03, y + .046, -L * .4, L * .4, 4, .06, mat, .006); label(p, 'SUZUKI', y + .046, 0, .036, tcol, .045); label(p, txt, y + .046, 0, .018, tcol, .08); cap(p, -.06, y + .044, L * .34)
        leads(p, zs, 0, y + .04, -.05, .02, -L * .55, 'black')
    return f


def punto(p, zs, L, y, w):
    p.box((0, y + .015, 0), (w * .9, .045, L * .97), 'cast', .01, 2); ribs(p, 0, y + .04, -L * .44, L * .44, 7, .12, 'cast', .008); p.box((0, y + .046, 0), (.07, .012, L * .6), 'red', .004, 2); label(p, 'TURBO i.e.', y + .053, 0, .036, 'white'); cap(p, -.055, y + .036, L * .36, 'red'); leads(p, zs, .07, y + .02, .03, .03, -L * .55, 'red')


def pd(p, zs, L, y, w):
    p.box((0, y + .02, 0), (w * 1.1, .05, L * .97), 'cast', .01, 2)
    p.box((.01, y + .062, .01), (w * 1.5, .045, L * .86), 'black', .02, 3, top=.9); p.box((.01, y + .087, .01), (w * 1.06, .012, L * .62), 'gloss', .005, 2)
    label(p, '1.9 PDTDI', y + .094, .01, .05, 'chrome', .02); label(p, 'PUMPE-DÜSE', y + .094, .01, .02, 'red', .065); ribs(p, -.13, y + .078, -L * .36, L * .36, 4, .04, 'black', .008)
    for z in zs: p.cyl((-.07, y + .03, z), (-.09, y + .085, z), .016, 'alu', 10)
    p.cyl((.05, y, -L / 2 - .06), (.05, y, -L / 2), .045, 'cast', 14); cap(p, -.09, y + .08, L * .4)


def diesel(txt, tcol):
    def f(p, zs, L, y, w):
        p.box((0, y + .02, 0), (w * 1.08, .05, L * .97), 'cast', .01, 2); p.box((.01, y + .06, 0), (w * 1.42, .045, L * .9), 'black', .018, 3, top=.9); ribs(p, -.07, y + .084, -L * .4, L * .4, 6, .1, 'black', .008); label(p, txt, y + .083, 0, .055, tcol, .06); cap(p, -.09, y + .078, L * .4)
        for z in zs: p.sweep([(.05, y + .05, z), (.12, y + .06, z), (.17, y - .02, z), (.17, y - .06, z)], .005, 'steel', 6, 4)
    return f


def straight(name, n, pitch, cover, **k):
    plen = k.pop('plen', 'alu'); px = k.pop('px', .25); r = k.pop('r', .022); front = k.pop('front', 1); extra = k.pop('extra', None); p, zs, L = inline(name, n, pitch, cover, **k); w = k.get('w', .2); inlet(p, zs, w * .56, .285, px, .31, L, plen, r, front=front)
    if extra: extra(p, zs, L)
    return p


def boxer():
    p = Part('eng_ej20'); L = .36; p.box((0, .02, 0), (.2, .22, L), 'cast', .012, 2); p.box((0, -.12, -.02), (.22, .1, L * .8), 'black', .012, 2)
    def side(s):
        p.box((s * .17, .0, 0), (.15, .15, L), 'cast', .008); p.box((s * .285, .0, 0), (.09, .17, L * 1.04), 'cast', .008)
        for k in (1, -1): p.box((s * .345, k * .045, 0), (.045, .074, L * 1.02), 'black', .012, 2); [p.bolt((s * .366, k * .045 + q * .03, z), (s, 0, 0), .005) for z in (-.14, 0, .14) for q in (1, -1)]
        for z in (-.09, .09): p.sweep([(s * .27, -.08, z), (s * .27, -.14, z * .9), (s * .16, -.2, z * .4 + .05), (0, -.2, .12)], .021, 'burnt', 9, 5)
        for z in (-.09, .09): p.sweep([(s * .27, .08, z), (s * .25, .17, z), (s * .13, .23, z * .9), (s * .05, .235, z * .8)], .023, 'red', 9, 5); p.cyl((s * .25, .13, z), (s * .29, .19, z), .009, 'green', 8)
        p.cyl((s * .27, .19, -.14), (s * .27, .19, .14), .011, 'chrome', 10)
    p.both(side); p.lathe((0, .245, -.13), (0, 0, 1), [(0, 0), (0, .05), (.02, .066), (.24, .066), (.27, .04), (.27, 0)], 'red', 16); p.push(0, .312, 0, 0, 0, 0); p.push(0, 0, 0, -math.pi / 2, 0, 0); p.text('SUBARU', .034, 'chrome'); p.pop(); p.pop()
    pulleys(p, L / 2 + .02, L, [(0, 0, .066), (.13, .15, .036), (-.13, .15, .044)]); p.box((0, .02, L / 2 + .006), (.62, .17, .02), 'black', .008, 2); p.cyl((.13, .15, L / 2 - .1), (.13, .15, L / 2 + .015), .05, 'alu', 14); p.cyl((-.13, .15, L / 2 - .1), (-.13, .15, L / 2 + .015), .042, 'black', 14)
    for k, v in dict(top=(0, .33, 0), crank=(0, 0, 0), back=(0, 0, -L / 2), front=(0, .1, L / 2 + .05), turbo=(-.2, .1, -.24), intake=(0, .245, -.14), valve=(.1, .3, -.2), coolant=(.1, .16, L / 2 + .06), head=(0, .1, 0)).items(): p.anchor(k, *v)
    p.sweep([(0, -.2, .12), (-.12, -.2, .0), (-.2, -.12, -.2), (-.2, .06, -.24)], .024, 'burnt', 10); p.flange((-.2, .06, -.24), (0, 1, 0), .045)


def v8():
    p = Part('eng_m117'); L = .5; p.box((0, .05, 0), (.2, .2, L), 'cast', .01, 2); p.box((0, -.11, -.02), (.2, .13, L * .9), 'black', .012, 2)
    zs = [(i - 1.5) * .115 for i in range(4)]
    def side(s):
        a = s * -math.pi / 4; p.push(0, .02, 0, 0, 0, a); p.box((0, .15, 0), (.13, .16, L), 'cast', .008); p.box((0, .255, 0), (.15, .06, L * 1.01), 'cast', .006); p.box((0, .3, 0), (.135, .045, L), 'alu', .012, 2, top=.86)
        for i in range(7): p.box((0, .326, lerp(-L * .42, L * .42, i / 6)), (.1, .008, .012), 'alu', .003)
        for z in zs: p.cyl((s * .07, .25, z), (s * .13, .24, z), .012, 'black', 8)
        p.pop()
        for z in zs: p.sweep([(s * .25, .17, z), (s * .3, .14, z), (s * .31, .04, z * .9), (s * .28, -.08, z * .5 - .06)], .021, 'cast', 9, 5)
        p.cyl((s * .28, -.05, -.17), (s * .28, -.13, -.17), .035, 'cast', 12)
        for i, z in enumerate(zs): p.sweep([(s * .29, .185, z), (s * .3, .27, z), (s * .17, .33, lerp(z, .2, .5)), (s * .04, .2, .24)], .0045, 'black', 6, 5)
    p.both(side)
    for z in zs:
        for s in (1, -1): p.sweep([(s * .1, .22, z), (s * .06, .27, z), (0, .29, z * .8)], .022, 'alu', 9, 4)
    p.lathe((0, .29, 0), (0, 1, 0), [(0, .08), (.03, .08), (.035, .185), (.045, .195), (.085, .195), (.095, .185), (.1, .15), (.104, .05), (.104, 0)], 'black', 36); p.lathe((0, .394, 0), (0, 1, 0), [(0, .03), (.006, .03), (.012, .012), (.016, 0)], 'chrome', 14)
    p.ring((0, .325, 0), (0, 1, 0), .19, .199, .03, 'chrome', 36); p.sweep([(.16, .35, .1), (.24, .35, .2), (.26, .33, .3)], .034, 'black', 12); p.push(0, .392, .11); p.push(0, 0, 0, -math.pi / 2); p.text('V8', .05, 'chrome'); p.pop(); p.pop(); p.push(0, .39, -.1); p.push(0, 0, 0, -math.pi / 2); p.text('5.0', .036, 'chrome'); p.pop(); p.pop()
    pulleys(p, L / 2 + .02, L, [(0, 0, .075), (.17, .12, .036), (-.17, .12, .044), (0, .17, .055)]); p.box((0, .09, L / 2 + .006), (.26, .3, .02), 'cast', .01, 2); p.cyl((.17, .12, L / 2 - .1), (.17, .12, L / 2 + .015), .054, 'alu', 14); p.cyl((-.17, .12, L / 2 - .1), (-.17, .12, L / 2 + .015), .045, 'black', 14); p.lathe((0, .17, L / 2 + .05), (0, 0, 1), [(0, 0), (0, .03), (.03, .03), (.03, 0)], 'steel', 12)
    for i in range(7): t = i / 7 * TAU; p.push(0, .17, L / 2 + .068, 0, 0, t); p.box((0, .1, 0), (.05, .15, .004), 'black', .001, rot=(0, .45, 0)); p.pop()
    for k, v in dict(top=(0, .405, 0), crank=(0, 0, 0), back=(0, 0, -L / 2), front=(0, .12, L / 2 + .09), turbo=(-.28, -.02, -.17), intake=(.26, .33, .3), valve=(.2, .32, .22), coolant=(.08, .22, L / 2 + .06), head=(0, .12, 0)).items(): p.anchor(k, *v)


def itb_twins(p, zs, L):
    """Second factory turbo of the RB26, so the pair can be seen."""
    for z in (-.14, .14): p.volute((-.27, .17, z - .035), (0, 0, 1), .03, .008, .02, 'iron', .03, 8, 18, 2.2); p.volute((-.27, .17, z + .035), (0, 0, 1), .032, .008, .019, 'alu', .03, 8, 18, 1.2); p.cyl((-.27, .17, z - .03), (-.27, .17, z + .03), .024, 'cast', 12)


def moving():
    """Pistons, rods and the crank for the x-ray view. Piston: top at y 0, pin at y -.03. Rod: small end at the origin, big end .13 below."""
    for k, (body, top, rod) in enumerate((('alu', 'cast', 'iron'), ('alu', 'chrome', 'steel'), ('black', 'gold', 'steel'), ('gold', 'chrome', 'blue'))):
        p = Part(f'piston_{k}'); p.lathe((0, -.062, 0), (0, 1, 0), [(0, .03), (0, .036), (.036, .037), (.038, .035), (.041, .035), (.041, .037), (.046, .037), (.046, .035), (.049, .035), (.049, .037), (.054, .037), (.054, .035), (.057, .035), (.057, .037), (.061, .036), (.062, .034), (.059, .026), (.059, 0)], body, 20); p.ring((0, -.0015, 0), (0, 1, 0), .02, .033, .002, top, 20); p.cyl((0, -.03, -.03), (0, -.03, .03), .009, 'chrome', 10)
        p = Part(f'rod_{k}'); w = .008 if k < 2 else .011; p.ring((0, 0, -.01), (0, 0, 1), .009, .016, .02, rod, 14); p.ring((0, -.13, -.011), (0, 0, 1), .021, .032, .022, rod, 18); p.prism([(-.011, -.012), (.011, -.012), (.017, -.103), (-.017, -.103)], w, rod, .002)
        if k > 1: [p.box((s * .0135, -.058, w / 2), (.004, .086, .018), rod, .001, rot=(0, 0, s * .06)) for s in (1, -1)]
        [p.bolt((s * .027, -.152, 0), (0, -1, 0), .005, 'chrome') for s in (1, -1)]
    p = Part('throw')  # one crank throw: pin at y +.042
    for s in (1, -1): p.push(0, 0, s * .022 - .005); p.prism([(math.cos(a) * .058, math.sin(a) * .058 - .012) for a in [math.pi + i / 8 * math.pi for i in range(9)]] + [(.024, .05), (.016, .062), (-.016, .062), (-.024, .05)], .01, 'steel', .002); p.pop()
    p.cyl((0, .042, -.017), (0, .042, .017), .02, 'chrome', 16); [p.cyl((0, 0, s * .027), (0, 0, s * .045), .024, 'chrome', 16) for s in (1, -1)]
    p = Part('cam'); p.cyl((0, 0, -.045), (0, 0, .045), .009, 'steel', 10); p.push(0, 0, .012); egg = [(math.cos(a) * .015, math.sin(a) * .015 + max(0, math.sin(a)) ** 3 * .009) for a in [i / 16 * TAU for i in range(16)]]; p.prism(egg, .012, 'chrome', .001); p.pop(); p.push(0, 0, -.026); p.prism(egg, .012, 'chrome', .001); p.pop()


def build():
    straight('eng_rb26', 6, .108, rb26, plen='alu', px=.29, extra=itb_twins); straight('eng_m52', 6, .1, m52, plen='black', px=.27); straight('eng_b18', 4, .108, b18, exh='burnt'); straight('eng_sr20', 4, .108, sr20)
    straight('eng_k13', 4, .092, suzuki('cast', '1.3 16V', 'black'), w=.18, plen='black'); straight('eng_m15', 4, .096, suzuki('black', 'VVT', 'chrome'), w=.18, plen='black'); straight('eng_fire', 4, .096, punto, w=.18); straight('eng_pd', 4, .104, pd, plen='cast')
    straight('eng_tdi5', 5, .1, diesel('TDI', 'chrome'), plen='cast'); straight('eng_tdi4', 4, .1, diesel('TDI', 'chrome'), plen='black'); straight('eng_cdi', 4, .108, diesel('CDI', 'alu'), plen='cast'); straight('eng_bus', 6, .118, diesel('VOLVO', 'chrome'), w=.24, plen='cast', px=.28, r=.026); boxer(); v8(); moving()
