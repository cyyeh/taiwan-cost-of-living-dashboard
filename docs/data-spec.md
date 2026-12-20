# 資料結構與驗證規格（data-spec）

> 版本：1.1（2026-12-21，Data_Architect 定案；1.1 修訂 V04／V08／V13 判定規則）
> 用途：`@Data_Engineer` 實作 `scripts/` 的唯一依據；`@Data_Auditor` 查核對照基準。
> 來源清單：`data/sources.json`（下載依據）；來源說明與口徑：`docs/data-catalog.md`。

## 0. 總體決策

| 項目 | 決策 |
|---|---|
| 時間範圍 | 年資料核心區間 **2005–2025**；月／季資料保留至官方最新期（CPI 至 2026-11、薪資至 2026-10、房價指數至 2026Q2）。**不外推、不補值**。來源未涵蓋者即為缺口，於 `meta.json` 與清冊記錄。 |
| 期別表示 | 西元。年 `2025`；季 `2025Q2`；月 `2025-11`。民國年一律轉西元（民國 + 1911）。 |
| 基準年 | CPI 與實質金額：**2021（民國110年）=100**（官方現行基期）。住宅價格指數：**2016（民國105年全年）=100**（內政部原基期，不改基）。 |
| 比較用改基 | 僅在 `timeline.json` 的 `compare_index` 提供 **2013=100** 改基序列（2013 為住宅價格指數第一個完整年度），標示 `derived: true`。 |
| 金額單位 | 保留官方發布單位：月薪資「元」、全年總薪資分布「萬元」、住宅總價「萬元」、家庭所得「元」。每筆序列必附 `unit`，前端換算。 |
| 地區 | 全國 + 六都為核心；新竹縣、新竹市（延伸項）**納入**（負擔能力、縣市薪資、家庭所得、交易價、房貸條件皆有官方值）；住宅價格指數無新竹 → 記為缺口。其餘縣市凡來源表已有者一併保留，以 `tier` 區分。 |
| 租金（延伸項） | **納入** CPI 房租類指數（全國）。內政部租金統計（僅 2024 起、PDF）不納入，於清冊說明。 |
| 初步值 | 官方標示 Ⓟ（初步）、Ⓡ（修正）者保留並以 `status` 標記；年資料僅收完整年度（2026 不出年值）。 |
| 衍生值 | 一律 `derived: true` 並在 `method` 寫明公式（例：年平均＝12 個月算術平均，四捨五入至小數 2 位）。 |

## 1. 目錄結構

```
data/
  sources.json                 # 下載清單（Data_Architect 維護；腳本只讀）
  raw/                         # 官方原始檔，原樣保存、不得修改
    manifest.json              # 每檔：source_id、url、下載時間（UTC）、bytes、sha256
    dgbas/…  moi/…             # 依 source_id 分資料夾，檔名用 sources.json 的 name
  interim/                     # 整理後長表 CSV（UTF-8，含表頭，無 BOM）
    cpi_monthly.csv  cpi_annual.csv
    wage_monthly.csv  wage_annual.csv  wage_industry_annual.csv
    wage_distribution_annual.csv  wage_group_median_annual.csv  wage_county_annual.csv
    household_income_annual.csv
    hpi_quarterly.csv  affordability_quarterly.csv
    contract_price_quarterly.csv  mortgage_terms_quarterly.csv  mortgage_rate_monthly.csv
  processed/                   # 前端直接讀取
    meta.json  timeline.json  regions.json  wage_structure.json  scenario_baseline.json
    validation_report.json
scripts/
  fetch_sources.py             # 依 sources.json 下載 → data/raw，寫 manifest；--offline 只用既有檔
  build_dataset.py             # raw → interim → processed；並重寫清冊中的涵蓋期間自動區塊
  validate.py                  # 執行第 5 節所有檢核，輸出 validation_report.json，失敗時 exit 1
  run_all.sh                   # 一鍵：fetch（可選 --offline）→ build → validate，印出繁中摘要
requirements.txt               # 固定版本；PDF 解析請用可 pip 安裝的套件（如 pdfplumber），勿依賴系統執行檔
```

