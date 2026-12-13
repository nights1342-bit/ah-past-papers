#!/usr/bin/env python3
"""Makes every icon the site uses from ONE picture, icons/icon-source.png.

    python3 tools/make-icons.py                    make all the sizes, for both copies of the site, from the pictures that are there now
    python3 tools/make-icons.py my-icon.png        use your picture instead (it replaces icons/icon-source.png), then make all the sizes.
                                                   The owner copy's picture is made again from yours, in purple (see below)
    python3 tools/make-icons.py --owner mine.png   use your own picture for the owner copy (it replaces icons/owner-icon-source.png)
    python3 tools/make-icons.py --placeholder      draw the plain placeholder icons again (the ones in the repository): navy for the
                                                   students' copy, purple for the owner copy

Your picture: a PNG, JPG or WebP, square, at least 512 x 512 pixels (1024 x 1024 is best). Give it as a plain full square with its
own background, not with rounded corners: phones round or crop the corners themselves (iOS rounds them, Android cuts a circle or a
squircle out of the middle), so keep anything important within the middle 70% of the picture.

The owner copy of the site (owner.html) has its own icons, with the same file names and an owner- in front (owner-icon-192.png and so on, from
icons/owner-icon-source.png), so that it can be told apart from the students' copy on a home screen and in a browser tab. When you give a
picture for the students' copy, the owner picture is made from it automatically: the same picture in shades of purple.

Needs Python 3 and the Pillow library (pip install pillow). Writes into icons/:
    icon-192.png, icon-512.png        the app icon with rounded corners: the install prompt and the site header
    icon-maskable-512.png             the full square, for Android's shaped icons
    apple-touch-icon.png (180 x 180)  the iPhone and iPad home screen icon (no transparency: iOS fills it with black)
    favicon-16.png, favicon-32.png, favicon.ico   the browser tab icon
After changing the picture the site's own copy refreshes by itself on the next visit. A phone that already has the site installed may
keep showing the old icon on its home screen until the app is removed and added again (iPhone) or updates itself (Android).
"""
import sys
from pathlib import Path

try:
    from PIL import Image, ImageDraw, ImageOps
except ImportError:
    sys.exit('This needs the Pillow library: pip install pillow')

ICONS = Path(__file__).resolve().parent.parent / 'icons'
SOURCE = ICONS / 'icon-source.png'
OWNER_SOURCE = ICONS / 'owner-icon-source.png'
THEME_BG = (7, 8, 13, 255)  # the site's background colour, used behind transparent pictures
OWNER_BG = (46, 16, 101, 255)  # the same for the owner copy: a dark purple
MIN_SIDE = 512
NAVY = ((21, 26, 46), (9, 12, 21))  # top and bottom of the placeholder's background: the students' copy
PURPLE = ((124, 58, 237), (59, 22, 130))  # the same for the owner copy
FILES = ('icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'favicon-16.png', 'favicon-32.png', 'favicon.ico')


def draw_placeholder(size=1024, colours=NAVY):
    """A plain document icon in the site's colours, as a full-bleed square (the phone rounds or crops the corners itself).
    Drawn four times too large and shrunk, for smooth edges."""
    k = 4
    big = size * k
    u = big / 512 * 0.88  # the artwork was laid out on a 512-pixel grid; 0.88 keeps it well inside the part a round crop leaves
    c = big / 2
    X = lambda v: c + (v - 256) * u
    img = Image.new('RGBA', (big, big))
    top, bottom = colours
    px = img.load()
    for y in range(big):
        t = y / (big - 1)
        row = tuple(round(top[i] + (bottom[i] - top[i]) * t) for i in range(3)) + (255,)
        for x in range(big):
            px[x, y] = row
    # the page: a rounded rectangle with its top right corner cut off, then the folded corner drawn over the cut
    left, right, page_top, page_bottom, fold = X(126), X(387), X(88), X(426), 80 * u
    page = Image.new('L', (big, big), 0)
    pd = ImageDraw.Draw(page)
    pd.rounded_rectangle((left, page_top, right, page_bottom), radius=24 * u, fill=255)
    pd.polygon([(right - fold, page_top - 2 * u), (right + 2 * u, page_top - 2 * u), (right + 2 * u, page_top + fold)], fill=0)
    img.paste(Image.new('RGBA', (big, big), (237, 240, 248, 255)), (0, 0), page)
    d = ImageDraw.Draw(img)
    d.polygon([(right - fold, page_top), (right, page_top + fold), (right - fold, page_top + fold)], fill=(200, 206, 228, 255))
    # three lines of text
    for (x0, x1, y0, colour) in ((172, 342, 210, (79, 140, 255)), (172, 342, 271, (255, 122, 122)), (172, 277, 330, (255, 169, 77))):
        d.rounded_rectangle((X(x0), X(y0), X(x1), X(y0 + 27)), radius=13.5 * u, fill=colour + (255,))
    return img.resize((size, size), Image.LANCZOS)


def load_source(path):
    img = Image.open(path)
    img.load()
    img = img.convert('RGBA')
    w, h = img.size
    if w != h:
        sys.exit(f'{path} is {w} x {h}: the picture must be square.')
    if w < MIN_SIDE:
        sys.exit(f'{path} is only {w} pixels wide: use one that is at least {MIN_SIDE} x {MIN_SIDE}.')
    return img


def background_for(img, owner=False):
    """The colour put behind transparent parts of the picture: the site's own background (a dark purple for the owner copy)."""
    return OWNER_BG if owner else THEME_BG


def purple(img):
    """The picture in shades of purple (dark purple for its darkest parts, near white for its lightest), keeping its transparency.
    Used for the owner copy's icon when the students' icon is a picture of your own."""
    grey = ImageOps.grayscale(img.convert('RGB'))
    tinted = ImageOps.colorize(grey, black=(34, 12, 78), mid=(124, 58, 237), white=(243, 232, 255)).convert('RGBA')
    tinted.putalpha(img.convert('RGBA').getchannel('A'))
    return tinted


def resized(img, side):
    return img.resize((side, side), Image.LANCZOS)


def flat(img, side, owner=False):
    """The picture on an opaque background, for the icons that may not have transparency."""
    canvas = Image.new('RGBA', (side, side), background_for(img, owner))
    art = resized(img, side)
    canvas.paste(art, (0, 0), art)
    return canvas.convert('RGB')


def rounded(img, side):
    """The picture with its corners rounded, for the icons that are shown as they are (the install prompt, the page header)."""
    art = resized(img, side).convert('RGBA')
    mask = Image.new('L', (side * 4, side * 4), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, side * 4 - 1, side * 4 - 1), radius=round(side * 4 * 0.2237), fill=255)
    art.putalpha(Image.composite(art.getchannel('A'), Image.new('L', (side, side), 0), mask.resize((side, side), Image.LANCZOS)))
    return art


