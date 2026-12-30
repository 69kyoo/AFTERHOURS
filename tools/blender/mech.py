"""Everything under the skin apart from the engines: turbos, valves, coolers, exhaust, electronics, gearbox, axles, suspension, brakes, nitrous, boot and bay contents."""
import math
from kit import Part, lerp, TAU


def wheel(p, R, n, mat, twist=.9):
    """Compressor or turbine wheel round z, nose at +z."""
    p.lathe((0, 0, 0), (0, 0, 1), [(0, 0), (0, R), (R * .12, R * .96), (R * .5, R * .42), (R * .9, R * .2), (R * 1.15, R * .16), (R * 1.2, 0)], mat, 18)
    for b in range(n):
        a = b / n * TAU; p.grid(4, 3, lambda i, j: (lambda t, q: ((lambda r, z: (math.cos(a + t * twist) * r, math.sin(a + t * twist) * r, z))(lerp(lerp(R * .95, R * .25, t ** .6), lerp(R, R * .68, t), q), lerp(R * .08, R * 1.05, t) + (1 - t) * q * R * .22)))(i / 4, j / 3), mat)


def turbo(k, R, comp, core, turb, bell, tail='burnt'):
    """Origin: the flange that sits on the manifold. The shaft runs along z, compressor in front."""
    p = Part(f'turbo_{k}'); y = R * 1.5 + .04; r1 = R * .52; p.flange((0, 0, 0), (0, 1, 0), R * .72, 'steel', .012); p.cyl((0, .01, 0), (0, y - R * .7, 0), R * .42, turb, 14); p.push(0, y, 0)
    e, d = p.volute((0, 0, -R * .5), (0, 0, 1), R * .62, R * .2, r1, turb, .01, 11, 28, 2.6); p.lathe((0, 0, -R * .2), (0, 0, -1), [(0, 0), (0, R * .95), (R * .5, R * 1.0), (R * .75, R * .8), (R * 1.0, R * .74), (R * 1.35, R * .74), (R * 1.35, R * .62), (R * .8, R * .6), (R * .8, 0)], turb, 22)
    p.lathe((0, 0, -R * .22), (0, 0, 1), [(0, 0), (0, R * .8), (R * .12, R * .86), (R * .22, R * .55), (R * .4, R * .5), (R * .62, R * .5), (R * .72, R * .84), (R * .84, R * .84), (R * .84, 0)], core, 20); p.ring((0, 0, -R * .2), (0, 0, 1), R * .84, R * .95, R * .1, 'steel', 22)
    e, d = p.volute((0, 0, R * .95), (0, 0, 1), R * .72, R * .18, r1 * .92, comp, R * .9, 11, 30, .4); p.anchor('out', *e); p.anchor('outdir', *(e + d)); p.lathe((0, 0, R * .62), (0, 0, 1), [(0, 0), (0, R * 1.1), (R * .16, R * 1.12), (R * .5, R * .98), (R * .8, R * .78), (R * 1.0, R * .74), (R * 1.35, R * .74), (R * 1.35, R * .62), (R * .8, R * .58), (R * .62, 0)], comp, 24)
    if bell: p.lathe((0, 0, R * 1.9), (0, 0, 1), [(0, R * .6), (0, R * .76), (R * .3, R * .8), (R * .62, R * 1.02), (R * .74, R * 1.22), (R * .8, R * 1.2), (R * .66, R * .98), (R * .34, R * .66), (0, R * .6)], 'chrome' if k < 3 else 'accent', 28)
    for i in range(8): t = i / 8 * TAU; p.bolt((math.cos(t) * R * 1.02, math.sin(t) * R * 1.02, R * .76), (0, 0, 1), R * .055, 'chrome')
    p.sweep([(0, R * .5, R * .2), (.0, R * .95, R * .2), (-R * .5, R * 1.35, R * .1), (-R * 1.1, R * 1.4, -R * .3)], R * .075, 'steel', 8, 5); p.bolt((0, R * .5, R * .2), (0, 1, 0), R * .11, 'blue' if k else 'steel'); p.sweep([(0, -R * .5, R * .2), (.0, -R * .95, R * .25), (R * .4, -R * 1.4, R * .3)], R * .11, 'black', 8, 5)
    if k < 2:  # wastegate can and its rod
        p.cyl((R * 1.5, R * .5, R * 1.0), (R * 1.5, R * .5, R * .6), R * .42, 'gold' if k else 'steel', 16, ch=.006); p.cyl((R * 1.5, R * .5, R * .6), (R * 1.15, R * .1, -R * .7), R * .06, 'steel', 6); p.box((R * 1.3, R * .75, R * .75), (R * .5, .006, R * .5), 'steel', .002)
    else:  # external wastegate on its own pipe
        p.sweep([(R * .7, -R * .7, -R * .5), (R * 1.3, -R * .5, -R * .6), (R * 1.45, .0, -R * .6)], R * .24, 'burnt', 10, 5); p.lathe((R * 1.45, 0, -R * .6), (0, 1, 0), [(0, 0), (0, R * .34), (R * .3, R * .34), (R * .34, R * .5), (R * .44, R * .5), (R * .48, R * .4), (R * .8, R * .36), (R * .9, R * .2), (R * .9, 0)], 'accent', 18); p.sweep([(R * 1.7, R * .1, -R * .6), (R * 2.1, .0, -R * .7), (R * 2.15, -R * .8, -R * .9)], R * .2, tail, 10, 5)
    p.lathe((0, 0, -R * 1.5), (0, 0, -1), [(0, R * .6), (0, R * .9), (R * .1, R * .9), (R * .1, R * .74), (R * .16, R * .7)], 'steel', 20); p.anchor('down', 0, 0, -R * 1.6); p.anchor('in', 0, 0, R * (2.6 if bell else 1.95)); p.anchor('eye', 0, 0, R * 1.05); p.pop(); p.at['R'] = [round(R, 4), 0, 0]


