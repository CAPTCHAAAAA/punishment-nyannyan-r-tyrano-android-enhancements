"""Build mobile HUD textures. Work in native atlas units, scale once in WebView."""
from pathlib import Path
import json
import numpy as np
from PIL import Image, ImageFilter
from make_strip_art import SRC, THEMES, WIDTH, COLUMN, top
from portrait_grid import NORMAL_TOPS

ROOT = Path(__file__).resolve().parent / 'hud_layers'
OUT = SRC.parents[1] / 'portrait' / 'reflow'
LAYERS = {'n':'main', 'r1':'queen-1', 'r3':'queen-2', 'b':'post', 'w':'pre'}


def image(path):
    with Image.open(path) as f:
        return f.convert('RGBA')


def put(im, key):
    im.save(OUT / (key + '.png'))


def dye(a):
    return Image.fromarray(np.clip(np.rint(a), 0, 255).astype('uint8'))


def bridge(strip, key):
    # One upright side becomes one landscape field. Preserve its two ends 1:1.
    # Span the negative space between them with a softly varying horizontal field,
    # using the original scanlines for the rim and the undisturbed glass edges.
    arr = np.asarray(strip, dtype='float32')
    h, w, _ = arr.shape
    split, feather = w // 2, 90
    left, right = arr[:, :split].copy(), arr[:, split:].copy()
    # Interpolate only the interior illumination; narrow specular lines would
    # otherwise form a flat stripe spanning the whole central opening.
    env = dye(arr).filter(ImageFilter.GaussianBlur(15))
    smooth = np.asarray(env,dtype=float)
    a = smooth[:,split-28:split-4].mean(axis=1,keepdims=True)
    b = smooth[:,split+4:split+28].mean(axis=1,keepdims=True)
    # Blend across the seam, never resample the ornamental ends.
    t = np.linspace(0, 1, feather)[None, :, None]
    t = t*t*(3-2*t)
    left[:, -feather:] = left[:, -feather:]*(1-t) + a*t
    right[:, :feather] = right[:, :feather]*(t) + b*(1-t)
    mid = np.linspace(0, 1, WIDTH - w)[None, :, None]
    mid = mid*mid*(3-2*mid)
    canvas = np.concatenate([left, a*(1-mid)+b*mid, right], axis=1)
    # Reserve contrast behind the label banks, keeping the glass bright near both ends.
    y,x = np.mgrid[:h,:WIDTH]
    dist = np.minimum(x, WIDTH-1-x)
    edge = np.clip((dist-12)/150, 0, 1)
    edge = edge**2 * (3-2*edge)
    strength = (.60 if key=='r1' else .32)*edge
    matte = np.array((12,3,7) if key=='r1' else (2,3,10))
    return dye(canvas*(1-strength[...,None])+matte*strength[...,None])


def art_field(theme, base, upper):
    # Outer rail and controls have their own layers. The glass below is one piece:
    # there are no per-column crops and no rescaling in either axis.
    x = 1102 if upper else 0
    sheet = base.crop((x,113,x+COLUMN,997))
    sheet = sheet.transpose(Image.Transpose.ROTATE_90 if upper else Image.Transpose.ROTATE_270)
    height = (123 if theme=='b' else 315) if upper else 314
    y = (sheet.height-height)//2
    return bridge(sheet.crop((0,y,sheet.width,y+height)), theme)


def footer(blank):
    # Carry the two unprinted ends across one long, low-contrast central recess.
    parts = np.asarray(blank, dtype=float)[997:1080]
    left = parts[:,:320].copy(); right = parts[:,-320:].copy()
    a = left[:,-7:].mean(axis=1,keepdims=True); b = right[:,:7].mean(axis=1,keepdims=True)
    detail = parts[:,5:330] - np.asarray(dye(parts[:,5:330]).filter(ImageFilter.GaussianBlur(2)))
    u = np.linspace(0,1,WIDTH-640)[None,:,None]
    field = (1-u)*a + u*b
    field += (.22*np.sin(np.pi*u))*np.clip(detail[:,np.arange(WIDTH-640)%325],-5,5)
    return dye(np.concatenate([left, field, right],axis=1))