def make_all(source, owner=False):
    """Writes every size into icons/. The owner copy's files have the same names with owner- in front."""
    pre = 'owner-' if owner else ''
    rounded(source, 192).save(ICONS / f'{pre}icon-192.png')
    rounded(source, 512).save(ICONS / f'{pre}icon-512.png')
    flat(source, 512, owner).save(ICONS / f'{pre}icon-maskable-512.png')  # full square: Android cuts the shape out of it
    flat(source, 180, owner).save(ICONS / f'{pre}apple-touch-icon.png')  # full square: iOS rounds it
    for side in (16, 32):
        resized(source, side).save(ICONS / f'{pre}favicon-{side}.png')
    resized(source, 48).save(ICONS / f'{pre}favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
    for name in FILES:
        print(f'wrote icons/{pre}{name}')


def main(argv):
    args = argv[1:]
    ICONS.mkdir(exist_ok=True)
    if args == ['--placeholder']:
        draw_placeholder().save(SOURCE)
        draw_placeholder(colours=PURPLE).save(OWNER_SOURCE)
        print('wrote icons/icon-source.png and icons/owner-icon-source.png (the placeholders)')
    elif len(args) == 2 and args[0] == '--owner' and not args[1].startswith('-'):
        picture = load_source(Path(args[1]))
        if picture.width > 1024:
            picture = resized(picture, 1024)
        picture.save(OWNER_SOURCE)
        print('your picture is now icons/owner-icon-source.png')
    elif len(args) == 1 and not args[0].startswith('-'):
        picture = load_source(Path(args[0]))
        if picture.width > 1024:
            picture = resized(picture, 1024)
        picture.save(SOURCE)
        purple(picture).save(OWNER_SOURCE)
        print('your picture is now icons/icon-source.png, and a purple version of it icons/owner-icon-source.png (for the owner copy)')
    elif args:
        sys.exit(__doc__)
    elif not SOURCE.exists() or not OWNER_SOURCE.exists():
        sys.exit('icons/icon-source.png or icons/owner-icon-source.png is missing: run with --placeholder, or give your own picture.')
    make_all(load_source(SOURCE))
    make_all(load_source(OWNER_SOURCE), owner=True)


if __name__ == '__main__':
    main(sys.argv)
