"""讀取內政部公開查詢、匯出 CSV 及發布 PDF。"""

import csv
from functools import cache
import logging
import re

from pypdf import PdfReader

from dataset import OLD_COUNTIES, REGION_CODES, roc_month, roc_quarter, row
from fetch_sources import RAW, SOURCES, read_json
from parse_dgbas import csv_rows

HPI_SOURCE = "moi_hpi_api"
HPI_PDF = "moi_hpi_release_pdf"
AFF_SOURCE = "moi_affordability_pdf"
RATE_SOURCE = "moi_five_bank_rate_api"
CONTRACT = "moi_contract_price_avg_total"
HPI_BASE = "2016=100"
MORTGAGE = {
    "new_mortgage_rate": ("%", "本季新增購置住宅貸款平均利率(%)"),
    "new_mortgage_ltv": ("%", "本季新增購置住宅貸款平均貸款成數"),
    "new_mortgage_term": ("月", "本季新增購置住宅貸款平均貸款期數"),
}

# 旋轉圖形的文字與統計表無關，解析後另查表格筆數及基期。
logging.getLogger("pypdf").setLevel(logging.ERROR)


def hpi():
    header, *records = read_json(RAW / HPI_SOURCE / "hpi_group11.json")["resultTable"]
    return [
        row("hpi", roc_quarter(period), value, HPI_SOURCE, region=REGION_CODES[name],
            unit="指數", measure="index", base=HPI_BASE)
        for period, *values in records for name, value in zip(header[1:], values, strict=True)
    ]


@cache
def hpi_pdf():
    path, = (RAW / HPI_PDF).glob("*.pdf")
    sections = []
    period_order = "TW NWT TPE TAO TXG TNN KHH".split()
    for page in PdfReader(path).pages:
        page_text = page.extract_text(extraction_mode="layout")
        if re.search(r"表\s*2\s+全國及六都住宅價格指數", page_text):
            sections.append(page_text)
        elif sections and re.search(r"表\s*3\s+全國及六都", page_text):
            break
        elif sections:
            sections.append(page_text)
    joined = "\n".join(sections)
    base = bool(re.search(r"105\s*年全年\s*=\s*100", joined))
    results = {}
    for match in re.finditer(r"^\s*(1\d{2})\s*年\s*第\s*([1-4])\s*季((?: +\d+\.\d+){7})\s*$", joined, re.M):
        year, quarter, values = match.groups()
        period = roc_quarter(f"{year}Q{quarter}")
        for region, value in zip(period_order, values.split(), strict=True):
            key = region, period
            if key in results:
                raise ValueError(f"住宅價格指數 PDF 期別重複：{key}")
            results[key] = float(value)
    return results, base


@cache
def affordability():
    source, = (s for s in read_json(SOURCES)["sources"] if s["source_id"] == AFF_SOURCE)
    result = []
    changes = {}
    rows_pattern = re.compile(
        r"^\s*(" + "|".join(REGION_CODES).replace("臺", "[臺台]") + r")\s*([*＊]?)\s+(.+)$"
    )
    header_pattern = re.compile(r"(1\d\d)\s*年\s*第\s*([1-4])\s*季\s*房價負擔能力指標")
    numeric = re.compile(r"[-−－]?\d+(?:\.\d+)?")
    missing = {"-", "－", "—", "–", "…"}
    for file in source["files"]:
        allowed = file["quarter_roc"]
        expected = {roc_quarter(allowed[:3] + q) for q in re.findall(r"Q[1-4]", allowed)}
        period = None
        emitted = set()
        for page in PdfReader(RAW / AFF_SOURCE / file["name"]).pages:
            text = page.extract_text(extraction_mode="layout")
            if "季變動值" in text and "年變動值" in text:
                headings = header_pattern.findall(text)
                candidates = [roc_quarter(f"{year}Q{quarter}") for year, quarter in headings]
                current = [value for value in candidates if value in expected]
                if current:
                    period = current[-1]
            if period is None:
                continue
            for line in text.splitlines():
                match = rows_pattern.match(line)
                if match is None:
                    continue
                name, star, values = match.groups()
                columns = values.split()
                if len(columns) != 6 or any(not numeric.fullmatch(v) and v not in missing for v in columns):
                    continue
                if columns[0] in missing and columns[3] in missing:
                    continue
                numbers = [None if value in missing else float(value.replace("−", "-").replace("－", "-"))
                           for value in columns]
                region = REGION_CODES[name.replace("台", "臺")]
                for offset, indicator, unit, measure in ((0, "mortgage_burden", "%", "rate"),
                                                         (3, "price_to_income", "倍", "ratio")):
                    value = numbers[offset]
                    if value is None:
                        continue
                    record = row(indicator, period, value, AFF_SOURCE, region=region, unit=unit,
                                 measure=measure, note="small_sample" if star else "")
                    if record.key in changes:
                        raise ValueError(f"負擔能力 PDF 有重複資料列：{file['name']} {record.key}")
                    result.append(record)
                    changes[record.key] = (numbers[offset + 1], numbers[offset + 2])
                if region == "TW":
                    emitted.add(period)
        if emitted != expected:
            raise ValueError(f"負擔能力 PDF 未解析到全部期別：{file['name']} {emitted}／{expected}")
    return result, changes


def bank_rate():
    _, *records = read_json(RAW / RATE_SOURCE / "five_bank_rate_group06.json")["resultTable"]
    return [
        row("five_bank_rate", roc_month(period), value, RATE_SOURCE, unit="%", measure="rate")
        for period, value in records
    ]


def contract_prices():
    path, = (RAW / CONTRACT).glob("*.csv")
    result = []
    for record in csv.DictReader(path.read_text(encoding="utf-8").lstrip("\ufeff").splitlines()):
        name = record["縣市"].replace("台", "臺")
        if record["鄉鎮市區"] or name in OLD_COUNTIES:
            continue
        result.append(row(
            "contract_price_avg_total", roc_quarter(record["資料期別"]), record["買賣契約價格平均總價"],
            CONTRACT, region=REGION_CODES[name], dim=record["建物類型"], unit="萬元",
        ))
    return result


def mortgage():
    result = []
    for indicator, (unit, column) in MORTGAGE.items():
        source = f"moi_{indicator}"
        path, = (RAW / source).glob("*.csv")
        header, *records = csv_rows(path)
        if header != ["資料期別", "縣市", column]:
            raise ValueError(f"新增房貸官方表頭變更：{path.name}")
        for period, name, value in records:
            name = name.replace("台", "臺")
            if name not in OLD_COUNTIES:
                result.append(row(
                    indicator, roc_quarter(period), value, source, region=REGION_CODES[name],
                    unit=unit, measure="rate" if unit == "%" else "nominal",
                    note="official_zero" if float(value) == 0 else "",
                ))
    return result
