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
