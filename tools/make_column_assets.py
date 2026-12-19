from PIL import Image
from pathlib import Path
import os
tools = Path(__file__).resolve().parent
root = tools.parent / 'app/src/main/assets/data/fgimage/default'
out = tools / 'legacy_portrait'
out.mkdir(exist_ok=True)
themes={'n':'controller_n_off.png','r1':'controller_r_0001.png','r3':'controller_r_0003.png','b':'controller_b_0001.png','w':'controller_w_0001.png'}
for th,fn in themes.items():
    im=Image.open(os.path.join(root,fn)).convert('RGB')
    # top endpoint of a 10-slot column (above first slot): y=80..143, x=18..326
    im.crop((18,80,326,143)).save(os.path.join(out,'cap_top_%s.png'%th))
    # bottom endpoint below the 10th slot: y=968..1003
    im.crop((18,968,326,1003)).save(os.path.join(out,'cap_bottom_%s.png'%th))
    # original empty slot (right column 10th slot is blank in the source controller): x=1120..1428, y=899..968
    im.crop((1120,899,1428,968)).save(os.path.join(out,'blank_%s.png'%th))
    print(th,'done')