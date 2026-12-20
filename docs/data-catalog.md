# 資料來源清冊（data-catalog）

> 專案：複雜問題｜台灣物價、薪資與房價多面向分析
> 盤點：Data_Architect，2026-12-21（所有連結皆於當日實測免登入可下載）
> 下載清單：`data/sources.json`｜結構與驗證規格：`docs/data-spec.md`
> 原則：所有數值皆取自下列官方來源；不外推、不補值。缺口與口徑變更逐項記於本清冊。

## 一、來源總覽

| source_id | 機關 | 資料集／表號 | 格式 | 實測涵蓋 | 單位／基期 |
|---|---|---|---|---|---|
| `dgbas_cpi_basic_monthly` | 行政院主計總處 | 消費者物價基本分類指數（政府資料開放平臺 #6019；總體統計資料庫 A030101015） | XML | 1981-01–2026-11（月） | 指數，民國110年=100 |
| `dgbas_cpi_long_table` | 行政院主計總處 | 消費者物價指數及其年增率銜接表 `cpispl.xls` | XLS | 1959–2026-11；官方年平均至 2025 | 指數，民國110年=100 |
| `dgbas_cpi_rent_table` | 行政院主計總處 | 消費者物價房租類指數及其年增率 `cpisplrent.xls` | XLS | 1981-01–2026-11 | 指數，民國110年=100 |
| `dgbas_wage_total_monthly` | 行政院主計總處 | 歷年受僱員工每人每月總薪資 `mp05001.xml`（#9634） | XML | 年 1980–2025；月 1980-01–2026-10（2026 為Ⓟ） | 名目，元 |
| `dgbas_wage_regular_monthly` | 行政院主計總處 | 歷年受僱員工每人每月經常性薪資 `mp05002.xml`（#9663） | XML | 同上 | 名目，元 |
| `dgbas_wage_annual_release_2025` | 行政院主計總處 | 114年全年薪資及生產力統計新聞稿與附表1–10 | XLSX＋PDF | 2020–2025 | 元；實質＝CPI 110年=100 平減 |
| `dgbas_earnings_median_2025` | 行政院主計總處 | 114年受僱員工全年總薪資中位數及分布統計 表1–表9 | XLSX | 2019–2025；縣市表 2022–2025 | 名目，萬元 |
| `dgbas_earnings_median_2023` | 行政院主計總處 | 112年受僱員工全年總薪資中位數及分布統計 表1–表7 | XLSX | 2013–2023；縣市表 2020–2023 | 名目，萬元 |
| `dgbas_fies_key_indicators` | 行政院主計總處 | 家庭收支調查－家庭收支重要指標（#6429） | CSV | 1976–2025 | 名目，元 |
| `dgbas_fies_disp_income_by_county` | 行政院主計總處 | 家庭收支調查－平均每戶可支配所得按區域別分（#9415） | CSV | 1998–2025 | 名目，元 |
| `dgbas_real_wage_definition` | 行政院主計總處 | 答客問「實質薪資如何計算？」 | 網頁（引用） | — | 實質薪資＝名目薪資÷CPI×100 |
| `moi_hpi_api` | 內政部不動產資訊平台 | 價格指標 > 住宅價格指數（E2010Data，group11） | JSON | 2012Q3–2026Q2；全國＋六都 | 指數，民國105年全年=100 |
| `moi_hpi_release_pdf` | 內政部不動產資訊平台 | 115年第2季住宅價格指數發布內容（表2 全期） | PDF | 2012Q3–2026Q2 | 同上 |
| `moi_affordability_pdf` | 內政部不動產資訊平台 | 房價負擔能力指標統計成果（逐季 39 份 PDF） | PDF | 2016Q3–2026Q2（40 季）；全國及 21 縣市曾有發布值 | 倍、% |
| `moi_five_bank_rate_api` | 內政部不動產資訊平台（原始：中央銀行） | 五大銀行新承做購屋貸款平均利率（group06） | JSON | 2002-01–2026-09 | 年利率 % |
| `moi_rent_index_api` | 內政部不動產資訊平台（原始：主計總處） | CPI 房租類指數轉載（group05；僅交叉核對） | JSON | 2002-01–2026-10 | 指數，110年=100 |
| `moi_contract_price_avg_total` | 內政部不動產資訊平台 | 統計資訊整合項目下載區 > 買賣契約價格平均總價（T3/K1/N2） | CSV | 2009Q4–2026Q3；縣市、鄉鎮、建物類型 | 萬元 |
| `moi_new_mortgage_rate` | 內政部不動產資訊平台 | 本季新增購置住宅貸款平均利率（T5/K3/N2） | CSV | 2009Q1–2026Q1；縣市 | % |
| `moi_new_mortgage_ltv` | 內政部不動產資訊平台 | 本季新增購置住宅貸款平均貸款成數（T5/K3/N3） | CSV | 2009Q1–2026Q1；縣市 | % |
| `moi_new_mortgage_term` | 內政部不動產資訊平台 | 本季新增購置住宅貸款平均貸款期數（T5/K3/N4） | CSV | 2009Q1–2026Q1；縣市 | 月 |