## 2. 長表 CSV 共同欄位（interim/*.csv）

| 欄位 | 型別 | 說明 |
|---|---|---|
| `indicator_id` | str | 見第 3 節指標字典 |
| `region_code` | str | 見第 4 節地區字典；無地區維度者填 `TW` |
| `dim` | str | 額外維度（行業代碼、性別、年齡組、分位點、建物類型等）；無則空字串 |
| `freq` | M/Q/A | 月／季／年 |
| `period` | str | `2025-11`、`2025Q2`、`2025` |
| `value` | float | 數值；**不得為空**（缺值列直接不輸出） |
| `unit` | str | `指數`、`%`、`元`、`萬元`、`倍`、`月` |
| `measure` | str | `nominal`、`real`、`index`、`ratio`、`rate`、`yoy` |
| `base` | str | 例 `2021=100`、`2016=100`、`2021年幣值`；無則空 |
| `status` | str | `final`、`preliminary`（Ⓟ）、`revised`（Ⓡ） |
| `derived` | 0/1 | 是否為本專案計算 |
| `source_id` | str | 對應 `data/sources.json` |
| `note` | str | 口徑旗標，如 `series_break_2019`、`small_sample` |

## 3. 指標字典（indicator_id）

### 3.1 物價（主計總處）
| id | 名稱 | 頻率／期間 | 來源 | 備註 |
|---|---|---|---|---|
| `cpi_all` | 消費者物價總指數 | M 2005-01–2026-11；A 2005–2025 | `dgbas_cpi_basic_monthly`；年值取 `dgbas_cpi_long_table` 累計平均 | 2021=100 |
| `cpi_food` | 食物類 | 同上 | 月 XML；年值＝月平均（derived） | |
| `cpi_food_away` | 外食費 | 同上 | 同上 | |
| `cpi_housing` | 居住類 | 同上 | 同上 | |
| `cpi_rent` | 房租（延伸：租金指數） | 同上 | 月 XML；年值取 `dgbas_cpi_rent_table` 累計平均 | 含住宅租金及學校住宿費 |
| `cpi_utilities` | 水電燃氣 | 同上 | 月 XML | |
| `cpi_clothing` `cpi_transport` `cpi_medical` `cpi_education` `cpi_misc` | 衣著／交通及通訊／醫藥保健／教養娛樂／雜項類 | 同上 | 月 XML | 供細項切換 |
| `<上列>_yoy` | 年增率 | M：官方 XML「年增率(%)」；A：總指數、房租取官方表，其餘計算 | | measure=yoy |

### 3.2 薪資（主計總處）
| id | 名稱 | 頻率／期間 | 來源 | 備註 |
|---|---|---|---|---|
| `wage_total` | 每人每月總薪資（平均數） | M 2005-01–2026-10；A 2005–2025 | `dgbas_wage_total_monthly` | 全體受僱員工、工業及服務業；`dim` 可為 `male`/`female` |
| `wage_regular` | 每人每月經常性薪資（平均數） | 同上 | `dgbas_wage_regular_monthly` | |
| `wage_total_real` `wage_regular_real` | 實質薪資 | 同上 | 計算：名目 ÷ 同期 CPI × 100 | derived；base=`2021年幣值` |
| `wage_total_industry` | 每人每月總薪資，按行業 | A 2005–2025 | mp05001 各行業欄 | `dim`=行業代碼（見 4.2）；教育業早年為「-」→ 不輸出 |
| `wage_regular_median_monthly` | 每月經常性薪資中位數（全體受僱員工） | A 2020–2025 | `dgbas_wage_annual_release_2025` 表5 | 官方值 |
| `wage_annual_dist` | 全年總薪資分布：`D1`…`D9`、`Q1`、`median`、`Q3`、`mean`、`pct_below_mean` | A：全體受僱員工 2013–2025；本國籍全時 2019–2025 | 2013–2018 取 `dgbas_earnings_median_2023`；2019–2025 取 `dgbas_earnings_median_2025` | `dim`=`all:D1`、`ftn:median` 等（all=全體，ftn=本國籍全時）；萬元 |
| `wage_annual_median_group` | 全年總薪資中位數，按特性（性別、年齡、教育、規模、行業） | A 2019–2025 | `dgbas_earnings_median_2025` 表5（ftn）、表6（all） | `dim`=`all|sex:female` 形式 |
| `wage_annual_county` | 全年總薪資中位數／平均數（總計、男、女），按工作所在縣市 | A 2020–2025 | 2020–2021 取 `dgbas_earnings_median_2023` 表7；2022–2025 取 `dgbas_earnings_median_2025` 表9 | 本國籍全時；**兩表欄位順序相反**（112年版先平均後中位數，114年版先中位數後平均） |