def valve(k, body, cap, horn=0, twin=False):
    p = Part(f'valve_{k}')
    def one(x):
        p.flange((x, -.05, 0), (0, 1, 0), .026, 'alu', .008, 2); p.lathe((x, -.045, 0), (0, 1, 0), [(0, 0), (0, .017), (.02, .017), (.024, .03), (.05, .032), (.054, .036), (.062, .036), (.066, .031), (.084, .029), (.09, .02), (.09, 0)], body, 20); p.lathe((x, .045, 0), (0, 1, 0), [(0, .02), (.006, .02), (.01, .012), (.014, 0)], cap, 14); p.cyl((x, .05, 0), (x, .075, 0), .005, 'brass', 8)
        for i in range(3): p.ring((x, -.018 + i * .009, 0), (0, 1, 0), .028, .0345, .004, body, 20, .001)
        if horn: p.lathe((x, -.012, .026), (0, 0, 1), [(-.01, 0), (-.01, .016), (.025, .017), (.045, .022), (.055, .022 + horn), (.058, .02 + horn), (.045, .017), (.02, .013), (.02, 0)], cap if k > 2 else 'chrome', 18)
        else: p.sweep([(x, -.012, .02), (x, -.012, .055), (x - .02, -.03, .085)], .014, 'black', 10, 4)
    if twin: one(-.034); one(.034)
    else: one(0)


def cooler(k, w, h, d, mat):
    """Intercooler, centred. Ends at x = +-w/2."""
    p = Part(f'cooler_{k}'); n = max(6, int(h / .017)); core = w - .1
    for i in range(n): p.box((0, lerp(-h / 2, h / 2, (i + .5) / n), 0), (core, h / n * .42, d), mat, 0)
    p.box((0, 0, -.004), (core, h * .98, d * .7), 'dark', 0); m = int(core / .03)
    for i in range(m): p.box((lerp(-core / 2, core / 2, (i + .5) / m), 0, 0), (.0022, h * .97, d * .86), mat, 0)
    for s in (1, -1): p.box((0, s * h / 2, 0), (core + .01, .008, d * 1.06), mat, .002)
    def tank(s): p.push(s * core / 2, 0, 0); p.prism([(0, -h / 2), (s * .03, -h / 2), (s * .05, -h * .2), (s * .05, h * .35), (s * .03, h / 2), (0, h / 2)], d * .96, mat, .008, 2) if False else p.box((s * .024, 0, 0), (.05, h * 1.0, d * .98), mat, .014, 3); p.cyl((s * .04, h * .22, 0), (s * .1, h * .22, 0), min(.032, d * .45), mat, 14); p.ring((s * .085, h * .22, 0), (s, 0, 0), min(.03, d * .43), min(.036, d * .5), .008, mat, 14); p.pop()
    p.both(tank); p.anchor('l', w / 2 + .05, h * .22, 0); p.anchor('r', -w / 2 - .05, h * .22, 0)


def muffler(k):
    """Rear silencer, pipe in at the front (+z), out at the back. Origin in the middle."""
    p = Part(f'muffler_{k}')
    if k == 0: p.push(0, 0, -.17); p.prism([(math.cos(i / 20 * TAU) * .16, math.sin(i / 20 * TAU) * .085) for i in range(20)], .34, 'steel', .01, 2); p.pop(); [p.box((0, 0, z), (.324, .176, .006), 'cast', .002) for z in (-.12, .12)]; p.cyl((0, 0, .16), (0, 0, .25), .026, 'steel', 12)
    elif k == 1: p.lathe((0, 0, -.19), (0, 0, 1), [(0, .03), (0, .085), (.012, .096), (.368, .096), (.38, .085), (.38, .03)], 'chrome', 26); [p.ring((0, 0, z), (0, 0, 1), .095, .1, .012, 'steel', 26) for z in (-.15, .14)]; p.box((0, .097, 0), (.09, .003, .14), 'red', .001); p.cyl((0, 0, .18), (0, 0, .26), .03, 'steel', 14)
    elif k == 2: p.lathe((0, 0, -.22), (0, 0, 1), [(0, .035), (0, .062), (.01, .07), (.43, .07), (.44, .062), (.44, .035)], 'carbon', 26); [p.lathe((0, 0, z), (0, 0, 1), [(0, .0), (0, .071), (.004, .074), (.05, .074), (.054, .071), (.054, 0)], 'chrome', 26) for z in (-.225, .175)]; [p.bolt((math.cos(a) * .073, math.sin(a) * .073, z), (math.cos(a), math.sin(a), 0), .004) for a in [i / 6 * TAU for i in range(6)] for z in (-.2, .2)]; p.cyl((0, 0, .22), (0, 0, .28), .034, 'steel', 14)
    else: p.lathe((0, 0, -.26), (0, 0, 1), [(0, .034), (0, .043), (.08, .043), (.1, .056), (.3, .056), (.32, .043), (.52, .043), (.52, .034)], 'burnt', 24); [p.ring((0, 0, z), (0, 0, 1), .042, .05, .008, 'gold', 24) for z in (-.17, .07)]; [p.box((0, y, -.02), (.004, .02, .14), 'burnt', .001) for y in (.06, -.06)]
    p = Part(f'cat_{k}')
    if k < 2: p.lathe((0, 0, -.15), (0, 0, 1), [(0, .028), (.05, .066), (.06, .07), (.24, .07), (.25, .066), (.3, .028)], 'steel' if k else 'cast', 20); p.box((0, .07, 0), (.12, .012, .2), 'cast', .004); p.sweep([(.05, .05, .1), (.1, .1, .12), (.14, .1, .2)], .006, 'black', 6)
    elif k == 2: p.lathe((0, 0, -.12), (0, 0, 1), [(0, .034), (.04, .052), (.2, .052), (.24, .034)], 'chrome', 20); p.ring((0, 0, -.02), (0, 0, 1), .05, .056, .04, 'red', 20)
    else: p.cyl((0, 0, -.12), (0, 0, .12), .036, 'burnt', 18); [p.ring((0, 0, z), (0, 0, 1), .035, .043, .01, 'gold', 18) for z in (-.08, .06)]