連結（資料集頁）：
- 主計總處物價統計表：https://www.stat.gov.tw/cp.aspx?n=2665
- 薪資中位數及分布統計（114年）：https://www.stat.gov.tw/News_Content.aspx?n=2716&s=236912 ；（112年）：https://www.stat.gov.tw/News_Content.aspx?n=2716&s=234206
- 114年全年薪資新聞稿：https://www.stat.gov.tw/News_Content.aspx?n=2724&s=235863
- 政府資料開放平臺：https://data.gov.tw/dataset/6019 、/9634 、/9663 、/6429 、/9415
- 內政部住宅價格指數：https://pip.moi.gov.tw/Publicize/Info/E1060 ；房價負擔能力：https://pip.moi.gov.tw/Publicize/Info/E1050 ；價格指標查詢：https://pip.moi.gov.tw/Publicize/Info/E2010 ；整合項目下載區：https://pip.moi.gov.tw/Publicize/Info/E3030
- 檔案層級直接連結見 `data/sources.json`（87 個檔案）。

## 二、指標口徑與缺口（依分析視角）

### 2.1 物價（視角一：時間與購買力）
- **指標**：`cpi_all` 總指數、`cpi_food` 食物類、`cpi_food_away` 外食費、`cpi_housing` 居住類、`cpi_rent` 房租、`cpi_utilities` 水電燃氣，以及衣著、交通及通訊、醫藥保健、教養娛樂、雜項等大類；各附 `_yoy` 年增率。
- **口徑**：全體家庭、臺灣地區；指數基期民國110年（2021）=100。
- **年值**：總指數、房租採官方銜接表「累計平均」；其他分類為 12 個月算術平均（四捨五入至小數 2 位，derived），並以 V05 驗證此算法與官方年平均一致。
- **涵蓋**：月 2005-01–2026-11；年 2005–2025。2026 年不出年值。
- **注意**：官方註明「最近 3 個月資料均可能修正」（2026-09～11）；「家庭管理費用」「公共附加費」等細項起始較晚（1986、1991），不影響 2005 起區間。

### 2.2 薪資平均數（視角一、三）
- **指標**：`wage_total` 每人每月總薪資、`wage_regular` 每人每月經常性薪資（平均數），及其實質值、行業別值。
- **口徑**：工業及服務業全體受僱員工（含本國籍、外國籍、全時、部分工時）；名目新臺幣元；實質＝名目÷同期 CPI×100（主計總處官方公式），以 2021 年幣值表示。
- **範圍**：不含農林漁牧業、政府機關、小學以上各級公私立學校、宗教及職業團體等。
- **口徑變更**：
  1. **2019（民國108年）起擴增行業**：納入「研究發展服務業」「學前教育」「社會工作服務業」，官方註明「108年行業擴增幅度較大，當年數據不與前一年資料進行比較」→ 序列標 `series_break` @2019，2019 年增率不計算／不呈現。
  2. 2024-01 起依「110年工業及服務業普查」及「行業統計分類第11次修正」追溯校正歷年時間數列（本專案取用校正後版本）。
  3. 2026-09 標記為Ⓡ修正，2026-10 標記為Ⓟ初步。其餘期別依 XML 原標記。
- **官方檢核值**：114年全年新聞稿之全體受僱員工每人全年實質總薪資平均數 2020–2025（V07）。

