// ─── data.js ────────────────────────────────────────────────────────────────
// Loads kepler_clean.csv, stores raw data, applies filters,
// and exposes `window.filteredData` for charts to consume.

window.ALL_DATA = [];
window.filteredData = [];

// ── Active filter state ──────────────────────────────────────────────────────
window.activeFilters = {
  disposition: "ALL",
  scoreMin: 0,
  radiusMax: 100,
  periodMax: 1000,
};

// ── Load CSV ─────────────────────────────────────────────────────────────────
d3.csv("data/kepler_clean.csv").then(raw => {

  // Cast numeric columns
  const numCols = [
    "koi_score", "koi_period", "koi_prad", "koi_teq",
    "koi_sma", "koi_incl", "koi_depth", "koi_duration",
    "koi_steff", "koi_srad", "koi_smass", "koi_sage",
    "ra", "dec", "koi_kepmag"
  ];

  window.ALL_DATA = raw.map(d => {
    const out = { ...d };
    numCols.forEach(c => { out[c] = d[c] !== "" ? +d[c] : null; });
    return out;
  });

  // Update header stats with full dataset
  updateHeaderStats(window.ALL_DATA);

  // Initial render with no filters
  applyFilters();

}).catch(err => {
  console.error("Failed to load kepler_clean.csv:", err);
});

// ── Apply filters & trigger re-render ────────────────────────────────────────
function applyFilters() {
  const f = window.activeFilters;

  window.filteredData = window.ALL_DATA.filter(d => {
    if (f.disposition !== "ALL" && d.koi_disposition !== f.disposition) return false;
    if (d.koi_score !== null && d.koi_score < f.scoreMin) return false;
    if (d.koi_prad  !== null && d.koi_prad  > f.radiusMax) return false;
    if (d.koi_period !== null && d.koi_period > f.periodMax) return false;
    return true;
  });

  // Tell all charts to re-render
  document.dispatchEvent(new CustomEvent("dataFiltered"));
}

window.applyFilters = applyFilters;

// ── Header stat pills ─────────────────────────────────────────────────────────
function updateHeaderStats(data) {
  document.getElementById("stat-total").textContent     = data.length.toLocaleString();
  document.getElementById("stat-confirmed").textContent = data.filter(d => d.koi_disposition === "CONFIRMED").length.toLocaleString();
  document.getElementById("stat-candidate").textContent = data.filter(d => d.koi_disposition === "CANDIDATE").length.toLocaleString();
  document.getElementById("stat-false").textContent     = data.filter(d => d.koi_disposition === "FALSE POSITIVE").length.toLocaleString();
}