def ecu():
    for k, (m, w) in enumerate((('alu', .16), ('alu', .16), ('blue', .15), ('gloss', .18))):
        p = Part(f'ecu_{k}'); p.box((0, 0, 0), (w, .036, .12), m, .004, 2)
        for i in range(9 if k < 2 else 13): p.box((lerp(-w * .42, w * .42, i / (8 if k < 2 else 12)), .02, -.005), (.004, .008, .09), m, .001)
        for i in range(1 + (k > 0) + (k > 1)): x = (i - (k > 0) * .5 - (k > 1) * .5) * .05; p.box((x, 0, .068), (.042, .024, .03), ('black', 'black', 'gold', 'red')[k], .003); [p.sweep([(x + q * .008, 0, .08), (x + q * .012, -.004, .12), (x * .4 + q * .005, -.02, .2), (q * .006, -.03, .3)], .0035, ('red', 'yellow', 'blue', 'green', 'white')[q + 2], 5, 4) for q in range(-2, 3)]
        if k == 1: p.box((.0, .03, 0), (.09, .004, .06), 'green', .001); [p.box((x, .034, z), (.018, .006, .012), 'gloss', .001) for x in (-.025, .01) for z in (-.015, .012)]
        if k == 3: p.box((0, .022, -.01), (.12, .004, .07), 'carbon', .001); [p.cyl((x, .024, -.045), (x, .03, -.045), .005, c, 8) for x, c in ((-.05, 'red'), (-.03, 'yellow'), (-.01, 'green'))]
        for s in (1, -1): p.box((s * (w / 2 + .012), -.014, 0), (.03, .006, .05), 'steel', .002); p.bolt((s * (w / 2 + .016), -.011, 0), (0, 1, 0), .005)


def gearbox():
    p = Part('box_long')  # front flange at the origin, runs backwards
    p.lathe((0, 0, 0), (0, 0, -1), [(0, 0), (0, .17), (.014, .17), (.014, .155), (.16, .105), (.17, 0)], 'cast', 24); [p.bolt((math.cos(i / 10 * TAU) * .162, math.sin(i / 10 * TAU) * .162, -.014), (0, 0, -1), .006) for i in range(10)]
    p.box((0, -.015, -.32), (.2, .2, .34), 'accent', .022, 2); [p.box((0, -.015, -.2 - i * .06), (.216, .216, .01), 'accent', .004) for i in range(5)]; p.box((0, -.12, -.32), (.17, .02, .28), 'cast', .006); p.lathe((0, 0, -.48), (0, 0, -1), [(0, 0), (0, .085), (.03, .08), (.2, .048), (.24, .046), (.24, 0)], 'cast', 18)
    p.box((0, .09, -.5), (.08, .05, .14), 'cast', .008); p.anchor('shift', 0, .11, -.55); p.anchor('out', 0, 0, -.72); p.cyl((.1, -.02, -.24), (.125, -.02, -.24), .016, 'brass', 8)
    p = Part('box_trans')  # transverse: bolts to the engine at the origin, runs along -z, drive shafts leave at the side facing -x
    p.lathe((0, 0, 0), (0, 0, -1), [(0, 0), (0, .165), (.012, .165), (.012, .15), (.1, .13), (.11, 0)], 'cast', 24); p.box((-.01, .01, -.2), (.2, .2, .22), 'accent', .03, 3); [p.box((-.01, .01, -.13 - i * .05), (.214, .214, .009), 'accent', .004) for i in range(4)]; p.lathe((-.01, .01, -.3), (0, 0, -1), [(0, 0), (0, .09), (.05, .085), (.06, .07), (.06, 0)], 'cast', 18)
    p.lathe((-.12, -.07, -.14), (0, 0, 1), [(-.09, 0), (-.09, .05), (-.07, .06), (-.05, .1), (.05, .1), (.07, .06), (.12, .05), (.12, 0)], 'cast', 20); p.anchor('shift', .05, .12, -.2); p.anchor('out', -.12, -.07, -.14); p.cyl((.03, .1, -.2), (.03, .15, -.2), .02, 'black', 10)
    for k in range(4):  # gear levers, foot at the origin
        p = Part(f'lever_{k}'); h = (.2, .15, .16, .24)[k]; p.lathe((0, 0, 0), (0, 1, 0), [(0, 0), (0, .05), (.01, .05), (.03, .032), (.045, .02), (.05, 0)], 'rubber' if k < 2 else 'alu', 14); p.cyl((0, .02, 0), (0, h, -.02 if k < 3 else .0), .006 if k < 3 else .009, 'chrome', 10)
        if k == 3: p.lathe((0, h - .02, 0), (0, 1, 0), [(0, 0), (0, .012), (.01, .014), (.07, .013), (.08, .009), (.08, 0)], 'red', 14); p.box((0, .06, 0), (.05, .09, .07), 'alu', .006, 2)
        else: p.lathe((0, h - .01, -.02), (0, 1, 0), [(0, 0), (0, .012), (.012, .023), (.028, .025), (.042, .018), (.048, 0)], ('black', 'white', 'alu')[k], 16)


