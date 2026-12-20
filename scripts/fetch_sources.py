"""下載官方原檔，並釘選本次下載的內容雜湊。"""

import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import subprocess
import tempfile
from urllib.parse import urlencode

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data/raw"
SOURCES = ROOT / "data/sources.json"


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as output:
        temporary = Path(output.name)
        output.write((json.dumps(value, ensure_ascii=False, allow_nan=False, indent=2) + "\n").encode())
    temporary.replace(path)


def files():
    for source in read_json(SOURCES)["sources"]:
        for file in source["files"]:
            yield source, file


def file_metadata(source, file, content):
    return {
        "source_id": source["source_id"],
        "name": file["name"],
        "url": file["url"],
        **{key: file[key] for key in ("params", "form", "quarter_roc") if key in file},
        "bytes": len(content),
        "sha256": sha256(content).hexdigest(),
    }


def integrity():
    manifest = read_json(RAW / "manifest.json")["files"]
    records = {(item["source_id"], item["name"]): item for item in manifest}
    expected = {(source["source_id"], file["name"]) for source, file in files()}
    if set(records) != expected or len(manifest) != len(expected):
        raise ValueError("下載清冊與來源清單的檔案集合不一致")
    for source, file in files():
        key = source["source_id"], file["name"]
        content = (RAW / key[0] / key[1]).read_bytes()
        metadata = file_metadata(source, file, content)
        if not content or any(records[key].get(name) != value for name, value in metadata.items()):
            raise ValueError(f"原始檔與下載清冊不符：{key}")
    return manifest


class FormToken(HTMLParser):
    value = None

    def handle_starttag(self, tag, attrs):
        fields = dict(attrs)
        if tag == "input" and fields.get("name") == "__RequestVerificationToken":
            self.value = fields["value"]


def curl(url, *options):
    return subprocess.run(
        ["curl", "--fail", "--silent", "--show-error", "--location", "--retry", "2",
         "--connect-timeout", "15", "--max-time", "75", *options, url],
        capture_output=True, check=True,
    ).stdout


def download(source, file, staging):
    url = file["url"]
    match source["method"]:
        case "GET":
            content = curl(url)
        case "GET_JSON":
            content = curl(f"{url}?{urlencode(file['params'])}")
            if len(json.loads(content)["resultTable"]) < 2:
                raise ValueError(f"官方查詢回傳空表：{file['name']}")
        case "POST_FORM_E3030":
            with tempfile.TemporaryDirectory() as directory:
                jar = str(Path(directory) / "cookies")
                options = ["--cookie", jar, "--cookie-jar", jar]
                parser = FormToken()
                parser.feed(curl(url, *options).decode())
                if not parser.value:
                    raise ValueError("公開下載表單缺少驗證欄位")
                form = {**file["form"], "__RequestVerificationToken": parser.value}
                params = [part for k, v in form.items() for part in ("--data-urlencode", f"{k}={v}")]
                content = curl(url, *options, "--referer", url, *params)
        case method:
            raise ValueError(f"未知下載方式：{method}")
    signatures = {"pdf": b"%PDF-", "xls": bytes.fromhex("d0cf11e0"), "xlsx": b"PK"}
    format_name = file["name"].rsplit(".", 1)[-1]
    signature = signatures.get(format_name)
    if signature and not content.startswith(signature):
        raise ValueError(f"下載檔型不符：{file['name']}")
    if format_name == "csv" and "," not in content.decode("utf-8-sig").splitlines()[0]:
        raise ValueError(f"下載檔缺 CSV 表頭：{file['name']}")
    if format_name == "xml" and not content.lstrip(b"\xef\xbb\xbf \r\n").startswith(b"<?xml"):
        raise ValueError(f"下載檔缺 XML 宣告：{file['name']}")
    path = staging / source["source_id"] / file["name"]
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content)
    return {**file_metadata(source, file, content), "downloaded_at": datetime.now(UTC).isoformat(timespec="seconds")}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--offline", action="store_true", help="使用既有原始快照並核對完整性")
    args = parser.parse_args()
    if not args.offline:
        RAW.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=RAW) as directory:
            staging = Path(directory)
            with ThreadPoolExecutor(max_workers=8) as pool:
                pending = [pool.submit(download, source, file, staging) for source, file in files()]
                records = [task.result() for task in pending]
            for item in records:
                relative = Path(item["source_id"]) / item["name"]
                (RAW / relative).parent.mkdir(parents=True, exist_ok=True)
                (staging / relative).replace(RAW / relative)
            write_json(RAW / "manifest.json", {"files": records})
    print(f"官方原始檔已核對：{len(integrity())} 個")


if __name__ == "__main__":
    main()
