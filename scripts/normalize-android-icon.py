"""Compile Android icon layers from the original Sona3 launcher artwork."""
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw

root = Path(__file__).resolve().parents[1]
res = root / 'platform/android/app/src/main/res'
no_density = res / 'drawable-nodpi'
no_density.mkdir(exist_ok=True)
with Image.open(root / 'assets/icons/icon-512.png') as source:
    red, green, blue = source.convert('RGB').split()

# Keep the original light lettering and its antialiased edges.
neutral = ImageChops.darker(ImageChops.darker(red, green), blue)
lettering = neutral.point(lambda value: max(0, min(255, round((value - 140) * 255 / 88))))
logo_bounds = lettering.getbbox()
if logo_bounds != (159, 135, 371, 382):
    raise ValueError(f'Unexpected Sona3 lettering bounds: {logo_bounds}')


def centered_mark(alpha, size, height):
    alpha = alpha.crop(alpha.getbbox())
    alpha = alpha.resize((round(alpha.width * height / alpha.height), height), Image.Resampling.LANCZOS)
    canvas = Image.new('L', (size, size))
    canvas.paste(alpha, ((size - alpha.width) // 2, (size - height) // 2))
    result = Image.new('RGBA', canvas.size, 'white')
    result.putalpha(canvas)
    return result


# Android renders the inner 72 dp. Keep all opaque strokes inside the 66 dp safe circle.
foreground = centered_mark(lettering, 432, 210)
assert all((x - 215.5) ** 2 + (y - 215.5) ** 2 <= 132 ** 2
           for y in range(432) for x in range(432) if foreground.getpixel((x, y))[3] >= 64)
foreground.save(no_density / 'sona3_launcher_mark.png')

# The notification glyph carries the calligraphy. The subtitle is too small at 24 dp.
calligraphy = lettering.crop((0, 0, 512, 339))
calligraphy.paste(0, (0, 326, 226, 339))
calligraphy.paste(0, (275, 326, 512, 339))
centered_mark(calligraphy, 96, 76).save(no_density / 'sona3_notification_brand.png')

size = 288
glow = Image.new('L', (size, size))
glow.putdata([round(255 * max(0, 1 - (((x - 125) / 186) ** 2 + ((y - 99) / 186) ** 2) ** .5) ** 1.5)
              for y in range(size) for x in range(size)])
tile = Image.composite(Image.new('RGBA', glow.size, '#2864a9'),
                       Image.new('RGBA', glow.size, '#092855'), glow)
legacy = res / 'mipmap-xxxhdpi'
legacy.mkdir(exist_ok=True)
for name, radius in [('ic_launcher', 64), ('ic_launcher_round', 144)]:
    icon = tile.copy()
    icon.alpha_composite(centered_mark(lettering, size, 224))
    mask = Image.new('L', tile.size)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=255)
    icon.putalpha(mask)
    icon.resize((192, 192), Image.Resampling.LANCZOS).save(legacy / f'{name}.png')
