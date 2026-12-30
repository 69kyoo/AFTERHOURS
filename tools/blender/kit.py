"""Modelling helpers for the part library. Everything is in the game's axes: x left, y up, z forward, metres."""
import bmesh, bpy, gzip, json, math, struct
from mathutils import Matrix, Vector

# name: colour, gloss. "paint", "accent" and "hot" get their colour in the game.
MATS = {
    'paint': ('#ffffff', 1), 'accent': ('#ffffff', .85), 'hot': ('#5a4650', .7), 'alu': ('#b4b9c3', .78), 'cast': ('#868b94', .42), 'steel': ('#9ca2ac', .9), 'chrome': ('#e6eaf2', 1),
    'iron': ('#3b3e45', .4), 'burnt': ('#6d5273', .85), 'black': ('#17181c', .4), 'gloss': ('#0d0e12', .95), 'rubber': ('#0c0c0f', .14), 'dark': ('#050507', .02), 'carbon': ('#1c1e24', .92),
    'red': ('#b5141f', .8), 'blue': ('#1f49c4', .82), 'gold': ('#d59a2c', .95), 'brass': ('#b98d42', .8), 'copper': ('#b4643a', .8), 'yellow': ('#e6b50e', .7), 'white': ('#e8eaee', .6), 'green': ('#1d6b3a', .5), 'purple': ('#6a2bd0', .9), 'cloth': ('#2a2a33', .1), 'cloth2': ('#8c1a2c', .15),
}
NAMES = list(MATS)
PARTS = {}
TAU = math.tau


def lerp(a, b, t): return a + (b - a) * t
def smooth(a, b, x):
    t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t)


