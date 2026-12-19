from PIL import Image
from pathlib import Path
import numpy as np, os
tools = Path(__file__).resolve().parent
root = tools.parent / 'app/src/main/assets/data/fgimage/default'
out = tools / 'legacy_portrait'
out.mkdir(exist_ok=True)
themes={'n':'controller_n_off.png','r1':'controller_r_0001.png','r3':'controller_r_0003.png','b':'controller_b_0001.png','w':'controller_w_0001.png'}
for th,fn in themes.items():
    a=np.array(Image.open(os.path.join(root,fn)).convert('RGB'))
    # REAL prison-bar background: original controller area between the bright top accent bar and first button row (y=118..142), x=18..337.
    strip=a[118:143,18:338,:]
    # Mirror-tile vertically to a tall texture so the vertical bars stay natural when stretched over the panel.
    rows=[strip]
    for i in range(12):
        rows.append(strip[::-1] if i%2==0 else strip)
    tex=np.vstack(rows)
    for tag in ('top','bottom'):
        Image.fromarray(tex).save(os.path.join(out,'panel_%s_%s.png'%(tag,th)))
    print(th,'texture',tex.shape,'mean',tex.mean(axis=(0,1)).round(1).tolist(),'std',tex.std(axis=(0,1)).round(1).tolist())