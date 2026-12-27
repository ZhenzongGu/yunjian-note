#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
bash -n yj.sh
if command -v node >/dev/null; then node --check www/editor.js
else echo '当前环境无 Node.js，请在前端构建机执行 node --check www/editor.js' >&2; fi
python3 -c "from pathlib import Path;assert Path('nas.html').read_bytes()==Path('www/index.html').read_bytes()"
sha256sum -c bin/SHA256SUMS
version=$(bin/yunjian-linux-x86_64 --version)
grep -Fx "#define YJ_VERSION \"$version\"" format.h
git diff --check
git diff --cached --check
python3 tests/compat.py
echo "云笺 v$version 兼容性检查通过"
