"""讀取主計總處物價、薪資及家庭收支官方表。"""

import csv
from functools import cache
from pathlib import Path
import re
from statistics import mean
from xml.etree import ElementTree

import openpyxl
from pypdf import PdfReader
import xlrd

from dataset import CPI_ITEMS, INDUSTRIES, REGION_CODES, roc_year, round_to, row
from fetch_sources import RAW

CPI_SOURCE = "dgbas_cpi_basic_monthly"
CPI_TABLES = {
    "cpi_all": ("dgbas_cpi_long_table", "cpispl.xls"),
    "cpi_rent": ("dgbas_cpi_rent_table", "cpisplrent.xls"),
}
WAGE_SOURCES = {
    "wage_total": ("dgbas_wage_total_monthly", "mp05001.xml"),
    "wage_regular": ("dgbas_wage_regular_monthly", "mp05002.xml"),
}
RELEASE = "dgbas_wage_annual_release_2025"
DIST_OLD = "dgbas_earnings_median_2023"
DIST_NEW = "dgbas_earnings_median_2025"
CPI_BASE = "2021=100"
REAL_BASE = "2021年幣值"


def csv_rows(path: Path):
    return csv.reader(path.read_text(encoding="utf-8").lstrip("\ufeff").splitlines())


@cache
def sheets(source, number):
    path, = (RAW / source).glob(f"表{number}*.xlsx") if source != RELEASE else [RAW / source / f"表{number}.xlsx"]
    workbook = openpyxl.load_workbook(path, read_only=True, data_only=True)
    try:
        return [list(sheet.values) for sheet in workbook]
    finally:
        workbook.close()


@cache
def cpi_monthly():
    names = {name + "(指數基期：民國110年=100)": key for key, name in CPI_ITEMS.items()}
    result = []
    for item in ElementTree.parse(RAW / CPI_SOURCE / "pr0101a1m.xml").getroot():
        indicator = names.get(item.findtext("Item"))
        if indicator is None or item.findtext("FREQ") != "M":
            continue
        period = item.findtext("TIME_PERIOD").replace("M", "-")
        value = item.findtext("Item_VALUE")
        if not value:
            continue
        metric = item.findtext("TYPE")
        if metric not in ("原始值", "年增率(%)"):
            raise ValueError(f"CPI 表含未識別的觀測類型：{metric}")
        yoy = metric == "年增率(%)"
        result.append(row(
            indicator + ("_yoy" if yoy else ""), period, value, CPI_SOURCE,
            unit="%" if yoy else "指數", measure="yoy" if yoy else "index", base=CPI_BASE,
        ))
    return result


@cache
def cpi_annual():
    official = []
    for indicator, (source, filename) in CPI_TABLES.items():
        book = xlrd.open_workbook(RAW / source / filename)
        for index in range(2):
            sheet = book.sheet_by_index(index)
            for cells in sheet.get_rows():
                year = cells[0].value
                if not isinstance(year, float):
                    continue
                if not all(cell.ctype == xlrd.XL_CELL_NUMBER for cell in cells[1:14]):
                    continue
                official.append(row(
                    indicator + ("_yoy" if index else ""), str(int(year) + 1911),
                    cells[13].value, source, unit="%" if index else "指數",
                    measure="yoy" if index else "index", base=CPI_BASE,
                ))
    averages = {}
    monthly = {(r.indicator_id, r.period): r.value for r in cpi_monthly()}
    for indicator in CPI_ITEMS.keys() - CPI_TABLES.keys():
        for year in range(2004, 2026):
            averages[indicator, year] = mean(monthly[indicator, f"{year}-{m:02d}"] for m in range(1, 13))
    calculated = []
    for (indicator, year), average in averages.items():
        if year >= 2005:
            calculated.extend([
                row(indicator, str(year), round_to(average), CPI_SOURCE, unit="指數",
                    measure="index", base=CPI_BASE, derived=True),
                row(indicator + "_yoy", str(year), round_to((average / averages[indicator, year - 1] - 1) * 100),
                    CPI_SOURCE, unit="%", measure="yoy", base=CPI_BASE, derived=True),
            ])
    return [r for r in official if "2005" <= r.period <= "2025"] + calculated


def wages():
    industries = {name: code for code, name in INDUSTRIES.items()}
    result = []
    industry_rows = []
    for indicator, (source, filename) in WAGE_SOURCES.items():
        for node in ElementTree.parse(RAW / source / filename).getroot():
            record = {re.split(r"_[A-Za-z]", child.tag, 1)[0].strip("_").replace("_", ""): child.text
                      for child in node}
            raw_period = record["年月別"]
            status = {"Ⓟ": "preliminary", "Ⓡ": "revised"}.get(raw_period[-1], "final")
            code = raw_period.rstrip("ⓅⓇ")
            period = code if len(code) == 4 else f"{code[:4]}-{code[4:]}"
            if period < "2005" or period == "2026" or period > "2026-10":
                continue
            note = "series_break_2019" if period in ("2019", "2019-01") else ""
            for name, dim in (("工業及服務業", ""), ("男性", "male"), ("女性", "female")):
                result.append(row(indicator, period, record[name], source, dim=dim, status=status, note=note))
            if indicator == "wage_total" and len(period) == 4:
                for name, dim in industries.items():
                    if record[name] != "-":
                        industry_rows.append(row(
                            "wage_total_industry", period, record[name], source, dim=dim, status=status, note=note,
                        ))
    return result, industry_rows


