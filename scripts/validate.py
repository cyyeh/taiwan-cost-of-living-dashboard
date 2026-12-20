"""依 V01–V17 核查結構、官方原表、統計口徑及跨表一致性。"""

from collections import Counter, defaultdict
import csv
from dataclasses import fields
from math import isfinite
import re
from statistics import mean, median

from build_dataset import (
    COMPARISONS, COVERAGE_END, COVERAGE_START, DEFLATED, QUARTERLY, annualize, build_meta,
    build_tables, comparison_rows, coverage_markdown, index_rows, make_series, scenario, view_matches,
)
from dataset import (
    CATALOG, CORE, CPI_ITEMS, INTERIM, NAMES, PROCESSED, REGIONS, SIX, Row,
    periods, region_meta, round_to, shift,
)
from fetch_sources import SOURCES, integrity, read_json, write_json
import parse_dgbas as dgbas
import parse_moi as moi

MONTH = re.compile(r"20\d{2}-(?:0[1-9]|1[0-2])|19\d{2}-(?:0[1-9]|1[0-2])")
PATTERNS = {"A": re.compile(r"20\d{2}"), "Q": re.compile(r"20\d{2}Q[1-4]"), "M": MONTH}
VIEWS = ("timeline", "regions", "wage_structure")
CHECKS = {
    "V01": "結構、單位與統計口徑", "V02": "無非預期空值或遺漏", "V03": "涵蓋期間一致",
    "V04": "基期", "V04b": "住宅價格指數基期四季平均（資訊）",
    "V05": "CPI 年平均算法", "V06": "CPI 年增率", "V07": "實質薪資公式",
    "V08": "中位數序列銜接", "V09": "分布合理性", "V10": "負擔能力 PDF 解析",
    "V11": "負擔率公式重現", "V12": "房價指數雙來源核對", "V13": "異常跳動",
    "V14": "地區與命名", "V15": "日期對齊及情境參數", "V16": "清冊完整性", "V17": "原始檔完整性",
}


class Check:
    def __init__(self, identity):
        self.identity = identity
        self.checked = 0
        self.errors = 0
        self.warnings = 0
        self.details = []
        self.warning_details = []

    def expect(self, condition, detail, *, warn=False):
        self.checked += 1
        if condition:
            return
        if warn:
            self.warnings += 1
            self.warning_details.append(str(detail))
        else:
            self.errors += 1
            self.details.append(str(detail))

    def result(self):
        status = "FAIL" if self.errors else "WARN" if self.warnings else "PASS"
        return {
            "id": self.identity, "name": CHECKS[self.identity],
            "level": "WARN" if self.identity in {"V04b", "V11", "V13"} else "FAIL", "status": status,
            "checked": self.checked, "failed": self.errors + self.warnings,
            "details": (self.details + self.warning_details)[:20],
        }


def unit_measure(indicator, dim):
    if indicator.startswith("cpi_"):
        return ("%", "yoy", "2021=100") if indicator.endswith("_yoy") else ("指數", "index", "2021=100")
    if indicator in {"hpi", "hpi_annual", "compare_index"}:
        return "指數", "index", "2013=100" if indicator == "compare_index" else "2016=100"
    if indicator.startswith("price_to_income") or indicator == "wage_annual_median_mean_ratio":
        return "倍", "ratio", ""
    if indicator.startswith("mortgage_burden") or indicator in {"new_mortgage_rate", "new_mortgage_ltv", "five_bank_rate"}:
        return "%", "rate", ""
    if indicator == "new_mortgage_term":
        return "月", "nominal", ""
    if indicator == "wage_annual_dist" and dim.endswith(":pct_below_mean"):
        return "%", "rate", ""
    unit = "萬元" if indicator.startswith("wage_annual_") or indicator == "contract_price_avg_total" else "元"
    return (unit, "real", "2021年幣值") if indicator.endswith("_real") else (unit, "nominal", "")


