"""Build portrait HUD backgrounds from the original controller atlas, at 1:1 scale."""
from pathlib import Path
from PIL import Image, ImageOps, ImageFilter
import numpy as np
from portrait_grid import NORMAL_TOPS

ASSETS = Path(__file__).resolve().parents[1] / "app/src/main/assets/data"
SRC = ASSETS / "fgimage/default"
OUT = Path(__file__).resolve().parent / "legacy_portrait/strip"
THEMES = {
    "n": ("n_off", "n_on"),
    "r1": ("r_0001", "r_0002"),
    "r3": ("r_0003", "r_0004"),
    "b": ("b_0001", "b_0002"),
    "w": ("w_0001", "w_0002"),
}
COLUMN, ROW, COUNT = 338, 84, 4
WIDTH = COLUMN * COUNT


def atlas(name):
    with Image.open(SRC / f"controller_{name}.png") as im:
        return im.convert("RGB")


def repeat(tile, width, reflect=False):
    result = Image.new("RGB", (width, tile.height))
    for x in range(0, width, tile.width):
        result.paste(tile, (x, 0))
        if reflect:
            tile = ImageOps.mirror(tile)
    return result


def extend(strip):
    # Insert three reflected pairs under the rail. Preserve both outside ends
    # and never scale a texture, corner, or highlight to reach the target width.
    result = Image.new("RGB", (WIDTH, strip.height))
    result.paste(strip, (0, 0))
    interior = strip.crop((85, 0, 254, strip.height))
    result.paste(repeat(ImageOps.mirror(interior), WIDTH - COLUMN, True), (254, 0))
    result.paste(strip.crop((254, 0, COLUMN, strip.height)), (WIDTH - 84, 0))
    return result


def pixels(values):
    return Image.fromarray(np.clip(np.rint(values), 0, 255).astype(np.uint8))


