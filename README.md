# 台灣物價、房價與薪資：多面向分析與互動視覺化

本專案以主計總處與內政部不動產資訊平台的公開統計為基礎，對齊 2005–2025 年（部分指標延伸至 2026 年最新季、月）的物價、薪資、家庭所得與房價資料，交付三項成果：

- **互動儀表板**：繁體中文、桌機與手機皆可使用的純靜態網頁。
- **分析報告**：一份 Markdown 報告，含來源佐證與核心洞見。
- **資料包與腳本**：靜態資料檔、來源清冊，以及可重現的整理與驗證腳本。

所有數值都取自官方原檔，不外推、不補值。缺口與口徑變更逐項記錄在[資料來源清冊](docs/data-catalog.md)。

> 聲明：本專案只描述官方統計，不做個別建案估價、房價預測，也不提供財務或投資建議。情境試算僅供示意。

## 一、專案結構

```text
.
├── README.md                     本文件（交付總覽）
├── requirements.txt              ETL 相依套件（版本固定）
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

## 二、在 Harness Relay 預覽互動儀表板

1. 在 Harness Relay 開啟 [dashboard/index.html](dashboard/index.html) 預覽。不需要伺服器、npm、建置步驟或網路，用瀏覽器直接開啟這個檔案也可以。
2. `assets/` 與 `data/` 必須維持在入口檔旁邊的相對位置。
3. 頂部分頁可切換四大視角與來源頁。每個視角都有網址片段，可直接開啟：

| 視角 | 網址片段 | 內容 |
|---|---|---|
| 時間與購買力 | `#time` | 名目與實質薪資、CPI 11 類（含房租），以及以 2013 年為 100 的跨指標比較（基準年可改選） |
| 地區對比 | `#region` | 全國、六都與新竹縣市（可展開 22 縣市），比較房價所得比、房貸負擔率、買賣契約均價、所得、薪資、房貸利率、住宅價格指數 |
| 薪資結構與分布 | `#wage` | 中位數與平均數差距、D1–D9 分位、產業別與特性別薪資，可切換母體與名目／實質 |
| 購屋負擔試算 | `#calc` | 自訂總價、收入、自備款、利率、年期與生活支出，即時計算月付金、負擔率、房價所得比與每月餘額 |
| 資料來源 | `#sources` | 20 個官方來源、驗證摘要、地區口徑與原檔雜湊 |

篩選條件會寫進網址，重新整理後仍會保留。例如 `#region?r=TPE,HSZ&m=price_to_income&p=2026Q2`。

## 三、重現資料整理與驗證

需求：Python 3.11 以上。在專案根目錄執行：

```sh
# 1. 用 data/raw/ 的快照重建資料並驗證（建議用這個方式重現，不需要連上官方網站）
bash scripts/run_all.sh --offline

# 2. 重新打包儀表板資料，再比對內嵌內容與雜湊
python3 scripts/build_dashboard_data.py
python3 scripts/build_dashboard_data.py --check
```

- **套件**：`run_all.sh` 會先比對 `requirements.txt` 的固定版本，不符時自動建立暫時的虛擬環境並安裝。這一步需要連得上 PyPI。
- **離線模式**：`--offline` 只核對 87 個原檔的雜湊，再重建 `data/interim/` 與 `data/processed/`。輸出是確定的，重跑後 `git status` 不應出現資料檔差異。
- **預期驗證結果**：`驗證摘要：PASS 14／WARN 4／FAIL 0`，退出碼 0。4 項 WARN 都是已記錄的官方特性，不是錯誤：
  - V04b：住宅價格指數 2016 年四季平均與 100 有小幅差距。
  - V08：中位數 112 年版與 114 年版銜接，部分數值有差。
  - V10：一季負擔能力 PDF 的間隔值與重算值不同。
  - V13：超過門檻的跳動，主要來自買賣契約均價的建物類型子序列與分類 CPI。
- **線上模式**：不加 `--offline` 時，會依 `data/sources.json` 重新下載官方原檔並更新 `manifest.json`。官方資料若有修訂，數值可能跟著改變。
- **儀表板打包**：`build_dashboard_data.py --check` 會逐項比對五份 JSON 與 `dashboard/data/dashboard-data.js`，內容或雜湊不一致時退出碼為 1。

## 四、資料來源清冊與分析報告索引

### 來源與口徑

| 文件 | 用途 |
|---|---|
| [docs/data-catalog.md](docs/data-catalog.md) | 來源總覽、各視角的指標口徑與缺口、延伸項（新竹縣市、租金）納入結論、各指標實際涵蓋期間、驗證結果 |
| [docs/data-spec.md](docs/data-spec.md) | 長表欄位、單位、基準年、旗標與 V01–V17 驗證規則 |
| [data/sources.json](data/sources.json) | 每個官方檔案的下載網址與方法，全部免登入 |
| [data/raw/manifest.json](data/raw/manifest.json) | 原檔雜湊與下載時間 |
| [data/processed/validation_report.json](data/processed/validation_report.json) | 最近一次驗證的逐項結果與數值概況 |

主要口徑如下，完整內容見清冊：

- **物價**：CPI 以 2021 年為 100；跨指標比較以 2013 年為 100。
- **實質薪資**：以 2021 年幣值表示，計算方式為名目 ÷ 同年 CPI × 100。
- **住宅價格指數**：以 2016 年為 100，自 2012Q3 起，只有全國與六都，新竹縣市沒有編製。
- **負擔能力指標**：房價所得比與房貸負擔率自 2016Q3 收錄至 2026Q2，採中位數與家戶可支配所得口徑。
- **縣市薪資**：按工作地統計。
- **行業統計範圍**：2019 年起擴增。

### 分析報告：[docs/analysis-report.md](docs/analysis-report.md)

| 章節 | 內容 |
|---|---|
| 執行摘要 | 5 項核心洞見 |
| 一、資料來源、統計口徑與研究限制 | 來源總表、口徑要點、限制與非目標 |
| 二、時間與購買力 | 名目與實質薪資、CPI 民生細項、房價／薪資／物價長期落差、租屋與購屋、家庭所得 |
| 三、地區對比 | 六都住宅價格指數、房價所得比與房貸負擔率、區域薪資與所得、三種分化型態 |
| 四、薪資結構與分布 | 平均數與中位數差距、分位數分布、產業別薪資、特性別結構 |
| 五、購屋負擔與生活壓力情境意涵 | 試算框架，以及所得 × 利率、自備款 × 年限、各地房價 × 所得三組情境 |
| 六、結語與多面向閱讀指引 | 跨面向總結、搭配儀表板的閱讀路徑、資料缺口 |
| 附錄 | 衍生數字的計算方法 |

### 其他文件

- [dashboard/README.md](dashboard/README.md)：儀表板操作與資料更新。
- [docs/dashboard-spec.md](docs/dashboard-spec.md)：架構、旗標規則、試算公式與驗算向量。

## 五、已知資料缺口

- **負擔能力指標**：房價所得比與房貸負擔率目前收錄自 2016Q3。內政部另有較早期的季報，期別、版本與口徑尚未逐期核對，因此沒有併入。
- **住宅價格指數**：新竹縣市沒有官方住宅價格指數，畫面標為「官方未編製（缺口）」，不以其他序列代替。
- **租金**：縣市租金沒有長期官方序列，房租只使用全國 CPI 房租類指數。
- **試算口徑**：試算用的是買賣契約平均總價，內政部負擔能力指標用的是中位數，兩者不可直接比較高低。