class Part:
    def __init__(self, name):
        self.name, self.bm, self.at, self.stack, self.flat = name, bmesh.new(), {}, [Matrix()], []
        PARTS[name] = self

    # --- placing ---------------------------------------------------------------------------------------------
    def push(self, x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1):
        r = Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(rz, 4, 'Z')
        self.stack.append(self.stack[-1] @ Matrix.Translation((x, y, z)) @ r @ Matrix.Scale(s, 4)); return self
    def pop(self): self.stack.pop()
    def anchor(self, key, x, y, z): self.at[key] = [round(v, 4) for v in self.stack[-1] @ Vector((x, y, z))]

    def add(self, bm, mat, bevel=0, seg=1, angle=.6):
        if bevel:
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            e = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > angle]
            bmesh.ops.bevel(bm, geom=e, offset=bevel, offset_type='OFFSET', segments=seg, profile=.5, affect='EDGES', clamp_overlap=True, material=-1)
        bmesh.ops.transform(bm, matrix=self.stack[-1], verts=bm.verts)
        for f in bm.faces: f.material_index = NAMES.index(mat)
        me = bpy.data.meshes.new('t'); bm.to_mesh(me); self.bm.from_mesh(me); bpy.data.meshes.remove(me); bm.free()

    # --- solids ------------------------------------------------------------------------------------------------
    def box(self, c, d, mat, bevel=.004, seg=1, rot=(0, 0, 0), top=1):
        """Box from its centre and size. `top` narrows the upper face."""
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts: k = top if v.co.y > 0 else 1; v.co = Vector((v.co.x * d[0] * k, v.co.y * d[1], v.co.z * d[2] * k))
        bmesh.ops.transform(bm, matrix=Matrix.Translation(c) @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X') @ Matrix.Rotation(rot[2], 4, 'Z'), verts=bm.verts)
        self.add(bm, mat, min(bevel, min(d) * .45) if min(d) > .0095 else 0, seg)

    def grid(self, nu, nv, f, mat, wrap=False, solid=0):
        """Sheet from f(i, j). `solid` gives it a thickness."""
        bm = bmesh.new(); V = [[bm.verts.new(f(i, j)) for i in range(nu + (0 if wrap else 1))] for j in range(nv + 1)]
        for j in range(nv):
            for i in range(nu):
                k = (i + 1) % nu if wrap else i + 1; q = [V[j][i], V[j][k], V[j + 1][k], V[j + 1][i]]
                try: bm.faces.new(q)
                except ValueError: pass
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        if solid: bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=solid)
        self.add(bm, mat)

    def prism(self, poly, depth, mat, bevel=.003, seg=1):
        """Outline in local x, y pushed out along local z."""
        bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x, y, 0)) for x, y in poly])
        r = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, vec=(0, 0, depth), verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)]); self.add(bm, mat, bevel, seg)

    def lathe(self, a, d, prof, mat, seg=16, turn=0):
        """Profile of (distance along the axis, radius), spun round the axis from `a` along `d`."""
        d = Vector(d).normalized(); u = (Vector((0, 1, 0)) if abs(d.y) < .9 else Vector((1, 0, 0))).cross(d).normalized(); w = d.cross(u); a = Vector(a); bm = bmesh.new(); R = []
        for t, r in prof: R.append([bm.verts.new(a + d * t + (u * math.cos(i / seg * TAU + turn) + w * math.sin(i / seg * TAU + turn)) * r) for i in range(seg)] if r > 1e-6 else [bm.verts.new(a + d * t)] * seg)
        for p, q in zip(R, R[1:]):
            for i in range(seg):
                v = []; [v.append(x) for x in (p[i], p[(i + 1) % seg], q[(i + 1) % seg], q[i]) if x not in v]
                if len(v) > 2: bm.faces.new(v)
        self.add(bm, mat)

    def cyl(self, a, b, r, mat, seg=16, r2=None, ch=.003):
        """Rod with chamfered ends."""
        a, b = Vector(a), Vector(b); L = (b - a).length; r2 = r if r2 is None else r2; ch = min(ch, L * .4, r * .4, r2 * .4); self.lathe(a, b - a, [(0, 0), (0, r - ch), (ch, r), (L - ch, r2), (L, r2 - ch), (L, 0)], mat, seg)

    def ring(self, a, d, r0, r1, th, mat, seg=20, ch=.002):
        self.lathe(a, d, [(0, r0), (0, r1 - ch), (ch, r1), (th - ch, r1), (th, r1 - ch), (th, r0), (0, r0)], mat, seg)

    def bolt(self, p, d, r=.006, mat='steel'): self.lathe(p, d, [(0, r * 1.15), (r * 1.1, r), (r * 1.1, 0)], mat, 6)

    def flange(self, p, d, r, mat='steel', th=.01, n=4):
        d = Vector(d).normalized(); self.cyl(Vector(p), Vector(p) + d * th, r, mat, 20); u = (Vector((0, 1, 0)) if abs(d.y) < .9 else Vector((1, 0, 0))).cross(d).normalized(); w = d.cross(u)
        for i in range(n): t = (i + .5) / n * TAU; self.bolt(Vector(p) + d * th + (u * math.cos(t) + w * math.sin(t)) * r * .8, d, r * .1)

    def sweep(self, pts, r, mat, seg=10, n=6, caps=True, flat=1):
        """Pipe through the points, rounded where it turns. `r` is one radius or one per point."""
        P = [Vector(p) for p in pts]; rr = r if isinstance(r, (list, tuple)) else [r] * len(P); C, Rr = [], []
        for i in range(len(P) - 1):
            p0, p1, p2, p3 = P[max(0, i - 1)], P[i], P[i + 1], P[min(len(P) - 1, i + 2)]
            for k in range(n + (i == len(P) - 2)):
                t = k / n; C.append(.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3)); Rr.append(lerp(rr[i], rr[i + 1], t))
        bm = bmesh.new(); T = (C[1] - C[0]).normalized(); u = (Vector((0, 1, 0)) if abs(T.y) < .9 else Vector((1, 0, 0))).cross(T).normalized(); rings = []
        for i, c in enumerate(C):
            T = (C[min(i + 1, len(C) - 1)] - C[max(i - 1, 0)]).normalized(); u = (u - T * u.dot(T)).normalized(); w = T.cross(u); rings.append([bm.verts.new(c + (u * math.cos(k / seg * TAU) + w * math.sin(k / seg * TAU) * flat) * Rr[i]) for k in range(seg)])
        for a, b in zip(rings, rings[1:]):
            for k in range(seg): bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
        if caps: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
        self.add(bm, mat)

    def clamp(self, p, d, r): d = Vector(d).normalized(); self.ring(Vector(p) - d * .006, d, r * .98, r * 1.08, .012, 'steel', 14)

    def volute(self, c, d, R, r0, r1, mat, exit=.08, seg=10, n=26, turn=0, hand=1):
        """Snail housing round the axis `d`: a pipe that grows while it goes once round and leaves in a straight line. Returns where it ends and which way it points."""
        d = Vector(d).normalized(); u = (Vector((0, 1, 0)) if abs(d.y) < .9 else Vector((1, 0, 0))).cross(d).normalized(); w = d.cross(u); pts, rr = [], []
        for i in range(n + 1): k = i / n; t = turn + hand * k * TAU * .97; r = lerp(r0, r1, k); q = R + r * .75; pts.append(Vector(c) + (u * math.cos(t) + w * math.sin(t)) * q); rr.append(r)
        T = (pts[-1] - pts[-2]).normalized(); pts.append(pts[-1] + T * exit); rr.append(r1); self.sweep(pts, rr, mat, seg, 1); return pts[-1], T

    def coil(self, c, R, h, turns, r, mat, seg=6): self.sweep([(c[0] + math.cos(i / 10 * TAU) * R, c[1] + h * i / (turns * 10), c[2] + math.sin(i / 10 * TAU) * R) for i in range(int(turns * 10) + 1)], r, mat, seg, 1)

    def text(self, s, size, mat, depth=.002):
        """Raised lettering in the local x, y plane, centred, facing local z. The current placement is used."""
        cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.size = size; cu.resolution_u = 1; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; o = bpy.data.objects.new('t', cu); bpy.context.collection.objects.link(o)
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bm = bmesh.new(); bm.from_mesh(me); bpy.data.objects.remove(o); bpy.data.meshes.remove(me); bmesh.ops.triangulate(bm, faces=bm.faces); bmesh.ops.translate(bm, vec=(0, 0, depth), verts=bm.verts); self.flat.append(len(self.bm.verts)); self.add(bm, mat); self.flat.append(len(self.bm.verts))

    def both(self, f):
        """Runs a model step for the left and the right side."""
        for s in (1, -1): f(s)


