document.addEventListener("DOMContentLoaded", () => {

  const dispositionSel = document.getElementById("filter-disposition");
  const scoreSlider    = document.getElementById("filter-score-min");
  const scoreVal       = document.getElementById("score-val");
  const radiusSlider   = document.getElementById("filter-radius-max");
  const radiusVal      = document.getElementById("radius-val");
  const periodSlider   = document.getElementById("filter-period-max");
  const periodVal      = document.getElementById("period-val");
  const resetBtn       = document.getElementById("btn-reset");

  dispositionSel.addEventListener("change", () => {
    window.activeFilters.disposition = dispositionSel.value;
    window.applyFilters();
  });

  scoreSlider.addEventListener("input", () => {
    const v = +scoreSlider.value;
    scoreVal.textContent = v.toFixed(2);
    window.activeFilters.scoreMin = v;
    window.applyFilters();
  });

  radiusSlider.addEventListener("input", () => {
    const v = +radiusSlider.value;
    radiusVal.textContent = v;
    window.activeFilters.radiusMax = v;
    window.applyFilters();
  });

  periodSlider.addEventListener("input", () => {
    const v = +periodSlider.value;
    periodVal.textContent = v;
    window.activeFilters.periodMax = v;
    window.applyFilters();
  });

  resetBtn.addEventListener("click", () => {
    dispositionSel.value  = "ALL";
    scoreSlider.value     = 0;
    scoreVal.textContent  = "0.00";
    radiusSlider.value    = 100;
    radiusVal.textContent = "100";
    periodSlider.value    = 1000;
    periodVal.textContent = "1000";

    window.activeFilters = { disposition: "ALL", scoreMin: 0, radiusMax: 100, periodMax: 1000 };
    window.applyFilters();
  });

});

// Called by charts (e.g. donut click) to set disposition from outside the filter bar.
window.setDispositionFilter = function(value) {
  const sel = document.getElementById("filter-disposition");
  sel.value = value;
  window.activeFilters.disposition = value;
  window.applyFilters();
};

// Updates the live summary line below the filter bar.
function updateFilterSummary() {
  const f    = window.activeFilters;
  const total = (window.ALL_DATA || []).length;
  const shown = (window.filteredData || []).length;

  const parts = [];
  if (f.disposition !== "ALL")  parts.push(f.disposition);
  if (f.scoreMin > 0)           parts.push(`Score ≥ ${f.scoreMin.toFixed(2)}`);
  if (f.radiusMax < 100)        parts.push(`Radius ≤ ${f.radiusMax} R⊕`);
  if (f.periodMax < 1000)       parts.push(`Period ≤ ${f.periodMax} d`);

  const el = document.getElementById("filter-summary");
  if (!el) return;

  if (parts.length === 0) {
    el.textContent = `Showing all ${total.toLocaleString()} objects`;
  } else {
    el.textContent = `Showing ${shown.toLocaleString()} of ${total.toLocaleString()} objects — ${parts.join(" · ")}`;
  }
}

// Update hero insight cards with the current filtered data.
function updateHeroCards() {
  const data = window.filteredData || [];

  document.getElementById("hero-count").textContent = data.length.toLocaleString();

  // Largest confirmed planet by radius.
  const confirmed = data.filter(d => (d.koi_disposition || "").trim().toUpperCase() === "CONFIRMED" && +d.koi_prad > 0);
  if (confirmed.length) {
    const largest = confirmed.reduce((a, b) => +a.koi_prad > +b.koi_prad ? a : b);
    document.getElementById("hero-largest").textContent      = `${(+largest.koi_prad).toFixed(1)} R⊕`;
    document.getElementById("hero-largest-name").textContent = largest.kepler_name || largest.kepoi_name || "";
  } else {
    document.getElementById("hero-largest").textContent      = "—";
    document.getElementById("hero-largest-name").textContent = "";
  }

  // Hottest candidate by equilibrium temperature.
  const candidates = data.filter(d => (d.koi_disposition || "").trim().toUpperCase() === "CANDIDATE" && +d.koi_teq > 0);
  if (candidates.length) {
    const hottest = candidates.reduce((a, b) => +a.koi_teq > +b.koi_teq ? a : b);
    document.getElementById("hero-hottest").textContent      = `${(+hottest.koi_teq).toFixed(0)} K`;
    document.getElementById("hero-hottest-name").textContent = hottest.kepler_name || hottest.kepoi_name || "";
  } else {
    document.getElementById("hero-hottest").textContent      = "—";
    document.getElementById("hero-hottest-name").textContent = "";
  }

  // Most Earth-like temperature (closest to 300 K).
  const withTemp = data.filter(d => +d.koi_teq > 0);
  if (withTemp.length) {
    const earthlike = withTemp.reduce((a, b) =>
      Math.abs(+a.koi_teq - 300) < Math.abs(+b.koi_teq - 300) ? a : b);
    document.getElementById("hero-earthlike").textContent      = `${(+earthlike.koi_teq).toFixed(0)} K`;
    document.getElementById("hero-earthlike-name").textContent = earthlike.kepler_name || earthlike.kepoi_name || "";
  } else {
    document.getElementById("hero-earthlike").textContent      = "—";
    document.getElementById("hero-earthlike-name").textContent = "";
  }
}

// Hook into the dataFiltered event so summary + hero cards stay in sync.
document.addEventListener("dataFiltered", () => {
  updateFilterSummary();
  updateHeroCards();
});