const PALETTE = {
  textPrimary:   "#e8f0f8",
  textSecondary: "#7a9ab8",
  textMuted:     "#3d5a78",
  accent:        "#4da6ff",
  border:        "#1c2d45",
  borderBright:  "#2a4060",
  confirmed:     "#3bdfb0",
  candidate:     "#4da6ff",
  falsePos:      "#ff5f7e",
  neutral:       "#8899aa",
};

const COLOR = {
  "CONFIRMED":      "#3bdfb0",
  "CANDIDATE":      "#4da6ff",
  "FALSE POSITIVE": "#ff5f7e",
};

const DISPOSITIONS = ["CONFIRMED", "CANDIDATE", "FALSE POSITIVE"];
const TRANSITION_MS = 350;

function disp(d) { return (d.koi_disposition || "").trim().toUpperCase(); }
function dispositionColor(d) { return COLOR[disp(d)] || PALETTE.neutral; }

// ── Tooltip ──────────────────────────────────────────────────────────────────
const tooltip = document.getElementById("tooltip");

window.showTooltip = function(event, html) {
  tooltip.innerHTML = html;
  tooltip.style.display = "block";
  const pad = 14, tw = tooltip.offsetWidth || 220;
  let left = event.clientX + pad;
  if (left + tw > window.innerWidth - 8) left = event.clientX - tw - pad;
  tooltip.style.left = left + "px";
  tooltip.style.top  = (event.clientY - 28) + "px";
};

window.hideTooltip = function() { tooltip.style.display = "none"; };

// ── Shared helpers ────────────────────────────────────────────────────────────
const MARGIN = { top: 16, right: 24, bottom: 48, left: 56 };
const num    = v => { const n = +v; return Number.isFinite(n) ? n : NaN; };

function getData() { return Array.isArray(window.filteredData) ? window.filteredData : []; }

function makeSvg(containerId, height) {
  const container = document.getElementById(containerId);
  if (!container) return null;
  container.innerHTML = "";
  const width = Math.max(container.clientWidth || 0, 200);
  const svg = d3.select(container).append("svg")
    .attr("width", width).attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .style("display", "block");
  return { container, width, height, svg };
}

function makePlot(containerId, height, margin = MARGIN) {
  const base = makeSvg(containerId, height);
  if (!base) return null;
  const innerW = base.width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;
  const g = base.svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
  return Object.assign(base, { margin, innerW, innerH, g });
}

function emptyState(containerId, height) {
  const base = makeSvg(containerId, height);
  if (!base) return true;
  base.svg.append("text")
    .attr("x", base.width / 2).attr("y", height / 2)
    .attr("text-anchor", "middle").attr("dy", "0.32em")
    .attr("fill", PALETTE.textMuted)
    .style("font-family", "'Space Mono', monospace")
    .style("font-size", "12px").style("letter-spacing", "0.1em")
    .text("NO DATA FOR CURRENT FILTERS");
  return true;
}

function drawLegend(svg, width, items) {
  const g = svg.append("g").attr("transform", `translate(${width - 122}, 10)`);
  g.selectAll("g").data(items).join("g")
    .attr("transform", (d, i) => `translate(0,${i * 16})`)
    .each(function(it) {
      d3.select(this).append("circle").attr("r", 4).attr("cx", 4).attr("fill", it.color);
      d3.select(this).append("text").attr("x", 14).attr("dy", "0.32em")
        .attr("fill", PALETTE.textSecondary).style("font-size", "10px").text(it.label);
    });
}

function axisLabel(g, text, x, y, rotate = false) {
  g.append("text")
    .attr("transform", rotate ? `translate(${x},${y}) rotate(-90)` : null)
    .attr("x", rotate ? 0 : x).attr("y", rotate ? 0 : y)
    .attr("text-anchor", "middle").attr("fill", PALETTE.textSecondary)
    .style("font-size", "11px").style("letter-spacing", "0.04em")
    .text(text);
}