def drive():
    for k, (body, cov) in enumerate((('iron', 'cast'), ('iron', 'alu'), ('black', 'red'))):
        p = Part(f'diff_{k}'); p.lathe((0, 0, .16), (0, 0, -1), [(0, 0), (0, .05), (.012, .05), (.012, .036), (.05, .045), (.09, .1), (.12, .118), (.2, .118), (.22, .11), (.22, 0)], body, 22); p.box((0, 0, -.07), (.2, .2, .03), cov, .01, 2); [p.box((lerp(-.08, .08, i / (4 + k * 2)), 0, -.09), (.006, .17, .024), cov, .002) for i in range(5 + k * 2)]
        p.both(lambda s: (p.cyl((s * .08, 0, .0), (s * .16, 0, .0), .05, body, 16), p.flange((s * .16, 0, 0), (s, 0, 0), .046, 'steel', .01, 6)))
        if k: p.both(lambda s: [p.ring((s * (.095 + i * .012), 0, 0), (s, 0, 0), .048, .066, .005, 'gold' if i % 2 else 'steel', 20, .001) for i in range(5)])  # clutch packs, shown on the outside
        if k == 2: p.box((0, .11, 0), (.12, .02, .1), 'red', .004)
        p.anchor('in', 0, 0, .16)
    p = Part('joint'); p.lathe((0, 0, -.03), (0, 0, 1), [(0, 0), (0, .036), (.01, .036), (.014, .02), (.046, .02), (.05, .036), (.06, .036), (.06, 0)], 'steel', 14); p.cyl((-.034, 0, 0), (.034, 0, 0), .009, 'chrome', 8); p.cyl((0, -.034, 0), (0, .034, 0), .009, 'chrome', 8)
    p = Part('boot_cv'); p.lathe((0, 0, 0), (1, 0, 0), [(0, 0), (0, .04), (.02, .046), (.03, .04)] + [q for i in range(5) for q in ((.034 + i * .013, .042 - i * .005), (.041 + i * .013, .032 - i * .004))] + [(.105, .016), (.11, 0)], 'rubber', 16)


def suspension():
    """Struts: hub mount at the origin, top mount at y .5."""
    for k in range(4):
        p = Part(f'strut_{k}'); body = ('black', 'black', 'blue', 'gold')[k]; spring = ('black', 'red', 'yellow', 'red')[k]; p.cyl((0, 0, 0), (0, .27 if k < 2 else .25, 0), .026 + .003 * (k > 1), body, 16); p.cyl((0, .25, 0), (0, .49, 0), .011, 'chrome', 12); p.box((0, .03, .025), (.05, .09, .05), 'cast', .006); [p.cyl((-.03, y, .035), (.03, y, .035), .008, 'steel', 8) for y in (.01, .055)]
        y0 = (.2, .22, .19, .2)[k]; R = (.066, .064, .052, .05)[k]; p.lathe((0, y0 - .012, 0), (0, 1, 0), [(0, .024), (0, R + .012), (.005, R + .014), (.012, R + .012), (.012, .024)], 'steel' if k < 2 else 'accent', 22); p.coil((0, y0 + .006, 0), R, .27 - (y0 - .2), (5, 6, 7, 6)[k], .0065 + .001 * k, spring)
        if k > 1:
            for i in range(9): p.ring((0, .1 + i * .009, 0), (0, 1, 0), .027, .0325, .0045, body, 18, .001)
            [p.ring((0, y0 - .036 - i * .015, 0), (0, 1, 0), .03, .044, .01, 'accent', 12, .002) for i in range(2)]
        p.lathe((0, .475, 0), (0, 1, 0), [(0, .02), (0, .078), (.008, .08), (.014, .06), (.026, .04), (.03, 0)], 'rubber' if k < 2 else 'alu', 20); [p.bolt((math.cos(a) * .056, .486, math.sin(a) * .056), (0, 1, 0), .006) for a in (0, TAU / 3, TAU * 2 / 3)]
        if k == 3: p.cyl((.075, .05, 0), (.075, .22, 0), .022, 'gold', 14); p.sweep([(.075, .22, 0), (.07, .27, .0), (.03, .22, .02), (.02, .1, .02)], .007, 'steel', 8); p.cyl((0, .505, 0), (0, .53, 0), .012, 'blue', 10)
    p = Part('arm')  # lower arm: ball joint at the origin, bushes at x -.32
    p.sweep([(0, 0, 0), (-.12, .0, .02), (-.32, .01, .1)], .017, 'iron', 8, 4, flat=.7); p.sweep([(0, 0, 0), (-.14, .0, -.03), (-.32, .01, -.12)], .017, 'iron', 8, 4, flat=.7); p.lathe((0, -.02, 0), (0, 1, 0), [(0, 0), (0, .026), (.03, .026), (.04, .014), (.06, .012), (.06, 0)], 'steel', 12); [p.cyl((-.32, .01, z - .025), (-.32, .01, z + .025), .022, 'red', 12) for z in (.1, -.12)]; p.box((-.16, 0, 0), (.02, .012, .11), 'iron', .003)
    p = Part('rack')  # steering rack, centred
    p.cyl((-.26, 0, 0), (.26, 0, 0), .024, 'cast', 14); p.box((.13, .0, .01), (.09, .08, .08), 'cast', .01, 2); p.cyl((.13, .02, .02), (.16, .16, -.12), .011, 'steel', 8); p.both(lambda s: (p.lathe((s * .26, 0, 0), (s, 0, 0), [(0, 0), (0, .03)] + [q for i in range(5) for q in ((.01 + i * .018, .032 - i * .003), (.019 + i * .018, .022 - i * .002))] + [(.11, .012), (.11, 0)], 'rubber', 14), p.cyl((s * .36, 0, 0), (s * .52, -.01, 0), .008, 'steel', 8)))


