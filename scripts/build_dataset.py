"""從原始快照產生長表、四個前端視角及資料清冊涵蓋期間。"""

from collections import defaultdict
import csv
from dataclasses import asdict, fields, replace
from hashlib import sha256
import json

from dataset import (
    BREAK_TEXT, CATALOG, CPI_ITEMS, INDUSTRIES, INTERIM, METRO_TEXT, NAMES,
    PROCESSED, REGIONS, Row, exact_mean, periods, region_meta, round_to, shift,
)
from fetch_sources import SOURCES, integrity, read_json, write_json
import parse_dgbas as dgbas
import parse_moi as moi

COVERAGE_START = "<!-- COVERAGE:START -->"
COVERAGE_END = "<!-- COVERAGE:END -->"
DEFLATE = "名目金額 ÷ 同期物價總指數 × 100，四捨五入至小數 2 位。"
METHODS = {
    "wage_total_real": DEFLATE, "wage_regular_real": DEFLATE, "wage_annual_dist_real": DEFLATE,
    "hpi_annual": "同年四季算術平均，四捨五入至小數 2 位。",
    "price_to_income_annual": "同年四季算術平均，四捨五入至小數 2 位。",
    "mortgage_burden_annual": "同年四季算術平均，四捨五入至小數 2 位。",
    "wage_annual_median_mean_gap": "同年同母體的平均數減中位數，四捨五入至小數 2 位。",
    "wage_annual_median_mean_ratio": "同年同母體的中位數除以平均數，四捨五入至小數 4 位。",
    "compare_index": "同序列當年原值 ÷ 2013 年原值 × 100，四捨五入至小數 2 位。",
}
DEFLATED = {"wage_total": "wage_total_real", "wage_regular": "wage_regular_real",
            "wage_annual_dist": "wage_annual_dist_real"}
QUARTERLY = {"hpi": "hpi_annual", "price_to_income": "price_to_income_annual",
             "mortgage_burden": "mortgage_burden_annual"}
COMPARISONS = {
    "cpi_all", "cpi_food", "cpi_food_away", "cpi_rent", "wage_total", "wage_total_real",
    "wage_annual_dist:all:median", "hh_disp_income_median", "hpi_annual",
}
POPULATIONS = {
    "all": "工業及服務業全體受僱員工",
    "ftn": "工業及服務業本國籍全時受僱員工",
}
# 家庭收支調查縣市表在縣市改制前各年的地區口徑（Data_Auditor 以民國98年家庭收支調查報告第2表驗算 2009 年值相符）
FIES_PRE_REFORM = {
    "NWT": "改制（2010-12-25）前各年為原臺北縣數值；改制僅更名，轄區相同。",
    "TAO": "升格（2014-12-25）前各年為原桃園縣數值；轄區相同。",
    "TXG": "改制（2010-12-25）前各年為原臺中縣與原臺中市按家庭戶數加權之合併值，對應現行臺中市轄區。",
    "TNN": "改制（2010-12-25）前各年為原臺南縣與原臺南市按家庭戶數加權之合併值，對應現行臺南市轄區。",
    "KHH": "改制（2010-12-25）前各年為原高雄縣與原高雄市按家庭戶數加權之合併值，對應現行高雄市轄區。",
}
GEOGRAPHY = {
    "household_income": "家庭收支調查之臺灣地區，不含金門縣和連江縣",
    "county_wages": "依工作所在市縣統計",
}


def index_rows(rows):
    index = {}
    for record in rows:
        if record.key in index:
            raise ValueError(f"長表主鍵重複：{record.key}")
        index[record.key] = record
    return index


def deflate(records, prices):
    return [replace(
        r, indicator_id=DEFLATED[r.indicator_id],
        value=round_to(r.value / prices[r.period] * 100), measure="real", base=dgbas.REAL_BASE, derived=1,
    ) for r in records]


def annualize(records):
    groups = defaultdict(list)
    for record in records:
        if record.period[:4] <= "2025":
            groups[(*record.series_key, record.period[:4])].append(record)
    annual = []
    for group in groups.values():
        if len({r.period for r in group}) != 4:
            continue
        first = group[0]
        annual.append(replace(
            first, indicator_id=QUARTERLY[first.indicator_id], freq="A", period=first.period[:4],
            value=round_to(exact_mean(r.value for r in group)), derived=1,
            note="small_sample" if any(r.note == "small_sample" for r in group) else "",
        ))
    return annual