### 2.3 薪資中位數與分布（視角三）
- **指標**：`wage_annual_dist`（D1–D9、Q1、中位數、Q3、平均數、低於平均數之員工比率）、`wage_annual_median_group`（性別、年齡、教育、規模、行業）、`wage_regular_median_monthly`（每月經常性薪資中位數）。
- **口徑**：全年總薪資（含年終、績效獎金、加班費等非經常性薪資），名目萬元。兩種母體：全體受僱員工（all）、本國籍全時受僱員工（ftn）。
- **涵蓋**：all 2013–2025（2013–2018 取 112 年版，2019–2025 取 114 年版）。2019–2023 的中位數、四分位、十分位完全一致，2019–2022 的平均數及 2019–2023 的低於平均數員工比率有版本差異。原表差異與 V08 檢核狀態見「驗證結果」；ftn 2019–2025；特性別 2019–2025；經常性薪資月中位數 2020–2025。
- **缺口**：2012 年僅見於舊口徑（108年版發布，未校正），**不納入**以免混用口徑；2005–2012 官方未編製本統計。2018 年以前不含研究發展服務業、學前教育、社會工作服務業。
- **版本差異（V08 WARN）**：114 年版修正了全體受僱員工 2019–2022 年平均數，以及 2019–2023 年低於平均數的員工比率。中位數、四分位、十分位與縣市值在重疊年完全一致。2013–2018 採 112 年版，2019 年起採 114 年版。全體平均數與低於平均數之員工比率的序列均標記 `vintage_splice@2019`。跨 2018–2019 年解讀時須留意發布版本及行業範圍變更。

### 2.4 縣市薪資（視角二）
- **指標**：`wage_annual_county` 全年總薪資中位數與平均數（總計、男、女）。
- **口徑**：本國籍全時受僱員工；按**工作所在市縣**（官方註：可能與居住地不同）；萬元。
- **涵蓋**：2020–2025（2020–2021 取 112年版表7，2022–2025 取 114年版表9；兩表欄位順序相反，重疊年 2022–2023 須一致）。新竹縣、新竹市皆有值。共 20 縣市，金門縣與連江縣未列在原表。

### 2.5 家庭可支配所得（視角一、二、四）
- **指標**：每戶／每人可支配所得平均數與中位數、每戶消費支出（全國）；每戶可支配所得平均數（縣市）。
- **口徑**：家庭收支調查，**臺灣地區**（不含金門、連江），名目元。縣市表僅有平均數、無中位數。
- **涵蓋**：全國 2005–2025；縣市 2005–2025（原表起自 1998）。
- **縣市改制前口徑（已查核）**：開放資料全期使用現行縣市名稱；改制前各年數值之地區口徑經 Data_Auditor 以《民國98年家庭收支調查報告》第2表驗算 2009 年值確認，數值保留原 CSV、不調整：
  - 新北市：改制（2010-12-25）前為原臺北縣（2009 年 922,690 元），改制僅更名，轄區相同。
  - 桃園市：升格（2014-12-25）前為原桃園縣（2009 年 940,942 元），轄區相同。
  - 臺中市、臺南市、高雄市：改制前為原縣與原市按家庭戶數加權之合併值，對應現行直轄市轄區（2009 年驗算：臺中 814,673.28→開放資料 814,673；臺南 770,803.99→770,804；高雄 869,558.67→869,558；原市單獨值分別為 857,845、863,995、928,214 元，不得混用）。
  - 其餘未改制縣市與年報逐筆相同。前端旗標 `geography_basis` 帶相同說明。