def load_long_tables(check, expected):
    records = []
    actual_names = {path.stem for path in INTERIM.glob("*.csv")}
    check.expect(actual_names == expected.keys(), f"長表清單不符：{actual_names ^ expected.keys()}")
    for table in sorted(actual_names & expected.keys()):
        with (INTERIM / f"{table}.csv").open(encoding="utf-8", newline="") as file:
            reader = csv.DictReader(file)
            if reader.fieldnames != [field.name for field in fields(Row)]:
                check.expect(False, f"{table} 表頭不符")
                continue
            for index, item in enumerate(reader, 2):
                line = f"{table}:{index}"
                try:
                    item["value"] = float(item["value"])
                    item["derived"] = int(item["derived"])
                    record = Row(**item)
                    valid = (
                        record.indicator_id in NAMES and record.freq in PATTERNS
                        and PATTERNS[record.freq].fullmatch(record.period)
                        and record.status in {"preliminary", "revised", "final"}
                        and record.derived in {0, 1}
                        and (record.unit, record.measure, record.base) == unit_measure(record.indicator_id, record.dim)
                    )
                    check.expect(valid, f"{line} 期別、單位、基期或狀態不符")
                    records.append(record)
                except (TypeError, ValueError) as error:
                    check.expect(False, f"{line} 無法解析：{error}")
    return records


def shape_series(check, views):
    result = {}
    keys = {"id", "name", "region", "dim", "freq", "unit", "measure", "base",
            "derived", "method", "source_ids", "coverage", "flags", "points"}
    for view, data in views.items():
        valid = data.get("schema_version") == "1.0" and data.get("view") == view and isinstance(data.get("series"), list)
        check.expect(valid, f"{view} JSON 外框不符")
        if not valid:
            continue
        seen = set()
        for item in data["series"]:
            has_keys = isinstance(item, dict) and keys <= item.keys()
            check.expect(has_keys, f"{view} 序列欄位缺漏")
            if not has_keys:
                continue
            key = item["id"], item["region"], item["dim"], item["freq"]
            valid = (
                all(isinstance(field, str) for field in key) and item["id"] in NAMES
                and item["freq"] in PATTERNS and type(item["derived"]) is bool
                and isinstance(item["method"], str) and (bool(item["method"]) == item["derived"])
                and isinstance(item["source_ids"], list) and bool(item["source_ids"])
                and isinstance(item["flags"], list) and isinstance(item["coverage"], dict)
                and (item["unit"], item["measure"], item["base"]) == unit_measure(item["id"], item["dim"])
                and isinstance(item["points"], list) and bool(item["points"])
                and all(isinstance(point, list) and len(point) == 2 and
                        isinstance(point[0], str) and PATTERNS[item["freq"]].fullmatch(point[0])
                        and type(point[1]) in {int, float} for point in item["points"])
                and key not in seen
            )
            check.expect(valid, f"{view} {key} 欄位、期別、單位或主鍵不符")
            if valid:
                seen.add(key)
                canonical = {k: item[k] for k in keys}
                check.expect(key not in result or result[key] == canonical, f"{key} 跨視角資料不一致")
                result[key] = canonical
    return result


def check_required_coverage(check, views):
    expected = {}
    for indicator in {*CPI_ITEMS, *(f"{i}_yoy" for i in CPI_ITEMS)}:
        expected[indicator, "TW", "", "A"] = ("2005", "2025")
        expected[indicator, "TW", "", "M"] = ("2005-01", "2026-11")
    for indicator in (*dgbas.WAGE_SOURCES, *list(DEFLATED.values())[:2]):
        for dim in ("", "male", "female"):
            expected[indicator, "TW", dim, "A"] = ("2005", "2025")
            expected[indicator, "TW", dim, "M"] = ("2005-01", "2026-10")
    for region in ("TW", *SIX):
        expected["hpi", region, "", "Q"] = ("2012Q3", "2026Q2")
    for region in REGIONS.keys() - {"KIN", "LIE"}:
        for indicator in ("price_to_income", "mortgage_burden"):
            expected[indicator, region, "", "Q"] = ("2016Q3", "2026Q2")
    for region in CORE:
        expected["hh_disp_income_mean_county", region, "", "A"] = ("2005", "2025")
        for indicator in moi.MORTGAGE:
            expected[indicator, region, "", "Q"] = ("2009Q1", "2026Q1")
        if region != "TW":
            for metric in ("median", "mean"):
                for sex in ("all", "male", "female"):
                    expected["wage_annual_county", region, f"{metric}:{sex}", "A"] = ("2020", "2025")
    for population, start in (("all", "2013"), ("ftn", "2019")):
        for metric in ("Q1", "median", "Q3", "mean", "pct_below_mean", *(f"D{i}" for i in range(1, 10))):
            expected["wage_annual_dist", "TW", f"{population}:{metric}", "A"] = (start, "2025")
    expected["five_bank_rate", "TW", "", "M"] = ("2002-01", "2026-09")
    for key, (start, end) in expected.items():
        item = views.get(key, {})
        actual = [point[0] for point in item.get("points", [])]
        check.expect(actual == list(periods(start, end)), f"{key} 期別需完整涵蓋 {start}–{end}")


