#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
dist="$(realpath -m "${1:-dist}")"
mkdir -p "$dist"
version="$(node -p 'require("./manifest.json").version')"
file="cue-v$version.zip"
python3 - "$dist/$file" <<'PY'
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo
import sys

files = [
    'LICENSE', 'manifest.json', 'background.js', 'providers.js', 'content.js',
    'options.html', 'options.js', 'styles.css', 'demo.html',
    *[f'icons/icon-{size}.png' for size in (16, 32, 48, 128)],
]
with ZipFile(sys.argv[1], 'w') as archive:
    for name in files:
        entry = ZipInfo(name)
        entry.external_attr = 0o644 << 16
        archive.writestr(entry, Path(name).read_bytes(), compress_type=ZIP_DEFLATED)
PY
(cd "$dist" && sha256sum "$file" > "$file.sha256")
printf '%s\n' "$dist/$file"
