#!/usr/bin/env bash
# 把两个云函数打成可上传到 EMAS 控制台的 zip（不含 node_modules，EMAS 会按 package.json 在线安装）
# 用法：npm run pack:functions   或   bash deploy/pack-functions.sh [--with-deps]
#   --with-deps  连同 node_modules 一起打包（在线安装慢/失败时用，体积需 < 50MB）
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/dist/functions"
WITH_DEPS=0
[[ "${1:-}" == "--with-deps" ]] && WITH_DEPS=1

rm -rf "$OUT" && mkdir -p "$OUT"

for fn in unionOp timeTrigger; do
  src="$ROOT/functionsEMAS/$fn"
  [[ -d "$src" ]] || { echo "缺少目录 $src"; exit 1; }

  if [[ $WITH_DEPS -eq 1 ]]; then
    echo "→ 安装依赖 $fn"
    (cd "$src" && npm install --omit=dev --no-audit --no-fund)
    (cd "$src" && zip -qr "$OUT/$fn.zip" . -x '*.zip' '.DS_Store' '*/.DS_Store')
  else
    (cd "$src" && zip -qr "$OUT/$fn.zip" . -x 'node_modules/*' '*.zip' '.DS_Store' '*/.DS_Store')
  fi
  echo "✓ $OUT/$fn.zip  ($(du -h "$OUT/$fn.zip" | cut -f1))"
done

cat <<EOF

接下来在 EMAS 控制台 → 云函数：
  unionOp      ← $OUT/unionOp.zip       建议 512MB / 20s
  timeTrigger  ← $OUT/timeTrigger.zip   必须 1024MB / 60s / 定时触发 0 */5 * * * * *
EOF