def brakes():
    """Calipers sit round a rim of radius 1 (y, z) with real width in x. Discs have radius 1 as well; both are scaled by the wheel builder."""
    P = lambda a, r: (math.sin(a) * r, math.cos(a) * r)
    for k, (m, span, pots) in enumerate((('cast', .3, 1), ('red', .42, 2), ('yellow', .5, 3), ('gold', .58, 4))):
        p = Part(f'caliper_{k}'); r0, r1, n = .5, .82 + .02 * k, 10
        def arc(x0, x1, ra, rb, mat, s=span): p.grid(n, 4, lambda i, j: (lambda a, q: (q[0], *P(a, q[1])))(lerp(-s, s, i / n), ((x0, ra), (x0, rb), (x1, rb), (x1, ra), (x0, ra))[j]), mat); [p.grid(1, 1, lambda i, j, e=e: ((x0, x1)[i], *P(e * s, (ra, rb)[j])), mat) for e in (1, -1)]
        arc(.012, .036, r0, r1 - .02, m); arc(-.034, -.012, r0, r1 - .02, m); arc(-.034, .036, r1 - .05, r1, m, span * .82); arc(.036, .04, .6, .72, m, span * .7)
        for i in range(pots): a = (i - (pots - 1) / 2) * span * 1.5 / max(1, pots); y, z = P(a, .655); p.push(.036, y, z); p.lathe((0, 0, 0), (1, 0, 0), [(0, 0), (0, .085), (.005, .085), (.007, .07), (.007, 0)], 'steel' if k < 3 else 'gold', 14); p.pop()
        if k: y, z = P(0, .78); p.push(.0405, .0, .66, 0, math.pi / 2, 0); p.push(0, 0, 0, 0, 0, math.pi / 2); p.text(('', 'STREET', 'DRIFT', 'RACE')[k], .085, 'white', .001); p.pop(); p.pop()
        p.sweep([(-.03, *P(span * .8, .7)), (-.05, *P(span * 1.1, .6)), (-.09, *P(span * 1.2, .4))], .014, 'rubber', 6, 4)
        p = Part(f'disc_{k}'); m = ('steel', 'steel', 'chrome', 'iron')[k]; p.lathe((-.012, 0, 0), (1, 0, 0), [(0, .36), (0, 1), (.009, 1), (.009, .36)], m, 32); p.lathe((.003, 0, 0), (1, 0, 0), [(0, .36), (0, 1), (.009, 1), (.009, .42), (.03, .4), (.032, 0)], m, 32); [p.box((.0, math.cos(i / 24 * TAU) * .97, math.sin(i / 24 * TAU) * .97), (.008, .02, .04), 'iron', 0, rot=(-i / 24 * TAU, 0, 0)) for i in range(24)]
        p.lathe((.012, 0, 0), (1, 0, 0), [(0, .4), (.021, .38), (.024, 0)], ('cast', 'cast', 'red', 'gold')[k], 20)
        if k in (2, 3): [p.lathe((.0121, math.cos(a) * r, math.sin(a) * r), (1, 0, 0), [(0, .024), (.0006, 0)], 'dark', 7) for i in range(12) for r, a in ((.55 + (i % 3) * .06, i / 12 * TAU), (.72 + (i % 3) * .08, i / 12 * TAU + .16))]
        if k == 3: [p.grid(3, 1, lambda i, j, a=q / 8 * TAU: (.0125, math.cos(a + i * .1 + j * .03) * lerp(.48, .94, i / 3), math.sin(a + i * .1 + j * .03) * lerp(.48, .94, i / 3)), 'dark') for q in range(8)]


