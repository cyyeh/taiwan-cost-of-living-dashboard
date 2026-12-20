"use strict";

window.DashboardCharts = (() => {
  const ns = "http://www.w3.org/2000/svg";
  const colors = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
  const number = new Intl.NumberFormat("zh-Hant-TW", { maximumFractionDigits: 2 });
  const color = index => colors[index % colors.length];
  const format = value => Number.isFinite(value) ? number.format(value) : "—";
  const period = value => {
    if (!value) return "—";
    if (value.includes("Q")) return value.replace(/^(\d+)Q(\d)$/, "$1 年第 $2 季");
    if (/^\d{4}-\d{2}$/.test(value)) return value.replace(/^(\d+)-0?(\d+)$/, "$1 年 $2 月");
    return /^\d{4}$/.test(value) ? `${value} 年` : value;
  };
  const axisPeriod = value => value.includes("Q") ? value.replace(/^\d{2}/, "’") : value;
  const flagAt = (series, type, date) => series?.flags?.some(flag =>
    flag.type === type && (flag.period === date || flag.periods?.includes(date))) ?? false;
  const breakAt = (series, date) => Boolean(date) && (flagAt(series, "series_break", date) ||
    (date.endsWith("-01") && flagAt(series, "series_break", date.slice(0, 4))));

  function element(parent, tag, attributes = {}, content) {
    const node = document.createElementNS(ns, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    if (content !== undefined) node.textContent = content;
    parent.append(node);
    return node;
  }

  function surface(host, width, height, title) {
    return element(host, "svg", {
      class: "chart-svg", viewBox: `0 0 ${width} ${height}`, role: "group",
      "aria-label": title
    });
  }

  function axis(svg, x1, y1, x2, y2, className = "grid-line") {
    element(svg, "line", { x1, y1, x2, y2, class: className });
  }

  function label(svg, value, x, y, align = "start", className = "axis-text") {
    return element(svg, "text", { x, y, "text-anchor": align, class: className }, value);
  }

  function scale(values, top, bottom, includeZero) {
    const min = Math.min(...values, ...(includeZero ? [0] : []));
    const max = Math.max(...values, ...(includeZero ? [0] : []));
    const spread = (max - min || Math.abs(max) || 1) / 4;
    const factor = 10 ** Math.floor(Math.log10(spread));
    const step = ([1, 2, 2.5, 5, 10].find(option => option * factor >= spread) ?? 10) * factor;
    const low = Math.floor(min / step) * step - (min === max && min !== 0 ? step : 0);
    const high = Math.ceil(max / step) * step + (min === max ? step : 0);
    const ticks = Array.from({ length: Math.round((high - low) / step) + 1 },
      (_, index) => Number((low + index * step).toPrecision(12)));
    return { ticks, at: value => bottom - ((value - low) / (high - low)) * (bottom - top) };
  }

  function legend(host, entries) {
    if (!entries.length) return;
    const list = document.createElement("ul");
    list.className = "chart-legend";
    list.setAttribute("aria-label", "圖例");
    for (const entry of entries) {
      const item = document.createElement("li");
      item.className = "legend-key";
      item.style.setProperty("--key", entry.color);
      const marker = document.createElement("i");
      marker.setAttribute("aria-hidden", "true");
      item.append(marker, entry.label);
      list.append(item);
    }
    host.append(list);
  }

  function inspect(host, svg, dates, tracks, box, x, unit) {
    const cursor = element(svg, "line", {
      y1: box.top, y2: box.bottom, class: "plot-break", visibility: "hidden", "aria-hidden": "true"
    });
    const hit = element(svg, "rect", {
      x: box.left, y: box.top, width: box.right - box.left, height: box.bottom - box.top,
      class: "chart-hit", fill: "transparent", tabindex: 0, role: "group",
      "aria-label": "圖表資料點。使用左右鍵檢視各期，或點按圖表。"
    });
    const tooltip = document.createElement("div");
    tooltip.className = "chart-tooltip";
    tooltip.setAttribute("role", "status");
    tooltip.hidden = true;
    host.append(tooltip);
    let index = dates.length - 1;
    let pinned = false;
    function show(nextIndex) {
      index = Math.max(0, Math.min(dates.length - 1, nextIndex));
      const date = dates[index];
      const position = x(index);
      cursor.setAttribute("x1", position);
      cursor.setAttribute("x2", position);
      cursor.setAttribute("visibility", "visible");
      tooltip.replaceChildren();
      const heading = document.createElement("strong");
      heading.textContent = period(date);
      tooltip.append(heading);
      for (const { series, values } of tracks) {
        const value = values.get(date);
        const row = document.createElement("span");
        const suffix = flagAt(series, "official_zero", date) ? "（官方值為 0）"
          : flagAt(series, "small_sample", date) ? " * 小樣本" : "";
        const amount = value == null && flagAt(series, "official_gap", date) ? "官方缺期"
          : value == null ? "—" : `${format(value)} ${unit}`;
        row.textContent = `${series.label}　${amount}${suffix}`;
        tooltip.append(row);
      }
      tooltip.hidden = false;
      tooltip.style.left = `${Math.max(2, Math.min(position + 9, host.clientWidth - tooltip.offsetWidth - 2))}px`;
    }
    function hide() {
      tooltip.hidden = true;
      cursor.setAttribute("visibility", "hidden");
    }
    function pointerIndex(event) {
      const rect = svg.getBoundingClientRect();
      const position = (event.clientX - rect.left) * svg.viewBox.baseVal.width / rect.width;
      return Math.round((position - box.left) / (box.right - box.left) * (dates.length - 1));
    }
    hit.addEventListener("pointermove", event => {
      if (event.pointerType === "mouse" && !pinned) show(pointerIndex(event));
    });
    hit.addEventListener("pointerleave", () => {
      if (!pinned && document.activeElement !== hit) hide();
    });
    hit.addEventListener("click", event => {
      pinned = true;
      show(pointerIndex(event));
    });
    hit.addEventListener("focus", () => show(index));
    hit.addEventListener("blur", () => {
      pinned = false;
      hide();
    });
    hit.addEventListener("keydown", event => {
      const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: dates.length - 1 }[event.key];
      if (next !== undefined) {
        event.preventDefault();
        show(next);
      }
      if (event.key === "Escape") {
        pinned = false;
        hide();
      }
    });
  }

  function linePath(values, dates, x, y, series) {
    let connected = false;
    return dates.map((date, index) => {
      const value = values.get(date);
      if (!Number.isFinite(value)) {
        connected = false;
        return "";
      }
      const point = `${connected && !breakAt(series, date) ? "L" : "M"}${x(index)},${y(value)}`;
      connected = true;
      return point;
    }).join(" ");
  }

  function bandPaths(dates, low, high, x, y, series) {
    const paths = [];
    let segment = [];
    function finish() {
      if (segment.length > 1) {
        const upper = segment.map(index => `${x(index)},${y(high.get(dates[index]))}`);
        const lower = segment.slice().reverse().map(index => `${x(index)},${y(low.get(dates[index]))}`);
        paths.push(`M${[...upper, ...lower].join("L")}Z`);
      } else if (segment.length === 1) {
        const index = segment[0];
        const top = y(high.get(dates[index]));
        const bottom = y(low.get(dates[index]));
        paths.push(`M${x(index) - 5},${top}h10V${bottom}h-10Z`);
      }
      segment = [];
    }
    dates.forEach((date, index) => {
      if (flagAt(series, "series_break", date)) finish();
      if (low.has(date) && high.has(date)) segment.push(index);
      else finish();
    });
    finish();
    return paths;
  }

  function line(host, width, spec) {
    const { title, series, unit, bands = [], bars = false } = spec;
    const dates = [...new Set([...series.flatMap(item => item.points.map(point => point[0])),
      ...series.flatMap(item => item.flags.filter(flag => flag.type === "official_gap")
        .flatMap(flag => flag.periods ?? [flag.period])
        .filter(date => date >= item.points[0]?.[0] && date <= item.points.at(-1)?.[0]))])].sort();
    const tracks = series.filter(item => item.points.length)
      .map(item => ({ series: item, values: new Map(item.points) }));
    if (!tracks.length) return false;

    const height = Math.max(width < 500 ? 238 : 264, 68 + tracks.length * 13);
    const ends = [];
    const showEnds = tracks.length > 3 && !bars && bands.length === 0;
    const values = tracks.flatMap(track => [...track.values.values()]).filter(Number.isFinite);
    const top = 26;
    const bottom = height - 29;
    const { at: y, ticks } = scale(values, top, bottom, bars);
    const left = Math.max(41, ...ticks.map(tick => format(tick).length * 7 + 8));
    const box = { left: Math.min(left, Math.floor(width / 3)),
      right: width - (showEnds ? (width < 380 ? 87 : 110) : 14), top, bottom };
    const x = index => dates.length < 2 ? (box.right + box.left) / 2
      : box.left + index * (box.right - box.left) / (dates.length - 1);
    const svg = surface(host, width, height, title);
    label(svg, unit, 4, 14);
    for (const tick of ticks) {
      axis(svg, box.left, y(tick), box.right, y(tick), tick === 0 ? "axis-line" : "grid-line");
      label(svg, format(tick), box.left - 7, y(tick) + 4, "end");
    }
    const steps = Math.max(2, Math.floor((box.right - box.left) / 72));
    const dateTicks = new Set(Array.from({ length: steps + 1 },
      (_, index) => Math.round(index * (dates.length - 1) / steps)));
    for (const index of dateTicks) {
      const short = spec.tickLabel?.(dates[index]) ?? axisPeriod(dates[index]);
      label(svg, short, x(index), height - 10, index === dates.length - 1 ? "end" : index === 0 ? "start" : "middle");
    }

    for (const band of bands) {
      const low = tracks.find(track => track.series.label === band.low);
      const high = tracks.find(track => track.series.label === band.high);
      if (!low || !high) continue;
      for (const path of bandPaths(dates, low.values, high.values, x, y, low.series)) {
        element(svg, "path", { d: path, fill: band.color });
      }
    }
    const breaks = [...new Set(tracks.flatMap(track => track.series.flags)
      .filter(flag => flag.type === "series_break").map(flag => flag.period))];
    for (const date of breaks) {
      const index = dates.findIndex(item => item === date || item.slice(0, 4) === date);
      if (index < 0) continue;
      axis(svg, x(index), box.top, x(index), box.bottom, "plot-break");
      const breakX = Math.min(x(index) + 3, width - 128);
      label(svg, `${date.slice(0, 4)} 統計範圍擴增`, breakX, box.top - 8, "start", "chart-break-label");
    }
    const plotOrder = [...tracks].sort((a, b) => Number(Boolean(a.series.emphasis)) - Number(Boolean(b.series.emphasis)));
    for (const { series: item, values: points } of plotOrder) {
      if (bars) {
        const barWidth = Math.min(24, (box.right - box.left) / dates.length * .63);
        for (const [date, value] of points) {
          element(svg, "rect", { x: x(dates.indexOf(date)) - barWidth / 2, width: barWidth,
            y: Math.min(y(0), y(value)), height: Math.max(1, Math.abs(y(value) - y(0))),
            rx: 2, fill: item.color });
        }
        continue;
      }
      if (!item.bandOnly) {
        element(svg, "path", {
          d: linePath(points, dates, x, y, item), class: "plot-series", stroke: item.color,
          "stroke-width": item.emphasis ? 3.5 : 2.4, "stroke-dasharray": item.dash ?? "",
          opacity: item.faded ? .48 : 1
        });
      }
      const [lastDate, lastValue] = item.points.at(-1);
      for (const [date, value] of points) {
        const sample = flagAt(item, "small_sample", date);
        const index = dates.indexOf(date);
        const isolated = (!points.has(dates[index - 1]) || breakAt(item, date)) &&
          (!points.has(dates[index + 1]) || breakAt(item, dates[index + 1]));
        if (item.bandOnly || (!sample && date !== lastDate && !isolated)) continue;
        const px = x(index);
        element(svg, "circle", { cx: px, cy: y(value), r: sample ? 3.2 : 3,
          stroke: item.color, "stroke-width": 1.4, fill: sample ? "#fff" : item.color });
        if (sample) label(svg, "*", px + 4, y(value) - 3);
      }
      if (showEnds && !item.bandOnly) ends.push({
        item, x: x(dates.indexOf(lastDate)), y: y(lastValue)
      });
    }
    ends.sort((a, b) => a.y - b.y);
    ends.forEach((end, index) => {
      const remaining = ends.length - index - 1;
      const labelY = Math.min(box.bottom - remaining * 13, Math.max(end.y, (ends[index - 1]?.labelY ?? box.top - 13) + 13));
      end.labelY = labelY;
      const text = end.item.short ?? end.item.label;
      const cut = Math.floor((width - box.right - 8) / 11);
      const display = text.length > cut ? `${text.slice(0, cut - 1)}…` : text;
      element(svg, "path", {
        d: `M${end.x + 3},${end.y}L${box.right + 6},${labelY}`,
        fill: "none", stroke: end.item.color, opacity: .72
      });
      label(svg, display, box.right + 9, labelY + 3, "start", "line-label");
    });
    inspect(host, svg, dates, tracks, box, x, unit);
    if (spec.legend !== false) legend(host, spec.legend ?? series.filter(item => !item.bandOnly));
    return true;
  }

  function hbar(host, width, { title, rows, unit, reference, select }) {
    if (!rows.length) return false;
    const rowHeight = 44;
    const height = rows.length * rowHeight + (reference ? 25 : 1);
    const svg = surface(host, width, height, title);
    const finite = rows.map(row => row.value).filter(Number.isFinite);
    const min = Math.min(0, ...finite, reference?.value ?? 0);
    const max = Math.max(0, ...finite, reference?.value ?? 0);
    const left = 1;
    const right = width - 1;
    const x = value => left + (right - left) * (value - min) / (max - min || 1);
    const yStart = reference ? 25 : 1;
    if (reference) label(svg, `${reference.label} ${format(reference.value)} ${unit}`, 1, 13);
    rows.forEach((row, index) => {
      const y = yStart + rowHeight * index;
      const valueLabel = row.special ?? `${format(row.value)}${row.value == null ? "" : ` ${unit}`}${row.sample ? " *" : ""}`;
      const group = element(svg, "g", { class: "chart-row" });
      if (select) {
        group.setAttribute("tabindex", "0");
        group.setAttribute("role", "button");
        group.setAttribute("data-focus", `chart-row-${row.key}`);
        group.setAttribute("aria-label", `${row.label} ${valueLabel}，選取縣市`);
        group.setAttribute("aria-pressed", String(Boolean(row.active)));
        group.addEventListener("click", () => select(row.key));
        group.addEventListener("keydown", event => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            select(row.key);
          }
        });
      }
      element(group, "rect", { class: "row-bg", x: 0, y, width, height: rowHeight, rx: 4,
        fill: row.active ? "var(--blue-wash)" : "transparent" });
      label(group, row.label, 2, y + 14, "start", "line-label");
      label(group, valueLabel, right - 2, y + 14, "end", "axis-text");
      axis(group, left, y + 29, right, y + 29);
      if (Number.isFinite(row.value)) {
        const edge = x(row.value);
        const zero = x(0);
        element(group, "rect", { x: row.value < 0 ? edge : zero, y: y + 23,
          width: Math.abs(edge - zero), height: 12, rx: 2,
          fill: row.sample ? "#fff" : row.color ?? colors[0],
          stroke: row.sample ? row.color ?? colors[0] : "none" });
        if (row.sample) element(group, "circle", { cx: edge, cy: y + 29, r: 3.5,
          fill: "#fff", stroke: row.color ?? colors[0], "stroke-width": 1.5 });
      }
      if (reference) {
        const ref = element(group, "line", { x1: x(reference.value), x2: x(reference.value),
          y1: y + 19, y2: y + 38, class: "plot-break", "pointer-events": "none" });
        ref.setAttribute("aria-hidden", "true");
      }
    });
    return true;
  }

  const specs = new WeakMap();
  const observer = new ResizeObserver(entries => {
    for (const { target } of entries) {
      const record = specs.get(target);
      if (record) draw(target, record);
    }
  });

  function draw(host, record) {
    const width = Math.floor(host.clientWidth);
    if (width < 1 || width === record.width) return;
    record.width = width;
    host.replaceChildren();
    const { spec } = record;
    const renderer = spec.rows ? hbar : line;
    if (!renderer(host, width, spec)) {
      const empty = document.createElement("div");
      empty.className = "empty";
      empty.textContent = spec.empty ?? "目前的篩選條件沒有可繪製的資料。";
      host.append(empty);
    }
  }

  function mount(host, spec) {
    if (!specs.has(host)) observer.observe(host);
    const record = { spec, width: undefined };
    specs.set(host, record);
    draw(host, record);
  }

  function clear(root) {
    for (const host of root.querySelectorAll(".chart-host")) {
      observer.unobserve(host);
      specs.delete(host);
    }
  }

  return { mount, clear, color, format, period, flagAt };
})();