def build_tables():
    prices_m = [r for r in dgbas.cpi_monthly() if "2005-01" <= r.period <= "2026-11"]
    prices_a = dgbas.cpi_annual()
    prices = {r.period: r.value for r in prices_m + prices_a if r.indicator_id == "cpi_all"}
    wages, industries = dgbas.wages()
    wage_real = deflate(wages, prices)
    dist = [r for r in dgbas.distribution(dgbas.DIST_OLD, "all") if r.period <= "2018"]
    dist += dgbas.distribution(dgbas.DIST_NEW, "all") + dgbas.distribution(dgbas.DIST_NEW, "ftn")
    stats = [r for r in dist if r.dim.split(":")[-1] in {"median", "mean"}]
    dist_real = deflate(stats, prices)
    dist_index = index_rows(stats)
    for record in stats:
        population, metric = record.dim.split(":")
        if metric == "median":
            average = dist_index[record.indicator_id, "TW", f"{population}:mean", "A", record.period]
            for indicator, value, unit, measure in (
                ("wage_annual_median_mean_gap", round_to(average.value - record.value), "萬元", "nominal"),
                ("wage_annual_median_mean_ratio", round_to(record.value / average.value, 4), "倍", "ratio"),
            ):
                dist.append(replace(
                    record, indicator_id=indicator, dim=population, value=value, unit=unit, measure=measure, derived=1,
                ))
    county = [r for r in dgbas.county_wages(dgbas.DIST_OLD) if r.period <= "2021"]
    county += dgbas.county_wages(dgbas.DIST_NEW)
    hh_national, hh_county = dgbas.household()
    hpi = moi.hpi()
    affordability, _ = moi.affordability()
    return {
        "cpi_monthly": prices_m, "cpi_annual": prices_a,
        "wage_monthly": [r for r in wages + wage_real if r.freq == "M"],
        "wage_annual": [r for r in wages + wage_real if r.freq == "A"] + dgbas.wage_regular_median(),
        "wage_industry_annual": industries, "wage_distribution_annual": dist + dist_real,
        "wage_group_median_annual": dgbas.group_wages(), "wage_county_annual": county,
        "household_income_annual": hh_national + hh_county,
        "hpi_quarterly": hpi, "affordability_quarterly": affordability,
        "contract_price_quarterly": moi.contract_prices(), "mortgage_terms_quarterly": moi.mortgage(),
        "mortgage_rate_monthly": moi.bank_rate(),
    }


def comparison_rows(records):
    groups = defaultdict(list)
    for record in records:
        identity = record.indicator_id
        if record.dim:
            identity += ":" + record.dim
        if record.region_code == "TW" and record.freq == "A" and identity in COMPARISONS:
            groups[identity].append(record)
    common = set.intersection(*(set(r.period for r in group) for group in groups.values()))
    common &= set(periods("2013", "2025"))
    if set(groups) != COMPARISONS or "2013" not in common:
        raise ValueError("缺少 2013 年比較基準")
    result = []
    for identity, group in groups.items():
        base = next(r for r in group if r.period == "2013")
        result.extend(
            replace(r, indicator_id="compare_index", dim=identity, value=round_to(r.value / base.value * 100),
                    unit="指數", measure="index", base="2013=100", derived=1)
            for r in group if r.period in common
        )
    return result


def series_sources(group, by_key):
    first = group[0]
    indicator = first.indicator_id
    sources = {r.source_id for r in group}
    if first.measure == "real" or (indicator == "compare_index" and first.dim == "wage_total_real"):
        sources.update(by_key["cpi_all", "TW", "", r.freq, r.period].source_id for r in group)
        sources.add("dgbas_real_wage_definition")
    if indicator in {"hpi", "hpi_annual"} or indicator == "compare_index" and first.dim == "hpi_annual":
        sources.add(moi.HPI_PDF)
    return sorted(sources)


