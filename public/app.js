const $ = (id) => document.getElementById(id);
const number = new Intl.NumberFormat("en-US");
const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 2,
});
const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});
const percent = (v) => (v === null ? "—" : `${v.toFixed(2)}%`);
const escape = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
let current,
  sequence = 0;
function drawChart(days) {
  if (!days.length) {
    $("chart").innerHTML = '<p class="empty">No data in this range.</p>';
    return;
  }
  const w = 640,
    h = 208,
    left = 48,
    right = 14,
    top = 15,
    bottom = 32,
    max = Math.max(...days.map((d) => d.requests), 1) * 1.12;
  const x = (i) =>
    left +
    (days.length === 1
      ? (w - left - right) / 2
      : (i / (days.length - 1)) * (w - left - right));
  const y = (v) => h - bottom - (v / max) * (h - top - bottom);
  const points = days.map((d, i) => `${x(i)},${y(d.requests)}`);
  let svg = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Daily request volume. Exact values are listed below this chart."><defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#84a86e" stop-opacity=".25"/><stop offset="100%" stop-color="#84a86e" stop-opacity=".02"/></linearGradient></defs>`;
  for (let i = 0; i <= 4; i++) {
    const v = (max * i) / 4;
    svg += `<line x1="${left}" x2="${w - right}" y1="${y(v)}" y2="${y(v)}" stroke="#eaf0e7" stroke-dasharray="3 4"/><text x="${left - 10}" y="${y(v) + 3}" text-anchor="end" fill="#9ba793" font-size="9">${compact.format(v)}</text>`;
  }
  svg += `<polygon points="${x(0)},${h - bottom} ${points.join(" ")} ${x(days.length - 1)},${h - bottom}" fill="url(#fill)"/><polyline points="${points.join(" ")}" fill="none" stroke="#729568" stroke-width="2" stroke-linejoin="round"/>`;
  days.forEach((d, i) => {
    svg += `<circle cx="${x(i)}" cy="${y(d.requests)}" r="3" fill="#729568"><title>${d.date}: ${number.format(d.requests)} requests</title></circle>`;
    if (
      i === 0 ||
      i === days.length - 1 ||
      i % Math.ceil(days.length / 5) === 0
    )
      svg += `<text x="${x(i)}" y="${h - 10}" text-anchor="middle" fill="#98a48f" font-size="9">${d.date.slice(5).replace("-", "/")}</text>`;
  });
  $("chart").innerHTML =
    svg +
    '</svg><details class="quality"><summary>View daily values</summary><table><thead><tr><th>Date</th><th>Requests</th><th>Error rate</th></tr></thead><tbody>' +
    days
      .map(
        (d) =>
          `<tr><td>${d.date}</td><td>${number.format(d.requests)}</td><td>${percent(d.errorRate)}</td></tr>`,
      )
      .join("") +
    "</tbody></table></details>";
}
function renderTable() {
  const search = $("search").value.toLowerCase().trim();
  const rows = current.byService.filter(
    (s) => s.service.includes(search) || s.region.includes(search),
  );
  $("service-rows").innerHTML = rows.length
    ? rows
        .map(
          (s) =>
            `<tr><td><span class="service-mark">${escape(s.service[0].toUpperCase())}</span>${escape(s.service)}<small>${escape(s.region)}</small></td><td>${number.format(s.requests)}</td><td>${percent(s.errorRate)}</td><td class="${s.trend > 0 ? "trend-up" : "trend-down"}">${s.trend === null ? "—" : `${s.trend > 0 ? "↗ +" : s.trend < 0 ? "↘ " : ""}${s.trend.toFixed(2)} pp`}</td><td>${s.meanDailyP95 === null ? "—" : `${number.format(Math.round(s.meanDailyP95))} ms`}</td><td>${money.format(s.cost)}${s.missingCost ? " *" : ""}</td><td><span class="pill ${s.trend >= 0.2 ? "watch" : "steady"}">${s.trend >= 0.2 ? "Investigate" : s.trend === null ? "Limited history" : "No rise ≥0.2 pp"}</span></td></tr>`,
        )
        .join("")
    : '<tr><td colspan="7" class="empty">No services match. Try another search or date range.</td></tr>';
  $("row-count").textContent =
    `${rows.length} of ${current.byService.length} services`;
}
function render(d) {
  current = d;
  const s = d.summary;
  $("scope").textContent =
    `${d.range.start} — ${d.range.end} · ${d.byService.length} services`;
  $("metrics").innerHTML = [
    [
      "Total requests",
      "↗",
      compact.format(s.requests),
      `${number.format(s.requests)} requests in this range`,
    ],
    [
      "Error rate",
      "◎",
      percent(s.errorRate),
      `${number.format(s.errors)} errors · weighted by requests`,
    ],
    [
      "Service spend",
      "＄",
      money.format(s.cost) + (s.missingCost ? " *" : ""),
      s.missingCost
        ? `${s.missingCost} invalid cost sample excluded · partial total`
        : "Total recorded spend · USD",
    ],
  ]
    .map(
      ([name, icon, value, note]) =>
        `<article class="metric"><div class="metric-top">${name}<span class="metric-icon">${icon}</span></div><div class="metric-value">${value}</div><div class="metric-foot">${note}</div></article>`,
    )
    .join("");
  drawChart(d.daily);
  $("chart-total").textContent = `${compact.format(s.requests)} total requests`;
  const signals = d.byService
    .filter((s) => s.trend >= 0.2)
    .sort((a, b) => b.trend - a.trend)
    .slice(0, 2);
  $("insights").innerHTML = signals.length
    ? signals
        .map(
          (s) =>
            `<article class="insight"><h3>${escape(s.service)} errors are rising</h3><p>${percent(s.priorRate)} → ${percent(s.recentRate)} in the latest 7 days. Up ${s.trend.toFixed(2)} percentage points.</p><a href="#filters" data-service="${escape(s.service)}">Review service ↗</a></article>`,
        )
        .join("")
    : `<article class="insight"><h3>${d.byService.some((s) => s.trend !== null) ? "No significant error-rate increases" : "More history needed"}</h3><p>${d.byService.some((s) => s.trend !== null) ? "No service rose by 0.2 percentage points or more. Check the table for current error rates." : "Choose a range with at least 14 complete days to compare two weeks."}</p></article>`;
  document.querySelectorAll("[data-service]").forEach((a) =>
    a.addEventListener("click", () => {
      $("service").value = a.dataset.service;
      load();
    }),
  );
  $("quality-title").textContent =
    `ⓘ Data notes · ${d.quality.issues.length} adjustments across the source dataset`;
  $("quality-body").innerHTML =
    `<p>${d.quality.retainedRows} retained records. Service names are lowercased. Exact duplicate records are removed. Negative costs and missing latency are unknown, never zero. Spend marked * is partial. Error rates use paired valid request/error counts. Daily p95 values are averaged, not combined into a period percentile. Search narrows only the service table; service and date filters update the whole page.</p><ul>${d.quality.issues.map((i) => `<li>Source row ${i.row}: ${escape(i.message)}</li>`).join("")}</ul>`;
  $("data-note").textContent =
    `Source: service-usage.json · ${d.bounds.start} to ${d.bounds.end}`;
  renderTable();
  $("content").hidden = false;
}
async function load(initial = false) {
  const token = ++sequence;
  $("status").textContent = "Loading your briefing…";
  $("content").hidden = true;
  const params = new URLSearchParams(
    initial
      ? {}
      : {
          service: $("service").value,
          start: $("start").value,
          end: $("end").value,
        },
  );
  try {
    const response = await fetch("/api/dashboard?" + params);
    const d = await response.json();
    if (token !== sequence) return;
    if (!response.ok) throw new Error(d.error || "Could not load usage data.");
    if (initial) {
      $("service").innerHTML =
        '<option value="">All services</option>' +
        d.services.map((s) => `<option>${escape(s)}</option>`).join("");
      for (const id of ["start", "end"]) {
        $(id).min = d.bounds.start;
        $(id).max = d.bounds.end;
        $(id).value = d.bounds[id];
      }
    }
    render(d);
    $("status").textContent = "";
  } catch (error) {
    if (token === sequence)
      $("status").textContent =
        `${error.message} Check the filters and select Apply filters to retry.`;
  }
}
$("filters").addEventListener("submit", (event) => {
  event.preventDefault();
  load();
});
$("reset").addEventListener("click", () => {
  $("search").value = "";
  load(true);
});
$("search").addEventListener("input", () => {
  if (current) renderTable();
});
load(true);