// Filter-setter shims — write to the DOM controls so filters.js stays in sync.
function setDispositionFilter(value) {
  const el = document.getElementById("filter-disposition");
  if (!el) return;
  el.value = value;
  el.dispatchEvent(new Event("change", { bubbles: true }));
}
function setMinScoreFilter(value) {
  const el = document.getElementById("filter-score-min");
  if (!el) return;
  el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
function setMaxPeriodFilter(value) {
  const el = document.getElementById("filter-period-max");
  if (!el) return;
  el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

// ── CHART 1 — Scatter: Planet Radius vs Orbital Period ───────────────────────
// Both axes log-scaled. Zoom/pan via d3.zoom. Tooltip on hover.
function drawScatter() {
  const id = "chart-scatter", height = 280;
  const rows = getData().filter(d => num(d.koi_period) > 0 && num(d.koi_prad) > 0);
  if (!rows.length) return void emptyState(id, height);

  const p = makePlot(id, height);
  if (!p) return;
  const { svg, g, innerW, innerH, margin, width } = p;

  const x = d3.scaleLog().domain(d3.extent(rows, d => +d.koi_period)).range([0, innerW]).nice();
  const y = d3.scaleLog().domain(d3.extent(rows, d => +d.koi_prad)).range([innerH, 0]).nice();
  const xAxis = d3.axisBottom(x).ticks(6, "~g");
  const yAxis = d3.axisLeft(y).ticks(6, "~g");
  const gx = g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`).call(xAxis);
  const gy = g.append("g").attr("class", "axis").call(yAxis);

  axisLabel(g, "Orbital Period (days, log)", innerW / 2, innerH + 38);
  axisLabel(g, "Planet Radius (R⊕, log)", -38, innerH / 2, true);

  svg.append("defs").append("clipPath").attr("id", "clip-scatter")
    .append("rect").attr("width", innerW).attr("height", innerH);

  const dotsG = g.append("g").attr("clip-path", "url(#clip-scatter)");

  // Transition dots in with opacity.
  const dots = dotsG.selectAll("circle").data(rows).join("circle")
    .attr("cx", d => x(+d.koi_period))
    .attr("cy", d => y(+d.koi_prad))
    .attr("r", 2.6)
    .attr("fill", dispositionColor)
    .attr("fill-opacity", 0)
    .on("mouseover", (event, d) => window.showTooltip(event, `
      <strong>${d.kepler_name || d.kepoi_name || "KOI"}</strong>
      Period: ${(+d.koi_period).toFixed(2)} d<br>
      Radius: ${(+d.koi_prad).toFixed(2)} R⊕<br>
      ${disp(d)}`))
    .on("mousemove", (event) => window.showTooltip(event, tooltip.innerHTML))
    .on("mouseout", window.hideTooltip);

  dots.transition().duration(TRANSITION_MS).attr("fill-opacity", 0.6);

  drawLegend(svg, width, DISPOSITIONS.map(k => ({ label: k, color: COLOR[k] })));

  const zoom = d3.zoom().scaleExtent([1, 50])
    .translateExtent([[0, 0], [innerW, innerH]])
    .extent([[0, 0], [innerW, innerH]])
    .on("zoom", (event) => {
      const zx = event.transform.rescaleX(x);
      const zy = event.transform.rescaleY(y);
      gx.call(xAxis.scale(zx));
      gy.call(yAxis.scale(zy));
      dots.attr("cx", d => zx(+d.koi_period)).attr("cy", d => zy(+d.koi_prad));
    });

  svg.append("rect")
    .attr("transform", `translate(${margin.left},${margin.top})`)
    .attr("width", innerW).attr("height", innerH)
    .attr("fill", "none").attr("pointer-events", "all")
    .call(zoom);
  dotsG.raise();
}

// ── CHART 2 — Bubble: Radius vs Equilibrium Temperature ─────────────────────
// Bubble radius encodes orbital period. Opacity transition on render.
function drawBubble() {
  const id = "chart-bubble", height = 280;
  const rows = getData().filter(d =>
    Number.isFinite(num(d.koi_teq)) && num(d.koi_prad) > 0 && num(d.koi_period) > 0);
  if (!rows.length) return void emptyState(id, height);

  const p = makePlot(id, height);
  if (!p) return;
  const { svg, g, innerW, innerH, width } = p;

  const x = d3.scaleLinear().domain(d3.extent(rows, d => +d.koi_teq)).range([0, innerW]).nice();
  const y = d3.scaleLog().domain(d3.extent(rows, d => +d.koi_prad)).range([innerH, 0]).nice();
  const r = d3.scaleSqrt().domain(d3.extent(rows, d => +d.koi_period)).range([2, 16]);

  g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`)
    .call(d3.axisBottom(x).ticks(6));
  g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(6, "~g"));
  axisLabel(g, "Equilibrium Temp (K)", innerW / 2, innerH + 38);
  axisLabel(g, "Planet Radius (R⊕, log)", -38, innerH / 2, true);

  g.selectAll("circle").data(rows).join("circle")
    .attr("cx", d => x(+d.koi_teq))
    .attr("cy", d => y(+d.koi_prad))
    .attr("r", d => r(+d.koi_period))
    .attr("fill", dispositionColor)
    .attr("fill-opacity", 0)
    .attr("stroke", dispositionColor)
    .attr("stroke-opacity", 0.7)
    .on("mouseover", (event, d) => window.showTooltip(event, `
      <strong>${d.kepler_name || d.kepoi_name || "KOI"}</strong>
      Temp: ${(+d.koi_teq).toFixed(0)} K<br>
      Radius: ${(+d.koi_prad).toFixed(2)} R⊕<br>
      Period: ${(+d.koi_period).toFixed(2)} d`))
    .on("mousemove", (event) => window.showTooltip(event, tooltip.innerHTML))
    .on("mouseout", window.hideTooltip)
    .transition().duration(TRANSITION_MS).attr("fill-opacity", 0.4);

  drawLegend(svg, width, DISPOSITIONS.map(k => ({ label: k, color: COLOR[k] })));
}

