"""Driver: blender -b --factory-startup -P render.py -- <type> <variant> [--preview] [--samples N]

Builds scenes/<type>.py build(v) and renders to assets/news/<type>-<v>.jpg
(or assets/bg/<name>.jpg for type 'bg').
Menu art: type 'art_<scene>' with variant = output name, e.g.
  render.py -- art_tunnel banner-career  ->  assets/art/banner-career.jpg
"""
import sys, os, importlib, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, 'scenes'))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
typ = argv[0]
var = argv[1]
preview = '--preview' in argv
samples = None
if '--samples' in argv:
    samples = int(argv[argv.index('--samples') + 1])

import lib
t0 = time.time()
mod = importlib.import_module(typ)
if typ == 'bg':
    cfg = mod.build(var)
    out = os.path.join(ROOT, 'assets', 'bg', '%s.jpg' % var)
    q, mx = 75, 300
elif typ.startswith('art_'):
    cfg = mod.build(var)
    out = os.path.join(ROOT, 'assets', 'art', '%s.jpg' % var)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    q, mx = 88, 250
else:
    cfg = mod.build(int(var))
    out = os.path.join(ROOT, 'assets', 'news', '%s-%s.jpg' % (typ, var))
    q, mx = 82, 120
import bpy
sc = bpy.context.scene
if samples:
    sc.cycles.samples = samples
if preview:
    sc.render.resolution_percentage = 50
    sc.cycles.samples = min(sc.cycles.samples, 24)
    out = os.path.join(os.environ.get('PREVIEW_DIR', '/tmp'), os.path.basename(out))
    os.makedirs(os.path.dirname(out), exist_ok=True)
lib.finish_render(out, q, mx)
print('DONE %s %s %.1fs' % (typ, var, time.time() - t0))
