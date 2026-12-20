# 台灣物價、房價與薪資：互動儀表板

> **線上版**：<https://cyyeh.github.io/taiwan-cost-of-living-dashboard/>（GitHub Pages，由本目錄直接發佈）
>
> **本機／Harness Relay**：開啟 [index.html](index.html)，或在瀏覽器直接開啟同一檔案。網頁可離線使用，無需建置；預覽時保留 `assets/` 與 `data/` 相對於入口檔的位置。

專案總覽、核心發現與資料重現步驟見[專案首頁 README](../README.md)；深度解讀見[分析報告](../docs/analysis-report.md)。

## 視角與深連結

下列連結開啟線上版對應分頁；本機預覽時，在 `index.html` 後加上相同的網址片段即可。

- [時間與購買力 `#time`](https://cyyeh.github.io/taiwan-cost-of-living-dashboard/#time)：比較名目與實質薪資、分類物價、租金及住宅價格指數。可選趨勢年份、薪資頻率與比較基準年。
- [地區對比 `#region`](https://cyyeh.github.io/taiwan-cost-of-living-dashboard/#region)：比較縣市房價、負擔率、所得、薪資與新增房貸利率。可切換可用頻率、排序，並將所選縣市帶入試算。
- [薪資結構與分布 `#wage`](https://cyyeh.github.io/taiwan-cost-of-living-dashboard/#wage)：查看中位數、平均數、十分位分布、產業與特性別薪資。可切換統計母體、年度與名目或實質金額。
- [購屋負擔試算 `#calc`](https://cyyeh.github.io/taiwan-cost-of-living-dashboard/#calc)：即時以本利均等方式計算月付金、總利息、所得比與每月餘額。官方公布指標與以官方參數套用的平均數試算分列。
- [資料來源 `#sources`](https://cyyeh.github.io/taiwan-cost-of-living-dashboard/#sources)：提供官方連結、統計口徑、資料驗證摘要與快照雜湊。完整口徑見[資料來源清冊](../docs/data-catalog.md)。

分析篩選會寫入網址片段，可複製網址分享所選視角與條件。手動輸入的金額與貸款條件保留在目前頁面工作階段。

## 更新資料

官方資料團隊更新 `data/processed/` 後，在專案根目錄執行下列指令。腳本使用 Python 3 標準函式庫。

```sh
python3 scripts/build_dashboard_data.py
python3 scripts/build_dashboard_data.py --check
```

打包檔含五份官方整理後 JSON 的完整資料與原檔 SHA-256，`--check` 會比對結構、數值與雜湊。試算依 `scenario_baseline.json` 的公式。貸款本金乘以月利率並按年期攤還，零利率時以本金除以總期數。實質轉換、統計斷點與資料缺值的口徑在圖表資訊列及資料抽屜標示。

## 部署

推送到 `main` 後，[`.github/workflows/deploy-pages.yml`](../.github/workflows/deploy-pages.yml) 會把本目錄原樣發佈為 GitHub Pages 站點根目錄，不經建置步驟。請勿把 `assets/` 或 `data/` 移出本目錄，否則線上版與本機預覽都會找不到資源。

> 本儀表板只描述官方統計，不做房價預測，也不提供財務或投資建議；試算僅供示意。