// ── CHART 3 — Sky Map: RA vs Dec ─────────────────────────────────────────────
// RA is flipped (increases left by convention). Zoom/pan enabled.
function drawSkyMap() {
  const id = "chart-skymap", height = 280;
  const rows = getData().filter(d =>
    Number.isFinite(num(d.ra)) && Number.isFinite(num(d.dec)));
  if (!rows.length) return void emptyState(id, height);

  const p = makePlot(id, height);
  if (!p) return;
  const { svg, g, innerW, innerH, margin, width } = p;

  const x = d3.scaleLinear().domain(d3.extent(rows, d => +d.ra)).range([innerW, 0]).nice();
  const y = d3.scaleLinear().domain(d3.extent(rows, d => +d.dec)).range([innerH, 0]).nice();
  const xAxis = d3.axisBottom(x).ticks(6);
  const yAxis = d3.axisLeft(y).ticks(6);
  const gx = g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`).call(xAxis);
  const gy = g.append("g").attr("class", "axis").call(yAxis);

  axisLabel(g, "Right Ascension (°)", innerW / 2, innerH + 38);
  axisLabel(g, "Declination (°)", -38, innerH / 2, true);

  svg.append("defs").append("clipPath").attr("id", "clip-skymap")
    .append("rect").attr("width", innerW).attr("height", innerH);

  const dotsG = g.append("g").attr("clip-path", "url(#clip-skymap)");
  const dots = dotsG.selectAll("circle").data(rows).join("circle")
    .attr("cx", d => x(+d.ra)).attr("cy", d => y(+d.dec))
    .attr("r", 2).attr("fill", dispositionColor).attr("fill-opacity", 0)
    .on("mouseover", (event, d) => window.showTooltip(event, `
      <strong>${d.kepler_name || d.kepoi_name || "KOI"}</strong>
      RA: ${(+d.ra).toFixed(3)}°<br>
      Dec: ${(+d.dec).toFixed(3)}°<br>
      ${disp(d)}`))
    .on("mousemove", (event) => window.showTooltip(event, tooltip.innerHTML))
    .on("mouseout", window.hideTooltip);

  dots.transition().duration(TRANSITION_MS).attr("fill-opacity", 0.6);

  drawLegend(svg, width, DISPOSITIONS.map(k => ({ label: k, color: COLOR[k] })));

  const zoom = d3.zoom().scaleExtent([1, 50])
    .translateExtent([[0, 0], [innerW, innerH]])
    .extent([[0, 0], [innerW, innerH]])
    .on("zoom", (event) => {
      const zx = event.transform.rescaleX(x);
      const zy = event.transform.rescaleY(y);
      gx.call(xAxis.scale(zx));
      gy.call(yAxis.scale(zy));
      dots.attr("cx", d => zx(+d.ra)).attr("cy", d => zy(+d.dec));
    });

  svg.append("rect")
    .attr("transform", `translate(${margin.left},${margin.top})`)
    .attr("width", innerW).attr("height", innerH)
    .attr("fill", "none").attr("pointer-events", "all").call(zoom);
  dotsG.raise();
}

// ── CHART 4 — Histogram: KOI Score Distribution ──────────────────────────────
// Bar color = majority disposition in that bin. Brush sets global min-score filter.
function drawHistogram() {
  const id = "chart-histogram", height = 280;
  const rows = getData().filter(d => Number.isFinite(num(d.koi_score)));
  if (!rows.length) return void emptyState(id, height);

  const p = makePlot(id, height);
  if (!p) return;
  const { g, innerW, innerH } = p;

  const x = d3.scaleLinear().domain([0, 1]).range([0, innerW]);
  const bins = d3.bin().domain([0, 1]).thresholds(20).value(d => +d.koi_score)(rows);
  const y = d3.scaleLinear().domain([0, d3.max(bins, b => b.length) || 1]).range([innerH, 0]).nice();

  g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`)
    .call(d3.axisBottom(x).ticks(6));
  g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(5));
  axisLabel(g, "KOI Score", innerW / 2, innerH + 38);
  axisLabel(g, "Count", -38, innerH / 2, true);

  const majorityColor = bin => {
    const counts = {};
    for (const d of bin) { const k = disp(d); counts[k] = (counts[k] || 0) + 1; }
    let best = null, n = -1;
    for (const k in counts) if (counts[k] > n) { n = counts[k]; best = k; }
    return COLOR[best] || PALETTE.neutral;
  };

  const bars = g.selectAll("rect.bar").data(bins).join("rect").attr("class", "bar")
    .attr("x", b => x(b.x0) + 1)
    .attr("width", b => Math.max(0, x(b.x1) - x(b.x0) - 2))
    .attr("fill", b => majorityColor(b))
    .attr("fill-opacity", 0.8)
    .attr("y", innerH).attr("height", 0)
    .on("mouseover", (event, b) => window.showTooltip(event, `
      <strong>Score ${b.x0.toFixed(2)}–${b.x1.toFixed(2)}</strong>
      ${b.length} KOIs`))
    .on("mousemove", (event) => window.showTooltip(event, tooltip.innerHTML))
    .on("mouseout", window.hideTooltip);

  // Grow bars up from baseline.
  bars.transition().duration(TRANSITION_MS)
    .attr("y", b => y(b.length))
    .attr("height", b => innerH - y(b.length));

  const brush = d3.brushX().extent([[0, 0], [innerW, innerH]])
    .on("end", (event) => {
      if (!event.selection) return;
      const [x0] = event.selection.map(x.invert);
      setMinScoreFilter(Math.max(0, Math.min(1, x0)).toFixed(2));
    });
  g.append("g").attr("class", "brush").call(brush);
}

