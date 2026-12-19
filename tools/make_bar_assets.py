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
    im.crop((0,0,338,100)).save(os.path.join(out,'ffplate_%s.png'%th))
    im.crop((0,980,338,1080)).save(os.path.join(out,'botleft_%s.png'%th))
    im.crop((1102,980,1440,1080)).save(os.path.join(out,'botright_%s.png'%th))
    print(th,'bar assets done')