def make_series(records):
    by_key = index_rows(records)
    groups = defaultdict(list)
    for record in records:
        groups[record.series_key].append(record)
    result = []
    for (indicator, region, dim, freq), group in sorted(groups.items()):
        group.sort(key=lambda r: r.period)
        first, last = group[0], group[-1]
        method = METHODS.get(indicator, "")
        if indicator.startswith("cpi_") and first.derived:
            method = ("本年與前一年各 12 個月原指數均值之變動率，四捨五入至小數 2 位。"
                      if first.measure == "yoy" else "12 個月原指數算術平均，四捨五入至小數 2 位。")
        flags = []
        observed = {r.period for r in group}
        gaps = [period for period in periods(first.period, last.period) if period not in observed]
        if gaps:
            flags.append({"type": "official_gap", "periods": gaps, "text": "官方來源未發布該期數值。"})
        for kind, matches in (
            ("preliminary", [r.period for r in group if r.status == "preliminary"]),
            ("revised", [r.period for r in group if r.status == "revised"]),
            ("small_sample", [r.period for r in group if r.note == "small_sample"]),
            ("official_zero", [r.period for r in group if r.note == "official_zero"]),
        ):
            if matches:
                flags.append({"type": kind, "periods": matches})
                if kind == "official_zero":
                    flags[-1]["text"] = "原表為零，該期平均條件不得作為房貸試算基準。"
        if freq == "M" and indicator.startswith("cpi_"):
            flags.append({"type": "subject_to_revision", "from": shift(last.period, -2),
                          "text": "主計總處提醒最近三個月資料可能修正。"})
        if any(r.note == "series_break_2019" for r in group):
            flags.append({"type": "series_break", "period": "2019-01" if freq == "M" else "2019", "text": BREAK_TEXT})
        if indicator == "wage_annual_dist" and dim in {"all:mean", "all:pct_below_mean"}:
            flags.append({"type": "vintage_splice", "period": "2019",
                          "text": "2013–2018 採 112 年版，2019 年起採 114 年版。"})
        if indicator == "contract_price_avg_total" and dim:
            flags.append({"type": "volatile_subseries",
                          "text": "建物類型的平均總價易受交易組成與樣本數影響，比較時預設使用全部類型。"})
        if indicator in {"contract_price_avg_total", *moi.MORTGAGE} and region in {"TXG", "TNN", "KHH"}:
            flags.append({"type": "geography_change", "period": "2011Q1", "text": METRO_TEXT})
        if indicator.startswith("hh_") or indicator.startswith("pc_"):
            if region == "TW":
                flags.append({"type": "geography", "text": GEOGRAPHY["household_income"]})
            elif region in FIES_PRE_REFORM:
                flags.append({"type": "geography_basis", "text": FIES_PRE_REFORM[region]})
        if indicator == "wage_annual_county":
            flags.append({"type": "geography", "text": GEOGRAPHY["county_wages"]})
        name = NAMES[indicator]
        if indicator == "compare_index":
            name = "全體受僱員工全年總薪資中位數" if dim == "wage_annual_dist:all:median" else NAMES[dim]
        result.append({
            "id": indicator, "name": name, "region": region, "dim": dim, "freq": freq,
            "unit": first.unit, "measure": first.measure, "base": first.base,
            "derived": bool(first.derived), "method": method,
            "source_ids": series_sources(group, by_key),
            "coverage": {"start": first.period, "end": last.period}, "flags": flags,
            "points": [[r.period, r.value] for r in group],
        })
    return result