def verify_base(check, averages, data):
    check.expect(abs(data["cpi_all", "TW", "", "A", "2021"].value - 100) <= 0.05, "CPI 2021 年平均")
    _, hpi_base = moi.hpi_pdf()
    check.expect(hpi_base, "內政部住宅價格指數 PDF 表 2 基期須為 105 年全年")
    verify_hpi(check, data)
    for region in ("TW", *SIX):
        hpi_2016 = [data["hpi", region, "", "Q", f"2016Q{q}"].value for q in range(1, 5)]
        average = round_to(mean(hpi_2016), 4)
        detail = f"{REGIONS[region]}（{region}）2016 四季平均 {average:.4f}，與 100 相差 {average - 100:+.4f}"
        averages.expect(average == 100, detail, warn=True)
        if average == 100:
            averages.warning_details.append(detail)
    expected = {name + "(指數基期：民國110年=100)" for name in CPI_ITEMS.values()}
    items = {entry.findtext("Item") for entry in dgbas.ElementTree.parse(dgbas.RAW / dgbas.CPI_SOURCE / "pr0101a1m.xml").getroot()}
    for name in sorted(expected):
        check.expect(name in items, f"CPI 原表缺正確基期品項：{name}")


def verify_cpi(check_mean, check_yoy, data):
    monthly = {(r.indicator_id, r.period): r.value for r in dgbas.cpi_monthly()}
    for indicator in dgbas.CPI_TABLES:
        for year in range(2005, 2026):
            calculated = round_to(mean(data[indicator, "TW", "", "M", f"{year}-{m:02d}"].value for m in range(1, 13)))
            official = data[indicator, "TW", "", "A", str(year)].value
            check_mean.expect(abs(calculated - official) <= 0.0100001, f"{indicator} {year} {calculated}／{official}")
    for record in data.values():
        if record.freq == "M" and record.measure == "yoy":
            indicator = record.indicator_id.removesuffix("_yoy")
            prior_value = monthly[indicator, shift(record.period, -12)]
            calculated = (data[indicator, "TW", "", "M", record.period].value / prior_value - 1) * 100
            check_yoy.expect(abs(calculated - record.value) <= 0.05, f"{record.key} {calculated:.4f}／{record.value}")


def verify_real_wages(check, data):
    reverse = {target: source for source, target in DEFLATED.items()}
    for record in data.values():
        if record.indicator_id not in reverse:
            continue
        nominal = data[reverse[record.indicator_id], *record.key[1:]]
        cpi = data["cpi_all", "TW", "", record.freq, record.period]
        expected = round_to(nominal.value / cpi.value * 100)
        check.expect(expected == record.value, f"{record.key} {expected}／{record.value}")
    for year, official in dgbas.official_real_wages().items():
        calculated = data["wage_total_real", "TW", "", "A", year].value * 12
        check.expect(abs(calculated / official - 1) <= 0.001, f"官方年實質 {year} {calculated:.2f}／{official}")


