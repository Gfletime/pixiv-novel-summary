"""Create the ready-to-load ZIP from a fixed list of release files (stdlib only)."""
import hashlib
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = json.loads((ROOT / 'pixiv-summary/manifest.json').read_text(encoding='utf-8'))
EXTENSION = (
    'manifest.json', '16.png', '48.png', '128.png', 'novel.js', 'panel.js',
    'reader.js', 'worker.js', 'ai.js', 'options.html', 'options.css', 'options.js',
)
FILES = {f'pixiv-summary/{name}': f'pixiv-summary/{name}' for name in EXTENSION}
FILES.update({'README.md': 'INSTALL.md', 'docs/assets/reader.png': 'docs/assets/reader.png',
              'docs/assets/settings.png': 'docs/assets/settings.png'})


def package():
    target = ROOT / f"Pixiv-Summary-360-v{MANIFEST['version']}.zip"
    content = {dest: (ROOT / src).read_bytes() for dest, src in FILES.items()}
    with ZipFile(target, 'w') as z:
        for dest, data in content.items():
            info = ZipInfo(dest, (2026, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            z.writestr(info, data, compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(target) as z:
        if z.testzip() or any(z.read(dest) != data for dest, data in content.items()):
            raise RuntimeError('ZIP verification failed')
    print(hashlib.sha256(target.read_bytes()).hexdigest(), target.name)


if __name__ == '__main__':
    package()
