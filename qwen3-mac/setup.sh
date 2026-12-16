#!/usr/bin/env bash
# Qwen3 4B (MLX) 설치: 이 폴더 안에 .venv 를 만들고 mlx-lm 을 넣는다.
set -euo pipefail
cd "$(dirname "$0")"

if [ "$(uname -s)" != "Darwin" ] || [ "$(uname -m)" != "arm64" ]; then
  echo "Apple Silicon Mac(M1/M2/M3/M4)에서만 돌아갑니다." >&2
  exit 1
fi

PY=""
for c in python3.13 python3.12 python3.11 python3.10 python3; do
  if command -v "$c" >/dev/null 2>&1 &&
     "$c" -c 'import sys,platform; sys.exit(0 if sys.version_info>=(3,10) and platform.machine()=="arm64" else 1)' 2>/dev/null; then
    PY="$c"; break
  fi
done
if [ -z "$PY" ]; then
  echo "arm64용 Python 3.10 이상이 필요합니다. 예: brew install python@3.12" >&2
  exit 1
fi

echo "Python: $($PY --version) ($PY)"
"$PY" -m venv .venv
.venv/bin/python -m pip install -q --upgrade pip
.venv/bin/python -m pip install -q -r requirements.txt

cat > qwen <<'EOF'
#!/usr/bin/env bash
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
exec "$DIR/.venv/bin/python" "$DIR/qwen.py" "$@"
EOF
chmod +x qwen

echo
./qwen info
echo
echo "설치 끝. 시작: ./qwen   (처음 한 번은 모델 2~4GB를 내려받습니다)"
