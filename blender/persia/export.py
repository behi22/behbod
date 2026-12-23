"""Builds the two wall pieces in plain Python, in full and lighter for phones, and leaves them for Blender to light:
python blender/persia/export.py [sun] [frame]"""
import os, sys
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, HERE)
import numpy as np
from persia import frame, tile

OUT = f'{HERE}/build/persia'

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name in sys.argv[1:] or ['sun', 'frame']:
        for kind, fine in ((name, True), (f'{name}-phone', False)):
            P = {'sun': tile, 'frame': frame}[name].build(fine)
            np.savez(f'{OUT}/{kind}.npz', part=np.concatenate([np.full(len(p['V']), i) for i, p in enumerate(P.parts)]), names=np.array([p['name'] for p in P.parts]), **P.arrays())
            print(kind, sum(len(p['V']) for p in P.parts), 'corners', P.triangles, 'triangles', flush=True)