// ── CHART 5 — Correlation Heatmap ────────────────────────────────────────────
// Pearson r for 10 numeric columns. Diverging color −1 (red) → 0 → +1 (blue).
function drawHeatmap() {
  const id = "chart-heatmap", height = 360;
  const rows = getData();
  if (!rows.length) return void emptyState(id, height);

  const cols = [
    "koi_score","koi_period","koi_prad","koi_teq","koi_sma",
    "koi_depth","koi_duration","koi_steff","koi_srad","koi_smass",
  ];
  const labels = {
    koi_score:"score", koi_period:"period", koi_prad:"radius", koi_teq:"teq",
    koi_sma:"sma", koi_depth:"depth", koi_duration:"dur", koi_steff:"steff",
    koi_srad:"srad", koi_smass:"smass",
  };

  function pearson(a, b) {
    let sx=0, sy=0, sxx=0, syy=0, sxy=0, n=0;
    for (const r of rows) {
      const xv = num(r[a]), yv = num(r[b]);
      if (!Number.isFinite(xv) || !Number.isFinite(yv)) continue;
      sx+=xv; sy+=yv; sxx+=xv*xv; syy+=yv*yv; sxy+=xv*yv; n++;
    }
    if (n < 3) return NaN;
    const cov = sxy - sx*sy/n, vx = sxx - sx*sx/n, vy = syy - sy*sy/n;
    const den = Math.sqrt(vx*vy);
    return den === 0 ? NaN : cov/den;
  }

  const cells = [];
  for (let i=0; i<cols.length; i++)
    for (let j=0; j<cols.length; j++)
      cells.push({ i, j, a:cols[i], b:cols[j], v:pearson(cols[i],cols[j]) });

  const margin = { top:16, right:12, bottom:64, left:64 };
  const base = makeSvg(id, height);
  if (!base) return;
  const innerW = base.width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;
  const g = base.svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const xb = d3.scaleBand().domain(d3.range(cols.length)).range([0, innerW]).padding(0.06);
  const yb = d3.scaleBand().domain(d3.range(cols.length)).range([0, innerH]).padding(0.06);
  const color = d3.scaleSequential(d3.interpolateRdBu).domain([-1, 1]);

  g.selectAll("rect").data(cells).join("rect")
    .attr("x", d => xb(d.j)).attr("y", d => yb(d.i))
    .attr("width", xb.bandwidth()).attr("height", yb.bandwidth())
    .attr("fill", "#0e1520").attr("stroke", PALETTE.border)
    .on("mouseover", (event, d) => window.showTooltip(event, `
      <strong>${labels[d.a]} × ${labels[d.b]}</strong>
      r = ${Number.isFinite(d.v) ? d.v.toFixed(3) : "n/a"}`))
    .on("mousemove", (event) => window.showTooltip(event, tooltip.innerHTML))
    .on("mouseout", window.hideTooltip)
    .transition().duration(TRANSITION_MS)
    .attr("fill", d => Number.isFinite(d.v) ? color(d.v) : "#0e1520");

  g.selectAll("text.cell").data(cells).join("text").attr("class", "cell")
    .attr("x", d => xb(d.j) + xb.bandwidth()/2)
    .attr("y", d => yb(d.i) + yb.bandwidth()/2)
    .attr("text-anchor", "middle").attr("dy", "0.32em")
    .style("font-size", "8px").style("pointer-events", "none")
    .attr("fill", d => (Number.isFinite(d.v) && Math.abs(d.v) > 0.55) ? "#fff" : PALETTE.textSecondary)
    .text(d => Number.isFinite(d.v) ? d.v.toFixed(1) : "");

  g.selectAll("text.xl").data(cols).join("text").attr("class", "xl")
    .attr("x", (d,i) => xb(i) + xb.bandwidth()/2).attr("y", innerH + 12)
    .attr("text-anchor", "end").attr("fill", PALETTE.textMuted).style("font-size", "9px")
    .attr("transform", (d,i) => `rotate(-45,${xb(i)+xb.bandwidth()/2},${innerH+12})`)
    .text(d => labels[d]);

  g.selectAll("text.yl").data(cols).join("text").attr("class", "yl")
    .attr("x", -6).attr("y", (d,i) => yb(i) + yb.bandwidth()/2)
    .attr("text-anchor", "end").attr("dy", "0.32em")
    .attr("fill", PALETTE.textMuted).style("font-size", "9px").text(d => labels[d]);
}

