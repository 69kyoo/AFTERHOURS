"""Bolt-on body parts and rims. The game stretches them over the surface of each car, so bumpers, skirts and arches are modelled unrolled:
bumpers: x = way round the car (corner at .8, wheel arch at 1.2), y = height above the bumper's lower edge, z = how far it stands off the skin.
skirts: x = stand-off, y = height above the sill, z = 0 at the rear arch to 1 at the front one. arches: x = stand-off, y = distance from the edge, z = 0 to 1 round the arch."""
import math
from kit import Part, lerp, smooth, TAU


def loft(p, n, sec, mat, caps=True):
    """Closed section swept along t 0..1."""
    m = len(sec(0)); p.grid(m, n, lambda i, j: sec(j / n)[i % m], mat, wrap=True)
    if caps: [p.grid(1, 1, lambda i, j, t=t: (lambda s: s[(0, m // 2 - 0, m // 2, 0)[i + 2 * j]])(sec(t)), mat) if False else cap(p, sec(t), mat) for t in (0, 1)]


def cap(p, pts, mat):
    c = [sum(q[k] for q in pts) / len(pts) for k in range(3)]; n = len(pts); p.grid(n, 1, lambda i, j: c if j else pts[i % n], mat, wrap=True)


def strip(p, s0, s1, n, prof, mat):
    """Bumper piece: prof(s) gives (y, z) points round its section."""
    loft(p, n, lambda t: [(lerp(s0, s1, t), y, z) for y, z in prof(lerp(s0, s1, t))], mat)


def frame(p, x, y0, y1, hw, prof, mat, n=44, sq=.28):
    """Surround of an opening. prof: (how far outside the edge, stand-off)."""
    cy, hh = (y0 + y1) / 2, (y1 - y0) / 2; S = lambda q: math.copysign(abs(q) ** sq, q)
    def at(i, j): a = i / n * TAU; o, z = prof[j]; c, s = S(math.cos(a)), S(math.sin(a)); return (x + c * (hw + o), cy + s * (hh + o), z)
    p.grid(n, len(prof) - 1, at, mat, wrap=True)


def mesh(p, x, y0, y1, hw, mat='black', z=.007, pitch=.042, tilt=1):
    p.box((x, (y0 + y1) / 2, .002), (hw * 2, y1 - y0, .002), 'dark', 0); h = y1 - y0; n = int((hw * 2 + h) / pitch)
    for i in range(n):
        for d in ((1, -1) if tilt else ()):
            a, b = x - hw + (i + .5) * pitch - (h if d > 0 else 0), None; xa, ya, xb, yb = (a, y0, a + h, y1) if d > 0 else (a + 0, y0, a - h, y1)
            pts = []
            for q in (0, 1):
                X, Y = (xa, ya) if q == 0 else (xb, yb); lo, hi = x - hw, x + hw
                if X < lo: Y += (lo - X) * (yb - ya) / (xb - xa); X = lo
                if X > hi: Y += (hi - X) * (yb - ya) / (xb - xa); X = hi
                pts.append((X, Y))
            (x0, u0), (x1, u1) = pts
            if abs(x1 - x0) < .01 or not (y0 - .001 <= min(u0, u1) and max(u0, u1) <= y1 + .001): continue
            m = 4; p.grid(m, 1, lambda i, j: (lerp(x0, x1, i / m) + (j - .5) * .007 * d, lerp(u0, u1, i / m) - (j - .5) * .007, z), mat)


SOFT = [(.045, 0), (.042, .024), (.026, .04), (.006, .036), (-.006, .02), (-.008, .003)]


def front():
    p = Part('fb_1'); strip(p, -1.2, 1.2, 56, lambda s: (lambda e: [(.02, .002), (.012, .014 + e), (-.012, .024 + e), (-.038, .034 + e), (-.05, .03 + e), (-.05, -.05), (-.01, -.05)])(.014 * smooth(.35, .72, abs(s)) * (1 - smooth(.95, 1.2, abs(s)))), 'paint')
    frame(p, 0, .065, .255, .5, [(.022, 0), (.02, .012), (.01, .018), (-.004, .013), (-.006, .002)], 'black'); mesh(p, 0, .065, .255, .495); p.both(lambda s: (frame(p, s * .69, .1, .2, .075, [(.016, 0), (.014, .01), (.004, .012), (-.004, .002)], 'black', 28), [p.box((s * .69, .115 + i * .022, .006), (.14, .007, .008), 'black', .002, rot=(.5, 0, 0)) for i in range(4)]))
    [p.bolt((s * x, -.02, .03), (0, .3, 1), .005) for s in (1, -1) for x in (.3, .6, .92)]

    p = Part('fb_2'); frame(p, 0, .06, .31, .555, SOFT, 'paint', 56); mesh(p, 0, .06, .31, .55); p.box((0, .115, .02), (1.09, .014, .014), 'paint', .004)
    def duct(s): frame(p, s * .72, .085, .265, .062, [(.03, 0), (.028, .026), (.014, .036), (.0, .028), (-.006, .003)], 'paint', 30, .4); p.box((s * .72, .175, .003), (.12, .17, .002), 'dark', 0); [p.box((s * .72, .115 + i * .03, .012), (.115, .006, .02), 'carbon', .002, rot=(.45, 0, 0)) for i in range(5)]
    p.both(duct); strip(p, -1.12, 1.12, 56, lambda s: (lambda e: [(-.03, .03), (-.028, .075 + e), (-.034, .09 + e), (-.042, .088 + e), (-.044, .02), (-.044, -.07), (-.03, -.07)])(.018 * smooth(.5, .82, abs(s)) * (1 - smooth(.86, 1.1, abs(s)))), 'carbon'); strip(p, -1.2, 1.2, 48, lambda s: [(.035, .001), (.03, .018), (.0, .026), (-.03, .03), (-.03, -.04), (.0, -.04)], 'paint')
    def fence(s): p.push(s * .93, -.04, .012, 0, s * .12); p.push(0, 0, 0, 0, math.pi / 2); p.prism([(.0, 0), (-.1, 0), (-.105, .045), (-.06, .1), (0, .12)], .006, 'carbon', .002); p.pop(); p.pop(); p.cyl((s * .43, -.032, .07), (s * .43, .1, .045), .0055, 'alu', 8); p.cyl((s * .43, -.032, .07), (s * .43, -.008, .066), .009, 'red', 8); p.cyl((s * .43, .082, .049), (s * .43, .106, .044), .009, 'red', 8)
    p.both(fence); [p.bolt((s * x, -.03, .065), (0, 1, 0), .005) for s in (1, -1) for x in (.14, .3, .58, .74)]

    p = Part('fb_3'); frame(p, 0, .065, .31, .49, [(.05, 0), (.046, .03), (.03, .05), (.01, .044), (-.004, .026), (-.008, .003)], 'paint', 56); mesh(p, 0, .065, .31, .485); [p.box((x, .19, .02), (.012, .24, .022), 'paint', .004) for x in (-.17, .17)]
    def corner(s):
        frame(p, s * .69, .07, .24, .085, [(.03, 0), (.028, .03), (.012, .04), (-.004, .03), (-.008, .003)], 'paint', 30, .5); p.box((s * .69, .155, .003), (.16, .16, .002), 'dark', 0); p.lathe((s * .69, .155, .004), (0, 0, 1), [(0, 0), (.004, .02), (.012, .05), (.02, .058), (.024, .052)], 'chrome', 22); p.lathe((s * .69, .155, .012), (0, 0, 1), [(.01, .05), (.018, .03), (.02, 0)], 'white', 22)
        for y, l, out in ((.26, .3, .1), (.38, .24, .085)):  # canards: curved blades that climb towards the wheel
            p.grid(10, 3, lambda i, j: (lambda t, q: (s * lerp(.86, .86 + l, t), y + .085 * t ** 1.6 + .016 * q * q, -.004 + q * out * math.sin(math.pi * min(1, .12 + t * .8)) ** .7))(i / 10, j / 3), 'carbon', solid=.004); p.grid(10, 1, lambda i, j: (lambda t: (s * lerp(.86, .86 + l, t), y + .085 * t ** 1.6 + .016 + j * .022, -.004 + out * math.sin(math.pi * min(1, .12 + t * .8)) ** .7))(i / 10), 'carbon', solid=.004); [p.bolt((s * (.86 + l * t), y + .085 * t ** 1.6 + .008, .012), (0, 1, 0), .004) for t in (.25, .55, .85)]
    p.both(corner); strip(p, -1.12, 1.12, 56, lambda s: [(-.03, .03), (-.028, .072), (-.034, .086), (-.044, .084), (-.046, .02), (-.046, -.07), (-.03, -.07)], 'carbon'); strip(p, -1.2, 1.2, 48, lambda s: [(.04, .001), (.036, .024), (.0, .034), (-.03, .036), (-.03, -.04), (.0, -.04)], 'paint'); p.sweep([(.3, .04, .03), (.3, .03, .085), (.3, -.015, .1), (.3, -.03, .06)], .011, 'red', 8, 5, flat=.35)
    p.both(lambda s: p.box((s * .98, -.02, .06), (.24, .05, .008), 'carbon', .003))


def rear():
    p = Part('rb_1'); strip(p, -1.2, 1.2, 56, lambda s: [(.055, .001), (.05, .014), (.02, .024), (-.02, .03), (-.034, .022), (-.034, -.05), (.0, -.05)], 'paint'); frame(p, 0, -.012, .06, .36, [(.016, .01), (.012, .034), (-.002, .034), (-.006, .012)], 'black', 40); [p.box((lerp(-.31, .31, i / 8), .024, .026), (.008, .06, .03), 'black', .002) for i in range(9)]
    p.both(lambda s: (p.box((s * .84, .16, .006), (.1, .03, .008), 'red', .004, 2), p.box((s * .84, .16, .011), (.09, .02, .004), 'red', .002)))
    p = Part('rb_2'); strip(p, -1.2, 1.2, 56, lambda s: (lambda e: [(.06 + e, .001), (.052 + e, .02), (.02, .03), (-.02, .032), (-.034, .022), (-.034, -.05), (.0, -.05)])(.09 * (1 - smooth(.36, .5, abs(s)))), 'carbon')
    for i in range(-3, 4): p.push(i * .105, 0, 0, 0, math.pi / 2 + i * .02); p.push(0, 0, -.003); p.prism([(.18, -.055), (-.05, -.075), (-.078, -.05), (-.07, .03), (-.035, .1), (.02, .1)], .006, 'carbon', .0015); p.pop(); p.pop()
    strip(p, -.42, .42, 12, lambda s: [(.012, .02), (.016, .06), (.008, .064), (.002, .03)], 'carbon'); p.box((0, .06, .036), (.1, .036, .02), 'red', .006, 2); p.box((0, .06, .047), (.086, .022, .004), 'gloss', .002); [p.bolt((s * x, .035, .03), (0, 0, 1), .005) for s in (1, -1) for x in (.52, .66, .82)]
    def side(s): p.push(s * .98, -.03, .02, 0, s * .1); p.push(0, 0, 0, 0, math.pi / 2); p.prism([(.02, 0), (-.05, 0), (-.06, .05), (-.02, .13), (.02, .14)], .006, 'carbon', .002); p.pop(); p.pop()
    p.both(side)
    p = Part('rb_3'); strip(p, -.72, .72, 30, lambda s: [(.075, .012), (.07, .02), (.055, .018), (.05, .004)], 'black')  # raw trimmed edge
    p.cyl((-.58, .02, .03), (.58, .02, .03), .026, 'red', 16, ch=.008); p.cyl((-.5, .085, .02), (.5, .085, .02), .014, 'red', 12); [p.cyl((x, .02, .028), (x, .085, .02), .012, 'red', 10) for x in (-.48, -.2, .2, .48)]; [(p.box((s * .34, .03, -.02), (.05, .07, .09), 'steel', .006), p.bolt((s * .34, .05, .026), (0, 0, 1), .007)) for s in (1, -1)]
    p.sweep([(-.1, .02, .04), (-.1, -.01, .1), (-.08, -.05, .11), (-.06, -.01, .1), (-.06, .02, .04)], .012, 'yellow', 8, 5, flat=.3); p.box((0, .05, -.03), (1.3, .12, .003), 'alu', 0); [p.bolt((s * x, .11, .012), (0, 0, 1), .005) for s in (1, -1) for x in (.18, .4, .62)]
    p.both(lambda s: strip(p, s * .76, s * 1.2, 14, lambda q: [(.06, .001), (.05, .02), (.0, .026), (-.02, .02), (-.02, -.03), (.0, -.03)], 'paint'))


def skirts():
    def run(p, prof, mat, n=26): loft(p, n, lambda t: [(x, y, t) for x, y in prof(t)], mat)
    e = lambda t, a=.1: smooth(0, a, t) * smooth(1, 1 - a, t)
    p = Part('sk_1'); run(p, lambda t: (lambda k: [(-.004, .1), (.014 * k, .092), (.03 * k, .06), (.036 * k, .0), (.038 * k, -.04), (.026 * k, -.055), (-.1, -.055), (-.1, .0)])(e(t, .06) * .85 + .15), 'paint'); run(p, lambda t: [(.036, -.012), (.041, -.018), (.041, -.03), (.036, -.036)], 'black')
    p = Part('sk_2'); run(p, lambda t: (lambda k: [(-.004, .09), (.016, .08), (.03, .045), (.03, .0), (.012, -.03), (-.1, -.03), (-.1, .02)])(1), 'paint'); run(p, lambda t: (lambda w: [(-.06, -.036), (w, -.044), (w + .004, -.05), (w, -.058), (-.06, -.056)])(.062 + .02 * smooth(.45, .05, t)), 'carbon')
    p.push(.05, -.05, .09); p.push(0, 0, 0, 0, 0, 0); p.box((.008, .055, 0), (.006, .13, .085), 'carbon', .002); p.pop(); p.pop(); p.push(.05, -.05, .93); p.box((.006, .035, 0), (.006, .08, .05), 'carbon', .002); p.pop(); [(p.cyl((.05, -.045, t), (.024, .02, t), .004, 'alu', 8), p.bolt((.045, -.046, t + .012), (0, 1, 0), .004)) for t in (.28, .5, .72)]
    p = Part('sk_3'); run(p, lambda t: (lambda k, d: [(-.004, .1), (.02, .09), (.044 - d, .06), (.046 - d, .012), (.05 * k + .0, -.035), (.036, -.055), (-.1, -.055), (-.1, .0)])(1, .024 * smooth(.6, .68, t) * smooth(.97, .9, t)), 'paint'); [p.box((.03, .035, .69 + i * .034), (.03, .062, .006), 'black', .002, rot=(0, .7, 0)) for i in range(7)]; p.box((.024, .035, .795), (.004, .066, .24), 'dark', 0); run(p, lambda t: [(.046, -.04), (.055, -.046), (.055, -.052), (.03, -.056)], 'carbon')


def arch():
    p = Part('of'); prof = [(-.03, .002), (.066, -.004), (.077, .002), (.082, .012), (.08, .03), (.066, .055), (.04, .082), (.02, .098), (.012, .112), (.002, .122), (-.004, .118)]; p.grid(40, len(prof) - 1, lambda i, j: (prof[j][0], prof[j][1], i / 40), 'paint'); p.grid(40, 2, lambda i, j: ((.003, .007, .003)[j], (.12, .125, .13)[j], i / 40), 'rubber')
    for i in range(9): t = (i + .5) / 9; p.lathe((.018, .1, t), (1, .25, 0), [(-.004, 0), (-.004, .011), (.002, .011), (.003, .008), (.007, .007), (.007, 0)], 'chrome', 10)


def aero(c, th=.12, cam=.06, n=9):
    """Wing section, nose at z = +c/2: upper then lower side, upside down so it pushes down."""
    X = [.5 - .5 * math.cos(i / n * math.pi) for i in range(n + 1)]; t = lambda x: 5 * th * (.2969 * math.sqrt(x) - .126 * x - .3516 * x * x + .2843 * x ** 3 - .1036 * x ** 4); m = lambda x: -cam * 4 * x * (1 - x)
    return [(-(x - .5) * c, (m(x) + t(x) * .6) * c) for x in X] + [(-(x - .5) * c, (m(x) - t(x)) * c) for x in X[::-1][1:-1]]


def wing(p, W, c, y, z, mat, aoa=.12, n=16, tip=0, drop=0):
    A = aero(c); ca, sa = math.cos(aoa), math.sin(aoa)
    def sec(t): u = t * 2 - 1; k = 1 - tip * abs(u) ** 6; return [(u * W / 2, y - drop * abs(u) ** 5 + (Y * ca - Z * sa) * k, z + (Z * ca + Y * sa) * k) for Z, Y in A]
    loft(p, n, sec, mat)


def plate(p, x, pts, mat, th=.006): p.push(x - th / 2, 0, 0, 0, math.pi / 2); p.prism([(-z, y) for z, y in pts], th, mat, .0015); p.pop()


def spoilers():
    p = Part('sp_1')  # ducktail: x -1..1 across, y above the deck, z 0 front to 1 back
    prof = [(0, .002), (.25, .006), (.5, .02), (.75, .046), (.94, .08), (1.0, .088), (1.02, .082), (.98, .05), (.96, .0), (.96, -.03)]; p.grid(28, len(prof) - 1, lambda i, j: (lambda u, q: (u, (q[1] * (1 - .55 * abs(u) ** 5) if q[1] > .002 else q[1]), q[0]))(i / 14 - 1, prof[j]), 'paint'); [p.grid(1, len(prof) // 2, lambda i, j, s=s: (s, prof[j if i == 0 else len(prof) - 1 - j][1] * .45, prof[j if i == 0 else len(prof) - 1 - j][0]), 'paint') for s in (1, -1)]
    p = Part('sp_2')  # street wing, all painted, with a brake light
    wing(p, 1.44, .19, .15, 0, 'paint', .1, 18, .25, .035)
    p.both(lambda s: (loft(p, 6, lambda t: [(s * (.5 + .02 * (1 - t)) + math.cos(a) * .017 * (1.5 - .5 * t), lerp(-.04, .145, t), -.01 + math.sin(a) * lerp(.085, .06, t)) for a in [i / 12 * TAU for i in range(12)]], 'paint'), loft(p, 5, lambda t: [(s * (.70 + .02 * math.sin(t * 1.5)) + math.cos(a) * .012, lerp(.05, .15, t), math.sin(a) * lerp(.05, .07, t)) for a in [i / 8 * TAU for i in range(8)]], 'paint'))); p.box((0, .152, -.092), (.34, .014, .012), 'red', .003)
    p = Part('sp_3')  # GT wing
    wing(p, 1.55, .27, .27, -.04, 'carbon', .16, 18); [plate(p, s * .778, [(.13, .16), (.15, .3), (.1, .35), (-.17, .36), (-.2, .3), (-.17, .19), (-.05, .15)], 'carbon', .008) for s in (1, -1)]
    def leg(s): plate(p, s * .44, [(.09, -.03), (-.05, -.03), (-.02, .06), (-.06, .16), (-.1, .24), (.03, .262), (.04, .16), (.07, .06)], 'alu', .009); p.box((s * .44, .002, .02), (.07, .012, .17), 'alu', .004); [p.bolt((s * .44 + q * .022, .008, z), (0, 1, 0), .005) for q in (1, -1) for z in (-.035, .075)]; [p.lathe((s * .4445, y, z), (s, 0, 0), [(0, .009), (.004, .009), (.004, 0)], 'gold', 10) for y, z in ((.225, -.06), (.232, .0), (.2, -.03))]; [p.bolt((s * .782, y, z), (s, 0, 0), .005, 'gold') for y, z in ((.27, .06), (.285, -.1))]
    p.both(leg)
    p = Part('sp_4')  # twin deck
    wing(p, 1.4, .17, .13, .0, 'paint', .08, 16, .2); wing(p, 1.5, .2, .32, -.03, 'paint', .14, 18, .0); [plate(p, s * .752, [(.09, .25), (.1, .34), (.06, .38), (-.14, .385), (-.16, .33), (-.1, .24)], 'paint', .008) for s in (1, -1)]; [plate(p, s * .5, [(.08, -.03), (-.08, -.03), (-.075, .14), (-.1, .3), (.03, .31), (.06, .14)], 'paint', .02) for s in (1, -1)]; p.box((0, .325, -.13), (.3, .012, .012), 'red', .003)
    p = Part('sp_5')  # swan neck
    wing(p, 1.62, .29, .31, -.05, 'carbon', .18, 20); wing(p, 1.56, .075, .37, -.2, 'carbon', .55, 16); [plate(p, s * .812, [(.12, .17), (.14, .33), (.08, .4), (-.2, .43), (-.27, .4), (-.25, .24), (-.1, .16)], 'carbon', .008) for s in (1, -1)]
    def swan(s): plate(p, s * .4, [(.18, -.03), (.08, -.03), (.1, .1), (.13, .26), (.12, .36), (.04, .425), (-.09, .42), (-.1, .372), (-.075, .37), (-.06, .385), (.03, .388), (.075, .345), (.09, .26), (.14, .12)], 'black', .012); plate(p, s * .4, [(.18, -.03), (.15, .1), (.17, .28), (.15, .39), (.06, .455), (-.09, .45), (-.1, .42), (.04, .425), (.12, .36), (.13, .26), (.1, .1), (.08, -.03)], 'black', .012); p.box((s * .4, .002, .13), (.08, .012, .15), 'alu', .004); [p.bolt((s * .4 + q * .026, .008, z), (0, 1, 0), .005) for q in (1, -1) for z in (.08, .18)]; [p.bolt((s * .407, .435, z), (s, 0, 0), .006, 'gold') for z in (-.07, -.03)]
    p.both(swan)


def hoods():
    """x and z in metres round the middle of the bonnet, y above its skin."""
    def louvre(p, x, z, w, n, mat, d=.05):
        for i in range(n): p.grid(8, 3, lambda u, v: (lambda a, q: (x + a * w / 2, .002 + (1 - abs(a) ** 4) * (.0, .016, .021, .004)[v], z - i * d + (.022, .008, -.012, -.014)[v]))(u / 4 - 1, v / 3), mat); p.box((x, .0045, z - i * d - .02), (w * .9, .002, .016), 'dark', 0)
    p = Part('hd_1'); p.both(lambda s: (louvre(p, s * .3, .14, .24, 6, 'paint'), [p.bolt((s * .3 + q * .135, .002, z), (0, 1, 0), .004) for q in (1, -1) for z in (.17, .02, -.15)]))
    p = Part('hd_2')
    def scoop(i, j): u = i / 9 - 1; q = j / 10; h = lerp(.125, 0, q ** 1.5) if q > 0 else .125; w = lerp(.19, .29, q); f = max(0, 1 - abs(u) ** 5); return (u * w, .003 + f * h, .2 - q * .62)
    p.grid(18, 10, scoop, 'paint'); lip = lambda i, k: (lambda u: (u * (.19 - k * .012), .004 + (1 - abs(u) ** 5) * (.125 - k * .012), .2 + (.0, .008, .004)[k]))(i / 9 - 1); p.grid(18, 2, lip, 'paint'); p.grid(18, 1, lambda i, j: (lambda u: (u * .168, .002 + (1 - abs(u) ** 5) * .1 * j, .185))(i / 9 - 1), 'dark'); [p.box((0, .028 + i * .024, .19), (.31 - i * .012, .004, .006), 'black', .001) for i in range(4)]; [p.box((x, .055, .19), (.004, .1, .006), 'black', .001) for x in (-.1, 0, .1)]
    p = Part('hd_3')  # quick-release pins and a carbon vent
    p.both(lambda s: (p.lathe((s * .48, .0, .36), (0, 1, 0), [(0, 0), (0, .032), (.003, .032), (.005, .026), (.005, .0)], 'alu', 18), p.cyl((s * .48, 0, .36), (s * .48, .035, .36), .006, 'chrome', 8), p.sweep([(s * .48, .024, .375), (s * .48, .026, .345), (s * .465, .02, .3), (s * .44, .006, .28)], .002, 'steel', 5))); louvre(p, 0, .12, .34, 4, 'carbon', .055); p.both(lambda s: louvre(p, s * .33, .02, .14, 4, 'carbon', .045))
    p = Part('rf_1')  # roof scoop, mouth at the front
    p.grid(16, 9, lambda i, j: (lambda u, q: (u * lerp(.16, .1, q * q), .002 + (1 - abs(u) ** 6) * .085 * (1 - q ** 2.2), .16 - q * .36))(i / 8 - 1, j / 9), 'paint'); p.grid(16, 1, lambda i, j: (lambda u: (u * .145, .002 + (1 - abs(u) ** 6) * .072 * j, .15))(i / 8 - 1), 'dark'); p.grid(16, 2, lambda i, j: (lambda u: (u * (.16 - j * .008), .003 + (1 - abs(u) ** 6) * (.085 - j * .006), .16 + (.0, .006, .0)[j]))(i / 8 - 1), 'black'); p.box((0, .036, .155), (.28, .004, .006), 'black', .001); [p.bolt((s * .165, .002, z), (0, 1, 0), .004) for s in (1, -1) for z in (.13, .02, -.1)]
    p = Part('rf_2')  # basket: x metres, z -.5..+.5 of the roof length
    p.both(lambda s: (p.sweep([(s * .43, .1, -.5), (s * .43, .1, .5)], .013, 'black', 8, 3), p.cyl((s * .43, .16, -.46), (s * .43, .16, .46), .01, 'black', 8), [p.cyl((s * .43, .1, z), (s * .43, .16, z), .007, 'black', 6) for z in (-.46, -.15, .15, .46)], [(p.box((s * .46, .045, z), (.05, .11, .06), 'black', .01, 2), p.box((s * .49, .0, z), (.03, .05, .04), 'alu', .004)) for z in (-.34, .34)])); [p.cyl((-.43, .1, lerp(-.5, .5, i / 7)), (.43, .1, lerp(-.5, .5, i / 7)), .009, 'black', 8) for i in range(8)]; [p.cyl((-.43, .16, z), (.43, .16, z), .01, 'black', 8) for z in (-.47, .47)]
    p.push(-.18, .175, .0); p.box((0, 0, 0), (.36, .13, .3), 'black', .02, 3); p.box((0, .03, 0), (.366, .008, .306), 'steel', .002); p.pop(); p.push(.24, .16, .12); p.lathe((0, -.03, 0), (0, 1, 0), [(0, .16), (0, .22), (.02, .24), (.12, .24), (.14, .22), (.14, .16)], 'rubber', 26); p.lathe((0, 0, 0), (0, 1, 0), [(0, .16), (.06, .13), (.05, .06), (.08, .03), (.08, 0)], 'alu', 20); p.pop()
    p = Part('rf_3'); [plate(p, i * .125 + .0, [(.06, .0), (.0, .03), (-.055, .062), (-.06, .055), (-.05, .0)], 'black', .008) for i in range(-3, 4)]; [p.box((i * .125, .003, .0), (.04, .004, .12), 'black', .001) for i in range(-3, 4)]


def mirrors():
    """x outwards from the door, y from the window line, z forward. Left side; the game mirrors it."""
    S = lambda q, e: math.copysign(abs(q) ** e, q)
    def shell(p, c, r, d, mat, e=.6, back=-.045, n=20): p.grid(n, 7, lambda i, j: (lambda a, k: (c[0] + S(math.cos(a), e) * r[0] * k, c[1] + S(math.sin(a), e) * r[1] * k, c[2] + back + math.sin(j / 7 * math.pi / 2) * d))(i / n * TAU, math.cos(j / 7 * math.pi / 2) ** .5), mat, wrap=True); p.grid(n, 2, lambda i, j: (lambda a: (c[0] + S(math.cos(a), e) * r[0] * (1, .93, .92)[j], c[1] + S(math.sin(a), e) * r[1] * (1, .93, .92)[j], c[2] + back + (0, -.004, .012)[j]))(i / n * TAU), 'black', wrap=True); p.grid(n, 1, lambda i, j: (lambda a: (c[0] + S(math.cos(a), e) * r[0] * .93 * (1 - j), c[1] + S(math.sin(a), e) * r[1] * .93 * (1 - j), c[2] + back + .008))(i / n * TAU), 'chrome', wrap=True)
    p = Part('mr_0'); shell(p, (.115, .1, 0), (.095, .062), .115, 'paint'); p.sweep([(-.01, .035, .02), (.03, .045, .015), (.07, .07, .01)], [.034, .026, .024], 'black', 10, 5, flat=.6)
    p = Part('mr_1'); shell(p, (.125, .11, .01), (.1, .043), .15, 'paint', .8); p.sweep([(-.01, .03, .03), (.05, .045, .03), (.09, .085, .02)], [.02, .012, .016], 'paint', 8, 5, flat=.4); p.box((.14, .115, .1), (.09, .008, .012), 'yellow', .003)
    p = Part('mr_2'); shell(p, (.17, .12, .0), (.085, .05), .11, 'carbon', .7); p.sweep([(-.01, .03, .06), (.06, .06, .03), (.12, .1, .01)], .008, 'black', 8, 5); p.sweep([(-.01, .03, -.02), (.06, .06, -.005), (.13, .1, .0)], .008, 'black', 8, 5); p.box((-.004, .03, .02), (.012, .03, .12), 'carbon', .004)


def tips():
    """Origin at the outlet, pointing backwards (-z). The bore is open."""
    def pipe(p, x, r, l, mat, roll=.006, cut=0, inner='dark', seg=26):
        p.lathe((x, 0, .0), (0, 0, 1), [(l, r * .8), (l - .02, r * .97), (l * .3, r), (.012, r), (.004, r + roll), (0, r + roll * .8), (.0, r + roll * .2), (.006, r - .003), (.03, r - .004)], mat, seg); p.lathe((x, 0, 0), (0, 0, 1), [(.03, r - .004), (l * .8, r - .006), (l * .8, 0)], inner, seg)
    p = Part('tip_0'); pipe(p, 0, .03, .22, 'chrome', .004)
    p = Part('tip_1'); pipe(p, 0, .057, .24, 'chrome', .01); p.lathe((0, 0, .035), (0, 0, 1), [(0, .05), (.0, .036), (.004, .032), (.14, .032), (.14, .0)], 'steel', 22); [p.lathe((math.cos(a) * .041, math.sin(a) * .041, .034), (0, 0, -1), [(0, .003), (.001, 0)], 'dark', 5) for a in [i / 14 * TAU for i in range(14)]]; p.ring((0, 0, .15), (0, 0, 1), .056, .06, .012, 'burnt', 26); p.box((0, -.0, .19), (.02, .13, .02), 'steel', .004)
    p = Part('tip_2'); pipe(p, 0, .041, .22, 'burnt', .006); p.ring((0, 0, .09), (0, 0, 1), .04, .044, .008, 'gold', 24)
    p = Part('tip_3'); pipe(p, 0, .035, .22, 'chrome', .006); p.lathe((0, 0, .02), (0, 0, 1), [(0, .031), (.002, .027), (.05, .026)], 'burnt', 20)
    p = Part('tip_4'); pipe(p, 0, .042, .2, 'burnt', .007); p.push(0, 0, .11); [p.box((0, s * .05, 0), (.016, .03, .05), 'steel', .003) for s in (1, -1)]; p.pop()


def rims():
    """Spokes for a rim face of radius .2 in the y-z plane, x outwards. The game sets the dish and the size."""
    def spoke(p, a, w0, w1, r0, r1, th, mat='alu', bow=0, twist=0, lift=0, n=5, sh=.35):
        def sec(t): r = lerp(r0, r1, t); w = lerp(w0, w1, t) * (1 + .5 * smooth(.8, 1, t)); x = lift * math.sin(math.pi * t) + bow * t * t; b = a + twist * t; P = [(-w, -th), (-w, -.004), (-w * (1 - sh), 0), (w * (1 - sh), 0), (w, -.004), (w, -th)]; return [(x + X, math.cos(b) * r - math.sin(b) * O, math.sin(b) * r + math.cos(b) * O) for O, X in P]
        loft(p, n, sec, mat)
    def hub(p, r, n=5, mat='alu', capc='chrome'):
        p.lathe((-.03, 0, 0), (1, 0, 0), [(0, 0), (0, r), (.026, r), (.032, r - .006), (.032, r * .62), (.022, r * .58), (.022, .02), (.04, .019), (.044, .014), (.044, 0)], mat, 26); p.lathe((.0142, 0, 0), (1, 0, 0), [(0, .0125), (.001, 0)], capc, 18)
        for i in range(n): a = (i + .5) / n * TAU; y, z = math.cos(a) * r * .72, math.sin(a) * r * .72; p.lathe((-.006, y, z), (1, 0, 0), [(0, .008), (.002, .0085), (.002, .0065), (.016, .0055), (.018, 0)], 'chrome', 6)
    def lip(p, r=.2, mat='chrome', n=30):
        for i in range(n): a = i / n * TAU; p.lathe((.0, math.cos(a) * (r - .008), math.sin(a) * (r - .008)), (1, 0, 0), [(-.002, .0042), (.002, .004), (.003, 0)], mat, 6)
    N = lambda n, f: [f(i / n * TAU, i) for i in range(n)]
    p = Part('rim_0'); N(5, lambda a, i: [spoke(p, a + s * .11, .011, .014, .03, .2, .034, 'accent', twist=s * .09, lift=.006) for s in (1, -1)]); hub(p, .05, 5, 'accent'); lip(p)
    p = Part('rim_1'); N(6, lambda a, i: (spoke(p, a, .026, .018, .035, .2, .042, 'accent', lift=-.012), p.box((-.004, math.cos(a) * .11, math.sin(a) * .11), (.012, .012, .012), 'accent', .002, rot=(-a, 0, 0)))); hub(p, .054, 6, 'accent'); lip(p, n=24)
    p = Part('rim_2'); N(16, lambda a, i: [spoke(p, a, .0052, .0052, .05, .2, .016, 'accent', twist=s * .3, n=6) for s in (1, -1)]); hub(p, .056, 5, 'accent', 'blue'); lip(p, n=32); N(16, lambda a, i: p.lathe((.0, math.cos(a + .19) * .148, math.sin(a + .19) * .148), (1, 0, 0), [(-.002, .005), (.003, .004), (.004, 0)], 'chrome', 6))
    p = Part('rim_3'); p.lathe((0, 0, 0), (1, 0, 0), [(-.014, .03), (-.004, .06), (.006, .12), (.006, .17), (.002, .196), (-.012, .2)], 'accent', 40); N(20, lambda a, i: spoke(p, a, .003, .009, .115, .186, .006, 'dark', twist=.16, bow=.0, lift=.008, n=3)); N(20, lambda a, i: spoke(p, a + .03, .002, .004, .115, .188, .004, 'accent', twist=.16, lift=.014, n=3)); hub(p, .046, 5, 'accent'); lip(p, n=20)
    p = Part('rim_4'); N(5, lambda a, i: [spoke(p, a + s * .16, .0085, .0085, .042, .2, .03, 'accent', lift=.004) for s in (1, -1)]); N(5, lambda a, i: [spoke(p, a + TAU / 10 + s * .16, .0085, .0085, .042, .2, .03, 'accent', lift=.004) for s in (1, -1)]); hub(p, .054, 5, 'accent'); lip(p)
    p = Part('rim_5'); N(3, lambda a, i: (spoke(p, a, .05, .034, .022, .2, .04, 'accent', lift=.006, sh=.2), spoke(p, a, .018, .01, .062, .175, .004, 'dark', lift=.0085, n=3), [p.bolt((.002, math.cos(a + s * .1) * .183, math.sin(a + s * .1) * .183), (1, 0, 0), .005, 'chrome') for s in (1, -1)])); hub(p, .058, 5, 'accent'); lip(p, n=18)
    p = Part('rim_6'); N(7, lambda a, i: (spoke(p, a, .018, .026, .035, .2, .034, 'accent', twist=.07, lift=.004), spoke(p, a, .004, .008, .07, .19, .003, 'black', twist=.07, lift=.0055, n=3))); hub(p, .052, 5, 'accent', 'red'); lip(p, n=14)
    p = Part('rim_7'); prof = [(-.02, .03), (-.004, .046), (.004, .07), (.004, .1), (-.004, .122), (-.012, .13), (-.016, .15), (-.012, .172), (-.004, .182), (-.012, .2)]; p.lathe((0, 0, 0), (1, 0, 0), prof, 'accent', 36); N(12, lambda a, i: p.lathe((-.0118 - .002, math.cos(a) * .15, math.sin(a) * .15), (1, 0, 0), [(-.001, .0115), (.0008, .0115), (.0008, 0)], 'dark', 12)); p.lathe((-.02, 0, 0), (1, 0, 0), [(0, 0), (0, .032), (.022, .03), (.028, .024), (.03, 0)], 'black', 20); N(5, lambda a, i: p.lathe((-.0, math.cos(a) * .055, math.sin(a) * .055), (1, 0, 0), [(0, .0095), (.012, .008), (.014, 0)], 'steel', 6))


def build(): front(); rear(); skirts(); arch(); spoilers(); hoods(); mirrors(); tips(); rims()