def nitrous():
    p = Part('bottle')  # lies along x, valve at +x
    p.lathe((-.24, 0, 0), (1, 0, 0), [(0, 0), (.004, .05), (.02, .075), (.05, .088), (.36, .088), (.4, .078), (.425, .05), (.435, .028), (.45, .028), (.45, 0)], 'blue', 26); p.lathe((.21, 0, 0), (1, 0, 0), [(0, 0), (0, .022), (.03, .022), (.035, .014), (.06, .014), (.06, 0)], 'brass', 12); p.lathe((.25, .012, 0), (0, 1, 0), [(0, 0), (0, .012), (.02, .012), (.02, .03), (.032, .03), (.032, 0)], 'black', 12)
    for x in (-.14, .08): p.ring((x, 0, 0), (1, 0, 0), .087, .094, .026, 'chrome', 26); p.box((x + .013, -.09, 0), (.03, .03, .17), 'alu', .004)
    p.push(-.02, .089, .0); p.push(0, 0, 0, -math.pi / 2); p.push(0, 0, 0, 0, 0, math.pi); p.text('NITROUS', .055, 'white', .001); p.pop(); p.pop(); p.pop(); p.cyl((.24, .0, .012), (.24, .0, .04), .018, 'white', 14); p.anchor('out', .27, 0, 0)
    p = Part('solenoid'); [(p.box((x, 0, 0), (.036, .03, .04), 'alu', .004), p.cyl((x, .015, 0), (x, .06, 0), .017, c, 14), p.sweep([(x, 0, .02), (x, .0, .06), (0, -.02, .12)], .005, 'steel', 6)) for x, c in ((-.03, 'blue'), (.03, 'red'))]
    p = Part('nozzle'); p.lathe((0, 0, 0), (0, 1, 0), [(0, 0), (0, .012), (.02, .012), (.03, .006), (.045, .006), (.045, 0)], 'brass', 10)


def bay():
    p = Part('radiator'); [p.box((0, -.17 + i * .017, 0), (.56, .008, .03), 'iron', 0) for i in range(21)]; p.box((0, 0, -.006), (.56, .35, .016), 'dark', 0); [p.box((0, s * .19, 0), (.6, .04, .05), 'black', .01, 2) for s in (1, -1)]; [p.box((s * .29, 0, 0), (.02, .36, .036), 'black', .004) for s in (1, -1)]; cy = (.15, .22, .05); p.cyl((.18, .205, 0), (.18, .235, 0), .022, 'black', 14); p.anchor('hose', -.2, .15, -.03)
    p.lathe((0, 0, -.03), (0, 0, -1), [(0, .19), (.05, .165), (.05, .155), (0, .18)], 'black', 28); [p.box((math.cos(a) * .1, math.sin(a) * .1, -.075), (.2, .012, .008), 'black', .002, rot=(0, 0, a)) for a in (.5, .5 + TAU / 3, .5 + TAU * 2 / 3)]; p.cyl((0, 0, -.05), (0, 0, -.1), .04, 'black', 16)
    p = Part('fan'); p.cyl((0, 0, -.012), (0, 0, .012), .036, 'black', 16)
    for i in range(7): a = i / 7 * TAU; p.grid(3, 2, lambda u, v: (lambda r, t: (math.cos(a + t) * r, math.sin(a + t) * r, (v - 1) * .012))(lerp(.03, .148, u / 3), (v - 1) * .16), 'black', solid=.003)
    p = Part('battery'); p.box((0, 0, 0), (.24, .17, .17), 'black', .006, 2); p.box((0, .09, 0), (.236, .02, .166), 'gloss', .004); p.box((0, .0, .086), (.17, .09, .003), 'yellow', .001); [(p.cyl((s * .085, .098, .045), (s * .085, .12, .045), .012, 'steel', 10), p.box((s * .085, .115, .03), (.03, .016, .06), 'red' if s > 0 else 'black', .004)) for s in (1, -1)]; p.sweep([(.085, .115, .0), (.085, .13, -.06), (.05, .08, -.14), (.05, -.02, -.18)], .009, 'red', 8); p.box((0, .104, -.0), (.03, .008, .2), 'steel', .002)
    p = Part('battery_1'); p.box((0, -.02, 0), (.15, .11, .08), 'gloss', .006, 2); p.push(0, -.02, .041); p.text('LITHIUM', .026, 'green'); p.pop(); [p.cyl((s * .05, .035, 0), (s * .05, .055, 0), .008, 'brass', 8) for s in (1, -1)]
    p = Part('booster'); p.lathe((0, 0, 0), (0, 0, 1), [(0, 0), (0, .09), (.02, .11), (.06, .115), (.066, .118), (.072, .115), (.1, .09), (.12, .04), (.12, 0)], 'black', 26); p.cyl((0, 0, .11), (0, 0, .26), .024, 'cast', 14); p.box((0, .05, .19), (.06, .06, .12), 'white', .012, 2); p.cyl((0, .08, .19), (0, .1, .19), .024, 'yellow', 14); [p.sweep([(.02, 0, z), (.05, .0, z), (.08, -.05, z + .02), (.09, -.2, z)], .004, 'brass', 6) for z in (.16, .22)]
    p = Part('fuses'); p.box((0, 0, 0), (.16, .09, .2), 'black', .01, 2); p.box((0, .05, 0), (.15, .016, .19), 'gloss', .006, 2); p.sweep([(0, -.02, .1), (0, -.03, .16), (.04, -.06, .24)], .014, 'rubber', 8)
    p = Part('filter'); p.lathe((0, 0, 0), (0, 0, 1), [(0, 0), (0, .045), (.02, .047), (.022, .075)] + [q for i in range(8) for q in ((.03 + i * .016, .078 - i * .003), (.038 + i * .016, .07 - i * .003))] + [(.16, .055), (.17, .05), (.17, 0)], 'red', 24); p.lathe((0, 0, .158), (0, 0, 1), [(0, .054), (.012, .056), (.016, .048), (.018, 0)], 'chrome', 20); p.ring((0, 0, .004), (0, 0, 1), .045, .051, .012, 'steel', 18)
    p = Part('airbox'); p.box((0, 0, 0), (.2, .13, .24), 'black', .016, 2, top=.92); p.box((0, .012, 0), (.21, .012, .25), 'black', .003); [p.box((0, .068, z), (.13, .006, .01), 'black', .002) for z in (-.06, -.03, 0, .03, .06)]; [p.box((s * .103, .012, z), (.008, .04, .014), 'steel', .001) for s in (1, -1) for z in (-.07, .07)]
    p = Part('tower'); p.lathe((0, -.16, 0), (0, 1, 0), [(0, .13), (.12, .1), (.155, .092), (.16, .06), (.16, 0)], 'paint', 22); p.lathe((0, 0, 0), (0, 1, 0), [(0, .058), (.012, .05), (.02, .03), (.02, 0)], 'rubber', 18); [p.bolt((math.cos(a) * .073, 0, math.sin(a) * .073), (0, 1, 0), .008) for a in (.3, .3 + TAU / 3, .3 + TAU * 2 / 3)]
    p = Part('brace')  # strut brace of length 1 along x, stretched in the game
    p.cyl((-.5, .02, 0), (.5, .02, 0), .016, 'accent', 14); [p.ring((s * .5, .0, 0), (0, 1, 0), .045, .085, .006, 'alu', 20) for s in (1, -1)]
    p = Part('washer'); p.box((0, 0, 0), (.12, .16, .16), 'white', .02, 3); p.cyl((0, .07, .03), (0, .12, .03), .022, 'white', 12); p.cyl((0, .12, .03), (0, .135, .03), .028, 'blue', 14)
    p = Part('tank'); p.lathe((0, -.05, 0), (0, 1, 0), [(0, 0), (.006, .05), (.03, .068), (.075, .068), (.098, .05), (.104, .02), (.104, 0)], 'white', 20); p.cyl((0, .05, 0), (0, .08, 0), .026, 'black', 14)


