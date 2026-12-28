"""Значок ярлика scripts/trainer.ico з логотипа src/logo.svg.

    python scripts/build_icon.py

Запускати після зміни логотипа. Малює Chromium без голови з Playwright, того самого,
що й у check_layout.py. Щоб новий значок з'явився на робочому столі, після цього
ще раз запустити scripts/shortcut.ps1.
"""

import base64
import struct
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SIZES = (16, 20, 24, 32, 40, 48, 64, 96, 128, 256)

logo = base64.b64encode((ROOT / 'src' / 'logo.svg').read_bytes()).decode()
images = []
with sync_playwright() as p:
    browser = p.chromium.launch(args=['--mute-audio'])
    page = browser.new_page()
    for size in SIZES:
        page.set_viewport_size({'width': size, 'height': size})
        page.set_content(f'<body style="margin:0"><img style="display:block" width="{size}" height="{size}" src="data:image/svg+xml;base64,{logo}">')
        page.evaluate('document.images[0].decode()')
        images.append(page.screenshot(omit_background=True))
    browser.close()

offset = 6 + 16 * len(SIZES)
head = struct.pack('<HHH', 0, 1, len(SIZES))
for size, png in zip(SIZES, images):
    head += struct.pack('<BBBBHHII', size % 256, size % 256, 0, 0, 1, 32, len(png), offset)
    offset += len(png)
target = ROOT / 'scripts' / 'trainer.ico'
target.write_bytes(head + b''.join(images))
print(f'{target}: {", ".join(map(str, SIZES))} px, {offset} байтів')