def scenario(records):
    index = index_rows(records)
    national_periods = {"five_bank_rate": "2026-09", "cpi_all_yoy": "2025", "hh_consumption": "2025"}
    parameters = {
        "price_to_income": ("price_to_income", "2026Q2", ""),
        "mortgage_burden": ("mortgage_burden", "2026Q2", ""),
        "contract_price_latest": ("contract_price_avg_total", "2026Q3", ""),
        "wage_median_annual": ("wage_annual_county", "2025", "median:all"),
        "wage_mean_annual": ("wage_annual_county", "2025", "mean:all"),
        "hh_disp_income_mean": ("hh_disp_income_mean_county", "2025", ""),
        "new_mortgage_rate": ("new_mortgage_rate", "2026Q1", ""),
        "new_mortgage_ltv": ("new_mortgage_ltv", "2026Q1", ""),
        "new_mortgage_term_months": ("new_mortgage_term", "2026Q1", ""),
    }

    def point(record):
        return {"value": record.value, "unit": record.unit, "period": record.period}

    def lookup(indicator, region, period, dim=""):
        freq = "Q" if "Q" in period else "M" if "-" in period else "A"
        return index.get((indicator, region, dim, freq, period))

    regions = []
    for region in REGIONS:
        entry = region_meta(region)
        entry["region_code"] = entry.pop("code")
        missing = []
        for key, (indicator, period, dim) in parameters.items():
            record = lookup(indicator, region, period, dim)
            if record and record.note != "official_zero":
                entry[key] = point(record)
            else:
                missing.append(key)
        if "wage_median_annual" in entry:
            entry["wage_median_annual"]["population"] = "本國籍全時受僱員工（工作地）"
        quarters = [lookup("contract_price_avg_total", region, f"2025Q{q}") for q in range(1, 5)]
        if all(quarters):
            entry["contract_price_avg_total"] = {
                "value": round_to(exact_mean(r.value for r in quarters)), "unit": "萬元", "period": "2025",
                "method": "2025 四季算術平均（全部建物類型），四捨五入至小數 2 位",
            }
        else:
            missing.append("contract_price_avg_total")
        if missing:
            entry["missing"] = sorted(missing)
        regions.append(entry)
    return {
        "schema_version": "1.0",
        "assumptions": {
            "moi_standard": {"loan_to_value": 0.7, "term_years": 20, "repayment": "本利均等攤還",
                             "rate_source": "five_bank_rate（當季月平均）"},
            "formula": {
                "monthly_payment": "P × r(1+r)^n ÷ ((1+r)^n − 1)，r=年利率百分比÷100÷12，n=年數×12，零利率時為 P÷n",
                "mortgage_burden": "月付金 ÷ (年可支配所得 ÷ 12) × 100%",
                "price_to_income": "房屋總價 ÷ 年可支配所得",
            },
            "disclaimer": "參數取自官方統計，僅供情境示意。平均交易價格及所得的試算口徑與內政部發布指標的中位數口徑有別。",
        },
        "national": {indicator: point(lookup(indicator, "TW", period)) for indicator, period in national_periods.items()},
        "regions": regions,
    }


def build_meta(series, manifest, generated):
    groups = defaultdict(list)
    for item in series:
        groups[item["id"]].append(item)
    indicators = {}
    for indicator, group in sorted(groups.items()):
        coverage = {}
        for freq in sorted({s["freq"] for s in group}):
            matching = [s for s in group if s["freq"] == freq]
            coverage[freq] = {
                "start": min(s["coverage"]["start"] for s in matching),
                "end": max(s["coverage"]["end"] for s in matching),
                "region_count": len({s["region"] for s in matching}),
            }
        indicators[indicator] = {
            "id": indicator, "name": NAMES[indicator],
            "units": sorted({s["unit"] for s in group}),
            "measures": sorted({s["measure"] for s in group}),
            "bases": sorted({s["base"] for s in group if s["base"]}),
            "source_ids": sorted({source for s in group for source in s["source_ids"]}),
            "coverage": coverage,
            "flags": sorted({flag["type"] for s in group for flag in s["flags"]}),
            "series": [{key: s[key] for key in ("region", "dim", "freq", "coverage", "flags")} for s in group],
        }
    gaps = {
        "hpi": "2012Q2 以前無此指數，觀測地區為全國與六都。",
        "price_to_income": "目前快照自 2016Q3 收錄；內政部另有較早季報，未併入（口徑待核）。金門縣從 2023Q1 起有值，連江縣全期缺值。",
        "mortgage_burden": "目前快照自 2016Q3 收錄；內政部另有較早季報，未併入（口徑待核）。金門縣從 2023Q1 起有值，連江縣全期缺值。",
        "wage_annual_dist": "全體缺 2013 年以前同口徑資料，本國籍全時自 2019 年起。",
        "wage_total_industry": "教育業 2005–2008 年以「-」發布，保留缺口。",
        "wage_annual_county": "市縣表涵蓋本島 19 縣市與澎湖縣，缺金門、連江與全國合計。",
        "hh_disp_income_mean_county": GEOGRAPHY["household_income"],
        "contract_price_avg_total": "部分縣市及建物類型缺官方發布值，連江縣全期缺值。",
        **{indicator: "連江縣部分期別原表為零，保留並標記，試算欄省略。" for indicator in moi.MORTGAGE},
    }
    for key, text in gaps.items():
        indicators[key]["gap_note"] = text
    digest = sha256(json.dumps([(r["source_id"], r["name"], r["sha256"]) for r in manifest],
                               ensure_ascii=False).encode()).hexdigest()
    return {
        "schema_version": "1.0", "generated_at": generated, "indicators": indicators,
        "regions": [region_meta(code) for code in REGIONS], "industries": INDUSTRIES,
        "populations": POPULATIONS, "geography": GEOGRAPHY, "sources": read_json(SOURCES)["sources"],
        "build": {"generated_at": generated, "raw_sha256": digest, "raw_files": len(manifest)},
        "validation_summary": {},
    }