def boot():
    p = Part('spare'); p.lathe((0, -.075, 0), (0, 1, 0), [(0, .2), (0, .27), (.02, .3), (.13, .3), (.15, .27), (.15, .2)], 'rubber', 32); p.lathe((0, -.06, 0), (0, 1, 0), [(.1, 0), (.1, .07), (.04, .09), (.03, .15), (.08, .185), (.13, .2), (.13, .215)], 'steel', 32); [p.lathe((math.cos(a) * .13, -.015, math.sin(a) * .13), (0, 1, 0), [(0, .02), (.001, 0)], 'dark', 8) for a in [i / 8 * TAU for i in range(8)]]; p.lathe((0, .04, 0), (0, 1, 0), [(0, .03), (.02, .03), (.024, 0)], 'black', 10)
    p = Part('sub'); p.box((0, 0, 0), (.62, .3, .3), 'cloth', .012, 2); [(p.ring((x, 0, .15), (0, 0, 1), .1, .122, .012, 'chrome', 28), p.lathe((x, 0, .158), (0, 0, 1), [(0, .1), (.008, .09), (0, .075), (-.03, .035), (-.03, 0)], 'black', 28), p.lathe((x, 0, .128), (0, 0, 1), [(0, .035), (.008, .02), (.01, 0)], 'accent', 16)) for x in (-.15, .15)]
    p = Part('amp'); p.box((0, 0, 0), (.32, .05, .2), 'alu', .005, 2); [p.box((lerp(-.14, .14, i / 9), .03, 0), (.006, .012, .19), 'alu', .001) for i in range(10)]; p.push(0, .0372, 0, -math.pi / 2); p.text('AFTERHOURS', .035, 'red'); p.pop()
    p = Part('tools'); p.box((0, 0, 0), (.36, .13, .16), 'red', .01, 2); p.box((0, .07, 0), (.35, .02, .15), 'red', .006, 2); p.sweep([(-.08, .08, 0), (-.07, .12, 0), (.07, .12, 0), (.08, .08, 0)], .008, 'black', 8); [p.box((s * .1, .05, .082), (.03, .04, .006), 'chrome', .002) for s in (1, -1)]
    p = Part('jack'); p.box((0, -.03, 0), (.3, .04, .12), 'red', .006, 2); p.cyl((0, -.01, 0), (0, .08, 0), .02, 'steel', 12); p.cyl((0, .08, 0), (0, .09, 0), .034, 'black', 14); p.cyl((.12, 0, 0), (.4, .06, 0), .01, 'steel', 8); [p.cyl((x, -.05, z - .01), (x, -.05, z + .01), .024, 'iron', 12) for x in (-.12, .12) for z in (-.06, .06)]
    p = Part('parcel'); p.box((0, 0, 0), (.4, .28, .32), 'copper', .004); p.box((0, 0, 0), (.055, .284, .324), 'yellow', .001); p.push(.1, .142, .06, -math.pi / 2); p.box((0, 0, 0), (.13, .09, .002), 'white', 0); [p.box((lerp(-.05, .05, i / 9), .012, .0014), (.003 + (i * 7 % 3) * .002, .04, .001), 'dark', 0) for i in range(10)]; p.pop()
    for k in range(2):  # front seats: cushion at the origin
        p = Part(f'seat_{k}')
        if k == 0:
            p.box((0, 0, 0), (.44, .13, .48), 'cloth', .04, 3); p.both(lambda s: p.box((s * .19, .035, .0), (.09, .13, .46), 'cloth2', .035, 3)); p.push(0, .33, -.26, -.22); p.box((0, 0, 0), (.42, .62, .12), 'cloth', .045, 3, top=.86); p.both(lambda s: p.box((s * .18, -.02, .03), (.08, .5, .13), 'cloth2', .035, 3)); [p.cyl((s * .05, .3, 0), (s * .05, .38, 0), .007, 'chrome', 8) for s in (1, -1)]; p.box((0, .42, .0), (.25, .15, .09), 'cloth', .035, 3); p.pop()
        else:
            prof = [(.17, .26), (.07, .22), (.03, .06), (.05, -.1), (.13, -.2), (.35, -.27), (.6, -.33), (.78, -.38), (.9, -.4)]
            def shell(i, j):
                u = i / 12 * 2 - 1; y, z = prof[j]; back = smooth_(j); wd = lerp(.23, .25, back) if j < 6 else lerp(.25, .14, (j - 5) / 3); e = max(0, abs(u) - .62) / .38; lift = e ** 1.3 * (.13 if j < 7 else .06); return (u * wd, y + lift * (1 - back) * .9, z + lift * back * 1.25)
            smooth_ = lambda j: max(0, min(1, (j - 2) / 3)); p.push(0, -.1, 0); p.grid(12, 8, shell, 'carbon', solid=.014); p.both(lambda s: p.sweep([(s * .09, .74, -.34), (s * .085, .5, -.24), (s * .07, .2, -.13), (s * .02, .1, .02)], .02, 'red', 6, 4, flat=.25)); p.box((0, .1, .03), (.07, .02, .06), 'chrome', .008); p.box((0, .09, .08), (.3, .05, .26), 'cloth', .02, 2); p.box((0, .4, -.24), (.28, .4, .04), 'cloth', .018, 2); p.pop()
    p = Part('card')  # inner door panel in a unit square: x inwards in metres, y 0..1 up, z -1..0 back
    p.box((.012, .5, -.5), (.022, .94, .95), 'cloth', .01, 2); p.box((.03, .5, -.5), (.02, .16, .8), 'cloth2', .012, 2); p.box((.055, .47, -.56), (.06, .06, .46), 'black', .015, 2); p.push(.03, .2, -.25, 0, math.pi / 2); p.pop(); p.grid(20, 2, lambda i, j: (.026 + .004 * (j < 2), .2 + math.cos(i / 20 * TAU) * (.13, .11, .0)[j], -.24 + math.sin(i / 20 * TAU) * (.095, .08, .0)[j]), 'black'); p.box((.04, .1, -.62), (.05, .12, .5), 'black', .012, 2); p.box((.035, .74, -.3), (.018, .035, .1), 'chrome', .006, 2); p.box((.03, .95, -.5), (.03, .05, .92), 'black', .01, 2)