def wage_regular_median():
    result = []
    year = None
    for cells in sheets(RELEASE, 5)[0]:
        label = str(cells[0]).replace(" ", "")
        year = roc_year(label.rstrip("ⓅⓇ")) or year
        if label == "中位數":
            value = str(cells[1])
            result.append(row(
                "wage_regular_median_monthly", year, value.rstrip("ⓅⓇ"), RELEASE,
                status={"Ⓟ": "preliminary", "Ⓡ": "revised"}.get(value[-1], "final"),
            ))
    return result


@cache
def official_real_wages():
    path, = (RAW / RELEASE).glob("*.pdf")
    for page in PdfReader(path).pages[:6]:
        page_text = page.extract_text(extraction_mode="layout")
        if not re.search(r"歷年工業及服務業平均受僱員工人數及薪資s*[－-]s*全體受僱員工", page_text):
            continue
        for line in page_text.splitlines():
            if "每人全年實質總薪資平均數" in line:
                values = [int(x.replace(" ", "")) for x in re.findall(r"\d{3} \d{3}", line)]
                if len(values) == 6:
                    return dict(zip(map(str, range(2020, 2026)), values, strict=True))
    raise ValueError("全年薪資新聞稿缺實質總薪資平均數列")


@cache
def distribution(source, population):
    numbers = (1, 2) if source == DIST_OLD or population == "ftn" else (3, 4)
    columns = [
        {"Q1": 6, "median": 10, "Q3": 14, "pct_below_mean": 20, "mean": 21},
        {f"D{i}": 1 + i * 2 for i in range(1, 10)},
    ]
    result = []
    for number, layout in zip(numbers, columns, strict=True):
        for cells in sheets(source, number)[0]:
            year = roc_year(cells[0])
            if year is None:
                continue
            for metric, column in layout.items():
                percentage = metric == "pct_below_mean"
                result.append(row(
                    "wage_annual_dist", year, cells[column], source, dim=f"{population}:{metric}",
                    unit="%" if percentage else "萬元", measure="rate" if percentage else "nominal",
                    note="series_break_2019" if year == "2019" and population == "all" else "",
                ))
    return result


@cache
def county_wages(source):
    result = []
    for sheet in sheets(source, 7 if source == DIST_OLD else 9):
        metrics = {"中位數(萬元)": "median", "平均數(萬元)": "mean"}
        metric_columns = [(metrics[sheet[2][column]], column) for column in (1, 4)]
        region = None
        for cells in sheet[4:]:
            caption = str(cells[0]).strip().replace("台", "臺").rstrip("＊*１２３123")
            if caption in REGION_CODES:
                region = REGION_CODES[caption]
            elif (year := roc_year(caption)) is not None:
                if region is None:
                    raise ValueError(f"縣市薪資表缺地區：{caption}")
                for metric, start in metric_columns:
                    for offset, sex in enumerate(("all", "male", "female")):
                        value = cells[start + offset]
                        if value not in ("-", "–", "－", "—", "…"):
                            result.append(row(
                                "wage_annual_county", year, value, source, region=region,
                                dim=f"{metric}:{sex}", unit="萬元",
                            ))
    return result


def group_wages():
    categories = {"性別": "sex", "年齡別": "age", "教育程度別": "education",
                  "員工規模別": "size", "行業別": "industry"}
    def normalize(name):
        return re.sub(r"[、﹑，,\s]", "", name)

    industries = {normalize(name): code for code, name in INDUSTRIES.items()}
    industries["教育服務業"] = "P"
    result = []
    for number, population in ((5, "ftn"), (6, "all")):
        category = "total"
        for sheet in sheets(DIST_NEW, number):
            years = {column: year for column, cell in enumerate(sheet[2]) if (year := roc_year(cell))}
            for cells in sheet[6:]:
                label = str(cells[0]).strip()
                if label in categories:
                    category = categories[label]
                    continue
                if not any(isinstance(cells[column], (int, float)) for column in years):
                    continue
                if category == "sex":
                    label = {"男": "male", "女": "female"}[label]
                elif category == "industry":
                    label = industries.get(normalize(label), label)
                for column, year in years.items():
                    result.append(row(
                        "wage_annual_median_group", year, cells[column], DIST_NEW, unit="萬元",
                        dim=f"{population}|{category}:{label}",
                        note="series_break_2019" if year == "2019" and population == "all" else "",
                    ))
    return result


def household():
    source = "dgbas_fies_key_indicators"
    path, = (RAW / source).glob("*.csv")
    columns = {
        "每戶可支配所得平均數-元": "hh_disp_income_mean",
        "每戶可支配所得中位數-元": "hh_disp_income_median",
        "每人可支配所得平均數-元": "pc_disp_income_mean",
        "每人可支配所得中位數-元": "pc_disp_income_median",
        "消費支出-元": "hh_consumption",
    }
    records = csv.DictReader(path.read_text(encoding="utf-8-sig").splitlines())
    national = [row(indicator, record["年"], record[key], source)
                for record in records if "2005" <= record["年"] <= "2025"
                for key, indicator in columns.items()]
    source = "dgbas_fies_disp_income_by_county"
    path, = (RAW / source).glob("*.csv")
    header, *records = csv_rows(path)
    regions = [REGION_CODES[caption.removesuffix("-元")] for caption in header[1:]]
    county = [row("hh_disp_income_mean_county", year, value, source, region=region)
              for year, *values in records if "2005" <= year <= "2025"
              for region, value in zip(regions, values, strict=True)]
    return national, county
