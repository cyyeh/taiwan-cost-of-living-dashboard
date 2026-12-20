"""Embed the verified frontend JSON files for an offline, static preview."""

import argparse
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
INPUT = ROOT / "data" / "processed"
OUTPUT = ROOT / "dashboard" / "data" / "dashboard-data.js"
FILES = ("timeline", "regions", "wage_structure", "scenario_baseline", "meta")
PREFIX = "window.DASHBOARD_DATA = "
SUFFIX = ";\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Verify payload and input hashes")
    args = parser.parse_args()

    payload = {}
    hashes = {}
    try:
        for name in FILES:
            path = INPUT / f"{name}.json"
            raw = path.read_bytes()
            payload[name] = json.loads(raw)
            hashes[path.name] = hashlib.sha256(raw).hexdigest()
        payload["_sha256"] = hashes

        if args.check:
            existing = OUTPUT.read_text(encoding="utf-8")
            if not existing.startswith(PREFIX) or not existing.endswith(SUFFIX):
                raise ValueError("unexpected JavaScript wrapper")
            embedded = json.loads(existing[len(PREFIX):-len(SUFFIX)])
            if json.dumps(embedded, sort_keys=True) != json.dumps(payload, sort_keys=True):
                raise ValueError("embedded data or input hashes differ")
            print(f"PASS: {len(FILES)} JSON payloads and SHA-256 hashes match")
        else:
            OUTPUT.parent.mkdir(parents=True, exist_ok=True)
            contents = json.dumps(payload, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
            OUTPUT.write_text(f"{PREFIX}{contents}{SUFFIX}", encoding="utf-8")
            print(f"Embedded {len(FILES)} JSON files in {OUTPUT.relative_to(ROOT)}")
    except (OSError, ValueError) as error:
        parser.exit(1, f"Dashboard data: {error}\n")


if __name__ == "__main__":
    main()