def coverage_markdown(meta):
    lines = [
        "| 指標 | 名稱 | 地區數 | 頻率 | 實際起訖 | 基期 | 單位 | 來源 | 旗標 |",
        "|---|---|---:|---|---|---|---|---|---|",
    ]
    for indicator, item in meta["indicators"].items():
        for freq, coverage in item["coverage"].items():
            source_ids = "、".join(f"`{source}`" for source in item["source_ids"])
            lines.append(
                f"| `{indicator}` | {item['name']} | {coverage['region_count']} | {freq} | "
                f"{coverage['start']}–{coverage['end']} | {'、'.join(item['bases']) or '—'} | "
                f"{'、'.join(item['units'])} | {source_ids} | {'、'.join(item['flags']) or '—'} |"
            )
    return "\n" + "\n".join(lines) + "\n"


def update_catalog(meta):
    content = CATALOG.read_text(encoding="utf-8")
    before, remaining = content.split(COVERAGE_START)
    _, after = remaining.split(COVERAGE_END)
    CATALOG.write_text(before + COVERAGE_START + coverage_markdown(meta) + COVERAGE_END + after, encoding="utf-8")


def view_matches(view, item):
    indicator = item["id"]
    if view == "timeline":
        return (indicator.startswith("cpi_") or indicator in {
            "wage_total", "wage_total_real", "wage_regular", "wage_regular_real", "hpi", "compare_index",
            "hh_disp_income_mean", "hh_disp_income_median", "pc_disp_income_mean", "pc_disp_income_median",
            "hh_consumption", "five_bank_rate",
        } or indicator == "hpi_annual" and item["region"] == "TW"
            or indicator in {"wage_annual_dist", "wage_annual_dist_real"} and item["dim"].endswith(":median"))
    if view == "regions":
        return (indicator in {"hpi", "hpi_annual", "wage_annual_county", "hh_disp_income_mean_county",
                              "contract_price_avg_total", *QUARTERLY.values(), *moi.MORTGAGE}
                or indicator in {"price_to_income", "mortgage_burden"})
    return indicator in {
        "wage_annual_dist", "wage_annual_dist_real", "wage_annual_median_mean_gap",
        "wage_annual_median_mean_ratio", "wage_annual_median_group", "wage_total_industry",
        "wage_regular_median_monthly",
    }


def main():
    manifest = integrity()
    # 產製時間綁定下載快照，離線重跑可得相同的檔案內容。
    generated = max(item["downloaded_at"] for item in manifest).replace("+00:00", "Z")
    tables = build_tables()
    records = [record for table in tables.values() for record in table]
    index_rows(records)
    records += annualize([r for r in records if r.indicator_id in QUARTERLY])
    records += comparison_rows(records)
    series = make_series(records)
    meta = build_meta(series, manifest, generated)

    INTERIM.mkdir(parents=True, exist_ok=True)
    for name, values in tables.items():
        with (INTERIM / f"{name}.csv").open("w", encoding="utf-8", newline="") as output:
            writer = csv.DictWriter(output, fieldnames=[field.name for field in fields(Row)], lineterminator="\n")
            writer.writeheader()
            writer.writerows(asdict(r) for r in sorted(values, key=lambda r: r.key))
    for view in ("timeline", "regions", "wage_structure"):
        selected = [dict(s, tier=region_meta(s["region"])["tier"]) if view == "regions" else s
                    for s in series if view_matches(view, s)]
        write_json(PROCESSED / f"{view}.json", {
            "schema_version": "1.0", "generated_at": generated, "view": view, "series": selected,
        })
    write_json(PROCESSED / "scenario_baseline.json", scenario(records))
    write_json(PROCESSED / "meta.json", meta)
    update_catalog(meta)
    print(f"轉換完成：{len(tables)} 份長表、{len(series)} 條序列、{len(records)} 筆觀測值")


if __name__ == "__main__":
    main()