def verify_release_overlap(check):
    old_dist = dgbas.distribution(dgbas.DIST_OLD, "all")
    new_dist = dgbas.distribution(dgbas.DIST_NEW, "all")
    for old_rows, new_rows, start in (
        (old_dist, new_dist, "2019"),
        (dgbas.county_wages(dgbas.DIST_OLD), dgbas.county_wages(dgbas.DIST_NEW), "2022"),
    ):
        old = index_rows(r for r in old_rows if start <= r.period <= "2023")
        new = index_rows(r for r in new_rows if start <= r.period <= "2023")
        for year in periods(start, "2023"):
            check.expect(any(k[-1] == year for k in old.keys() & new.keys()), f"薪資原發布表缺重疊期 {year}")
        for key in sorted(old.keys() | new.keys()):
            before, after = old.get(key), new.get(key)
            if before is None or after is None:
                check.expect(False, f"{key} 缺其中一版的原始值")
                continue
            warn = before.dim in {"all:mean", "all:pct_below_mean"}
            unit = "百分點" if before.measure == "rate" else before.unit
            change = round_to(after.value - before.value)
            check.expect(
                before.value == after.value,
                f"{key}　112 年版 {before.value:g}，114 年版 {after.value:g}，差 {change:+g} {unit}",
                warn=warn,
            )


def verify_distribution(check, data):
    groups = defaultdict(dict)
    for record in data.values():
        if record.indicator_id == "wage_annual_dist":
            population, metric = record.dim.split(":")
            groups[population, record.period][metric] = record.value
    for (population, year), group in groups.items():
        quantiles = [group[f"D{i}"] for i in range(1, 10)]
        valid = (
            all(a < b for a, b in zip(quantiles, quantiles[1:]))
            and quantiles[1] < group["Q1"] < quantiles[2] < group["median"]
            and quantiles[6] < group["Q3"] < quantiles[7]
            and group["median"] == quantiles[4] < group["mean"]
            and 0 <= group["pct_below_mean"] <= 100
        )
        check.expect(valid, f"{population} {year} 分位點順序、平均數或低於平均占比不符")


def verify_affordability(check_change, check_formula, data):
    records, changes = moi.affordability()
    for record in records:
        for offset, official in zip((-1, -4), changes[record.key], strict=True):
            prior = data.get((*record.series_key, shift(record.period, offset)))
            if prior is not None and official is not None:
                calculated = data[record.key].value - prior.value
                error = abs(calculated - official)
                detail = f"{record.key} 間隔 {-offset} 季，原表 {official:g}，重算 {calculated:.2f}"
                check_change.expect(error <= 0.011, detail, warn=error <= 0.5000001)
        if record.indicator_id != "mortgage_burden" or record.region_code != "TW":
            continue
        year, quarter = record.period.split("Q")
        months = [f"{year}-{m:02d}" for m in range(3 * int(quarter) - 2, 3 * int(quarter) + 1)]
        rate = mean(data["five_bank_rate", "TW", "", "M", month].value for month in months) / 1200
        ratio = data["price_to_income", "TW", "", "Q", record.period].value
        annuity = rate / (1 - (1 + rate) ** -240) if rate else 1 / 240
        calculated = ratio * 0.7 * annuity * 12 * 100
        check_formula.expect(abs(calculated - record.value) <= 1, f"{record.period} 官方 {record.value:g}%，重算 {calculated:.2f}%", warn=True)


def verify_hpi(check, data):
    pdf, _ = moi.hpi_pdf()
    api = {(r.region_code, r.period): r.value for r in data.values() if r.indicator_id == "hpi"}
    for key in sorted(pdf.keys() | api.keys()):
        check.expect(pdf.get(key) == api.get(key), f"{key} PDF {pdf.get(key)}／API {api.get(key)}")


