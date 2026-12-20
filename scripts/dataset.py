"""共用的資料字典、長表結構與期別工具。"""

from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
import re

from fetch_sources import ROOT

INTERIM = ROOT / "data/interim"
PROCESSED = ROOT / "data/processed"
CATALOG = ROOT / "docs/data-catalog.md"

REGIONS = dict(zip(
    "TW TPE NWT TAO TXG TNN KHH HSQ HSZ KEE ILA MIA CHA NAN YUN CYQ CYI PIF TTT HUA PEN KIN LIE".split(),
    "全國 臺北市 新北市 桃園市 臺中市 臺南市 高雄市 新竹縣 新竹市 基隆市 宜蘭縣 苗栗縣 彰化縣 南投縣 雲林縣 嘉義縣 嘉義市 屏東縣 臺東縣 花蓮縣 澎湖縣 金門縣 連江縣".split(),
    strict=True,
))
SIX = "TPE NWT TAO TXG TNN KHH".split()
CORE = ["TW", *SIX, "HSQ", "HSZ"]
REGION_CODES = {name: code for code, name in REGIONS.items()} | {"臺灣地區": "TW"}
OLD_COUNTIES = {"臺中縣", "臺南縣", "高雄縣"}
INDUSTRIES = dict(zip(
    "IS IND B C D E F SVC G H I J K L M N P Q R S".split(),
    ("工業及服務業 工業 礦業及土石採取業 製造業 電力及燃氣供應業 用水供應及污染整治業 "
     "營建工程業 服務業 批發及零售業 運輸及倉儲業 住宿及餐飲業 出版影音及資通訊業 "
     "金融及保險業 不動產業 專業科學及技術服務業 支援服務業 教育業 "
     "醫療保健及社會工作服務業 藝術娛樂及休閒服務業 其他服務業").split(),
    strict=True,
))
CPI_ITEMS = {
    "cpi_all": "總指數", "cpi_food": "一.食物類", "cpi_food_away": "17.外食費",
    "cpi_housing": "三.居住類", "cpi_rent": "1.房租", "cpi_utilities": "5.水電燃氣",
    "cpi_clothing": "二.衣著類", "cpi_transport": "四.交通及通訊類",
    "cpi_medical": "五.醫藥保健類", "cpi_education": "六.教養娛樂類", "cpi_misc": "七.雜項類",
}
NAMES = {
    **{k: v.split(".")[-1] for k, v in CPI_ITEMS.items()},
    **{f"{k}_yoy": f"{v.split('.')[-1]}年增率" for k, v in CPI_ITEMS.items()},
    "cpi_all": "消費者物價總指數", "cpi_all_yoy": "消費者物價總指數年增率",
    "wage_total": "每人每月總薪資（平均數）",
    "wage_regular": "每人每月經常性薪資（平均數）",
    "wage_total_real": "每人每月實質總薪資（平均數）",
    "wage_regular_real": "每人每月實質經常性薪資（平均數）",
    "wage_total_industry": "每人每月總薪資（按行業）",
    "wage_regular_median_monthly": "每月經常性薪資中位數",
    "wage_annual_dist": "全年總薪資分布",
    "wage_annual_dist_real": "全年實質總薪資中位數及平均數",
    "wage_annual_median_group": "全年總薪資中位數（按特性）",
    "wage_annual_county": "全年總薪資（按工作所在縣市）",
    "wage_annual_median_mean_gap": "全年總薪資平均數減中位數",
    "wage_annual_median_mean_ratio": "全年總薪資中位數對平均數比值",
    "hh_disp_income_mean": "每戶可支配所得平均數",
    "hh_disp_income_median": "每戶可支配所得中位數",
    "pc_disp_income_mean": "每人可支配所得平均數",
    "pc_disp_income_median": "每人可支配所得中位數",
    "hh_consumption": "每戶消費支出",
    "hh_disp_income_mean_county": "每戶可支配所得平均數（按縣市）",
    "hpi": "住宅價格指數",
    "hpi_annual": "住宅價格指數年平均",
    "price_to_income": "房價所得比",
    "mortgage_burden": "房貸負擔率",
    "price_to_income_annual": "房價所得比年平均",
    "mortgage_burden_annual": "房貸負擔率年平均",
    "contract_price_avg_total": "買賣契約價格平均總價",
    "new_mortgage_rate": "新增購屋貸款平均利率",
    "new_mortgage_ltv": "新增購屋貸款平均成數",
    "new_mortgage_term": "新增購屋貸款平均期數",
    "five_bank_rate": "五大銀行新承做購屋貸款平均利率",
    "compare_index": "2013 年改基指數",
}
BREAK_TEXT = "2019 年起擴增研究發展服務業、學前教育及社會工作服務業，與 2018 年不可直接比較。"
METRO_TEXT = "2010 年底縣市合併改制，舊行政區的數值沿用官方欄名，跨改制期比較須確認轄區。"


@dataclass(frozen=True)
class Row:
    indicator_id: str
    region_code: str
    dim: str
    freq: str
    period: str
    value: float
    unit: str
    measure: str
    base: str
    status: str
    derived: int
    source_id: str
    note: str

    @property
    def series_key(self):
        return self.indicator_id, self.region_code, self.dim, self.freq

    @property
    def key(self):
        return (*self.series_key, self.period)


def row(indicator, period, value, source, *, region="TW", dim="", unit="元",
        measure="nominal", base="", status="final", derived=False, note=""):
    freq = "Q" if "Q" in period else "M" if "-" in period else "A"
    return Row(indicator, region, dim, freq, period, float(value), unit, measure,
               base, status, int(derived), source, note)


def exact_mean(values):
    """以十進位精確平均，避免二進位浮點讓 .xx5 邊界值少進位。"""
    values = [Decimal(str(value)) for value in values]
    return sum(values) / len(values)


def round_to(value, places=2):
    return float(Decimal(str(value)).quantize(Decimal(1).scaleb(-places), rounding=ROUND_HALF_UP))


def roc_year(value):
    match = re.fullmatch(r"(\d{2,3})\s*年", str(value).strip())
    return str(int(match[1]) + 1911) if match else None


def roc_quarter(value):
    year, quarter = value.split("Q")
    return f"{int(year) + 1911}Q{quarter}"


def roc_month(value):
    year, month = value.split("/")
    return f"{int(year) + 1911}-{int(month):02d}"


def shift(period, steps):
    year = int(period[:4])
    if len(period) == 4:
        return str(year + steps)
    separator = period[4]
    slots = 4 if separator == "Q" else 12
    shifted_year, index = divmod(year * slots + int(period[5:]) - 1 + steps, slots)
    size = 1 if separator == "Q" else 2
    return f"{shifted_year}{separator}{index + 1:0{size}d}"


def periods(start, end):
    period = start
    while period <= end:
        yield period
        period = shift(period, 1)


def region_meta(code):
    tier = "national" if code == "TW" else "six" if code in SIX else "hsinchu" if code in CORE else "other"
    return {"code": code, "name": REGIONS[code], "tier": tier}
