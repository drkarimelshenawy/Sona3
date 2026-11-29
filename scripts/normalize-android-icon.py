"""Re-encode the existing launcher art as a standard RGBA PNG for AAPT2."""
from pathlib import Path
from PIL import Image
import os

root = Path(__file__).resolve().parents[1]
target = root / 'platform/android/app/src/main/res/drawable/sona3_icon.png'
fallback = root / 'assets/icons/icon-512.png'
try:
    with Image.open(target) as src:
        src.load()
        image = src.convert('RGBA')
except (OSError, ValueError):
    # The existing Web launcher artwork is the same project's approved asset.
    # Do not substitute a generic or generated logo.
    with Image.open(fallback) as src:
        src.load()
        image = src.convert('RGBA')
    print('Android source could not be decoded; used existing Sona3 Web launcher artwork.')
if image.width != image.height or not 1 <= image.width <= 4096:
    raise ValueError('Invalid launcher image dimensions')
temp = target.with_suffix('.normalized.png')
try:
    clean = Image.new('RGBA', image.size)
    clean.paste(image)
    clean.save(temp, format='PNG', optimize=False)
    with Image.open(temp) as check:
        check.verify()
    os.replace(temp, target)
finally:
    temp.unlink(missing_ok=True)
print('Normalized Sona3 launcher artwork for AAPT2.')

# Android notification small icons are alpha masks, not full-color launcher tiles.
# Retain the light neutral strokes from the approved artwork, excluding its navy field.
from PIL import ImageChops
rgb = image.convert('RGB')
r, g, b = rgb.split()
light = ImageChops.darker(ImageChops.darker(r, g), b)
alpha = light.point(lambda v: max(0, min(255, round((v-140)*255/90))))
alpha = ImageChops.multiply(alpha, image.getchannel('A'))
box = alpha.getbbox()
if not box:
    raise ValueError('No visible brand silhouette')
alpha = alpha.crop(box)
alpha.thumbnail((84,84), Image.Resampling.LANCZOS)
mask = Image.new('RGBA',(96,96),(255,255,255,0))
shape = Image.new('RGBA',alpha.size,(255,255,255,0))
shape.putalpha(alpha)
mask.paste(shape,((96-alpha.width)//2,(96-alpha.height)//2))
coverage = sum(1 for v in mask.getchannel('A').getdata() if v>64)
if not 80 <= coverage <= 7000:
    raise ValueError('Unexpected brand silhouette coverage')
mask.save(target.parent/'sona3_notification_brand.png', format='PNG')
print('Generated monochrome notification silhouette from official launcher artwork; visible pixels:',coverage)