### 3.3 家庭所得（主計總處家庭收支調查）
| id | 名稱 | 頻率／期間 | 來源 |
|---|---|---|---|
| `hh_disp_income_mean` `hh_disp_income_median` | 每戶可支配所得平均數／中位數 | A 2005–2025 | `dgbas_fies_key_indicators` |
| `pc_disp_income_mean` `pc_disp_income_median` | 每人可支配所得平均數／中位數 | 同上 | 同上 |
| `hh_consumption` | 每戶消費支出 | 同上 | 同上 |
| `hh_disp_income_mean_county` | 每戶可支配所得平均數，按縣市 | A 2005–2025 | `dgbas_fies_disp_income_by_county` |

### 3.4 房價與房貸（內政部不動產資訊平台）
| id | 名稱 | 頻率／期間 | 來源 | 備註 |
|---|---|---|---|---|
| `hpi` | 住宅價格指數 | Q 2012Q3–2026Q2；全國＋六都 | `moi_hpi_api`（並以 `moi_hpi_release_pdf` 表2 交叉核對） | 2016=100 |
| `hpi_annual` | 住宅價格指數年平均 | A 2013–2025 | 計算：4 季平均 | derived |
| `price_to_income` | 房價所得比 | Q 2016Q3–2026Q2；全國＋22 縣市 | `moi_affordability_pdf` | 倍；`note` 帶 `small_sample`（表中 * 號） |
| `mortgage_burden` | 房貸負擔率（105Q3–108Q4 發布稱「貸款負擔率」；109Q1 起表頭改稱「房貸負擔率」，該期定義表仍沿用舊稱；公式相同） | 同上 | 同上 | % |
| `price_to_income_annual` `mortgage_burden_annual` | 年平均 | A 2017–2025 | 計算：4 季平均 | derived |
| `contract_price_avg_total` | 買賣契約價格平均總價 | Q 2009Q4–2026Q3；縣市 | `moi_contract_price_avg_total` | 萬元；`dim`=建物類型（空字串=全部類型）；只收縣市層級，不收鄉鎮 |
| `new_mortgage_rate` `new_mortgage_ltv` `new_mortgage_term` | 新增購屋貸款平均利率／成數／期數 | Q 2009Q1–2026Q1；縣市 | `moi_new_mortgage_*` | %、%、月 |
| `five_bank_rate` | 五大銀行新承做購屋貸款平均利率 | M 2002-01–2026-09 | `moi_five_bank_rate_api` | % |

### 3.5 衍生（比較用）
| id | 說明 |
|---|---|
| `compare_index` | 2013=100 改基：`cpi_all`、`cpi_food`、`cpi_food_away`、`cpi_rent`、`wage_total`、`wage_total_real`、`wage_annual_dist:all:median`、`hh_disp_income_median`、`hpi_annual`(TW)；期間 2013–2025 |
| `wage_annual_dist_real` | 全年總薪資中位數與平均數的實質值（÷ 年 CPI × 100） |

## 4. 字典