def verify_jumps(check, data):
    rules = {"hpi": ("Q", 0.10), "price_to_income": ("Q", 2), "contract_price_avg_total": ("Q", 0.30)}
    breaks = []
    counts = Counter()
    for record in data.values():
        identity = record.indicator_id
        if identity in rules:
            rule = rules[identity]
        elif identity in CPI_ITEMS:
            rule = "M", 0.05
        elif identity in {"wage_total", "wage_regular", "wage_total_industry", "wage_total_real", "wage_regular_real"}:
            rule = "A", 0.15
        else:
            continue
        frequency, threshold = rule
        if record.freq != frequency:
            continue
        category = "建物類型子序列" if identity == "contract_price_avg_total" and record.dim else "全部類型"
        group = identity, category
        counts.setdefault(group, 0)
        previous = data.get((*record.series_key, shift(record.period, -1)))
        if previous is None:
            continue
        if record.note == "series_break_2019":
            breaks.append(record.series_key)
            continue
        change = (record.value - previous.value if identity == "price_to_income"
                  else (record.value / previous.value - 1))
        unit = " 倍" if identity == "price_to_income" else "%"
        shown = change if identity == "price_to_income" else change * 100
        exceeds = abs(change) > threshold
        counts[group] += exceeds
        check.expect(not exceeds,
                     f"{record.key} {previous.value:g} → {record.value:g}，變動 {shown:.2f}{unit}", warn=True)
    overview = "超門檻筆數（指標／序列）：" + "、".join(
        f"{indicator}／{category} {count}" for (indicator, category), count in sorted(counts.items())
    )
    exempt = "2019 口徑斷點豁免：" + "、".join(
        f"{indicator}/{dimension or '總計'}" for indicator, _, dimension, _ in sorted(breaks)
    )
    return overview, exempt, len(breaks)


def profile(index):
    groups = defaultdict(list)
    for record in index.values():
        groups[record.indicator_id, record.freq].append(record.value)
    return [{
        "indicator_id": indicator, "freq": freq, "count": len(values),
        "min": min(values), "p5": sorted(values)[int((len(values) - 1) * .05)],
        "median": median(values), "p95": sorted(values)[int((len(values) - 1) * .95)],
        "max": max(values), "zero_count": values.count(0),
    } for (indicator, freq), values in sorted(groups.items())]