def export(path, blend=None):
    """One file: a JSON index, then per part positions (int16), normals (int8), material numbers and triangles (uint16), all gzipped."""
    head, blob, tris = {}, bytearray(), 0
    def put(a): d = [(a[i] - (a[i - 1] if i else 0)) & 65535 for i in range(len(a))]; blob.extend(x & 255 for x in d); blob.extend(x >> 8 for x in d)
    for name, p in PARTS.items():
        keep = [range(a, b) for a, b in zip(p.flat[::2], p.flat[1::2])]; p.bm.verts.index_update(); bmesh.ops.recalc_face_normals(p.bm, faces=[f for f in p.bm.faces if not any(f.verts[0].index in k for k in keep)]); me = bpy.data.meshes.new(name); p.bm.to_mesh(me); p.bm.free()
        for m in NAMES: me.materials.append(bpy.data.materials.get(m))
        me.set_sharp_from_angle(angle=math.radians(38)); me.calc_loop_triangles(); o = bpy.data.objects.new(name, me); o.rotation_euler = (math.pi / 2, 0, 0); bpy.context.collection.objects.link(o)
        lo = [min(v.co[k] for v in me.vertices) for k in range(3)]; hi = [max(v.co[k] for v in me.vertices) for k in range(3)]; sc = [max(1e-6, hi[k] - lo[k]) for k in range(3)]; seen, V, I = {}, [], []
        for t in me.loop_triangles:
            for l in t.loops:
                n = me.corner_normals[l].vector; co = me.vertices[me.loops[l].vertex_index].co; key = (*[round((co[k] - lo[k]) / sc[k] * 65535) for k in range(3)], *[max(-127, min(127, round(n[k] * 127))) for k in range(3)], t.material_index)
                if key not in seen: seen[key] = len(V); V.append(key)
                I.append(seen[key])
        assert len(V) < 65536, name
        head[name] = {'o': len(blob), 'v': len(V), 'i': len(I), 'lo': [round(x, 5) for x in lo], 'sc': [round(x, 5) for x in sc], **({'at': p.at} if p.at else {})}
        # Each number is written as the difference from the one before it, low bytes and high bytes apart: that packs to less than half.
        for k in range(3): put([v[k] for v in V])
        for k in (3, 4, 5): blob += bytes((V[i][k] - (V[i - 1][k] if i else 0)) & 255 for i in range(len(V)))
        blob += bytes(v[6] for v in V); put(I); tris += len(I) // 3
    j = json.dumps({'mats': [[k, *MATS[k]] for k in NAMES], 'parts': head}, separators=(',', ':')).encode(); 
    raw = struct.pack('<4sI', b'AHP1', len(j)) + j + bytes(blob); z = gzip.compress(raw, 9, mtime=0)
    with open(path, 'wb') as f: f.write(z)
    print(f'PARTS {len(PARTS)} parts, {tris} triangles, {len(raw) / 1024:.0f} kB, {len(z) / 1024:.0f} kB packed')


def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for n, (h, g) in MATS.items():
        m = bpy.data.materials.new(n); c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; lin = [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]; m.diffuse_color = (*lin, 1); m.use_nodes = True
        b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*lin, 1); b.inputs['Roughness'].default_value = 1 - g * .8; b.inputs['Metallic'].default_value = .8 if n in ('alu', 'cast', 'steel', 'chrome', 'iron', 'burnt', 'gold', 'brass', 'copper') else 0
