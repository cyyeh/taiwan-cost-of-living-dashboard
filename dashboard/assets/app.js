"use strict";

(() => {
  const root = document.querySelector("main");
  const dialog = document.getElementById("source-dialog");
  const data = window.DASHBOARD_DATA;
  if (!data) {
    root.textContent = "無法載入資料。請確認 dashboard/data/dashboard-data.js 已隨網頁交付。";
    return;
  }

  const charts = window.DashboardCharts;
  const { format: number, period, flagAt } = charts;
  const { meta, scenario_baseline: scenario } = data;
  const timeline = data.timeline.series;
  const regions = data.regions.series;
  const wages = data.wage_structure.series;
  const regionNames = new Map(meta.regions.map(({ code, name }) => [code, name]));
  const sourceMap = new Map(meta.sources.map(source => [source.source_id, source]));
  const routes = {
    time: "時間與購買力", region: "地區對比", wage: "薪資結構與分布",
    calc: "購屋負擔試算", sources: "資料來源"
  };
  const flags = {
    series_break: "統計範圍擴增", vintage_splice: "資料版本銜接",
    geography: "地區口徑", geography_basis: "改制前口徑", geography_change: "縣市改制",
    small_sample: "* 小樣本", official_gap: "官方缺期", official_zero: "官方值為 0",
    volatile_subseries: "建物子類波動", preliminary: "初步值",
    revised: "修正值", subject_to_revision: "可能修正"
  };
  const measureNames = { nominal: "名目", real: "實質", index: "指數", yoy: "年增率", ratio: "比值", rate: "比率" };
  const sourceButtons = new Map();
  const pendingCharts = [];
  const e = value => String(value ?? "").replace(/[&<>"']/g,
    character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
  const unique = values => [...new Set(values.filter(value => value !== undefined && value !== null && value !== ""))];
  const lookup = (collection, id, freq = "A", dim = "", region = "TW") =>
    collection.find(series => series.id === id && series.dim === dim && series.freq === freq && series.region === region);
  const point = (series, date) => series?.points.find(entry => entry[0] === date)?.[1];
  const last = series => series?.points.at(-1) ?? [undefined, undefined];
  const money = new Intl.NumberFormat("zh-Hant-TW", { maximumFractionDigits: 0 });
  const amount = (value, unit) => Number.isFinite(value) ? `${number(value)} ${unit}` : "—";
  const fixed = (value, digits = 2) => Number.isFinite(value) ? value.toLocaleString("zh-Hant-TW", {
    minimumFractionDigits: digits, maximumFractionDigits: digits
  }) : "—";
  const signed = value => Number.isFinite(value) ? `${value > 0 ? "+" : ""}${number(value)}%` : "—";
  const change = (first, second) => first && Number.isFinite(second) ? (second / first - 1) * 100 : undefined;
  const years = points => unique(points.map(([date]) => date.slice(0, 4))).sort();
  const yearList = years(timeline.filter(series => series.freq === "A" || series.freq === "M")
    .filter(series => series.id !== "five_bank_rate").flatMap(series => series.points));
  const annualCpi = lookup(timeline, "cpi_all");

  const comparisonLabels = {
    cpi_all: "CPI 總指數", cpi_food: "食物", cpi_food_away: "外食", cpi_rent: "房租",
    hh_disp_income_median: "每戶可支配所得中位數", hpi_annual: "住宅價格指數",
    "wage_annual_dist:all:median": "薪資中位數", wage_total: "名目薪資", wage_total_real: "實質薪資"
  };
  const comparisons = timeline.filter(series => series.id === "compare_index");
  const comparisonYears = years(comparisons[0].points);
  const cpiSeries = timeline.filter(series => series.freq === "A" && series.id.startsWith("cpi_") && series.measure === "index");
  const cpiName = series => series.id === "cpi_all" ? "總指數" : series.name.replace(/消費者物價|總指數|類指數|指數/g, "");
  const defaultRegions = meta.regions.filter(({ tier }) => tier !== "other").map(({ code }) => code);
  const regionMetrics = {
    price_to_income: { name: "房價所得比", unit: "倍", annual: "price_to_income_annual", quarter: "price_to_income" },
    mortgage_burden: { name: "房貸負擔率", unit: "%", annual: "mortgage_burden_annual", quarter: "mortgage_burden" },
    contract_price_avg_total: { name: "買賣契約平均總價", unit: "萬元", quarter: "contract_price_avg_total" },
    hh_disp_income_mean_county: { name: "每戶可支配所得平均", unit: "元／年", annual: "hh_disp_income_mean_county" },
    wage_median: { name: "全年總薪資中位數", unit: "萬元／年", annual: "wage_annual_county", dim: "median" },
    wage_mean: { name: "全年總薪資平均數", unit: "萬元／年", annual: "wage_annual_county", dim: "mean" },
    new_mortgage_rate: { name: "新增房貸利率", unit: "%", quarter: "new_mortgage_rate" },
    hpi: { name: "住宅價格指數", unit: "指數", annual: "hpi_annual", quarter: "hpi" }
  };
  const contractTypes = unique(regions.filter(series => series.id === "contract_price_avg_total").map(series => series.dim));
  const defaultCompare = ["cpi_all", "cpi_food_away", "cpi_rent", "hpi_annual", "wage_total", "wage_total_real", "wage_annual_dist:all:median"];
  const defaultCpi = ["cpi_all", "cpi_food", "cpi_housing", "cpi_food_away", "cpi_rent"];
  const industryCodes = Object.keys(meta.industries);
  const defaults = {
    y1: yearList[0], y2: yearList.at(-1), r: defaultRegions.join(","), h: "", measure: "nominal",
    wf: "A", wt: "total", sex: "", cmp: defaultCompare.join(","), base: comparisonYears[0],
    cpi: defaultCpi.join(","), cm: "index", m: "price_to_income", f: "Q", p: "",
    rs: "desc", ts: "", ct: "", pop: "all", da: "", db: "", is: "mean", iy: "",
    so: "desc", ind: "C,K,I", wg: "industry", gt: "sex", cs: "", income: "personal"
  };
  const choices = values => values.map(value => [value, value]);
  const labels = mapping => Object.entries(mapping);
  const codes = list => list.map(code => [code, regionNames.get(code)]);
  let state;
  let current;
  let calculator;
  let calcReset = false;

  function readState() {
    const [name, query] = location.hash.slice(1).split("?");
    current = Object.hasOwn(routes, name) ? name : "time";
    state = new URLSearchParams(query);
  }

  function get(name, allowed) {
    const value = state.get(name) ?? defaults[name];
    return allowed && !allowed.includes(value) ? defaults[name] : value;
  }

  function selections(name, allowed) {
    return unique(get(name).split(",")).filter(value => allowed.includes(value));
  }

  function hash(route, params = state) {
    const query = params.toString().replace(/%2C/g, ",");
    return `#${route}${query ? `?${query}` : ""}`;
  }

  function update(values, route = current) {
    const next = new URLSearchParams(state);
    for (const [name, value] of Object.entries(values)) {
      if (value === defaults[name]) next.delete(name);
      else next.set(name, value);
    }
    if (route !== current) {
      location.hash = hash(route, next);
    } else {
      history.replaceState(null, "", hash(route, next));
      state = next;
      render();
    }
  }

  function regionSelection() {
    return selections("r", [...regionNames.keys()]);
  }

  function highlight() {
    return get("h", ["", ...regionNames.keys()]);
  }

  function yearRange() {
    const start = get("y1", yearList);
    const end = get("y2", yearList);
    return start > end ? [end, start] : [start, end];
  }

  function slice(series, range = yearRange()) {
    return series.points.filter(([date]) => date.slice(0, 4) >= range[0] && date.slice(0, 4) <= range[1]);
  }

  function named(series, label, colorIndex = 0, options = {}) {
    return { ...series, flags: series.flags ?? [], label, color: charts.color(colorIndex),
      dash: colorIndex >= 8 ? "5 4" : "", ...options };
  }

  function filtered(series, label, colorIndex, options) {
    return named(series, label, colorIndex, { points: slice(series), ...options });
  }

  function intro(title, description, aside, asideText, name) {
    return `<section class="intro"><div>
      ${name ? `<p class="view-name">${e(name)}</p>` : ""}
      <h1 tabindex="-1">${e(title)}</h1><p>${e(description)}</p></div>
      ${aside ? `<aside class="intro-aside"><strong>${e(aside)}</strong><p>${e(asideText)}</p></aside>` : ""}
      </section>`;
  }

  function select(name, label, options, value, { disabled = false } = {}) {
    return `<label class="field"><span>${e(label)}</span><select name="${e(name)}"${disabled ? " disabled" : ""}>
      ${options.map(([id, text]) => `<option value="${e(id)}"${String(id) === String(value) ? " selected" : ""}>${e(text)}</option>`).join("")}
      </select></label>`;
  }

  function checkSet(name, label, options, values) {
    return `<div class="choice-set" role="group" aria-label="${e(label)}">
      ${options.map(([id, text, color]) => `<label class="choice">
        <input type="checkbox" name="${e(name)}" value="${e(id)}"${values.includes(id) ? " checked" : ""}>
        ${color ? `<i style="--key:${e(color)}" aria-hidden="true"></i>` : ""}${e(text)}</label>`).join("")}</div>`;
  }

  function panel(key, title, contents, open = false) {
    return `<details class="choice-panel" data-keep="${e(key)}"${open ? " open" : ""}>
      <summary>${e(title)}</summary>${contents}</details>`;
  }

  function dateFilters() {
    const [start, end] = yearRange();
    return `<div class="filter-line"><h2>趨勢年份</h2>
      ${select("y1", "起始年", choices(yearList), start)}
      ${select("y2", "結束年", choices(yearList), end)}</div>`;
  }

  function sourceIds(series) {
    return unique(series.flatMap(item => item?.source_ids ?? []));
  }

  function sourceButton(series, compact = false) {
    const ids = sourceIds(series);
    const methods = unique(series.map(item => item?.method));
    const notes = flagList(series);
    if (!ids.length) return "";
    const key = String(sourceButtons.size);
    sourceButtons.set(key, { ids, methods, notes });
    return `<button type="button" class="source-link" data-source="${key}" aria-haspopup="dialog">${compact ? "資料來源" : "ⓘ 資料來源"}</button>`;
  }

  function flagText(flag) {
    const dates = unique([flag.period, ...(flag.periods ?? []), flag.from]);
    const suffix = dates.length > 5 ? `${period(dates[0])} 至 ${period(dates.at(-1))}（${dates.length} 個標記期別）`
      : dates.map(period).join("、");
    return [flag.text, suffix].filter(Boolean).join(" · ") || (flags[flag.type] ?? flag.type);
  }

  function flagList(series) {
    const list = new Map();
    for (const item of series) {
      if (!item) continue;
      for (const flag of item.flags ?? []) {
        const relevant = !item.points?.length || (!flag.period && !flag.periods && !flag.from) ||
          flag.from && item.points.at(-1)[0] >= flag.from ||
          [flag.period, ...(flag.periods ?? [])].some(date => date && date.slice(0, 4) >= item.points[0][0].slice(0, 4)
            && date.slice(0, 4) <= item.points.at(-1)[0].slice(0, 4));
        if (!relevant) continue;
        const texts = list.get(flag.type) ?? new Set();
        texts.add(flagText(flag));
        list.set(flag.type, texts);
      }
    }
    return [...list].map(([type, texts]) => [flags[type] ?? type, [...texts]]);
  }

  function cardMeta(series, options = {}) {
    const records = series.filter(Boolean);
    const painted = records.flatMap(item => item.points ?? []).map(([date]) => date).sort();
    const names = sourceIds(records).map(id => sourceMap.get(id)).filter(Boolean);
    const dates = painted.length ? `${period(painted[0])}${painted.length > 1 && painted[0] !== painted.at(-1) ? `至 ${period(painted.at(-1))}` : ""}` : "—";
    const units = unique(records.map(item => item.unit)).join("、");
    const measure = unique(records.map(item => measureNames[item.measure])).join("／");
    const bases = unique(records.map(item => item.base)).join("、");
    const list = flagList(records);
    return `<div class="card-meta">
      <p>${e([options.dates ?? dates, options.unit ?? units, options.measure ?? measure, options.base ?? bases].filter(Boolean).join(" · "))}</p>
      ${names.length ? `<p>${e(unique(names.map(info => `${info.agency}〈${info.title}〉`)).join("、"))}</p>` : ""}
      ${list.length ? `<div class="meta-tags">${list.map(([label, texts]) => `<details class="flag"
        title="${e(texts.join("；"))}"><summary>${e(label)}</summary><p>${e(texts.join("；"))}</p></details>`).join("")}</div>` : ""}
      ${sourceButton(records)}
      </div>`;
  }

  function chart(spec) {
    const id = pendingCharts.length;
    pendingCharts.push(spec);
    return `<figure class="chart-host" data-chart="${id}"></figure>`;
  }

  function card(title, insight, contents, series = [], options = {}) {
    return `<section class="card${options.wide ? " wide" : ""}"><h2>${e(title)}</h2>
      ${insight ? `<p class="insight">${e(insight)}</p>` : ""}${contents}
      ${series.length ? cardMeta(series, options) : ""}</section>`;
  }

  function kpi(label, value, unit, detail, series) {
    const multiple = Array.isArray(value);
    const display = multiple ? value.map(e).join('<span class="metric-separator">／</span>') : e(value);
    return `<div class="metric"><span class="metric-label">${e(label)}</span>
      <strong${multiple ? ' class="metric-pair"' : ""}>${display}${unit ? ` <span>${e(unit)}</span>` : ""}</strong>
      <span class="metric-detail">${e(detail)}</span>${sourceButton(series, true)}</div>`;
  }

  function useCpi(series) {
    const values = new Map(annualCpi.points);
    return {
      ...series, measure: "real", base: annualCpi.base.replace("=100", "年幣值"),
      source_ids: unique([...series.source_ids, ...annualCpi.source_ids, "dgbas_real_wage_definition"]),
      derived: true, method: "前端換算：名目金額 ÷ 同年物價總指數 × 100。",
      points: series.points.filter(([date]) => values.has(date)).map(([date, value]) => [date, value / values.get(date) * 100])
    };
  }

  function endInsight(series, unit) {
    return series.points.length ? `${period(last(series)[0])}${series.label}為 ${amount(last(series)[1], unit)}。` : "";
  }

  function timeView() {
    const monthlyCpi = lookup(timeline, "cpi_all_yoy", "M");
    const latestWage = lookup(timeline, "wage_total_real", "M");
    const housing = comparisons.find(item => item.dim === "hpi_annual");
    const pay = comparisons.find(item => item.dim === "wage_total");
    const official = lookup(regions, "price_to_income", "Q");
    const comparePeriod = `${housing.points[0][0]}–${last(housing)[0]}`;
    const growthHpi = signed(change(housing.points[0][1], last(housing)[1]));
    const growthPay = signed(change(pay.points[0][1], last(pay)[1]));
    const heading = intro("台灣物價、房價與薪資",
      `${comparePeriod} 年間，全國住宅價格指數變動 ${growthHpi}。同期間名目平均薪資指數變動 ${growthPay}，期間涵蓋薪資統計擴增，宜一併查看圖中的統計斷點。`,
      "資料快照", `最新物價至 ${period(last(monthlyCpi)[0])}，最新住宅價格指數至 ${period(last(lookup(regions, "hpi", "Q"))[0])}。`,
      routes.time);
    const kpis = `<div class="metric-strip">
      ${kpi("最新 CPI 年增率", signed(last(monthlyCpi)[1]), "", `${period(last(monthlyCpi)[0])} · 月資料`, [monthlyCpi])}
      ${kpi("最新實質月總薪資", money.format(last(latestWage)[1]), "元", [period(last(latestWage)[0]), latestWage.base,
        flagAt(latestWage, "preliminary", last(latestWage)[0]) ? "初步值" : ""].filter(Boolean).join(" · "), [latestWage])}
      ${kpi("房價／名目薪資長期變動", [growthHpi, growthPay], "", `${comparePeriod} · 起始年為 100、薪資含統計斷點`, [housing, pay])}
      ${kpi("全國房價所得比", number(last(official)[1]), "倍", `${period(last(official)[0])} · 家戶中位數口徑`, [official])}</div>`;

    const frequency = get("wf", ["M", "A"]);
    const wageType = get("wt", ["total", "regular"]);
    const sex = get("sex", ["", "female", "male"]);
    const payChart = ["", "_real"].map((suffix, index) => {
      const series = lookup(timeline, `wage_${wageType}${suffix}`, frequency, sex);
      return filtered(series, index === 0 ? "名目薪資" : "實質薪資", index, { dash: index === 1 ? "5 4" : "" });
    });
    const wageInsight = payChart[0].points.length
      ? `${period(last(payChart[0])[0])}名目為 ${amount(last(payChart[0])[1], "元")}，以 ${payChart[1].base}表示為 ${amount(last(payChart[1])[1], "元")}。`
      : "所選年份沒有薪資資料。";
    const wageCard = card("名目與實質月薪", wageInsight,
      `<div class="controls">${select("wt", "薪資類型", [["total", "總薪資"], ["regular", "經常性薪資"]], wageType)}
      ${select("sex", "性別", [["", "全體"], ["male", "男性"], ["female", "女性"]], sex)}
      ${select("wf", "資料頻率", [["A", "年度"], ["M", "月度"]], frequency)}</div>
      ${chart({ title: "名目與實質月薪", unit: "元", series: payChart })}`, payChart, { unit: "元／月" });

    const base = get("base", comparisonYears);
    const chosen = selections("cmp", Object.keys(comparisonLabels));
    const comparisonChart = comparisons.filter(item => chosen.includes(item.dim)).map(item => {
      const baseValue = point(item, base);
      return filtered(item, comparisonLabels[item.dim], Object.keys(comparisonLabels).indexOf(item.dim), {
        points: slice(item).map(([date, value]) => [date, value / baseValue * 100]),
        base: `${base}=100`,
        method: `${item.method} 前端改基：原指數 ÷ 所選基準年指數 × 100。`
      });
    });
    const highest = comparisonChart.filter(item => item.points.length).sort((a, b) => last(b)[1] - last(a)[1])[0];
    const comparisonCard = card("物價、房價與薪資的長期變化",
      highest ? `以 ${base} 年為 100，${period(last(highest)[0])}已選指標以${highest.label}的 ${number(last(highest)[1])} 最高。` : "請勾選指標並選取具資料的年份。",
      `<div class="controls">${select("base", "基準年（前端改基）", choices(comparisonYears), base)}</div>
      ${checkSet("cmp", "長期對比指標", Object.entries(comparisonLabels).map(([id, title], index) => [id, title, charts.color(index)]), chosen)}
      ${chart({ title: "物價、房價與薪資的長期變化", unit: "指數", series: comparisonChart, legend: false })}`,
      comparisonChart, { measure: "前端改基指數，含名目與實質序列" });

    const selectedCpi = selections("cpi", cpiSeries.map(series => series.id));
    const mode = get("cm", ["index", "yoy"]);
    const cpis = cpiSeries.filter(item => selectedCpi.includes(item.id)).map(item => {
      const source = mode === "index" ? item : lookup(timeline, `${item.id}_yoy`);
      return source && filtered(source, cpiName(item), cpiSeries.indexOf(item));
    }).filter(Boolean);
    const cpiUnit = mode === "yoy" ? "%" : "指數";
    const cpiCard = card("消費者物價分類",
      cpis.find(item => item.points.length) ? endInsight(cpis.find(item => item.points.length), cpiUnit) : "請勾選物價分類並選取具資料的年份。",
      `<div class="controls">${select("cm", "呈現方式", [["index", "指數"], ["yoy", "年增率"]], mode)}</div>
      ${checkSet("cpi", "消費者物價分類", cpiSeries.map((item, index) => [item.id, cpiName(item), charts.color(index)]), selectedCpi)}
      ${chart({ title: "消費者物價分類", unit: cpiUnit, series: cpis, legend: false })}`, cpis, { wide: true });

    return `${heading}${kpis}<section class="filters" aria-label="共用年份篩選">${dateFilters()}</section>
      <div class="dashboard-grid">${wageCard}${comparisonCard}${cpiCard}</div>`;
  }

  function regionSeries(key, freq, code, type = "") {
    const metric = regionMetrics[key];
    if (metric.dim) {
      if (code === "TW") return lookup(wages, "wage_annual_dist", "A", `ftn:${metric.dim}`);
      return lookup(regions, metric.annual, "A", `${metric.dim}:all`, code);
    }
    if (key === "hh_disp_income_mean_county" && code === "TW") return lookup(timeline, "hh_disp_income_mean");
    return lookup(regions, freq === "A" ? metric.annual : metric.quarter, freq, type, code);
  }

  function regionRank(key, frequency, date, codesToPlot, type) {
    return codesToPlot.map(code => {
      const series = regionSeries(key, frequency, code, type);
      const exact = point(series, date);
      const officialZero = flagAt(series, "official_zero", date);
      const sample = flagAt(series, "small_sample", date);
      const special = officialZero ? "官方值為 0"
        : key === "hpi" && !series ? "官方未編製（缺口）"
        : exact === undefined && flagAt(series, "official_gap", date) ? "官方缺期" : undefined;
      return {
        key: code, label: regionNames.get(code), value: officialZero ? undefined : exact,
        sample, special, series, active: highlight() === code,
        color: code === highlight() ? "#155596" : code === "TW" ? "#697481" : "#257de0"
      };
    });
  }

  function sortedRows(rows, order) {
    if (order === "place") return rows;
    const direction = order === "asc" ? 1 : -1;
    return [...rows].sort((a, b) =>
      Number(b.value !== undefined) - Number(a.value !== undefined) || direction * (a.value - b.value || 0));
  }

  function latestPeriods(key, freq, type = "") {
    const dates = meta.regions.flatMap(({ code }) => {
      const series = regionSeries(key, freq, code, type);
      if (!series) return [];
      const gaps = series.flags.filter(flag => flag.type === "official_gap")
        .flatMap(flag => flag.periods ?? [flag.period]);
      return [...series.points.map(([date]) => date), ...gaps];
    });
    return unique(dates).sort().reverse();
  }

  function comparisonTable(selected) {
    const items = Object.entries(regionMetrics).map(([id, metric]) => {
      const freq = metric.quarter ? "Q" : "A";
      const date = latestPeriods(id, freq)[0];
      const observations = new Map(regionRank(id, freq, date, selected).map(row => [row.key, row]));
      return { id, ...metric, date, observations };
    });
    const key = get("ts").replace(/^[-+]/, "");
    const sortColumn = items.find(item => item.id === key);
    const order = get("ts").startsWith("+") ? "asc" : "desc";
    const tableCodes = key === "place" && order === "asc" ? [...selected].reverse()
      : sortColumn ? sortedRows([...sortColumn.observations.values()], order).map(row => row.key) : selected;
    const table = `<div class="table-scroll" tabindex="0" role="region" aria-label="多維對照表，可水平捲動">
      <table><thead><tr><th scope="col"${key === "place" ? ` aria-sort="${order === "asc" ? "descending" : "ascending"}"` : ""}>
      <button type="button" data-sort="place">縣市 ${key === "place" && order === "asc" ? "↓" : "↑"}</button></th>
      ${items.map(item => `<th scope="col"${key === item.id ? ` aria-sort="${order === "asc" ? "ascending" : "descending"}"` : ""}>
      <button type="button" data-sort="${item.id}">${e(item.name)}${key === item.id ? order === "asc" ? " ↑" : " ↓" : ""}</button>
      <small>${e(period(item.date))} · ${e(item.unit)}</small></th>`).join("")}</tr></thead>
      <tbody>${tableCodes.map(code => `<tr${code === highlight() ? ' class="highlighted"' : ""}>
        <th scope="row"><button type="button" class="table-region" data-highlight="${code}" aria-pressed="${code === highlight()}">${e(regionNames.get(code))}</button></th>
        ${items.map(({ observations }) => {
          const row = observations.get(code);
          const text = row.special ?? `${number(row.value)}${row.sample ? " *" : ""}`;
          return `<td>${e(text)}</td>`;
        }).join("")}</tr>`).join("")}</tbody></table></div>`;
    const metadata = items.flatMap(item => [...item.observations.values()].filter(row => row.series)
      .map(row => ({ ...row.series, points: row.series.points.filter(([date]) => date === item.date) })));
    return card("各縣市最新指標", "各欄使用該指標最新公布期別，點選欄名可排序。",
      (selected.length ? table : '<p class="empty">請選取至少一個地區。</p>') +
      '<p class="section-note">縣市薪資為本國籍全時受僱員工、依工作所在地統計。房價所得比與房貸負擔率依內政部中位數及家戶可支配所得口徑。* 表示小樣本。</p>',
      metadata, { wide: true, dates: "各期別、單位見欄名" });
  }

  function regionView() {
    const metricKey = get("m", Object.keys(regionMetrics));
    const metric = regionMetrics[metricKey];
    const frequencies = [metric.quarter && "Q", metric.annual && "A"].filter(Boolean);
    const frequency = frequencies.includes(get("f")) ? get("f") : frequencies[0];
    const type = metricKey === "contract_price_avg_total" ? get("ct", ["", ...contractTypes]) : "";
    const dates = latestPeriods(metricKey, frequency, type);
    const date = dates.includes(get("p")) ? get("p") : dates[0];
    const selected = regionSelection();
    const selectedCode = highlight();
    const order = get("rs", ["desc", "asc", "place"]);
    const ranked = regionRank(metricKey, frequency, date, selected, type);
    const reference = ranked.find(row => row.key === "TW" && row.value !== undefined);
    const countyRows = ranked.filter(row => row.key !== "TW");
    const leader = sortedRows(countyRows, "desc").find(row => row.value !== undefined);
    const referenceText = reference ? `全國為 ${amount(reference.value, metric.unit)}。` : "";
    let insight = leader
      ? `${period(date)}所選縣市中，${leader.label}的${metric.name}最高，為 ${amount(leader.value, metric.unit)}。${referenceText}`
      : referenceText || "目前所選縣市及期別沒有可排名的數值。";
    if (leader?.sample) insight += "該縣市當期為小樣本。";

    const choicePanel = panel("counties", "更多縣市與快選",
      `<div class="controls"><button type="button" class="button ghost" data-preset="default">全國、六都與新竹</button>
        <button type="button" class="button ghost" data-preset="all">選取全部</button>
        <button type="button" class="button ghost" data-preset="none">清除選取</button></div>
        ${checkSet("r", "其他縣市", codes(meta.regions.filter(item => item.tier === "other").map(item => item.code)), selected)}`);
    const countyControls = `<section class="filters" aria-label="地區篩選">
      <div class="controls">
      ${select("m", "比較指標", Object.entries(regionMetrics).map(([key, value]) => [key, value.name]), metricKey)}
      ${select("f", "資料頻率", frequencies.map(key => [key, key === "A" ? "年度" : "季度"]), frequency, { disabled: frequencies.length === 1 })}
      ${select("p", "比較期別", dates.map(date => [date, period(date)]), date, { disabled: !dates.length })}
      ${metricKey === "contract_price_avg_total" ? select("ct", "建物類型", [["", "全部建物類型"], ...choices(contractTypes)], type) : ""}
      </div>
      ${checkSet("r", "全國、六都與新竹", codes(defaultRegions), selected)}
      ${choicePanel}
      <div class="region-action">
        <span>${selectedCode ? `已選取 ${e(regionNames.get(selectedCode))}` : "點選排名或表格中的縣市，即可帶入試算。"}</span>
        ${selectedCode ? '<button class="button primary" type="button" data-action="to-calc">以此縣市試算 →</button>' : ""}
      </div></section>`;
    const displayRank = sortedRows(countyRows, order);
    const rankCard = card(`${metric.name}・縣市排名`, insight,
      `<div class="controls">${select("rs", "排序", [["desc", "數值由高到低"], ["asc", "數值由低到高"], ["place", "依縣市順序"]], order)}</div>
      ${chart({ title: `${metric.name}縣市排名`, rows: displayRank, reference,
        unit: metric.unit, select: code => update({ h: code }),
        empty: reference ? "已顯示全國基準，勾選縣市後即可比較。" : "請選取地區。" })}`,
      ranked.filter(row => row.series).map(row => ({ ...row.series, points: row.series.points.filter(([when]) => when === date) })),
      { dates: period(date), unit: metric.unit });

    const trend = ranked.filter(item => item.series).map(item => filtered(item.series, item.label,
      meta.regions.findIndex(region => region.code === item.key), {
        emphasis: item.active || item.key === "TW",
        faded: selected.includes(selectedCode) && !item.active && item.key !== "TW",
        dash: item.key === "TW" ? "6 4" : "",
        color: item.key === "TW" ? "#697481" : charts.color(meta.regions.findIndex(region => region.code === item.key) - 1)
      }));
    const primaryTrend = trend.find(item => item.emphasis && item.points.length) ?? trend.find(item => item.points.length);
    const missing = ranked.filter(item => !item.series).map(item => item.label);
    const gaps = missing.length ? `<p class="section-note">${e(missing.join("、"))}${metricKey === "hpi" ? "的住宅價格指數為官方未編製（缺口）。" : "沒有此指標的官方資料。"}</p>` : "";
    const trendCard = card(`${metric.name}・歷年趨勢`,
      primaryTrend ? endInsight(primaryTrend, metric.unit) : "所選地區或年份沒有可繪製的資料。",
      panel("region-dates", "調整趨勢年份", dateFilters()) +
      chart({ title: `${metric.name}歷年趨勢`, unit: metric.unit, series: trend }) + gaps,
      trend, { unit: metric.unit });
    return intro("各地的購屋與所得差異", `${insight}可切換指標與期別，對照買賣契約均價、所得和房貸負擔。`,
      "地區口徑", "薪資按工作地統計。房價所得比與負擔率採家戶口徑。", routes.region) +
      countyControls + `<div class="dashboard-grid">${rankCard}${trendCard}${comparisonTable(selected)}</div>`;
  }

  function distribution(population, kind, real) {
    const dim = `${population}:${kind}`;
    const series = lookup(wages, "wage_annual_dist", "A", dim);
    if (!real || kind === "pct_below_mean") return series;
    return lookup(wages, "wage_annual_dist_real", "A", dim) ?? useCpi(series);
  }

  function distributionCards(population, real) {
    const unit = "萬元／年";
    const median = filtered(distribution(population, "median", real), "中位數", 0);
    const mean = filtered(distribution(population, "mean", real), "平均數", 1, { dash: "5 4" });
    const gapData = lookup(wages, "wage_annual_median_mean_gap", "A", population);
    const gap = filtered(real ? useCpi(gapData) : gapData, "平均數減中位數", 0);
    const ratio = filtered(lookup(wages, "wage_annual_median_mean_ratio", "A", population), "中位數／平均數", 1);
    const below = filtered(distribution(population, "pct_below_mean", real), "低於平均數的員工比率", 0);
    const year = last(median)[0];
    const overview = card("中位數與平均數",
      year ? `${period(year)}中位數 ${amount(last(median)[1], "萬元")}，平均數 ${amount(last(mean)[1], "萬元")}。` : "所選年份沒有全年總薪資資料。",
      chart({ title: "薪資中位數與平均數", unit: "萬元", series: [median, mean] }),
      [median, mean], { unit });
    const difference = card("薪資差距與低於平均數的員工",
      year ? `${period(year)}平均數比中位數多 ${amount(last(gap)[1], "萬元")}，中位數為平均數的 ${amount(last(ratio)[1], "倍")}。` : "所選年份沒有差距資料。",
      `<div class="results"><div><dl><dt>${e(period(last(below)[0]))}低於平均數的員工比率</dt><dd>${e(amount(last(below)[1], "%"))}</dd></dl></div></div>
      ${chart({ title: "平均數減中位數", unit: "萬元", series: [gap], bars: true })}
      <h3>中位數／平均數</h3>
      ${chart({ title: "中位數與平均數比值", unit: "倍", series: [ratio] })}`,
      [gap, ratio, below], { unit: "萬元／年、倍、%" });
    const bands = [
      { low: "D1", high: "D9", color: "#e3effb", label: "D1–D9" },
      { low: "Q1", high: "Q3", color: "#a8cbed", label: "Q1–Q3" }
    ];
    const bandsSeries = ["D1", "D9", "Q1", "Q3"].map(kind =>
      filtered(distribution(population, kind, real), kind, 0, { bandOnly: true }));
    const deciles = Array.from({ length: 9 }, (_, index) => distribution(population, `D${index + 1}`, real));
    const distYears = years(deciles[0].points);
    const breakYear = deciles[0].flags.find(flag => flag.type === "series_break")?.period;
    const yearA = distYears.includes(get("da")) ? get("da") : breakYear ?? distYears[0];
    const yearB = distYears.includes(get("db")) ? get("db") : distYears.at(-1);
    const crossesBreak = breakYear && Math.min(yearA, yearB) < Number(breakYear) && Math.max(yearA, yearB) >= Number(breakYear);
    const growth = deciles.map((series, index) => ({
      label: `D${index + 1}`, value: crossesBreak ? undefined : change(point(series, yearA), point(series, yearB)),
      special: crossesBreak ? "—" : undefined,
      color: charts.color(index)
    }));
    const bandsInsight = year ? `${period(year)}中間一半的員工全年總薪資介於 ${number(last(bandsSeries[2])[1])} 與 ${amount(last(bandsSeries[3])[1], "萬元")}。` : "所選年份沒有分位數資料。";
    const bandCard = card("全年總薪資分位帶", bandsInsight,
      chart({ title: "D1–D9、Q1–Q3 與中位數", unit: "萬元", series: [...bandsSeries, median],
        bands, legend: [...bands, { label: "中位數", color: charts.color(0) }] }),
      [...bandsSeries, median], { unit });
    const growthCard = card("十分位成長率",
      crossesBreak ? `所選期間涵蓋 ${breakYear} 年統計範圍擴增，各十分位成長率以「—」呈現。`
        : `以下將 ${yearB} 年的十分位分界值與 ${yearA} 年比較。`,
      `<div class="controls">${select("da", "比較基準年", choices(distYears), yearA)}
      ${select("db", "比較年", choices(distYears), yearB)}</div>
      ${chart({ title: "各十分位分界點成長率", rows: growth, unit: "%" })}`,
      deciles.map(series => ({ ...series, points: series.points.filter(([date]) => [yearA, yearB].includes(date)) })),
      { unit: "%", measure: real ? "實質金額變動率" : "名目金額變動率" });
    return `${overview}${difference}${bandCard}${growthCard}`;
  }

  function industryCards(population, real) {
    const groupMode = get("wg", ["industry", "group"]) === "group";
    const industryMode = get("is", ["mean", "median"]);
    const group = get("gt", ["sex", "age", "education", "size"]);
    const category = groupMode ? group : "industry";
    const annualMedian = groupMode || industryMode === "median";
    const options = wages.filter(series => annualMedian
      ? series.id === "wage_annual_median_group" && series.dim.startsWith(`${population}|${category}:`)
      : series.id === "wage_total_industry");
    const items = options.map(series => {
      const key = annualMedian ? series.dim.split(":")[1] : series.dim;
      const title = category === "industry" ? meta.industries[key] ?? key
        : ({ male: "男性", female: "女性" }[key] ?? key);
      return { key, title, series: real ? useCpi(series) : series };
    });
    const dateOptions = years(items.flatMap(item => item.series.points));
    const date = dateOptions.includes(get("iy")) ? get("iy") : dateOptions.at(-1);
    const order = get("so", ["desc", "asc", "place"]);
    const categoryOptions = items.map(item => [item.key, item.title]);
    const picked = groupMode ? categoryOptions.map(([key]) => key) : selections("ind", industryCodes);
    const rows = sortedRows(items.map(item => ({
      key: item.key, label: item.title, value: point(item.series, date),
      color: picked.includes(item.key) ? "#257de0" : "#93a3b3", series: item.series
    })), order);
    const trend = items.filter(item => picked.includes(item.key)).map((item, index) => filtered(item.series, item.title, index));
    const unit = annualMedian ? "萬元／年" : "元／月";
    const leader = sortedRows(rows, "desc").find(row => row.value !== undefined);
    const strength = real ? "實質" : "名目";
    const subject = groupMode ? "特性別中位數" : annualMedian ? "各產業全年總薪資中位數" : "各產業每人月平均總薪資";
    const control = `<section class="filters wide" aria-label="薪資比較方式"><div class="controls">
      <button type="button" class="choice" data-wage-view="industry" aria-pressed="${!groupMode}">產業薪資</button>
      <button type="button" class="choice" data-wage-view="group" aria-pressed="${groupMode}">特性別中位數</button>
      </div></section>`;
    const categoryInput = groupMode ? select("gt", "受僱員工特性", [["sex", "性別"], ["age", "年齡"], ["education", "教育程度"], ["size", "員工規模"]], group)
      : select("is", "資料口徑", [["mean", "每人月平均總薪資"], ["median", "全年總薪資中位數"]], industryMode);
    const selectedMeta = rows.filter(row => row.value !== undefined)
      .map(row => ({ ...row.series, points: row.series.points.filter(([when]) => when === date) }));
    const rank = card(`${subject}・排名`,
      leader ? `${period(date)}${leader.label}為 ${amount(leader.value, unit)}，在本表所列分類中最高。` : "此期別沒有可排名的資料。",
      `<div class="controls">${categoryInput}${select("iy", "比較年度", choices(dateOptions), date)}
      ${select("so", "排序", [["desc", "數值由高到低"], ["asc", "數值由低到高"], ["place", "依資料分類"]], order)}</div>
      ${chart({ title: `${subject}排名`, rows, unit })}`, selectedMeta, {
        unit, measure: real ? "實質（前端換算）" : "名目"
      });
    const first = trend.find(item => item.points.length);
    const trendCard = card(`${subject}・歷年趨勢`,
      first ? endInsight(first, unit) : "請選取分類並調整趨勢年份。",
      (groupMode ? "" : panel("industry-pick", "選擇趨勢圖產業",
        checkSet("ind", "產業趨勢多選", categoryOptions, picked), true)) +
      chart({ title: `${subject}歷年趨勢`, series: trend, unit: unit.split("／")[0] }) +
      `<p class="section-note">${e(annualMedian ? meta.populations[population] : meta.populations.all)}，${strength}${real ? "（前端依同年 CPI 換算）" : ""}總薪資。</p>`,
      trend, { unit });
    return `${control}${rank}${trendCard}`;
  }

  function wageView() {
    const population = get("pop", Object.keys(meta.populations));
    const measure = get("measure", ["nominal", "real"]);
    const real = measure === "real";
    const median = filtered(distribution(population, "median", real), "中位數");
    const below = filtered(distribution(population, "pct_below_mean", real), "低於平均薪資");
    const description = median.points.length
      ? `${period(last(median)[0])}全年總薪資中位數為 ${amount(last(median)[1], "萬元")}，低於平均薪資的員工占 ${amount(last(below)[1], "%")}。可切換統計母體、分位數比較年度與產業。`
      : "所選年份沒有此母體的薪資分布資料。可延伸趨勢年份，或使用各卡片的比較年度。";
    return intro("薪資的中心與分布", description,
      "名目與實質", `實質金額以 ${annualCpi.base.replace("=100", "")} 年幣值表示。分位數及產業實質金額以同年 CPI 換算。`, routes.wage) +
      `<section class="filters" aria-label="薪資共用篩選"><div class="controls">
      ${select("pop", "統計母體", Object.entries(meta.populations), population)}
      ${select("measure", "薪資口徑", [["nominal", "名目金額"], ["real", "實質金額"]], measure)}</div>
      ${dateFilters()}</section>
      <div class="dashboard-grid">${distributionCards(population, real)}${industryCards(population, real)}</div>`;
  }

  const nationalRate = scenario.national.five_bank_rate;
  const livingBaseline = scenario.national.hh_consumption;
  const standard = scenario.assumptions.moi_standard;
  const calcRegions = scenario.regions.map(region => region.region_code);
  const calcFields = {
    price: ["目標房屋總價（萬元）", 0, null, "any"],
    annual: ["主要年收入（元）", 0, null, "any"],
    extra: ["其他家庭年收入（元）", 0, null, "any"],
    down: ["自備款（萬元）", 0, null, "any"],
    ltv: ["貸款成數（%）", 0, 100, "any"],
    rate: ["年利率（%）", 0, 100, "any"],
    term: ["貸款年期（年）", 10, 40, 1],
    living: ["每月生活支出（元）", 0, null, "any"]
  };

  function incomeBaseline(region, mode) {
    if (mode === "household") return region.hh_disp_income_mean;
    if (region.region_code !== "TW") return region.wage_median_annual;
    const series = distribution("ftn", "median", false);
    const [date, value] = last(series);
    return { value, period: date, unit: "萬元" };
  }

  function inDollars(record) {
    return record ? Math.round(record.value * (record.unit === "萬元" ? 10000 : 1)) : undefined;
  }

  function monthlyPayment(principal, rate, years) {
    const r = rate / 100 / 12;
    const months = years * 12;
    return r === 0 ? principal / months : principal * r / -Math.expm1(-months * Math.log1p(r));
  }

  function paymentSummary(price, down, rate, term, income, living) {
    const annualIncome = income;
    const principal = Math.max(0, price - down);
    const payment = monthlyPayment(principal, rate, term);
    const monthlyIncome = annualIncome / 12;
    return {
      principal, payment, interest: Math.max(0, payment * term * 12 - principal), living,
      burden: monthlyIncome > 0 ? payment / monthlyIncome * 100 : undefined,
      ratio: annualIncome > 0 ? price / annualIncome : undefined,
      residual: monthlyIncome - payment - living, monthlyIncome
    };
  }

  function roundingInput(value) {
    return Number(value.toFixed(6));
  }

  function initialCalculator(region, incomeMode) {
    const baseline = incomeBaseline(region, incomeMode);
    const price = region.contract_price_avg_total?.value;
    return {
      code: region.region_code, incomeMode,
      price: price ?? "", annual: inDollars(baseline) ?? "", extra: 0,
      down: price !== undefined ? roundingInput(price * (1 - standard.loan_to_value)) : "",
      ltv: standard.loan_to_value * 100, rate: nationalRate.value,
      term: standard.term_years, living: livingBaseline.value / 12
    };
  }

  function numberField(name, hint = "") {
    const [label, min, max, step] = calcFields[name];
    const value = calculator[name];
    return `<label class="field"><span>${label}</span><input type="number" inputmode="${step === 1 ? "numeric" : "decimal"}"
      name="${name}" min="${min}"${max === null ? "" : ` max="${max}"`} step="${step}" value="${e(value)}"
      ${hint ? `aria-describedby="hint-${name}"` : ""}
      ${value === "" ? 'placeholder="請自行輸入"' : ""}>${hint ? `<small id="hint-${name}">${e(hint)}</small>` : ""}</label>`;
  }

  function descriptor(series, record) {
    if (!series || !record) return null;
    return {
      ...series, unit: record.unit,
      points: [[record.period, record.value]], method: record.method ?? series.method
    };
  }

  function officialRecord(label, record) {
    return `<div><dt>${e(label)}${record?.period ? ` · ${e(period(record.period))}` : ""}</dt>
      <dd>${e(record ? amount(record.value, record.unit) : "—（官方缺值）")}</dd></div>`;
  }

  function officialComparison(region, averagedPrice, averagedIncome) {
    const term = standard.term_years;
    const computed = averagedPrice && averagedIncome
      ? paymentSummary(inDollars(averagedPrice), inDollars(averagedPrice) * (1 - standard.loan_to_value),
        nationalRate.value, term, inDollars(averagedIncome), 0) : null;
    const officialRatio = descriptor(regionSeries("price_to_income", "Q", region.region_code), region.price_to_income);
    const officialBurden = descriptor(regionSeries("mortgage_burden", "Q", region.region_code), region.mortgage_burden);
    const price = descriptor(regionSeries("contract_price_avg_total", "Q", region.region_code), averagedPrice);
    const household = descriptor(regionSeries("hh_disp_income_mean_county", "A", region.region_code), averagedIncome);
    const bank = descriptor(lookup(timeline, "five_bank_rate", "M"), nationalRate);
    return card(`${region.name}・官方基準對照`,
      region.price_to_income && region.mortgage_burden
        ? `${period(region.price_to_income.period)}官方房價所得比 ${amount(region.price_to_income.value, "倍")}、房貸負擔率 ${amount(region.mortgage_burden.value, "%")}。`
        : "此縣市有官方基準缺值，表內標示缺值項目。",
      `<h3>內政部公布指標</h3><dl class="reference-list">
      ${officialRecord("房價所得比", region.price_to_income)}
      ${officialRecord("房貸負擔率", region.mortgage_burden)}
      </dl>
      <h3>官方標準假設試算</h3>
      <p class="section-note">套用 ${standard.loan_to_value * 100}% 貸款、${term} 年期及 ${e(period(nationalRate.period))}五大銀行利率 ${e(number(nationalRate.value))}%，以該地區平均總價和家戶平均可支配所得試算。內政部公布值採中位數，利率以當季月平均計入。</p>
      <dl class="reference-list">
      ${officialRecord("買賣契約平均總價", averagedPrice)}
      ${officialRecord("每戶平均可支配所得", averagedIncome)}
      <div><dt>每月還款</dt><dd data-standard="payment">${computed ? `${money.format(computed.payment)} 元` : "—（缺基準）"}</dd></div>
      <div><dt>房貸負擔率</dt><dd data-standard="burden">${computed ? `${fixed(computed.burden)}%` : "—（缺基準）"}</dd></div>
      <div><dt>房價所得比</dt><dd data-standard="ratio">${computed ? `${fixed(computed.ratio)} 倍` : "—（缺基準）"}</dd></div>
      </dl>`, [officialRatio, officialBurden, price, household, bank], {
        unit: "公布指標及每項參數的期別與單位見表內",
        dates: "各基準以最新公布期或完整年度取值",
        measure: "公布指標為中位數口徑；標準假設試算採名目金額"
      });
  }

  function calcView() {
    const code = get("cs", calcRegions) || (calcRegions.includes(highlight()) ? highlight() : "TW");
    const region = scenario.regions.find(item => item.region_code === code);
    const incomeMode = get("income", ["personal", "household"]);
    if (calcReset || calculator?.code !== code) calculator = initialCalculator(region, incomeMode);
    if (calculator.incomeMode !== incomeMode) {
      calculator.annual = inDollars(incomeBaseline(region, incomeMode)) ?? "";
      calculator.incomeMode = incomeMode;
    }
    calcReset = false;
    const averagedPrice = region.contract_price_avg_total;
    const averagedIncome = region.hh_disp_income_mean;
    const baseline = incomeBaseline(region, incomeMode);
    const newRate = region.new_mortgage_rate;
    const hasCountyRate = Number.isFinite(newRate?.value) && newRate.value > 0;
    const priceHint = averagedPrice ? `${period(averagedPrice.period)}買賣契約均價 · ${averagedPrice.method}` : "官方缺完整年均價，請輸入目標總價。";
    const incomeHint = baseline ? `${period(baseline.period)}${incomeMode === "personal"
      ? "本國籍全時受僱員工全年總薪資中位數" : "每戶平均可支配所得"}` : "此地區缺官方收入基準，請自行輸入。";
    const rateHint = `五大銀行預設 ${number(nationalRate.value)}%（${period(nationalRate.period)}）`;
    const measureInfo = incomeMode === "household" ? regionSeries("hh_disp_income_mean_county", "A", code) : regionSeries("wage_median", "A", code);
    const priceSeries = descriptor(regionSeries("contract_price_avg_total", "Q", code), averagedPrice);
    const incomeSeries = descriptor(measureInfo, baseline);
    const livingSeries = descriptor(lookup(timeline, "hh_consumption"), livingBaseline);
    const bankSeries = descriptor(lookup(timeline, "five_bank_rate", "M"), nationalRate);
    const countyRateSeries = descriptor(regionSeries("new_mortgage_rate", "Q", code), newRate);
    const sources = [priceSeries, incomeSeries, livingSeries, bankSeries, countyRateSeries];
    const form = card("調整購屋條件", "房屋總價變動時依現有貸款成數重算自備款。輸入自備款可反算成數。",
      `<form id="calc-form" class="calc-form" autocomplete="off" novalidate>
      ${select("cs", "目標縣市", scenario.regions.map(item => [item.region_code, item.name]), code)}
      ${select("income", "主要收入基準", [["personal", "個人年薪"], ["household", "家戶年可支配所得"]], incomeMode)}
      ${numberField("price", priceHint)}${numberField("annual", incomeHint)}
      ${numberField("extra", "如已計入家戶年所得，此欄可保留為 0。")}${numberField("living", `${period(livingBaseline.period)}全國平均每戶消費支出 ÷ 12`)}
      ${numberField("down")}${numberField("ltv")}
      ${numberField("rate", rateHint)}${numberField("term", "可輸入 10–40 年的整數年期。")}
      <div class="form-actions">
        <button type="button" class="button ghost" data-calc="bank">五大銀行利率</button>
        <button type="button" class="button ghost" data-calc="county"${hasCountyRate ? "" : " disabled"}>
          ${hasCountyRate ? `${e(region.name)}利率 ${e(number(newRate.value))}%` : "縣市利率缺值"}</button>
        <button type="button" class="button ghost" data-calc="term">帶入 30 年</button>
        <button type="button" class="button ghost" data-calc="reset">重設條件</button>
      </div>
      ${hasCountyRate ? `<p class="aux wide">縣市新增房貸利率期別為 ${e(period(newRate.period))}。</p>` : ""}
      </form><p id="calc-status" class="form-status" role="status"></p>`,
      sources, { dates: "預設參數期別見各欄提示", unit: "萬元、元、%、年", measure: "名目金額" });
    const resultDefs = [
      ["payment", "每月還款"], ["principal", "貸款本金"], ["interest", "總利息"],
      ["monthlyIncome", "每月收入"], ["living", "每月生活支出"],
      ["burden", "房貸占月收入比"], ["ratio", "房價所得比"], ["residual", "每月剩餘可支配"]
    ];
    const result = card("你的購屋情境", "依輸入條件計算本利均等月付金、房貸占收入比與扣除支出後的現金餘額。",
      `<dl class="results" id="calc-results" tabindex="-1" aria-live="polite">${resultDefs.map(([key, text]) =>
      `<div><dt>${e(text)}</dt><dd data-output="${key}">—</dd></div>`).join("")}</dl>
      <p id="calc-negative" class="notice negative" hidden>每月收入低於房貸與生活支出合計。</p>
      <p class="notice">僅供情境示意，非投資或財務建議。個人薪資輸入未另扣稅與社保費。</p>`);
    const sensitivity = card("利率變動時的月付金",
      "固定目前貸款本金與年期，試算年利率 1.5% 到 4.0% 時的每月還款。",
      '<figure id="rate-chart" class="chart-host"></figure><p class="section-note">單位為元／月。點按圖表或使用左右鍵可查看各利率對應金額。</p>',
      [bankSeries], { dates: "所選條件即時試算", measure: "名目金額／本利均等攤還", unit: "元／月" });
    const formulaTitles = { monthly_payment: "每月還款", mortgage_burden: "房貸占月收入比", price_to_income: "房價所得比" };
    const formula = card("試算公式與生活支出假設", scenario.assumptions.disclaimer,
      `<dl class="reference-list">${Object.entries(scenario.assumptions.formula).map(([key, value]) =>
        `<div><dt>${e(formulaTitles[key])}</dt><dd>${e(value)}</dd></div>`).join("")}
      <div><dt>剩餘可支配所得</dt><dd>（主要年收入＋其他家庭年收入）÷ 12 − 月付金 − 月生活支出</dd></div>
      </dl><p class="section-note">生活支出預設使用家戶消費支出平均值，包含其中的居住類支出。請按自己的預算填入欲自月收入扣除的數字。</p>`,
      [bankSeries, livingSeries], { wide: true, dates: "試算公式依靜態資料附錄", unit: "元、%、倍" });
    const live = `<aside class="calc-live" aria-label="目前月付金">
      <div><span>每月還款</span><strong data-output="payment">—</strong></div>
      <button type="button" class="button primary" data-action="calc-results">查看明細 ↓</button></aside>`;
    return intro("買房後，每月還剩多少？",
      `以${region.name}的官方靜態資料為基準，可自訂收入、房價和貸款條件。輸入值只用於本頁試算。`,
      "試算方式", `${standard.repayment}，以月收入扣除每月還款與生活支出。`, routes.calc) +
      `<div class="calc-grid">${form}${result}${officialComparison(region, averagedPrice, averagedIncome)}${sensitivity}${formula}</div>${live}`;
  }

  function calculatorValue(name) {
    const value = calculator[name] === "" ? NaN : Number(calculator[name]);
    const [, min, max, step] = calcFields[name];
    return Number.isFinite(value) && value >= min && (max === null || value <= max) &&
      (step !== 1 || Number.isInteger(value)) ? value : NaN;
  }

  function writeCalculatorField(name, value) {
    calculator[name] = value;
    const field = document.querySelector(`#calc-form input[name="${name}"]`);
    if (field) field.value = value;
  }

  function inputCalculator(input) {
    const name = input.name;
    calculator[name] = input.value;
    const price = calculatorValue("price");
    const ltv = calculatorValue("ltv");
    const down = calculatorValue("down");
    if (["price", "ltv"].includes(name) && Number.isFinite(price) && Number.isFinite(ltv)) {
      writeCalculatorField("down", roundingInput(price * (1 - ltv / 100)));
    }
    if (name === "down" && price > 0 && down <= price) {
      writeCalculatorField("ltv", roundingInput((1 - down / price) * 100));
    }
    renderCalculator();
  }

  function renderCalculator() {
    const form = document.getElementById("calc-form");
    if (!form) return;
    const fields = Object.fromEntries(Object.keys(calcFields).map(name => [name, calculatorValue(name)]));
    const invalid = Object.keys(fields).filter(name => !Number.isFinite(fields[name]));
    if (fields.down > fields.price) invalid.push("down");
    const income = fields.annual + fields.extra;
    const output = invalid.length === 0 ? paymentSummary(fields.price * 10000, fields.down * 10000,
      fields.rate, fields.term, income, fields.living) : {};
    const finiteResults = Object.values(output).every(value => value === undefined || Number.isFinite(value));
    for (const input of form.querySelectorAll("input")) {
      if (invalid.includes(input.name)) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    }
    const status = invalid.includes("down") && fields.down > fields.price ? "自備款不可高於房屋總價。"
      : invalid.length ? `請確認${invalid.map(name => calcFields[name][0].split("（")[0]).join("、")}的輸入值與範圍。`
      : !finiteResults ? "輸入值超出可計算範圍。" : income === 0 ? "收入為 0 時，兩項所得比值無法計算。" : "";
    document.getElementById("calc-status").textContent = status;
    for (const node of document.querySelectorAll("[data-output]")) {
      const key = node.dataset.output;
      const value = finiteResults ? output[key] : undefined;
      node.textContent = value === undefined ? "—" : key === "ratio" ? `${fixed(value)} 倍`
        : key === "burden" ? `${fixed(value)}%` : `${money.format(value)} 元`;
      node.classList.toggle("negative", key === "residual" && value < 0);
    }
    document.getElementById("calc-negative").hidden = !(finiteResults && output.residual < 0);
    const sensitivity = Number.isFinite(output.principal) && finiteResults
      ? Array.from({ length: 11 }, (_, index) => {
        const rate = 1.5 + index * .25;
        return [`${number(rate)}%`, monthlyPayment(output.principal, rate, fields.term)];
      }) : [];
    charts.mount(document.getElementById("rate-chart"), { title: "利率敏感度", unit: "元", legend: false,
      empty: "填妥購屋條件後顯示利率敏感度。", series: [named({ flags: [], points: sensitivity }, "每月還款")] });
  }

  function sourceList(ids) {
    return `<ul class="source-list">${ids.map(id => sourceMap.get(id)).filter(Boolean).map(source => `
      <li><strong>${e(source.agency)} · ${e(source.title)}</strong>
      <p>${e(source.dataset)}</p>
      <p>${e([source.verified_coverage, source.base, source.checked && `查核 ${source.checked}`].filter(Boolean).join(" · "))}</p>
      ${/^https?:\/\//.test(source.landing ?? "") ? `<a href="${e(source.landing)}" target="_blank" rel="noopener noreferrer">開啟官方來源 ↗</a>` : ""}
      </li>`).join("")}</ul>`;
  }

  function sourcesView() {
    const labels = { PASS: "通過", WARN: "警示", FAIL: "失敗" };
    const summary = Object.entries(meta.validation_summary).map(([key, value]) => `${value} 項${labels[key] ?? key}`).join("、");
    const heading = intro("查閱統計口徑與來源",
      `本頁列出資料清冊中的 ${meta.sources.length} 筆官方來源。可在各圖表展開資料來源，查閱該序列的涵蓋期間及換算方法。`,
      "資料驗證", summary, routes.sources);
    const geography = card("地區統計口徑", "",
      `<dl class="reference-list"><div><dt>家庭可支配所得</dt><dd>${e(meta.geography.household_income)}</dd></div>
      <div><dt>縣市薪資</dt><dd>${e(meta.geography.county_wages)}</dd></div></dl>
      <p class="section-note">縣市改制前的口徑以圖表旗標和專案中的 docs/data-catalog.md 為準。</p>`);
    const snapshot = card("資料快照與驗證", summary,
      `<dl class="reference-list">
      <div><dt>處理時間（UTC）</dt><dd>${e(meta.build.generated_at)}</dd></div>
      <div><dt>官方原始檔案</dt><dd>${e(meta.build.raw_files)} 份</dd></div>
      <div><dt>原始資料 SHA-256</dt><dd class="hash">${e(meta.build.raw_sha256)}</dd></div></dl>
      <details class="choice-panel"><summary>已打包資料檔 SHA-256</summary><dl class="reference-list">
      ${Object.entries(data._sha256).map(([filename, checksum]) => `<div><dt>${e(filename)}</dt><dd class="hash">${e(checksum)}</dd></div>`).join("")}
      </dl></details>`);
    const catalog = card("官方資料清冊", "", sourceList(meta.sources.map(item => item.source_id)), [], { wide: true });
    return `${heading}<div class="dashboard-grid">${geography}${snapshot}${catalog}</div>`;
  }

  function openSource(key) {
    const record = sourceButtons.get(key);
    if (!record) return;
    document.getElementById("drawer-body").innerHTML = sourceList(record.ids) +
      (record.methods.length ? `<h3 class="section-note">整理與換算方式</h3>
      ${record.methods.map(method => `<p class="section-note">${e(method)}</p>`).join("")}` : "") +
      (record.notes.length ? `<h3 class="section-note">資料旗標</h3>
      <dl class="reference-list">${record.notes.map(([title, descriptions]) => `<div><dt>${e(title)}</dt><dd>${e(descriptions.join("；"))}</dd></div>`).join("")}</dl>` : "");
    dialog.showModal();
  }

  const views = { time: timeView, region: regionView, wage: wageView, calc: calcView, sources: sourcesView };
  const focusData = ["focus", "highlight", "sort", "preset", "wageView", "action", "calc"];

  function captureFocus(target) {
    if (!root.contains(target)) return null;
    if (target.name) return { name: target.name, value: target.type === "checkbox" ? target.value : undefined };
    const key = focusData.find(name => target.dataset[name]);
    return key ? { key, value: target.dataset[key] } : null;
  }

  function restoreFocus(focus) {
    if (!focus) return;
    const candidates = focus.name ? root.querySelectorAll("input, select") : root.querySelectorAll("button, [data-focus]");
    const match = [...candidates].find(node => focus.name
      ? node.name === focus.name && (focus.value === undefined || focus.value === node.value)
      : node.dataset[focus.key] === focus.value);
    match?.focus({ preventScroll: true });
  }

  function render({ routeChange = false } = {}) {
    const focus = routeChange ? null : captureFocus(document.activeElement);
    const openPanels = new Map([...root.querySelectorAll("[data-keep]")].map(element => [element.dataset.keep, element.open]));
    const tableScroll = root.querySelector(".table-scroll")?.scrollLeft ?? 0;
    charts.clear(root);
    sourceButtons.clear();
    pendingCharts.length = 0;
    root.innerHTML = views[current]();
    for (const host of root.querySelectorAll("[data-chart]")) charts.mount(host, pendingCharts[host.dataset.chart]);
    for (const element of root.querySelectorAll("[data-keep]")) {
      if (openPanels.has(element.dataset.keep)) element.open = openPanels.get(element.dataset.keep);
    }
    const table = root.querySelector(".table-scroll");
    if (table) table.scrollLeft = tableScroll;
    if (current === "calc") renderCalculator();
    for (const link of document.querySelectorAll("[data-route]")) {
      link.href = hash(link.dataset.route);
      if (link.dataset.route === current) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    document.title = `${routes[current]}｜台灣生活統計`;
    if (routeChange) {
      window.scrollTo(0, 0);
      const nav = document.querySelector(".nav-track");
      const active = nav.querySelector("[aria-current]");
      if (active) {
        const bounds = nav.getBoundingClientRect();
        const activeBounds = active.getBoundingClientRect();
        if (activeBounds.left < bounds.left) nav.scrollLeft += activeBounds.left - bounds.left;
        if (activeBounds.right > bounds.right) nav.scrollLeft += activeBounds.right - bounds.right;
      }
      root.querySelector("h1").focus({ preventScroll: true });
    } else restoreFocus(focus);
  }

  root.addEventListener("change", event => {
    const { target } = event;
    const { name, value } = target;
    if (!name || !(name in defaults)) return;
    if (target.type === "checkbox") {
      const picked = [...root.querySelectorAll("input[type=checkbox]")].filter(input => input.name === name && input.checked);
      update({ [name]: picked.map(input => input.value).join(",") });
      return;
    }
    const values = { [name]: value };
    if (name === "y1" && value > yearRange()[1]) values.y2 = value;
    if (name === "y2" && value < yearRange()[0]) values.y1 = value;
    if (["m", "f", "ct"].includes(name)) values.p = "";
    if (["is", "pop", "gt"].includes(name)) values.iy = "";
    if (name === "pop") Object.assign(values, { da: "", db: "" });
    if (name === "cs") values.h = value;
    update(values);
  });
  root.addEventListener("input", event => {
    const target = event.target;
    if (target.form?.id === "calc-form" && Object.hasOwn(calcFields, target.name)) inputCalculator(target);
  });
  root.addEventListener("submit", event => {
    if (event.target.id === "calc-form") event.preventDefault();
  });
  root.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    const { source, sort, highlight: code, preset, wageView: wagePanel, action, calc } = button.dataset;
    if (source !== undefined) openSource(source);
    else if (sort) update({ ts: get("ts") === `-${sort}` ? `+${sort}` : `-${sort}` });
    else if (code) update({ h: code });
    else if (preset) {
      const list = { default: defaultRegions, all: [...regionNames.keys()], none: [] }[preset];
      update({ r: list.join(",") });
    } else if (wagePanel) update({ wg: wagePanel, iy: "" });
    else if (action === "to-calc" && highlight()) update({ cs: highlight() }, "calc");
    else if (action === "calc-results") {
      const results = document.getElementById("calc-results");
      results.scrollIntoView({ block: "start" });
      results.focus({ preventScroll: true });
    } else if (calc) {
      const region = scenario.regions.find(item => item.region_code === calculator.code);
      if (calc === "reset") {
        calcReset = true;
        render();
      } else {
        const changes = {
          bank: ["rate", nationalRate.value], county: ["rate", region.new_mortgage_rate?.value],
          term: ["term", 30]
        };
        const [field, value] = changes[calc];
        if (Number.isFinite(value)) writeCalculatorField(field, value);
        renderCalculator();
      }
    }
  });
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
  document.querySelector(".skip-link").addEventListener("click", event => {
    event.preventDefault();
    root.focus();
  });
  window.addEventListener("hashchange", () => {
    const previous = current;
    readState();
    render({ routeChange: previous !== current });
  });

  readState();
  render();
})();
