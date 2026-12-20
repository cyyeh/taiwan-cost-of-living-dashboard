# 台灣物價、房價與薪資：多面向分析與互動視覺化

[![Deploy dashboard to GitHub Pages](https://github.com/cyyeh/taiwan-cost-of-living-dashboard/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/cyyeh/taiwan-cost-of-living-dashboard/actions/workflows/deploy-pages.yml)

> ### 👉 [開啟線上互動儀表板](https://cyyeh.github.io/taiwan-cost-of-living-dashboard/)
>
> 📊 [閱讀分析報告](docs/analysis-report.md)　·　📚 [資料來源清冊](docs/data-catalog.md)　·　🧭 [儀表板使用說明](dashboard/README.md)

本專案從需求釐清到 GitHub Pages 上線，全程透過 **Harness Relay 的專案功能**建置。各團隊在同一個專案下以任務看板追蹤進度，並跨討論串交接官方資料驗證、儀表板開發、分析報告、整合驗收與發佈工作。 [造訪 Harness Relay 官網](https://harnessrelay.app/)

本專案以主計總處與內政部不動產資訊平台的公開統計為基礎，對齊 2005–2025 年（部分指標延伸至 2026 年最新季、月）的物價、薪資、家庭所得與房價資料，交付三項成果：

- **互動儀表板**：繁體中文、桌機與手機皆可使用的純靜態網頁，部署於 GitHub Pages，也可離線開啟。
- **分析報告**：一份 Markdown 報告，含來源佐證與核心洞見。
- **資料包與腳本**：靜態資料檔、來源清冊，以及可重現的整理與驗證腳本。

所有數值都取自官方原檔，不外推、不補值。缺口與口徑變更逐項記錄在[資料來源清冊](docs/data-catalog.md)。

> [!IMPORTANT]
> **免責聲明**：本專案只描述官方統計，不做個別建案估價、房價預測，也不提供財務或投資建議。購屋試算僅為參數敏感度示意，不代表任何個人的實際貸款條件。

## 目錄

- [儀表板畫面](#儀表板畫面)
- [四大分析視角](#四大分析視角)
- [核心發現摘要](#核心發現摘要)
- [專案結構](#專案結構)
- [預覽方式](#預覽方式)
- [重現資料整理與驗證](#重現資料整理與驗證)
- [GitHub Pages 部署](#github-pages-部署)
- [資料來源與文件索引](#資料來源與文件索引)
- [已知資料缺口](#已知資料缺口)

## 儀表板畫面

以下為最終驗收時的實測截圖（存放於 [`out/ui-test/`](out/ui-test/)）。

**桌機（1440 px）**

| 時間與購買力 | 地區對比：住宅價格指數與缺口標示 | 購屋負擔試算：官方基準對照 |
|---|---|---|
| <img src="out/ui-test/desktop-1440-time.png" alt="桌機版：時間與購買力視角" width="320"> | <img src="out/ui-test/desktop-1440-hpi-gap.png" alt="桌機版：住宅價格指數縣市排名與歷年趨勢，新竹縣市標示為官方未編製" width="320"> | <img src="out/ui-test/desktop-1440-calc-household.png" alt="桌機版：購屋負擔試算的官方基準對照與利率敏感度" width="320"> |

**手機（375 px／320 px）**

| 地區對比（375 px） | 購屋負擔試算（320 px） |
|---|---|
| <img src="out/ui-test/mobile-375-region.png" alt="手機版 375 px：地區對比視角" width="220"> | <img src="out/ui-test/mobile-320-calc-default.png" alt="手機版 320 px：購屋負擔試算預設畫面" width="220"> |

## 四大分析視角

頂部分頁可切換四大視角與來源頁，每個視角都有網址片段可直接開啟。下表連結皆指向線上儀表板：

| 視角 | 線上連結 | 內容 |
|---|---|---|
| 時間與購買力 | [`#time`](https://cyyeh.github.io/taiwan-cost-of-living-dashboard/#time) | 名目與實質薪資、CPI 11 類（含房租），以及以 2013 年為 100 的跨指標比較（基準年可改選） |
| 地區對比 | [`#region`](https://cyyeh.github.io/taiwan-cost-of-living-dashboard/#region) | 全國、六都與新竹縣市（可展開 22 縣市），比較房價所得比、房貸負擔率、買賣契約均價、所得、薪資、房貸利率、住宅價格指數 |
| 薪資結構與分布 | [`#wage`](https://cyyeh.github.io/taiwan-cost-of-living-dashboard/#wage) | 中位數與平均數差距、D1–D9 分位、產業別與特性別薪資，可切換母體與名目／實質 |
| 購屋負擔試算 | [`#calc`](https://cyyeh.github.io/taiwan-cost-of-living-dashboard/#calc) | 自訂總價、收入、自備款、利率、年期與生活支出，即時計算月付金、負擔率、房價所得比與每月餘額 |
| 資料來源 | [`#sources`](https://cyyeh.github.io/taiwan-cost-of-living-dashboard/#sources) | 20 個官方來源、驗證摘要、地區口徑與原檔雜湊 |

篩選條件會寫進網址，重新整理或分享後仍會保留，例如 [`#region?r=TPE,HSZ&m=price_to_income&p=2026Q2`](https://cyyeh.github.io/taiwan-cost-of-living-dashboard/#region?r=TPE,HSZ&m=price_to_income&p=2026Q2)。

## 核心發現摘要

以下摘自[分析報告執行摘要](docs/analysis-report.md#執行摘要)，數字均出自 `data/processed/` 與 `data/interim/` 的已驗證資料；完整計算方法、口徑斷點與旗標請見報告本文與附錄。

1. **房價漲得比薪資和物價都快。** 以 2013 年為 100，2025 年全國住宅價格指數年平均為 **168.56**，全體受僱員工全年總薪資中位數為 **128.05**，每戶可支配所得中位數 **123.68**，CPI 總指數 **116.96**。全國住宅價格指數 2020Q4 到 2024Q4 的 4 年間漲了 **39.6%**。
2. **名目加薪大多被物價抵銷。** 2005–2025 年每人每月總薪資平均數名目成長 **46.85%**，實質（2021 年幣值）只成長 **13.55%**（跨越 2019 年行業擴增）。同期 CPI 總指數漲 **29.32%**，食物類漲 **67.58%**。
3. **平均數與中位數差距擴大。** 全年總薪資平均數減中位數，從 2013 年的 11.0 萬元擴大到 2025 年的 **19.5 萬元**；2025 年有 **69.0%** 的員工全年總薪資低於平均數。
4. **各地負擔分化。** 臺北市 2026Q2 房價所得比 **15.20 倍**、房貸負擔率 **66.50%** 最高，但 2013→2025 年住宅價格指數年平均只漲 **25.01%**，為六都最低；臺中市房價所得比由 2016Q3 的 9.42 倍升至 2026Q2 的 **11.69 倍**；新竹市 2025 年工作地薪資中位數 **93.9 萬元**為全國最高。
5. **貸款條件影響月付金甚鉅。** 以全國 2025 年買賣契約平均總價 1,343.15 萬元、貸七成、20 年、利率 2.32% 試算，月付金約 **49,001 元**，占全體受僱員工全年總薪資中位數換算月均收入的 **103.9%**，兩份相同薪資則為 **51.9%**。

> [!NOTE]
> 試算使用「買賣契約平均總價」，內政部負擔能力指標使用「中位數」口徑，兩者不可直接比較高低。縣市薪資按工作地統計，與居住地可能不同。

## 專案結構

```text
.
├── README.md                     本文件（專案首頁與交付總覽）
├── requirements.txt              ETL 相依套件（版本固定）
├── .github/workflows/
│   └── deploy-pages.yml          將 dashboard/ 發佈為 GitHub Pages 站點根目錄
├── dashboard/                    互動儀表板（純靜態，免建置）
│   ├── index.html                預覽入口
│   ├── README.md                 儀表板操作與資料更新說明
│   ├── assets/                   app.js、charts.js（手寫 SVG 圖表）、styles.css
│   └── data/dashboard-data.js    由 data/processed/ 五份 JSON 原封內嵌，含 SHA-256
├── data/
│   ├── sources.json              下載清單：20 個官方來源、87 個檔案
│   ├── raw/                      官方原檔快照；manifest.json 記錄每個檔案的雜湊
│   ├── interim/                  14 份長表 CSV（每列一筆觀測值，附單位、口徑與旗標）
│   └── processed/                前端用 JSON：timeline、regions、wage_structure、
│                                 scenario_baseline、meta，另有 validation_report
├── scripts/
│   ├── run_all.sh                一鍵執行：核對或下載原檔 → 轉換 → 驗證
│   ├── fetch_sources.py          下載官方原檔（--offline 只核對既有快照的雜湊）
│   ├── parse_dgbas.py、parse_moi.py   解析主計總處與內政部原檔
│   ├── dataset.py、build_dataset.py   產生長表、前端 JSON 與清冊涵蓋期間
│   ├── validate.py               18 項口徑一致性驗證（V01–V17，含 V04b）
│   └── build_dashboard_data.py   打包儀表板資料；--check 比對內容與雜湊
├── docs/
│   ├── analysis-report.md        多面向深度分析報告
│   ├── data-catalog.md           資料來源清冊（口徑、缺口、涵蓋期間、驗證結果）
│   ├── data-spec.md              資料結構與驗證規格 1.1 版
│   └── dashboard-spec.md         儀表板實作規格
└── out/ui-test/                  最終驗收的桌機與手機實測截圖
```

資料流向：`data/sources.json` →（`fetch_sources.py`）→ `data/raw/` →（`parse_*.py`、`build_dataset.py`）→ `data/interim/`、`data/processed/` →（`validate.py`）→ 驗證報告；`build_dashboard_data.py` 再把 `data/processed/` 打包成 `dashboard/data/dashboard-data.js`。

## 預覽方式

| 方式 | 作法 |
|---|---|
| **線上** | 直接開啟 <https://cyyeh.github.io/taiwan-cost-of-living-dashboard/>，不需安裝任何東西。 |
| **本機** | 下載或 `git clone` 本儲存庫後，用瀏覽器直接開啟 `dashboard/index.html`。不需要伺服器、npm、建置步驟或網路。 |
| **Harness Relay** | 在 Harness Relay 開啟 [dashboard/index.html](dashboard/index.html) 預覽。 |

儀表板沒有任何外部資源依賴；`assets/` 與 `data/` 必須維持在入口檔旁邊的相對位置。

## 重現資料整理與驗證

需求：Python 3.11 以上。在專案根目錄執行：

```sh
# 1. 用 data/raw/ 的快照重建資料並驗證（建議用這個方式重現，不需要連上官方網站）
bash scripts/run_all.sh --offline

# 2. 重新打包儀表板資料，再比對內嵌內容與雜湊
python3 scripts/build_dashboard_data.py
python3 scripts/build_dashboard_data.py --check
```

- **預期結果**：`run_all.sh --offline` 輸出 `驗證摘要：PASS 14／WARN 4／FAIL 0`，`build_dashboard_data.py --check` 輸出 `PASS`，兩者退出碼皆為 0。
- **套件**：`run_all.sh` 會先比對 `requirements.txt` 的固定版本，不符時自動建立暫時的虛擬環境並安裝。這一步需要連得上 PyPI。
- **離線模式**：`--offline` 只核對 87 個原檔的雜湊，再重建 `data/interim/` 與 `data/processed/`。輸出是確定的，重跑後 `git status` 不應出現資料檔差異。
- **4 項 WARN 都是已記錄的官方特性，不是錯誤**：
  - V04b：住宅價格指數 2016 年四季平均與 100 有小幅差距。
  - V08：中位數 112 年版與 114 年版銜接，部分數值有差。
  - V10：一季負擔能力 PDF 的間隔值與重算值不同。
  - V13：超過門檻的跳動，主要來自買賣契約均價的建物類型子序列與分類 CPI。
- **線上模式**：不加 `--offline` 時，會依 `data/sources.json` 重新下載官方原檔並更新 `manifest.json`。官方資料若有修訂，數值可能跟著改變。
- **儀表板打包**：`--check` 會逐項比對五份 JSON 與 `dashboard/data/dashboard-data.js`，內容或雜湊不一致時退出碼為 1。

## GitHub Pages 部署

- 工作流程 [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) 在推送到 `main` 時（或手動執行 `workflow_dispatch`）觸發，使用官方 `actions/upload-pages-artifact` 與 `actions/deploy-pages`，把 `dashboard/` 目錄直接發佈為站點根目錄，因此 `https://cyyeh.github.io/taiwan-cost-of-living-dashboard/` 會直接開啟儀表板。
- 儲存庫設定為 **Settings → Pages → Source: GitHub Actions**。部署紀錄見 [Actions](https://github.com/cyyeh/taiwan-cost-of-living-dashboard/actions/workflows/deploy-pages.yml)。
- 部署不經任何建置步驟，也不改動目錄結構；本機開啟、Harness Relay 預覽與 `build_dashboard_data.py --check` 都使用同一份 `dashboard/`。
- 更新資料時，先在本機重跑上一節的指令並確認通過，再推送到 `main`，Pages 會自動重新部署。

## 資料來源與文件索引

### 官方來源

資料來自兩個機關、20 個官方來源、87 個檔案，全部免登入下載：

- **行政院主計總處**：消費者物價指數（CPI）與分類物價、受僱員工每人每月薪資、全年總薪資中位數與分位數、家庭收支調查。
- **內政部不動產資訊平台**：住宅價格指數、房價所得比與房貸負擔率、買賣契約價格平均總價、新增房貸利率／成數／期數、五大銀行新承做購屋貸款利率。

每個來源的機關、期間、單位與官方連結見[分析報告 §1.1 資料來源總表](docs/analysis-report.md#11-資料來源總表)。

### 文件

| 文件 | 用途 |
|---|---|
| [docs/analysis-report.md](docs/analysis-report.md) | 多面向深度分析報告：執行摘要、四大視角章節、情境試算、閱讀指引與計算方法附錄 |
| [docs/data-catalog.md](docs/data-catalog.md) | 來源總覽、各視角的指標口徑與缺口、延伸項（新竹縣市、租金）納入結論、各指標實際涵蓋期間、驗證結果 |
| [docs/data-spec.md](docs/data-spec.md) | 長表欄位、單位、基準年、旗標與 V01–V17 驗證規則 |
| [docs/dashboard-spec.md](docs/dashboard-spec.md) | 儀表板架構、旗標規則、試算公式與驗算向量 |
| [dashboard/README.md](dashboard/README.md) | 儀表板操作與資料更新 |
| [data/sources.json](data/sources.json) | 每個官方檔案的下載網址與方法 |
| [data/raw/manifest.json](data/raw/manifest.json) | 原檔雜湊與下載時間 |
| [data/processed/validation_report.json](data/processed/validation_report.json) | 最近一次驗證的逐項結果與數值概況 |

### 主要口徑

- **物價**：CPI 以 2021 年為 100；跨指標比較以 2013 年為 100。
- **實質薪資**：以 2021 年幣值表示，計算方式為名目 ÷ 同年 CPI × 100。
- **住宅價格指數**：以 2016 年為 100，自 2012Q3 起，只有全國與六都，新竹縣市沒有編製。
- **負擔能力指標**：房價所得比與房貸負擔率自 2016Q3 收錄至 2026Q2，採中位數與家戶可支配所得口徑。
- **縣市薪資**：按工作地統計。
- **行業統計範圍**：2019 年起擴增，跨越 2019 年的比較須留意斷點。

## 已知資料缺口

完整說明見[資料來源清冊](docs/data-catalog.md)第二節與[分析報告 §6.3](docs/analysis-report.md#63-資料缺口與延伸方向)。

- **負擔能力指標**：房價所得比與房貸負擔率目前收錄自 2016Q3。內政部另有較早期的季報，期別、版本與口徑尚未逐期核對，因此沒有併入。
- **住宅價格指數**：新竹縣市沒有官方住宅價格指數，畫面標為「官方未編製（缺口）」，不以其他序列代替。
- **租金**：縣市租金沒有長期官方序列，房租只使用全國 CPI 房租類指數。
- **試算口徑**：試算用的是買賣契約平均總價，內政部負擔能力指標用的是中位數，兩者不可直接比較高低。
- **最新數值可能修正**：CPI 最近 3 個月與 114 年經常性薪資中位數屬初步值。

---

> **非投資建議**：本專案內容僅供統計資訊整理、教學與公共討論參考，不構成任何投資、購屋、貸款或財務決策建議。實際決策請以官方最新公布資料及專業意見為準。