### 4.1 地區（ISO 3166-2:TW 代碼，去除 `TW-` 前綴）
`TW` 全國／臺灣地區｜`TPE` 臺北市｜`NWT` 新北市｜`TAO` 桃園市｜`TXG` 臺中市｜`TNN` 臺南市｜`KHH` 高雄市｜`HSQ` 新竹縣｜`HSZ` 新竹市｜`KEE` 基隆市｜`ILA` 宜蘭縣｜`MIA` 苗栗縣｜`CHA` 彰化縣｜`NAN` 南投縣｜`YUN` 雲林縣｜`CYQ` 嘉義縣｜`CYI` 嘉義市｜`PIF` 屏東縣｜`TTT` 臺東縣｜`HUA` 花蓮縣｜`PEN` 澎湖縣｜`KIN` 金門縣｜`LIE` 連江縣。
`tier`：`national`／`six`（六都）／`hsinchu`（HSQ、HSZ）／`other`。名稱一律「臺」（來源「台」需轉換）。合併前舊縣（臺中縣、臺南縣、高雄縣）不進 processed。

### 4.2 行業代碼（mp05001 欄位）
`IS` 工業及服務業｜`IND` 工業｜`B` 礦業及土石採取業｜`C` 製造業｜`D` 電力及燃氣供應業｜`E` 用水供應及污染整治業｜`F` 營建工程業｜`SVC` 服務業｜`G` 批發及零售業｜`H` 運輸及倉儲業｜`I` 住宿及餐飲業｜`J` 出版影音及資通訊業｜`K` 金融及保險業｜`L` 不動產業｜`M` 專業科學及技術服務業｜`N` 支援服務業｜`P` 教育業｜`Q` 醫療保健及社會工作服務業｜`R` 藝術娛樂及休閒服務業｜`S` 其他服務業。中位數表行業名稱對應同一套代碼。

## 5. processed JSON 規格（前端直接讀取）

共同外框：
```json
{
  "schema_version": "1.0",
  "generated_at": "2026-12-21T00:00:00Z",
  "view": "timeline",
  "series": [
    {
      "id": "cpi_all", "name": "消費者物價總指數", "region": "TW", "dim": "",
      "freq": "A", "unit": "指數", "measure": "index", "base": "2021=100",
      "derived": false, "method": "", "source_ids": ["dgbas_cpi_long_table"],
      "coverage": {"start": "2005", "end": "2025"},
      "flags": [],
      "points": [["2005", 82.88], ["2006", 83.37]]
    }
  ]
}
```
- `points` 為 `[period, value]` 陣列，期別遞增；**涵蓋期間內不得出現 null**。官方本身缺期即切成兩段 `coverage`，或在 `flags` 註明。
- `flags` 例：`{"type":"series_break","period":"2019","text":"108年起擴增研究發展服務業等行業，與107年不可直接比較"}`、`{"type":"preliminary","from":"2026-01"}`、`{"type":"small_sample","periods":["2026Q2"]}`。

| 檔案 | 內容 |
|---|---|
| `meta.json` | `indicators`（id、中文名、單位、口徑、基期、來源 id、實際涵蓋期間、缺口說明）、`regions`、`industries`、`sources`（取自 sources.json，含連結）、`build`（產製時間、raw sha256 摘要）、`validation_summary`（PASS/WARN/FAIL 計數） |
| `timeline.json`（視角一：時間與購買力） | 年：CPI 各類、名目／實質總薪資與經常性薪資、全年總薪資中位數（名目／實質）、家庭可支配所得、`hpi_annual`(TW)、`compare_index`；月：CPI 各類、名目／實質薪資；季：`hpi` 全國＋六都 |
| `regions.json`（視角二：地區對比） | `price_to_income`、`mortgage_burden`（季＋年平均）、`hpi`（六都）、`wage_annual_county`、`hh_disp_income_mean_county`、`contract_price_avg_total`、`new_mortgage_*`；各地區附 `tier` |
| `wage_structure.json`（視角三：結構與分布） | `wage_annual_dist`（all／ftn）、中位數對平均數差距與比值（derived）、`wage_annual_median_group`、`wage_total_industry`、`wage_regular_median_monthly` |
| `scenario_baseline.json`（視角四：情境試算） | 見第 6 節 |
| `validation_report.json` | 第 7 節每項檢核：`id`、`name`、`level`(FAIL/WARN)、`status`(PASS/WARN/FAIL)、`checked`、`failed`、`details`(前 20 筆) |