def top(src):
    # Preserve the original light falloff and patina at the two ends. Only the
    # area between the independent bezels needs a reconstructed backplate.
    atlas_rgb = np.asarray(src, dtype=np.float32)
    left = atlas_rgb[:113, :COLUMN]
    right = atlas_rgb[:113, -COLUMN:]
    dark = np.concatenate((left[:, :6], right[:, -6:]), axis=1)
    profile = np.median(dark, axis=1)
    profile[:91] = np.asarray(pixels(profile[:91, None]).filter(ImageFilter.GaussianBlur(4)))[:, 0]
    # Use the original joint and metal lip. Separate low-frequency illumination
    # from the actual surface detail so the end highlights don't repeat.
    stock = np.concatenate((left[91:, 22:316], right[91:, 22:316]), axis=1)
    profile[91:] = np.median(stock, axis=1) * .77 + profile[91:] * .23
    detail = stock - np.asarray(pixels(stock).filter(ImageFilter.GaussianBlur(3)), dtype=np.float32)
    detail -= detail.mean(axis=1, keepdims=True)
    detail = np.clip(detail, -11, 11)
    x = np.arange(WIDTH, dtype=np.float32)
    edge = np.maximum(0, np.minimum(x, WIDTH - 1 - x) - 315)
    # Sample the same native material at slightly different offsets for each
    # band. No mirrored specular patches or hard horizontal colour steps.
    plate = np.broadcast_to(profile[:, None, :], (113, WIDTH, 3)).copy()
    if np.any(profile):
        falloff = .86 + .14 * np.exp(-edge / 104)
        plate[:91] *= falloff[None, :, None]
        for row in range(113):
            u = (np.arange(WIDTH) + (row // 22) * 127) % stock.shape[1]
            plate[row] += detail[(row - 91) % 22, u] * (.16 if row < 91 else .86)
    # Retain both source ends, including the light under each control.
    # Extend their innermost clean column as a short, fading reflection.
    for bank, dst in ((left, plate), (right[:, ::-1], plate[:, ::-1])):
        dst[:, :320] = bank[:, :320]
        tail = bank[:, 320:326].mean(axis=1, keepdims=True)
        taper = np.exp(-np.arange(260, dtype=np.float32) / 37)[None, :, None]
        dst[:, 320:580] += (tail - dst[:, 320:580]) * taper
    # The original bevels and symbols are composited by the control layers.
    for start, end in ((18, 320), (WIDTH - 319, WIDTH - 18)):
        plate[16:89, start:end] = profile[16:89, None]
    result = Image.new('RGB', (WIDTH, 143))
    result.paste(pixels(plate))
    result.paste(repeat(src.crop((0, 113, COLUMN, 143)), WIDTH), (0, 113))
    return result


def frame(src, x, width, opening, matte):
    # Keep each complete native bevel at 1:1. Feather only the light *outside*
    # the bevel into the sampled backplate. Symbols remain separate layers.
    panel = src.crop((x, 0, x + width, 91)).convert('RGBA')
    panel.paste(matte, (opening[0], 21, opening[1], 84))
    y, u = np.mgrid[0:91, 0:width]
    d = np.minimum(np.minimum(u, width - 1 - u) / 18, np.minimum(y / 16, (90 - y) / 2))
    alpha = np.clip(d, 0, 1)
    # The rear atlas already supplies the glow outside the frame.
    alpha[:, :16] = 0
    alpha[:, width - 16:] = 0
    panel.putalpha(pixels(255 * alpha * alpha * (3 - 2 * alpha)))
    return panel


def unmatte(img, matte):
    # Solve C = alpha * foreground + (1 - alpha) * old background.
    # Bright key cores stay intact; the soft glow blends into the new metal.
    rgb = np.asarray(img, dtype=np.float32)
    delta = rgb - np.asarray(matte, dtype=np.float32)
    mask = np.clip((delta.max(axis=2) - 2) / 54, 0, 1)
    fg = matte + delta / np.maximum(mask[...,None], .001)
    fg[mask == 0] = 0
    return pixels(np.dstack((fg, 255 * mask)))


def bottom(src):
    result = Image.new("RGB", (WIDTH, 112))
    result.paste(repeat(src.crop((0, 968, COLUMN, 997)), WIDTH), (0, 0))
    rail = src.crop((0, 997, COLUMN, 1080))
    # Erase the words as well as their dark outlines and descenders, with
    # clean stock pixels at the same height. The metal lip stays untouched.
    rail.paste(repeat(rail.crop((301, 16, 330, 83)), 268, True), (33, 16))
    result.paste(extend(rail), (0, 29))
    return result


def normal_grid(src, right):
    # Use each side's own uprights. Match the button crops even when a slot
    # is empty: the unlabelled switch is the last one on the right.
    x = 1102 if right else 0
    h = 69
    blank_y = NORMAL_TOPS[-1]
    blank = src.crop((1120, blank_y, 1428, blank_y + h))
    result = Image.new('RGB', (WIDTH, 2 * ROW + h))
    for col in range(COUNT):
        for row in range(3):
            i = 3 * col + row
            y = NORMAL_TOPS[min(i, len(NORMAL_TOPS) - 1)]
            left = x if i < len(NORMAL_TOPS) else 1102
            px, py = col * COLUMN, row * ROW
            result.paste(src.crop((left, y, left + COLUMN, y + h)), (px, py))
            result.paste(blank, (px + 18, py))
            if row == 2:
                continue
            # Reuse actual intervening metal. Only the two short gaps need
            # extra scanlines. The final column uses the last clean gutter.
            j = min(i, len(NORMAL_TOPS) - 2)
            gap = src.crop((left, NORMAL_TOPS[j] + h, left + COLUMN, NORMAL_TOPS[j + 1]))
            if gap.height != ROW - h:
                gap = gap.resize((COLUMN, ROW - h), Image.Resampling.NEAREST)
            result.paste(gap, (px, py + h))
    return result


def grid(theme, src, right=False):
    if theme == "n":
        return normal_grid(src, right)
    # Preserve the bars and the 15px gutters from the same side and row as
    # the original switch. The final column has at most one live slot.
    result = Image.new("RGB", (WIDTH, 237))
    x = 1102 if right else 0
    for col in range(COUNT):
        start = 143 + 3 * col * ROW
        if col == COUNT - 1:
            # Keep the last row in context; fill the two unused slots below it.
            column = src.crop((x, 143, x + COLUMN, 380))
            column.paste(src.crop((x, 899, x + COLUMN, 968)), (0, 0))
        else:
            column = src.crop((x, start, x + COLUMN, start + 237))
        if theme in ("r1", "r3"):
            clean = atlas("r_0003") if theme == "r1" else src
            filler = clean.crop((1102, 731, 1440, 968))
            # Only the off/on crops carry type. Use clean, unlabelled material
            # for any slot that the active scenario does not expose.
            if theme == "r3" and right and col == 3:
                column = filler
            else:
                if col == 3 or (theme == "r3" and right and col == 2):
                    column.paste(filler.crop((0, 69, COLUMN, 237)), (0, 69))
                for row in range(3):
                    y = row * ROW
                    column.paste(filler.crop((18, y, 326, y + 69)), (18, y))
        result.paste(column, (col * COLUMN, 0))
    return result


def roomy_grid(grid_img, src, right):
    # On tall screens only, use 96px pitch and leave 24px of the same bars
    # beside the movie. Work on the underlay: never stretch a switch or text.
    result = Image.new('RGB', (WIDTH, 285))
    start = 0 if right else 24
    x = 1102 if right else 0
    bar_y = 968 if right else 119
    bars = src.crop((x, bar_y, x + COLUMN, bar_y + 24))
    result.paste(repeat(bars, WIDTH), (0, 261 if right else 0))
    for row in range(3):
        y, dest = row * ROW, start + row * 96
        result.paste(grid_img.crop((0, y, WIDTH, y + 69)), (0, dest))
        if row < 2:
            gap = grid_img.crop((0, y + 69, WIDTH, y + ROW))
            result.paste(gap.resize((WIDTH, 27), Image.Resampling.BILINEAR), (0, dest + 69))
    return result


def post_story(src, active):
    # The blue controller has no button frames. Its type and glow are painted
    # across the shattered glass. Use the difference between both sheets to
    # isolate each label, so moving a choice cannot move a rectangle of glass.
    for side, x, count in [('r', 1102, 3), ('l', 0, 10)]:
        for i in range(count):
            y = 143 + i * ROW
            box = (x, y, x + COLUMN, y + 69)
            off = np.asarray(src.crop(box), dtype=np.float32)
            on = np.asarray(active.crop(box), dtype=np.float32)
            delta = np.abs(on - off).max(axis=2)
            # The illuminated sheet supplies a soft fringing mask. The dark
            # keyline is shared by both sheets, close small holes within it.
            aura = np.clip((delta - 2) / 55, 0, 1)
            ink = np.asarray(pixels(255 * aura).filter(ImageFilter.MaxFilter(7))
                             .filter(ImageFilter.GaussianBlur(1)), dtype=np.float32) / 255
            for state, rgb, alpha in [('off', off, ink), ('on', on, np.maximum(ink, aura))]:
                layer = pixels(np.dstack([rgb, alpha * 255]))
                layer.save(OUT / f'b_key_{side}{i}_{state}.png')

    post_fields(src)


def post_fields(src):
    # The opaque rail ends at y=112. Use ONE contiguous, unlettered sample
    # through the rail skirt and the chapters, split only after assembly.
    # Widen the dark core, never the bars, glass, icon or chapter label.
    def bay(y, height, width, flip):
        tile = src.crop((1102, y, 1440, y + height))
        if flip:
            tile = ImageOps.mirror(tile)
        extra = width - COLUMN
        if not extra:
            return tile
        half = COLUMN // 2
        result = Image.new('RGB', (width, height))
        result.paste(tile.crop((0, 0, half, height)))
        result.paste(repeat(tile.crop((half - 1, 0, half + 1, height)), extra, True), (half, 0))
        result.paste(tile.crop((half, 0, COLUMN, height)), (half + extra, 0))
        return result

    upper = Image.new('RGB', (WIDTH, 30 + 93))
    for col, y in enumerate((396, 488, 572)):
        start, end = round(col * WIDTH / 3), round((col + 1) * WIDTH / 3)
        upper.paste(bay(y, upper.height, end - start, col % 2), (start, 0))
    lower = Image.new('RGB', (WIDTH, 285 + 29))
    for col in range(COUNT):
        # Work back from the original y=997 metal lip. Preserve its shadow.
        lower.paste(bay(997 - lower.height, lower.height, COLUMN, col % 2), (col * COLUMN, 0))
    for kind, field, start, end, at in [('top', upper, 0, 30, 113),
                                        ('bottom', lower, 285, 314, 0)]:
        path = OUT / f'b_{kind}.png'
        with Image.open(path) as im:
            rail = im.convert('RGB')
        rail.paste(field.crop((0, start, WIDTH, end)), (0, at))
        rail.save(path)
    for suffix, h, grid_h in [('', 69, 237), ('_roomy', 93, 285)]:
        upper.crop((0, 30, WIDTH, 30 + h)).save(OUT / f'b_grid_right{suffix}.png')
        lower.crop((0, 285 - grid_h, WIDTH, 285)).save(OUT / f'b_grid{suffix}.png')


def build():
    OUT.mkdir(parents=True, exist_ok=True)
    for theme, (off, on) in THEMES.items():
        src = atlas(off)
        top(src).save(OUT / f"{theme}_top.png")
        bottom(src).save(OUT / f"{theme}_bottom.png")
        for right in (False, True):
            if theme == 'b' or (theme == 'w' and right):
                continue
            name = theme + ('_grid_right' if right else '_grid')
            underlay = grid(theme, src, right=right)
            underlay.save(OUT / f'{name}.png')
            roomy_grid(underlay, src, right).save(OUT / f'{name}_roomy.png')
        matte = src.getpixel((111, 21))
        frame(src, 0, 338, (36, 303), matte).save(OUT / f"{theme}_transport_frame.png")
        frame(src, 1100, 340, (39, 304), matte).save(OUT / f"{theme}_volume_frame.png")
        unmatte(src.crop((36, 21, 303, 84)), matte).save(OUT / f"{theme}_transport.png")
        unmatte(src.crop((1139, 21, 1404, 84)), matte).save(OUT / f"{theme}_volume.png")
        active = atlas(on)
        if theme == 'b':
            post_story(src, active)
        # Only the two original fill strips are visible through the range masks.
        fill = Image.new("RGBA", (340, 100))
        for y in (24, 58):
            fill.paste(unmatte(active.crop((1139, y, 1404, y + 26)), matte), (39, y))
        fill.save(OUT / f"{theme}_volume_on.png")
        for state, sheet in (("off", src), ("on", active)):
            sheet.crop((1226, 1013, 1290, 1039)).save(OUT / f"{theme}_fs0_{state}.png")


if __name__ == "__main__":
    build()
