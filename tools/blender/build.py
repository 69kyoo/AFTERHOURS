"""Models every tuning part, engine and mechanical part of the game and writes client/src/car/parts.bin.
Run: blender --background --factory-startup --python tools/blender/build.py  (add "-- sheet DIR" for preview pictures)"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, kit, engines, mech, body
kit.setup(); engines.build(); mech.build(); body.build(); args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'client', 'src', 'car', 'parts.bin'); kit.export(out)
if args and args[0] == 'sheet':
    import sheet; sheet.render(args[1], args[2:])