## 6. 情境試算基準參數（scenario_baseline.json）

```json
{
  "schema_version": "1.0",
  "assumptions": {
    "moi_standard": {"loan_to_value": 0.7, "term_years": 20, "repayment": "本利均等攤還",
                     "rate_source": "five_bank_rate（當季月平均）"},
    "formula": {
      "monthly_payment": "P × r(1+r)^n / ((1+r)^n − 1)，r=年利率/12，n=年數×12",
      "mortgage_burden": "月付金 ÷ (年可支配所得 ÷ 12)",
      "price_to_income": "房屋總價 ÷ 年可支配所得"
    },
    "disclaimer": "參數取自官方統計，僅供情境示意，不構成財務或投資建議。"
  },
  "national": {
    "five_bank_rate": {"value": 0, "period": "2026-09"},
    "cpi_all_yoy": {"value": 0, "period": "2025"},
    "hh_consumption": {"value": 0, "period": "2025"}
  },
  "regions": [
    {
      "region_code": "TPE", "name": "臺北市", "tier": "six",
      "price_to_income": {"value": 0, "period": "2026Q2"},
      "mortgage_burden": {"value": 0, "period": "2026Q2"},
      "contract_price_avg_total": {"value": 0, "unit": "萬元", "period": "2025", "method": "2025 四季平均（全部建物類型）"},
      "contract_price_latest": {"value": 0, "unit": "萬元", "period": "2026Q3"},
      "wage_median_annual": {"value": 0, "unit": "萬元", "period": "2025", "population": "本國籍全時受僱員工（工作地）"},
      "wage_mean_annual": {"value": 0, "unit": "萬元", "period": "2025"},
      "hh_disp_income_mean": {"value": 0, "unit": "元", "period": "2025"},
      "new_mortgage_rate": {"value": 0, "period": "2026Q1"},
      "new_mortgage_ltv": {"value": 0, "period": "2026Q1"},
      "new_mortgage_term_months": {"value": 0, "period": "2026Q1"}
    }
  ]
}
```
（上方 0 為格式示意，實際值由腳本填入；任一欄缺官方值時省略該鍵並列入 `missing` 陣列，不得以他區或他期補值。）

## 7. 驗證規格（scripts/validate.py）

FAIL＝阻擋交付；WARN＝需在清冊或報告說明。