// ── CHART 6 — Donut: Disposition Breakdown ───────────────────────────────────
// Clicking a slice sets the global disposition filter.
function drawDonut() {
  const id = "chart-donut", height = 280;
  const rows = getData();
  if (!rows.length) return void emptyState(id, height);

  const counts = d3.rollup(rows, v => v.length, d => disp(d));
  const data = DISPOSITIONS.map(k => ({ key:k, value:counts.get(k)||0 })).filter(d => d.value > 0);
  if (!data.length) return void emptyState(id, height);

  const base = makeSvg(id, height);
  if (!base) return;
  const { svg, width } = base;
  const radius = Math.min(width, height)/2 - 10;
  const g = svg.append("g").attr("transform", `translate(${width/2},${height/2})`);

  const pie  = d3.pie().sort(null).value(d => d.value);
  const arc  = d3.arc().innerRadius(radius*0.58).outerRadius(radius);
  const arcH = d3.arc().innerRadius(radius*0.58).outerRadius(radius*1.05); // hover state
  const total = d3.sum(data, d => d.value);

  g.selectAll("path").data(pie(data)).join("path")
    .attr("fill", d => COLOR[d.data.key] || PALETTE.neutral)
    .attr("fill-opacity", 0.85)
    .attr("stroke", "#0e1520").attr("stroke-width", 2)
    .style("cursor", "pointer")
    .attr("d", arc)
    .on("mouseover", function(event, d) {
      d3.select(this).transition().duration(150).attr("d", arcH);
      window.showTooltip(event, `
        <strong>${d.data.key}</strong>
        ${d.data.value} KOIs (${(100*d.data.value/total).toFixed(1)}%)<br>
        <span style="color:${PALETTE.textMuted}">click to filter</span>`);
    })
    .on("mousemove", (event) => window.showTooltip(event, tooltip.innerHTML))
    .on("mouseout", function() {
      d3.select(this).transition().duration(150).attr("d", arc);
      window.hideTooltip();
    })
    .on("click", (event, d) => setDispositionFilter(d.data.key));

  g.append("text").attr("text-anchor", "middle").attr("dy", "-0.1em")
    .attr("fill", PALETTE.textPrimary)
    .style("font-family", "'Space Mono', monospace").style("font-size", "22px").style("font-weight", 700)
    .text(total.toLocaleString());
  g.append("text").attr("text-anchor", "middle").attr("dy", "1.4em")
    .attr("fill", PALETTE.textMuted).style("font-size", "10px").style("letter-spacing", "0.1em")
    .text("TOTAL KOIs");
}