def controls(key, raw, lit, blank, portable, offsets):
    # These controls stay in their native frames, so all overpaint including
    # the two crossing crack patterns is taken directly from the registered sheet.
    header = top(raw).crop((0,0,WIDTH,113))
    put(raw.crop((0,0,338,91)),key+'_transport')
    # x=1100..1101 belongs to the original video aperture, not the volume plate.
    # Retain the two-unit layout inset, leaving the backing visible through it.
    for sheet, suffix in ((raw, '_volume'), (lit, '_volume_on')):
        volume=Image.new('RGBA',(340,91))
        volume.paste(sheet.crop((1102,0,1440,91)),(2,0))
        put(volume,key+suffix)
    for i,(l,r) in enumerate(((36,107),(107,177),(177,247),(247,303))):
        slab = Image.new('RGBA',(70,66))
        slab.paste(lit.crop((l,21,r,85)),(l-37-i*70,0))
        put(slab,key+f'_play{i}_on')
    for kind,names in [('mode',['normal','auto','loop']),('tools',['translation','fullscreen','title'])]:
        for i,name in enumerate(names):
            if name not in offsets: continue
            for state in ['off','on']:
                item = image(portable / state / (name+'.png'))
                cell = Image.new('RGBA',(90,64))
                m = offsets[name]
                cx = (78+91*i if kind=='mode' else 1168+90*i)
                cy = 1024 if kind=='mode' else 1026
                cell.alpha_composite(item,(45+m['x']-cx,32+m['y']-cy))
                put(cell,f'{key}_{kind}{i}_{state}')
    return header, footer(blank)


def labels(theme, portable, positions):
    plate = image(ROOT / 'main' / 'switch.png') if theme == 'n' else None
    for name,pos in positions.items():
        if not name.startswith(('right-','left-')): continue
        side,index = name.split('-');i = int(index)-1
        for state in ('off','on'):
            item = image(portable / state / (name+'.png'))
            # Retain the atlas hue and alpha falloff at small mobile sizes.
            # Lift only dormant ink; the active light and outline remain native.
            if state=='off':
                data=np.asarray(item).copy()
                gain={'n':1.26, 'b':1.63, 'r1':1.34, 'r3':1.34}[theme]
                data[:,:,:3]=np.minimum(255,np.rint(data[:,:,:3]*gain))
                item=Image.fromarray(data)
            if theme=='n':
                # Keep glow and lettering registered to the actual bolt centres.
                cell = plate.copy()
                cell.alpha_composite(item,(pos['x']-(1102 if side=='right' else 0),pos['y']-NORMAL_TOPS[i]))
            else:
                # Center by the ink mass's bounding rectangle. Both states use the same origin.
                core = image(portable / 'off' / (name+'.png')).getchannel('A').point(lambda v: 255 if v>90 else 0).getbbox()
                cx,cy = (core[0]+core[2])/2,(core[1]+core[3])/2
                cell=Image.new('RGBA',(338,83))
                cell.alpha_composite(item,(round(169-cx),round(41.5-cy)))
            put(cell,f'{theme}_key_{side[0]}{i}_{state}')