| id | 檢核 | 等級 | 規則 |
|---|---|---|---|
| V01 | 結構 | FAIL | interim CSV 必要欄位齊全、型別正確、期別格式合法；processed JSON 符合第 5 節外框 |
| V02 | 無非預期空值 | FAIL | `coverage` 內每期皆有值；`value` 無 NaN/inf |
| V03 | 涵蓋期間一致 | FAIL | 各序列實際起訖＝`meta.json` 宣告＝清冊自動區塊 |
| V04 | 基期 | FAIL | CPI 原始品項名含「民國110年=100」；`cpi_all` 2021 年平均在 100±0.05；住宅價格指數 PDF 表頭含「105 年全年=100」且 API 值與 PDF 逐筆相同（同 V12）。〔1.1 修訂〕`hpi` 2016 四季算術平均**不列硬性門檻**：內政部基期係以 2016 全年標準住宅估價設為 100，非季指數平均；改為 V04b（WARN，資訊性）列出各地區 2016 四季平均與 100 之差，並寫入清冊 |
| V05 | CPI 年平均算法 | FAIL | 12 個月平均（四捨五入 2 位）＝`cpispl.xls` 累計平均（總指數）及 `cpisplrent.xls`（房租），2005–2025 每年差 ≤0.01 |
| V06 | CPI 年增率 | FAIL | 由指數重算月年增率 vs 官方 XML 年增率，差 ≤0.05 個百分點 |
| V07 | 實質薪資公式 | FAIL | `real = nominal ÷ CPI × 100` 重算一致；並與官方檢核值比對：114年新聞稿（`dgbas_wage_annual_release_2025` PDF）「全體受僱員工每人全年實質總薪資平均數」109–114 年＝664,152／673,524／676,548／664,428／678,996／694,008 元，與 `wage_total` 年值 ×12 ÷ 年 CPI × 100 相對差 ≤0.1%（官方以各月平減後加總，且 114 年新聞稿為Ⓟ初步值，故不要求完全相同） |
| V08 | 中位數序列銜接 | FAIL/WARN | 〔1.1 修訂〕FAIL：112年版與114年版重疊年（2019–2023）之 Q1、中位數、Q3、D1–D9 **完全相同**；縣市表重疊年（2022–2023）中位數與平均數完全相同。WARN：全體受僱員工之 `mean` 與 `pct_below_mean` 重疊年差異逐筆列出（114 年版已修正 2019–2022 平均數 0.1–0.2 萬元）。銜接規則不變：2019 起一律取 114 年版、2013–2018 取 112 年版；`all:mean`、`all:pct_below_mean` 序列加 `flags: vintage_splice@2019` |
| V09 | 分布合理性 | FAIL | D1<…<D9；Q1<median<Q3；median＝D5；median<mean |
| V10 | 負擔能力 PDF 解析 | FAIL/WARN | 每季每地區：本季值−上季值 與表內「季變動值」、本季值−去年同季值 與「年變動值」比較；差 >0.5 → FAIL（解析錯誤）；0.011–0.5 → WARN（官方修正前期） |
| V11 | 負擔率公式重現 | WARN | 以 `price_to_income`、當季 `five_bank_rate` 月平均、7 成、20 年重算全國 `mortgage_burden`，差 ≤1.0 個百分點（實測 2026Q2：重算 42.38% vs 官方 42.37%） |
| V12 | 房價指數雙來源核對 | FAIL | API 值＝115Q2 PDF 表2（全國＋六都所有季別）完全相同 |
| V13 | 異常跳動 | WARN | CPI 月增 >5%；薪資年增 >15%（2019 標記 series_break 者豁免並列出）；`hpi` 季增 >10%；房價所得比季變動 >2 倍；買賣契約均價季變動 >30%。〔1.1 修訂〕`details` 首項須為各指標×（全部類型／建物類型子序列）之超門檻筆數彙總；`contract_price_avg_total` 建物類型子序列（`dim`≠空）加 `flags: volatile_subseries`（平均數、樣本少之縣市波動大），前端預設使用全部類型（`dim`=空） |
| V14 | 地區與命名 | FAIL | 地區碼皆在字典；processed 無「台」字地名、無合併前舊縣 |
| V15 | 日期對齊 | FAIL | `compare_index` 各序列皆有 2013 值且＝100；跨指標比較只用交集年度 |
| V16 | 清冊完整性 | FAIL | `meta.json` 每個 indicator_id 與 sources.json 每個 source_id 皆出現在 `docs/data-catalog.md`；自動區塊與 meta 一致 |
| V17 | 原始檔完整性 | FAIL | `data/raw` 每檔 sha256＝`manifest.json` |

輸出：終端機繁中摘要（每項 PASS/WARN/FAIL 與筆數）＋ `validation_report.json`；有 FAIL 時 exit code 1。

## 8. 清冊自動區塊

`build_dataset.py` 需以 `meta.json` 重寫 `docs/data-catalog.md` 中
`<!-- COVERAGE:START -->` 與 `<!-- COVERAGE:END -->` 之間的表格（indicator_id、名稱、地區數、頻率、實際起訖、基期、單位、來源 id、旗標）。其餘人工撰寫段落不得改動。