// ── CHART 7 — Bar Chart: KOIs by Orbital Period Bucket ───────────────────────
// Clicking a bar caps the global max-period filter to that bucket's upper edge.
function drawBarChart() {
  const id = "chart-barchart", height = 280;
  const rows = getData().filter(d => num(d.koi_period) > 0);
  if (!rows.length) return void emptyState(id, height);

  const p = makePlot(id, height);
  if (!p) return;
  const { g, innerW, innerH } = p;

  const edges   = [0, 10, 50, 100, 200, 400, 1000, Infinity];
  const labels  = ["0–10","10–50","50–100","100–200","200–400","400–1k","1k+"];
  const buckets = labels.map((lab, i) => ({ label:lab, lo:edges[i], hi:edges[i+1], count:0 }));

  for (const d of rows) {
    const v = +d.koi_period;
    for (let i=0; i<buckets.length; i++) {
      if (v >= buckets[i].lo && v < buckets[i].hi) { buckets[i].count++; break; }
    }
  }

  const x = d3.scaleBand().domain(labels).range([0, innerW]).padding(0.18);
  const y = d3.scaleLinear().domain([0, d3.max(buckets, b => b.count)||1]).range([innerH, 0]).nice();

  g.append("g").attr("class", "axis").attr("transform", `translate(0,${innerH})`).call(d3.axisBottom(x));
  g.append("g").attr("class", "axis").call(d3.axisLeft(y).ticks(5));
  axisLabel(g, "Orbital Period bucket (days)", innerW/2, innerH+38);
  axisLabel(g, "Count", -38, innerH/2, true);

  const bars = g.selectAll("rect").data(buckets).join("rect")
    .attr("x", d => x(d.label)).attr("width", x.bandwidth())
    .attr("fill", PALETTE.accent).attr("fill-opacity", 0.75)
    .style("cursor", "pointer")
    .attr("y", innerH).attr("height", 0)
    .on("mouseover", function(event, d) {
      d3.select(this).attr("fill-opacity", 1);
      window.showTooltip(event, `
        <strong>${d.label} days</strong>
        ${d.count} KOIs<br>
        <span style="color:${PALETTE.textMuted}">click to cap period</span>`);
    })
    .on("mousemove", (event) => window.showTooltip(event, tooltip.innerHTML))
    .on("mouseout", function() { d3.select(this).attr("fill-opacity", 0.75); window.hideTooltip(); })
    .on("click", (event, d) => setMaxPeriodFilter(Math.min(1000, Number.isFinite(d.hi) ? d.hi : 1000)));

  bars.transition().duration(TRANSITION_MS)
    .attr("y", d => y(d.count))
    .attr("height", d => innerH - y(d.count));
}