def scooter():
    p = Part('pack')  # battery pack of the scooter, centred, long side along z
    for i in range(10):
        for s in (-1.5, -.5, .5, 1.5): p.cyl((s * .021, -.0, -.2 + i * .0395), (s * .021, 0, -.2 + i * .0395 + .034), .0095, 'blue' if i % 2 else 'green', 8)
    p.box((0, -.013, 0), (.1, .004, .42), 'gold', .001); [p.box((s * .052, 0, 0), (.003, .028, .42), 'black', .001) for s in (1, -1)]; p.box((0, .012, .17), (.07, .006, .06), 'green', .001); p.sweep([(.02, .01, .2), (.02, .012, .25), (0, .015, .3)], .005, 'red', 6); p.sweep([(-.02, .01, .2), (-.02, .012, .25), (0, .01, .3)], .005, 'black', 6)
    p = Part('stator'); [p.box((0, math.cos(i / 18 * TAU) * .044, math.sin(i / 18 * TAU) * .044), (.03, .022, .009), 'copper', .003, rot=(-i / 18 * TAU, 0, 0)) for i in range(18)]; p.cyl((-.016, 0, 0), (.016, 0, 0), .032, 'steel', 20); p.cyl((-.05, 0, 0), (.05, 0, 0), .007, 'chrome', 10); p.ring((-.018, 0, 0), (1, 0, 0), .058, .064, .036, 'iron', 30)


def build():
    turbo(0, .05, 'alu', 'cast', 'iron', False); turbo(1, .056, 'chrome', 'blue', 'iron', False); turbo(2, .074, 'chrome', 'cast', 'burnt', True); turbo(3, .098, 'gold', 'blue', 'burnt', True)
    p = Part('spinner'); wheel(p, .1, 11, 'chrome'); valve(0, 'black', 'black'); valve(1, 'alu', 'alu'); valve(2, 'blue', 'chrome', .008); valve(3, 'gloss', 'red'); valve(4, 'red', 'gold', .004, True); valve(5, 'purple', 'gold', .018)
    cooler(0, .46, .13, .055, 'cast'); cooler(1, .6, .17, .062, 'alu'); cooler(2, .7, .22, .075, 'alu'); cooler(3, .8, .27, .09, 'alu'); [muffler(k) for k in range(4)]; ecu(); gearbox(); drive(); suspension(); brakes(); nitrous(); bay(); boot(); scooter()