### 2.6 房價與負擔能力（視角一、二、四）
- **住宅價格指數 `hpi`**：內政部以實價登錄資料編製。基期為民國 105 年全年（2016）=100，涵蓋全國與六都、2012Q3–2026Q2。新竹縣市與 2012Q2 以前皆缺此指數。V04 以官方表頭和 API／PDF 逐筆一致為硬性檢核。官方基期以全年標準住宅估價為基準。四季算術平均為本專案衍生值，V04b 列出各地區四季平均與 100 的差。[內政部換基公告](https://www.nlma.gov.tw/ch/titlelist/news/3481)｜[115Q2 表 2](https://pip.moi.gov.tw/Publicize/Info/E1060)
- **房價所得比 `price_to_income`／房貸負擔率 `mortgage_burden`**：
  - 定義（內政部）：房價所得比＝中位數住宅價格÷中位數家戶可支配所得；房貸負擔率＝中位數住宅價格貸款月攤還額÷中位數月家戶可支配所得，以 20 年期本利均等攤還、貸款成數七成、五大銀行新承做購屋貸款利率計算。
  - 資料：房價自 2012Q3 起為實價登錄住宅交易中位數（2012Q2 以前為聯徵中心鑑估價，不在本專案區間）；所得以財政部綜所稅申報中位數為基礎，依主計總處經常性薪資逐季推估並以家庭收支調查調整。
  - 涵蓋：**2016Q3–2026Q2**，全國與 20 縣市（含新竹縣、新竹市）全期皆有值，金門縣自 2023Q1 起有值，連江縣全期缺值。取自逐季發布 PDF（各季首次發布值）。
  - **收錄範圍**：本專案快照從 2016Q3 收錄。平台歷史查詢 API（group03／04）於 2026-12-21 實測回傳空表。內政部歷史彙報及典藏另存較早期的負擔能力資料，尚待逐期核對期別、發布版本與統計口徑。[2016Q2 住宅資訊統計彙報](https://pip.moi.gov.tw/Upload/Statistics/season/105Q2/105Q2_105%E5%B9%B4%E7%AC%AC2%E5%AD%A3%E4%BD%8F%E5%AE%85%E8%B3%87%E8%A8%8A%E7%B5%B1%E8%A8%88%E5%BD%99%E5%A0%B1%E5%85%A8%E6%96%87.pdf#page=71)｜[2012Q3 房價負擔能力季報](https://pip.moi.gov.tw/ezfiles/ezfiles/0/1000/attach/72/pta_10081_264358_56469.pdf#page=8)
  - 名稱變更（逐份 PDF 複核）：105Q3–108Q4（2016Q3–2019Q4）全文稱「貸款負擔率」；109Q1（2020Q1）起內文與統計表表頭改稱「房貸負擔率」，但該期定義表仍寫「貸款負擔率」；109Q2（2020Q2）起全文統一為「房貸負擔率」。公式與定義未變，本專案一律稱「房貸負擔率」。
  - 樣本旗標：表中標 * 者（實價登錄樣本少於 100 筆，如澎湖縣、金門縣、臺東縣部分季別）→ `small_sample`。
  - 年平均（2017–2025）為四季算術平均（derived）。
- **買賣契約價格平均總價 `contract_price_avg_total`**：內政部不動產資訊平台發布，原始提供單位為金融聯合徵信中心。取借款人向金融機構提供的買賣契約所載價格，單位為萬元，可依建物類型（公寓、電梯大廈、透天厝、套房等）切分。實價登錄住宅成交價另用於內政部負擔能力指標。縣市序列涵蓋 2009Q4–2026Q3，連江縣未見資料，澎湖縣全部類型至 2024Q1。各區各類型缺期以 `official_gap` 明列。情境試算使用年內四季皆有發布值的平均總價。[內政部欄位定義](https://pip.moi.gov.tw/V3/E/SCRE0501.aspx)
- **新增購屋貸款條件**：平均利率、平均貸款成數、平均貸款期數，縣市層級，2009Q1–2026Q1。原 CSV 的連江縣有 43 筆利率零值、44 筆成數零值、44 筆期數零值，保留原數字並標記 `official_zero`。連江縣 2026Q1 的三項零值不作情境試算基準，對應欄位列入 `missing`。
- **五大銀行新承做購屋貸款平均利率**：月，2002-01–2026-09（原始資料：中央銀行）。

### 2.7 租金（延伸項）
- **納入**：`cpi_rent` CPI 房租類指數（全國，含住宅租金及學校住宿費），月 2005-01–2026-11、年 2005–2025。內政部轉載的 2002-01–2026-10 月值與主計總處原檔有 11 筆差異，最大為 0.03 指數點，前端採主計總處原檔。
- **不納入**：內政部「全國行政區租金統計」（僅 2024 年後、以 PDF 發布，無法對齊長期序列）；主計總處區域別（北中南東）房租年增率（僅年增率、自 2014 起，屬範圍外延伸）。

## 三、可選延伸項目納入結論

| 延伸項目 | 結論 | 理由 |
|---|---|---|
| 新竹縣、新竹市 | **納入**（負擔能力、縣市薪資、家庭所得、買賣契約均價、房貸條件） | 官方表皆有兩縣市獨立值且期間可對齊 |
| 新竹縣市住宅價格指數 | **缺口** | 內政部住宅價格指數僅編全國及六都 |
| 租金指數 | **納入** CPI 房租類（全國） | 長期月資料可與 CPI、薪資完全對齊 |
| 內政部租金統計 | 不納入 | 期間過短、PDF 發布 |

## 四、範圍外（僅註明，不擴張）
- 民間房價指數（國泰房地產指數、信義房價指數）：非官方統計，不使用（平台 group01 雖可查詢）。
- 實價登錄逐筆資料：屬爬蟲／逐筆資料，非本專案範圍。
- 主計總處縣市別 CPI、各縣市政府自編物價指數：口徑不一，不納入。

## 五、各指標實際涵蓋期間（自動產生）

<!-- COVERAGE:START -->
| 指標 | 名稱 | 地區數 | 頻率 | 實際起訖 | 基期 | 單位 | 來源 | 旗標 |
|---|---|---:|---|---|---|---|---|---|
| `compare_index` | 2013 年改基指數 | 1 | A | 2013–2025 | 2013=100 | 指數 | `dgbas_cpi_basic_monthly`、`dgbas_cpi_long_table`、`dgbas_cpi_rent_table`、`dgbas_earnings_median_2023`、`dgbas_earnings_median_2025`、`dgbas_fies_key_indicators`、`dgbas_real_wage_definition`、`dgbas_wage_total_monthly`、`moi_hpi_api`、`moi_hpi_release_pdf` | series_break |
| `contract_price_avg_total` | 買賣契約價格平均總價 | 22 | Q | 2009Q4–2026Q3 | — | 萬元 | `moi_contract_price_avg_total` | geography_change、official_gap、volatile_subseries |
| `cpi_all` | 消費者物價總指數 | 1 | A | 2005–2025 | 2021=100 | 指數 | `dgbas_cpi_basic_monthly`、`dgbas_cpi_long_table` | subject_to_revision |
| `cpi_all` | 消費者物價總指數 | 1 | M | 2005-01–2026-11 | 2021=100 | 指數 | `dgbas_cpi_basic_monthly`、`dgbas_cpi_long_table` | subject_to_revision |
| `cpi_all_yoy` | 消費者物價總指數年增率 | 1 | A | 2005–2025 | 2021=100 | % | `dgbas_cpi_basic_monthly`、`dgbas_cpi_long_table` | subject_to_revision |
| `cpi_all_yoy` | 消費者物價總指數年增率 | 1 | M | 2005-01–2026-11 | 2021=100 | % | `dgbas_cpi_basic_monthly`、`dgbas_cpi_long_table` | subject_to_revision |
| `cpi_clothing` | 衣著類 | 1 | A | 2005–2025 | 2021=100 | 指數 | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_clothing` | 衣著類 | 1 | M | 2005-01–2026-11 | 2021=100 | 指數 | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_clothing_yoy` | 衣著類年增率 | 1 | A | 2005–2025 | 2021=100 | % | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_clothing_yoy` | 衣著類年增率 | 1 | M | 2005-01–2026-11 | 2021=100 | % | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_education` | 教養娛樂類 | 1 | A | 2005–2025 | 2021=100 | 指數 | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_education` | 教養娛樂類 | 1 | M | 2005-01–2026-11 | 2021=100 | 指數 | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_education_yoy` | 教養娛樂類年增率 | 1 | A | 2005–2025 | 2021=100 | % | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_education_yoy` | 教養娛樂類年增率 | 1 | M | 2005-01–2026-11 | 2021=100 | % | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_food` | 食物類 | 1 | A | 2005–2025 | 2021=100 | 指數 | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_food` | 食物類 | 1 | M | 2005-01–2026-11 | 2021=100 | 指數 | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_food_away` | 外食費 | 1 | A | 2005–2025 | 2021=100 | 指數 | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_food_away` | 外食費 | 1 | M | 2005-01–2026-11 | 2021=100 | 指數 | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_food_away_yoy` | 外食費年增率 | 1 | A | 2005–2025 | 2021=100 | % | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_food_away_yoy` | 外食費年增率 | 1 | M | 2005-01–2026-11 | 2021=100 | % | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_food_yoy` | 食物類年增率 | 1 | A | 2005–2025 | 2021=100 | % | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_food_yoy` | 食物類年增率 | 1 | M | 2005-01–2026-11 | 2021=100 | % | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_housing` | 居住類 | 1 | A | 2005–2025 | 2021=100 | 指數 | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_housing` | 居住類 | 1 | M | 2005-01–2026-11 | 2021=100 | 指數 | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_housing_yoy` | 居住類年增率 | 1 | A | 2005–2025 | 2021=100 | % | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_housing_yoy` | 居住類年增率 | 1 | M | 2005-01–2026-11 | 2021=100 | % | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_medical` | 醫藥保健類 | 1 | A | 2005–2025 | 2021=100 | 指數 | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_medical` | 醫藥保健類 | 1 | M | 2005-01–2026-11 | 2021=100 | 指數 | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_medical_yoy` | 醫藥保健類年增率 | 1 | A | 2005–2025 | 2021=100 | % | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_medical_yoy` | 醫藥保健類年增率 | 1 | M | 2005-01–2026-11 | 2021=100 | % | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_misc` | 雜項類 | 1 | A | 2005–2025 | 2021=100 | 指數 | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_misc` | 雜項類 | 1 | M | 2005-01–2026-11 | 2021=100 | 指數 | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_misc_yoy` | 雜項類年增率 | 1 | A | 2005–2025 | 2021=100 | % | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_misc_yoy` | 雜項類年增率 | 1 | M | 2005-01–2026-11 | 2021=100 | % | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_rent` | 房租 | 1 | A | 2005–2025 | 2021=100 | 指數 | `dgbas_cpi_basic_monthly`、`dgbas_cpi_rent_table` | subject_to_revision |
| `cpi_rent` | 房租 | 1 | M | 2005-01–2026-11 | 2021=100 | 指數 | `dgbas_cpi_basic_monthly`、`dgbas_cpi_rent_table` | subject_to_revision |
| `cpi_rent_yoy` | 房租年增率 | 1 | A | 2005–2025 | 2021=100 | % | `dgbas_cpi_basic_monthly`、`dgbas_cpi_rent_table` | subject_to_revision |
| `cpi_rent_yoy` | 房租年增率 | 1 | M | 2005-01–2026-11 | 2021=100 | % | `dgbas_cpi_basic_monthly`、`dgbas_cpi_rent_table` | subject_to_revision |
| `cpi_transport` | 交通及通訊類 | 1 | A | 2005–2025 | 2021=100 | 指數 | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_transport` | 交通及通訊類 | 1 | M | 2005-01–2026-11 | 2021=100 | 指數 | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_transport_yoy` | 交通及通訊類年增率 | 1 | A | 2005–2025 | 2021=100 | % | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_transport_yoy` | 交通及通訊類年增率 | 1 | M | 2005-01–2026-11 | 2021=100 | % | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_utilities` | 水電燃氣 | 1 | A | 2005–2025 | 2021=100 | 指數 | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_utilities` | 水電燃氣 | 1 | M | 2005-01–2026-11 | 2021=100 | 指數 | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_utilities_yoy` | 水電燃氣年增率 | 1 | A | 2005–2025 | 2021=100 | % | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `cpi_utilities_yoy` | 水電燃氣年增率 | 1 | M | 2005-01–2026-11 | 2021=100 | % | `dgbas_cpi_basic_monthly` | subject_to_revision |
| `five_bank_rate` | 五大銀行新承做購屋貸款平均利率 | 1 | M | 2002-01–2026-09 | — | % | `moi_five_bank_rate_api` | — |
| `hh_consumption` | 每戶消費支出 | 1 | A | 2005–2025 | — | 元 | `dgbas_fies_key_indicators` | geography |
| `hh_disp_income_mean` | 每戶可支配所得平均數 | 1 | A | 2005–2025 | — | 元 | `dgbas_fies_key_indicators` | geography |
| `hh_disp_income_mean_county` | 每戶可支配所得平均數（按縣市） | 21 | A | 2005–2025 | — | 元 | `dgbas_fies_disp_income_by_county` | geography、geography_basis |
| `hh_disp_income_median` | 每戶可支配所得中位數 | 1 | A | 2005–2025 | — | 元 | `dgbas_fies_key_indicators` | geography |
| `hpi` | 住宅價格指數 | 7 | Q | 2012Q3–2026Q2 | 2016=100 | 指數 | `moi_hpi_api`、`moi_hpi_release_pdf` | — |
| `hpi_annual` | 住宅價格指數年平均 | 7 | A | 2013–2025 | 2016=100 | 指數 | `moi_hpi_api`、`moi_hpi_release_pdf` | — |
| `mortgage_burden` | 房貸負擔率 | 22 | Q | 2016Q3–2026Q2 | — | % | `moi_affordability_pdf` | small_sample |
| `mortgage_burden_annual` | 房貸負擔率年平均 | 22 | A | 2017–2025 | — | % | `moi_affordability_pdf` | small_sample |
| `new_mortgage_ltv` | 新增購屋貸款平均成數 | 23 | Q | 2009Q1–2026Q1 | — | % | `moi_new_mortgage_ltv` | geography_change、official_zero |
| `new_mortgage_rate` | 新增購屋貸款平均利率 | 23 | Q | 2009Q1–2026Q1 | — | % | `moi_new_mortgage_rate` | geography_change、official_zero |
| `new_mortgage_term` | 新增購屋貸款平均期數 | 23 | Q | 2009Q1–2026Q1 | — | 月 | `moi_new_mortgage_term` | geography_change、official_zero |
| `pc_disp_income_mean` | 每人可支配所得平均數 | 1 | A | 2005–2025 | — | 元 | `dgbas_fies_key_indicators` | geography |
| `pc_disp_income_median` | 每人可支配所得中位數 | 1 | A | 2005–2025 | — | 元 | `dgbas_fies_key_indicators` | geography |
| `price_to_income` | 房價所得比 | 22 | Q | 2016Q3–2026Q2 | — | 倍 | `moi_affordability_pdf` | small_sample |
| `price_to_income_annual` | 房價所得比年平均 | 22 | A | 2017–2025 | — | 倍 | `moi_affordability_pdf` | small_sample |
| `wage_annual_county` | 全年總薪資（按工作所在縣市） | 20 | A | 2020–2025 | — | 萬元 | `dgbas_earnings_median_2023`、`dgbas_earnings_median_2025` | geography |
| `wage_annual_dist` | 全年總薪資分布 | 1 | A | 2013–2025 | — | %、萬元 | `dgbas_earnings_median_2023`、`dgbas_earnings_median_2025` | series_break、vintage_splice |
| `wage_annual_dist_real` | 全年實質總薪資中位數及平均數 | 1 | A | 2013–2025 | 2021年幣值 | 萬元 | `dgbas_cpi_long_table`、`dgbas_earnings_median_2023`、`dgbas_earnings_median_2025`、`dgbas_real_wage_definition` | series_break |
| `wage_annual_median_group` | 全年總薪資中位數（按特性） | 1 | A | 2019–2025 | — | 萬元 | `dgbas_earnings_median_2025` | series_break |
| `wage_annual_median_mean_gap` | 全年總薪資平均數減中位數 | 1 | A | 2013–2025 | — | 萬元 | `dgbas_earnings_median_2023`、`dgbas_earnings_median_2025` | series_break |
| `wage_annual_median_mean_ratio` | 全年總薪資中位數對平均數比值 | 1 | A | 2013–2025 | — | 倍 | `dgbas_earnings_median_2023`、`dgbas_earnings_median_2025` | series_break |
| `wage_regular` | 每人每月經常性薪資（平均數） | 1 | A | 2005–2025 | — | 元 | `dgbas_wage_regular_monthly` | preliminary、revised、series_break |
| `wage_regular` | 每人每月經常性薪資（平均數） | 1 | M | 2005-01–2026-10 | — | 元 | `dgbas_wage_regular_monthly` | preliminary、revised、series_break |
| `wage_regular_median_monthly` | 每月經常性薪資中位數 | 1 | A | 2020–2025 | — | 元 | `dgbas_wage_annual_release_2025` | preliminary |
| `wage_regular_real` | 每人每月實質經常性薪資（平均數） | 1 | A | 2005–2025 | 2021年幣值 | 元 | `dgbas_cpi_basic_monthly`、`dgbas_cpi_long_table`、`dgbas_real_wage_definition`、`dgbas_wage_regular_monthly` | preliminary、revised、series_break |
| `wage_regular_real` | 每人每月實質經常性薪資（平均數） | 1 | M | 2005-01–2026-10 | 2021年幣值 | 元 | `dgbas_cpi_basic_monthly`、`dgbas_cpi_long_table`、`dgbas_real_wage_definition`、`dgbas_wage_regular_monthly` | preliminary、revised、series_break |
| `wage_total` | 每人每月總薪資（平均數） | 1 | A | 2005–2025 | — | 元 | `dgbas_wage_total_monthly` | preliminary、revised、series_break |
| `wage_total` | 每人每月總薪資（平均數） | 1 | M | 2005-01–2026-10 | — | 元 | `dgbas_wage_total_monthly` | preliminary、revised、series_break |
| `wage_total_industry` | 每人每月總薪資（按行業） | 1 | A | 2005–2025 | — | 元 | `dgbas_wage_total_monthly` | series_break |
| `wage_total_real` | 每人每月實質總薪資（平均數） | 1 | A | 2005–2025 | 2021年幣值 | 元 | `dgbas_cpi_basic_monthly`、`dgbas_cpi_long_table`、`dgbas_real_wage_definition`、`dgbas_wage_total_monthly` | preliminary、revised、series_break |
| `wage_total_real` | 每人每月實質總薪資（平均數） | 1 | M | 2005-01–2026-10 | 2021年幣值 | 元 | `dgbas_cpi_basic_monthly`、`dgbas_cpi_long_table`、`dgbas_real_wage_definition`、`dgbas_wage_total_monthly` | preliminary、revised、series_break |
<!-- COVERAGE:END -->

## 六、驗證結果

執行 `bash scripts/run_all.sh` 可從官方來源重新下載、整理並驗證。下載使用 `curl`，Python 相依套件版本見 `requirements.txt`。執行 `bash scripts/run_all.sh --offline` 時使用既有的原始快照，在無網路的環境執行時須已備妥套件。快照內容、每檔來源網址與下載時間見 `data/raw/manifest.json`，前端欄位見 `docs/data-spec.md`。

2026-12-21 依規格 1.1 驗證，結果為 14 PASS、4 WARN、0 FAIL。各項明細與資料分布摘要見 `data/processed/validation_report.json`。

- **V04b** 的 2016 年四季算術平均如下表。V04／V12 核對的 392 筆住宅價格指數與官方 PDF 一致。
- **V08** 的全體受僱員工平均數有四筆版本差異。112 年版與 114 年版依序為 2019 年 64.1／64.3、2020 年 65.0／65.1、2021 年 67.2／67.4、2022 年 69.6／69.7 萬元。低於平均數的員工比率有五筆版本差異，為 2019–2023 年各差 +0.11、+0.10、+0.09、+0.06、+0.03 個百分點。縣市薪資重疊的 240 筆全數一致。[112 年版](https://www.stat.gov.tw/News_Content.aspx?n=2716&s=234206)｜[114 年版](https://www.stat.gov.tw/News_Content.aspx?n=2716&s=236912)
- **V10** 的 2022Q1 臺中市房價所得比年變動，首發各期數值相減得 1.10 倍，季報所列為 1.12 倍，按發布版本修正差異記為警告。
- **V13** 有 257 筆超門檻變動。買賣契約均價的全部類型為 7 筆、建物類型子序列為 140 筆，其餘 110 筆為分類 CPI 的月變動。前端預設採全部類型（`dim` 空字串），建物類型子序列標記 `volatile_subseries`。

| 地區 | 2016 四季算術平均 | 與 100 的差 |
|---|---:|---:|
| 全國 | 99.9650 | −0.0350 |
| 臺北市 | 99.9850 | −0.0150 |
| 新北市 | 100.1950 | +0.1950 |
| 桃園市 | 101.4625 | +1.4625 |
| 臺中市 | 99.8775 | −0.1225 |
| 臺南市 | 99.8825 | −0.1175 |
| 高雄市 | 99.4100 | −0.5900 |