// ── CHART 8 — Box Plot: Planet Radius by Disposition ─────────────────────────
// Tukey quartiles. Whiskers = 1.5×IQR. Y capped at whisker max for readability.
function drawBoxPlot() {
  const id = "chart-boxplot", height = 280;
  const rows = getData().filter(d => num(d.koi_prad) > 0);
  if (!rows.length) return void emptyState(id, height);

  const p = makePlot(id, height);
  if (!p) return;
  const { g, innerW, innerH } = p;

  const groups = DISPOSITIONS.map(k => {
    const vals = rows.filter(d => disp(d)===k).map(d => +d.koi_prad).sort(d3.ascending);
    if (!vals.length) return null;
    const q1=d3.quantile(vals,0.25), q2=d3.quantile(vals,0.5), q3=d3.quantile(vals,0.75);
    const iqr = q3-q1;
    const lo = Math.max(d3.min(vals), q1-1.5*iqr);
    const hi = Math.min(d3.max(vals), q3+1.5*iqr);
    return { key:k, q1, q2, q3, lo, hi, n:vals.length };
  }).filter(Boolean);

  if (!groups.length) return void emptyState(id, height);

  const x = d3.scaleBand().domain(groups.map(d=>d.key)).range([0, innerW]).padding(0.4);
  const y = d3.scaleLinear().domain([0, d3.max(groups,d=>d.hi)*1.1]).range([innerH, 0]).clamp(true).nice();

  g.append("g").attr("class","axis").attr("transform",`translate(0,${innerH})`).call(d3.axisBottom(x));
  g.append("g").attr("class","axis").call(d3.axisLeft(y).ticks(6));
  axisLabel(g, "Planet Radius (R⊕)", -38, innerH/2, true);

  const bw = x.bandwidth();
  const box = g.selectAll("g.box").data(groups).join("g").attr("class","box")
    .attr("transform", d => `translate(${x(d.key)},0)`)
    .on("mouseover", (event, d) => window.showTooltip(event, `
      <strong>${d.key}</strong>
      Median: ${d.q2.toFixed(2)} R⊕<br>
      Q1–Q3: ${d.q1.toFixed(2)}–${d.q3.toFixed(2)}<br>
      Whiskers: ${d.lo.toFixed(2)}–${d.hi.toFixed(2)}<br>
      n = ${d.n}`))
    .on("mousemove", (event) => window.showTooltip(event, tooltip.innerHTML))
    .on("mouseout", window.hideTooltip);

  // Whisker line + caps.
  box.append("line").attr("x1",bw/2).attr("x2",bw/2)
    .attr("y1",d=>y(d.lo)).attr("y2",d=>y(d.hi))
    .attr("stroke",d=>COLOR[d.key]).attr("stroke-width",1.5);
  box.append("line").attr("x1",bw*0.3).attr("x2",bw*0.7)
    .attr("y1",d=>y(d.lo)).attr("y2",d=>y(d.lo)).attr("stroke",d=>COLOR[d.key]);
  box.append("line").attr("x1",bw*0.3).attr("x2",bw*0.7)
    .attr("y1",d=>y(d.hi)).attr("y2",d=>y(d.hi)).attr("stroke",d=>COLOR[d.key]);

  // IQR box — transition height.
  box.append("rect").attr("x",0).attr("width",bw)
    .attr("y",d=>y(d.q3)).attr("height",0)
    .attr("fill",d=>COLOR[d.key]).attr("fill-opacity",0.25)
    .attr("stroke",d=>COLOR[d.key]).attr("stroke-width",1.5)
    .transition().duration(TRANSITION_MS)
    .attr("height",d=>Math.max(1, y(d.q1)-y(d.q3)));

  // Median line.
  box.append("line").attr("x1",0).attr("x2",bw)
    .attr("y1",d=>y(d.q2)).attr("y2",d=>y(d.q2))
    .attr("stroke",d=>COLOR[d.key]).attr("stroke-width",2.5);
}

