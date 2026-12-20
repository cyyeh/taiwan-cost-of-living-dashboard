#!/usr/bin/env bash
# 重建本專案的靜態資料並執行口徑驗證。
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
export PYTHONDONTWRITEBYTECODE=1
etl_python="${ETL_PYTHON:-python3}"
if ! "$etl_python" - <<'PYTHON'
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path

try:
    packages = (line.split("==") for line in Path("requirements.txt").read_text().splitlines() if line)
    compatible = all(version(name) == pinned for name, pinned in packages)
except PackageNotFoundError:
    compatible = False
raise SystemExit(0 if compatible else 1)
PYTHON
then
    etl_venv="$(mktemp -d)"
    trap 'rm -rf -- "$etl_venv"' EXIT
    "$etl_python" -m venv "$etl_venv"
    etl_python="$etl_venv/bin/python"
    "$etl_python" -m pip install --disable-pip-version-check --quiet -r requirements.txt
fi
"$etl_python" scripts/fetch_sources.py "$@"
"$etl_python" scripts/build_dataset.py
"$etl_python" scripts/validate.py
