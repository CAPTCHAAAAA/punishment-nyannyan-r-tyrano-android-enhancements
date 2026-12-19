from PIL import Image
from pathlib import Path
import os, sys
from portrait_grid import key_top
tools = Path(__file__).resolve().parent
root = tools.parent / 'app/src/main/assets/data/fgimage/default'
out = tools / 'legacy_portrait'
out.mkdir(exist_ok=True)
themes = {
 'n':  ('controller_n_off.png','controller_n_on.png', {'play':4,'mode':3,'trans':1,'title':1,'grid_r':9,'grid_l':10}),
 'r1': ('controller_r_0001.png','controller_r_0002.png', {'play':4,'mode':3,'trans':1,'title':1,'grid_r':10,'grid_l':10}),
 'r3': ('controller_r_0003.png','controller_r_0004.png', {'play':4,'mode':3,'trans':1,'title':1,'grid_r':7,'grid_l':10}),
 'b':  ('controller_b_0001.png','controller_b_0002.png', {'play':4,'mode':3,'trans':1,'title':1,'grid_r':3,'grid_l':10}),
 'w':  ('controller_w_0001.png','controller_w_0002.png', {'play':3,'trans':1,'title':1}),
}
def rects(theme, kind, n):
    for i in range(n):
        if kind == 'play': yield i, (47+70*i, 29, 50, 50)
        elif kind == 'mode': yield i, (46+91*i, 1011, 64, 26)
        elif kind == 'trans': yield i, (1136, 1013, 64, 26)
        elif kind == 'title': yield i, (1316, 1013, 64, 26)
        elif kind == 'grid_r': yield i, (1120, key_top(theme, i), 308, 69)
        elif kind == 'grid_l': yield i, (18, key_top(theme, i), 308, 69)
total = 0
for th, (off_name, on_name, kinds) in themes.items():
    off = Image.open(os.path.join(root, off_name)).convert('RGBA')
    on = Image.open(os.path.join(root, on_name)).convert('RGBA')
    for kind, n in kinds.items():
        for i, box in rects(th, kind, n):
            x,y,w,h = box; bb=(x,y,x+w,y+h)
            off.crop(bb).save(os.path.join(out, f'{th}_{kind}{i}_off.png'))
            on.crop(bb).save(os.path.join(out, f'{th}_{kind}{i}_on.png'))
            total += 2
for th, (off_name, on_name, kinds) in themes.items():
    off = Image.open(os.path.join(root, off_name)).convert('RGBA')
    on = Image.open(os.path.join(root, on_name)).convert('RGBA')
    off.crop((1100, 0, 1440, 100)).save(os.path.join(out, f'{th}_vol_off.png'))
    on.crop((1100, 0, 1440, 100)).save(os.path.join(out, f'{th}_vol_on.png'))
    total += 2
print('generated', total, 'crops in', out)
print('total bytes', sum(f.stat().st_size for f in out.glob('*.png')))