def main():
    checks = {key: Check(key) for key in CHECKS}
    views = {view: read_json(PROCESSED / f"{view}.json") for view in VIEWS}
    meta = read_json(PROCESSED / "meta.json")
    catalog = CATALOG.read_text(encoding="utf-8")
    raw = integrity()
    expected = build_tables()
    records = load_long_tables(checks["V01"], expected)
    source_rows = index_rows(r for table in expected.values() for r in table)
    data = index_rows(records)
    series = shape_series(checks["V01"], views)
    ids = {source["source_id"] for source in read_json(SOURCES)["sources"]}
    for key in data.keys() | source_rows.keys():
        item = data.get(key)
        checks["V02"].expect(
            item is not None and isfinite(item.value) and item == source_rows.get(key),
            f"{key} 缺期、數值非有限或與來源重建值不符",
        )
    for key, item in series.items():
        points = [point[0] for point in item["points"]]
        flagged = {p for flag in item["flags"] if flag["type"] == "official_gap" for p in flag["periods"]}
        gaps = set(periods(points[0], points[-1])) - set(points)
        checks["V02"].expect(points == sorted(set(points)) and gaps == flagged
                             and all(isfinite(value) for _, value in item["points"]), f"{key} 序列缺期或重複")
        checks["V14"].expect(item["region"] in REGIONS, f"{key} 地區碼不符")
    check_required_coverage(checks["V02"], series)

    derived = records + annualize([r for r in records if r.indicator_id in QUARTERLY])
    derived += comparison_rows(derived)
    canonical = make_series(derived)
    canonical_by_key = {(s["id"], s["region"], s["dim"], s["freq"]): s for s in canonical}
    for key in series.keys() | canonical_by_key.keys():
        checks["V03"].expect(series.get(key) == canonical_by_key.get(key), f"{key} JSON 點位、涵蓋或旗標與長表不符")
    for view, data_view in views.items():
        expected_keys = {(s["id"], s["region"], s["dim"], s["freq"]) for s in canonical if view_matches(view, s)}
        actual = {(s["id"], s["region"], s["dim"], s["freq"]) for s in data_view["series"]}
        checks["V03"].expect(expected_keys == actual, f"{view} 視角序列集合不符")
    expected_meta = build_meta(canonical, raw, meta["generated_at"])
    checks["V03"].expect(meta["indicators"] == expected_meta["indicators"], "meta 涵蓋資訊與序列不符")
    doc_coverage = catalog.split(COVERAGE_START)[1].split(COVERAGE_END)[0]
    checks["V03"].expect(doc_coverage == coverage_markdown(meta), "清冊涵蓋區塊與 meta 不符")

    verify_base(checks["V04"], checks["V04b"], data)
    verify_cpi(checks["V05"], checks["V06"], data)
    verify_real_wages(checks["V07"], data)
    verify_release_overlap(checks["V08"])
    verify_distribution(checks["V09"], data)
    verify_affordability(checks["V10"], checks["V11"], data)
    verify_hpi(checks["V12"], data)
    jump_overview, jump_exemptions, series_breaks = verify_jumps(checks["V13"], data)

    for region in meta["regions"]:
        code = region["code"]
        checks["V14"].expect(code in REGIONS and region == region_meta(code), f"地區字典：{region}")
    for r in records:
        checks["V14"].expect(r.region_code in REGIONS, f"{r.key} 地區碼未定義")
    for item in views["regions"]["series"]:
        checks["V14"].expect(region_meta(item["region"])["tier"] == item.get("tier"), f"{item['region']} 地區層級錯誤")

    compare = [item for item in series.values() if item["id"] == "compare_index"]
    checks["V15"].expect({item["dim"] for item in compare} == COMPARISONS, "改基比較指標集合缺漏")
    for item in compare:
        checks["V15"].expect(item["points"][0] == ["2013", 100] and
                             [p for p, _ in item["points"]] == list(periods("2013", "2025")),
                             f"{item['dim']} 2013 基準或年度交集不符")
    checks["V15"].expect(read_json(PROCESSED / "scenario_baseline.json") == scenario(derived),
                         "情境基準的日期、數值、缺欄或年度聚合與長表不符")

    for indicator in meta["indicators"]:
        checks["V16"].expect(f"`{indicator}`" in catalog, f"清冊缺指標 {indicator}")
    for source in ids:
        checks["V16"].expect(f"`{source}`" in catalog, f"清冊缺來源 {source}")
    for r in records:
        checks["V16"].expect(r.source_id in ids, f"{r.key} 無有效來源")
    for item in series.values():
        checks["V16"].expect(set(item["source_ids"]) <= ids, f"{item['id']} 無有效來源")
    checks["V16"].expect(meta["sources"] == expected_meta["sources"], "meta 來源字典與清單不符")

    # integrity 已重算檔案雜湊及位元組數，並逐檔核對清單。
    for item in raw:
        checks["V17"].expect(bool(re.fullmatch(r"[0-9a-f]{64}", item["sha256"])), f"{item['name']} 雜湊格式錯誤")
    checks["V17"].expect(meta["build"] == expected_meta["build"], "meta 原始快照摘要不符")
    results = [check.result() for check in checks.values()]
    jump_result = next(result for result in results if result["id"] == "V13")
    jump_result["details"] = [jump_overview, *jump_result["details"][:18], jump_exemptions]
    summary = {status: sum(r["status"] == status for r in results) for status in ("PASS", "WARN", "FAIL")}
    write_json(PROCESSED / "validation_report.json", {
        "schema_version": "1.0", "snapshot_at": meta["build"]["generated_at"],
        "summary": summary, "checks": results, "series_break_exemptions": series_breaks,
        "profile": profile(data),
    })
    meta["validation_summary"] = summary
    write_json(PROCESSED / "meta.json", meta)
    for result in results:
        print(f"{result['id']} {result['status']:4} {result['name']}（檢查 {result['checked']} 筆，差異 {result['failed']} 筆）")
        if result["details"]:
            print("     " + result["details"][0])
    print("驗證摘要：" + "／".join(f"{status} {count}" for status, count in summary.items()))
    return int(summary["FAIL"] > 0)


if __name__ == "__main__":
    raise SystemExit(main())
