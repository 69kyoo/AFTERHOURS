"""Preview pictures of the parts, a grid per group, rendered with Workbench so it takes seconds."""
import bpy, math, os
from mathutils import Vector


def render(folder, want=()):
    os.makedirs(folder, exist_ok=True); sc = bpy.context.scene; sc.render.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_cavity = True; sh.show_specular_highlight = True; sc.render.resolution_x, sc.render.resolution_y = 1500, 950
    sc.world = bpy.data.worlds.new('w'); sh.background_type = 'VIEWPORT'; sh.background_color = (.16, .16, .2); cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; objs = [o for o in bpy.data.objects if o.type == 'MESH']; groups = {}
    for o in objs: groups.setdefault(o.name.split('_')[0], []).append(o); o.hide_render = True
    for name, l in groups.items():
        if want and name not in want: continue
        n = math.ceil(math.sqrt(len(l) * 1.4)); size = max(max(o.dimensions) for o in l) * 1.12
        for i, o in enumerate(l): c = sum((o.matrix_world @ Vector(v) for v in o.bound_box), Vector()) / 8; o.location = Vector(((i % n) * size, 0, -(i // n) * size * .8)) - (c - o.location); o.hide_render = False
        rows = math.ceil(len(l) / n); mid = Vector(((n - 1) * size / 2, 0, -(rows - 1) * size * .4)); d = Vector((.55, -1, .5)).normalized(); cam.location = mid + d * 30; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); cam.data.ortho_scale = max(n * size * 1.05, rows * size * 1.45) * 1.02; cam.data.clip_end = 100
        sc.render.filepath = os.path.join(folder, name + '.png'); bpy.ops.render.render(write_still=True)
        for o in l: o.hide_render = True