// ── CHART 9 — Area Chart: Stellar Temperature Distribution ───────────────────
// One overlaid area per disposition. Hover guide line shows per-disposition counts.
function drawStellar() {
  const id = "chart-stellar", height = 280;
  const rows = getData().filter(d => Number.isFinite(num(d.koi_steff)));
  if (!rows.length) return void emptyState(id, height);

  const p = makePlot(id, height);
  if (!p) return;
  const { svg, g, innerW, innerH, margin, width } = p;

  const x = d3.scaleLinear().domain(d3.extent(rows, d => +d.koi_steff)).range([0, innerW]).nice();
  const binner = d3.bin().domain(x.domain()).thresholds(28).value(d => +d.koi_steff);

  const series = DISPOSITIONS.map(k => {
    const sub  = rows.filter(d => disp(d)===k);
    const bins = binner(sub);
    return { key:k, bins: bins.map(b => ({ x0:b.x0, x1:b.x1, mid:(b.x0+b.x1)/2, c:b.length })) };
  });

  const y = d3.scaleLinear()
    .domain([0, d3.max(series, s => d3.max(s.bins, b => b.c))||1])
    .range([innerH, 0]).nice();

  g.append("g").attr("class","axis").attr("transform",`translate(0,${innerH})`)
    .call(d3.axisBottom(x).ticks(6));
  g.append("g").attr("class","axis").call(d3.axisLeft(y).ticks(5));
  axisLabel(g, "Stellar Temp (K)", innerW/2, innerH+38);
  axisLabel(g, "Count", -38, innerH/2, true);

  const area = d3.area().curve(d3.curveBasis)
    .x(d => x(d.mid)).y0(innerH).y1(d => y(d.c));

  // Draw areas with opacity transition.
  series.forEach(s => {
    g.append("path").datum(s.bins)
      .attr("fill", COLOR[s.key]).attr("fill-opacity", 0)
      .attr("stroke", COLOR[s.key]).attr("stroke-width", 1.5)
      .attr("d", area)
      .transition().duration(TRANSITION_MS).attr("fill-opacity", 0.22);
  });

  drawLegend(svg, width, DISPOSITIONS.map(k => ({ label:k, color:COLOR[k] })));

  // Vertical hover guide + tooltip with per-disposition counts.
  const guide = g.append("line").attr("y1",0).attr("y2",innerH)
    .attr("stroke",PALETTE.borderBright).attr("stroke-dasharray","3,3").style("display","none");

  svg.append("rect")
    .attr("transform",`translate(${margin.left},${margin.top})`)
    .attr("width",innerW).attr("height",innerH)
    .attr("fill","none").attr("pointer-events","all")
    .on("mousemove", function(event) {
      const mx   = d3.pointer(event, this)[0];
      const temp = x.invert(mx);
      guide.style("display",null).attr("x1",mx).attr("x2",mx);
      const lines = series.map(s => {
        const b = s.bins.find(b => temp>=b.x0 && temp<b.x1) || s.bins[s.bins.length-1];
        return `<span style="color:${COLOR[s.key]}">●</span> ${s.key}: ${b ? b.c : 0}`;
      }).join("<br>");
      window.showTooltip(event, `<strong>~${temp.toFixed(0)} K</strong><br>${lines}`);
    })
    .on("mouseout", function() { guide.style("display","none"); window.hideTooltip(); });
}

// ── Render all charts ─────────────────────────────────────────────────────────
function renderAll() {
  drawScatter();
  drawBubble();
  drawSkyMap();
  drawHistogram();
  drawHeatmap();
  drawDonut();
  drawBarChart();
  drawBoxPlot();
  drawStellar();
}

document.addEventListener("dataFiltered", renderAll);

// Re-render on window resize so SVGs stay correctly sized.
let _resizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(_resizeTimer);
  _resizeTimer = setTimeout(renderAll, 180);
});