def main_field(base, upper):
    """Use a single steel back wall with supports at the switch rivets."""
    height = 315 if upper else 314
    yy, xx = np.mgrid[:height, :WIDTH]
    # The original 15px gutters still contain the undamaged grain of the wall.
    # Rearrange its phases across the full width to avoid seams, repeated posts
    # or the ghost outlines of the plates removed from the original panels.
    sheet = np.asarray(base, dtype=np.float32)
    samples = np.concatenate([sheet[y-12:y-3, x+43:x+295]
                              for x in (0,1102) for y in NORMAL_TOPS[1:]])
    rng = np.random.default_rng(319 if upper else 473)
    noise = rng.normal(size=(height, WIDTH))
    signal = samples.mean(axis=2)
    signal -= signal.mean(axis=1, keepdims=True)
    power = np.abs(np.fft.rfft2(signal))
    spectrum = np.asarray(Image.fromarray(power.astype('float32')).resize(
        (WIDTH//2+1,height),Image.Resampling.BILINEAR))
    grain = np.fft.irfft2(np.fft.rfft2(noise) * spectrum, s=noise.shape, axes=(0,1))
    grain = np.clip(grain/max(grain.std(),1e-6),-2.4,2.4)
    cloud = np.asarray(dye(rng.normal(120,28,(9,32))).resize((WIDTH,height),Image.Resampling.BICUBIC))
    source = np.median(samples,axis=(0,1)).clip([4,6,10],[9,14,23])
    depth = yy / (height-1) if upper else 1-yy/(height-1)
    light = (1-.29*depth) * (.94+.10*np.cos((xx-WIDTH/2)/375))
    wall = (source + (grain*1.95+(cloud.astype(float)-120)*.059)[...,None])*light[...,None]
    # The open space between the bolts contains recessed bars. Only the rods
    # directly behind the left and right fasteners catch the full edge light.
    centers = (262,676,1090) if upper else (169,507,845,1183)
    anchors = [c+d for c in centers for d in (-140,140)]
    rod = sheet[113:997, 8:25]
    profile = np.median(rod,axis=0)
    profile = np.maximum(0,profile - np.minimum(profile[0],profile[-1]))
    def post(x, weight):
        crop = wall[:,x-8:x+9]
        reflection = .78 + .26*np.cos(.007*x+.006*yy[:,:1])
        tint = profile[None,:,:] * (reflection*light[:,x-8:x+9]*weight)[...,None]
        crop[:] = crop*.90 + tint
    for center in centers:
        for dx in (-84,-28,28,84):post(center+dx,.19)
    for last,first in zip(anchors[1::2],anchors[2::2]):
        if first-last>100:post((first+last)//2,.18)
    for x in anchors:post(x,.73)
    # Preserve the two original outside edges. The inner columns have no
    # separate border or mirrored end cap at the old 338px boundaries.
    margin = np.minimum(xx, WIDTH-1-xx)
    shade = .73+.27*np.clip(margin/60.,0,1)
    return dye(wall*shade[...,None])


def build():
    OUT.mkdir(exist_ok=True,parents=True)
    for theme,name in LAYERS.items():
        portable = ROOT / name / 'portable'
        positions = {m['name']:m for m in json.loads((portable/'positions.json').read_text('utf8'))}
        labels(theme,portable,positions)
        if theme=='r3': continue  # same original backing as page 1
        raw,lit = [image(SRC / ('controller_'+n+'.png')).convert('RGB') for n in THEMES[theme]]
        blank=image(ROOT / name / 'blank.png').convert('RGB')
        header,foot=controls(theme,raw,lit,blank,portable,positions)
        if theme=='n':
            # Both size variants share exactly the same texture where they meet
            # the outer rail. No switch, empty or live, is baked into this layer.
            steel = image(ROOT / name / 'base.png').convert('RGB')
            upper = main_field(steel, True)
            lower = main_field(steel, False)
            for suffix, height in [('', 237), ('_roomy', 285)]:
                put(upper.crop((0,30,WIDTH,30+height)), 'n_grid_right'+suffix)
                put(lower.crop((0,285-height,WIDTH,285)), 'n_grid'+suffix)
            head = Image.new('RGB',(WIDTH,143))
            head.paste(header); head.paste(upper.crop((0,0,WIDTH,30)),(0,113))
            tail = Image.new('RGB',(WIDTH,112))
            tail.paste(lower.crop((0,285,WIDTH,314)))
            tail.paste(foot,(0,29));put(head,'n_top');put(tail,'n_bottom')
        elif theme in ('r1','b'):
            put(art_field(theme,blank,True),theme+'_upper')
            put(art_field(theme,blank,False),theme+'_lower')
            put(header,theme+'_top');put(foot,theme+'_bottom')
        else:
            put(Image.new('RGB',(WIDTH,143)),'w_top');put(Image.new('RGB',(WIDTH,112)),'w_bottom')


if __name__=='__main__':
    build()
