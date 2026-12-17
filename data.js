const numeric = (value) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;
export function cleanData(input) {
  const seen = new Set(),
    rows = [],
    issues = [];
  for (const [index, original] of input.entries()) {
    const r = {
      ...original,
      service: String(original.service ?? "")
        .trim()
        .toLowerCase(),
    };
    if (
      !r.service ||
      !/^\d{4}-\d{2}-\d{2}$/.test(r.date) ||
      !Number.isFinite(Date.parse(r.date)) ||
      new Date(r.date).toISOString().slice(0, 10) !== r.date ||
      !r.region
    ) {
      issues.push({
        row: index + 1,
        message: "Invalid identity or date; row excluded",
      });
      continue;
    }
    if (r.service !== original.service)
      issues.push({ row: index + 1, message: "Service name normalized" });
    const signature = JSON.stringify([
      r.date,
      r.service,
      r.region,
      r.requests,
      r.errors,
      r.p95_ms,
      r.cost_usd,
    ]);
    if (seen.has(signature)) {
      issues.push({ row: index + 1, message: "Exact duplicate removed" });
      continue;
    }
    seen.add(signature);
    for (const field of ["requests", "errors", "p95_ms", "cost_usd"]) {
      if (
        !numeric(r[field]) ||
        (["requests", "errors"].includes(field) && !Number.isInteger(r[field]))
      ) {
        r[field] = null;
        issues.push({
          row: index + 1,
          message: `${field} missing or invalid; excluded from metric`,
        });
      }
    }
    if (r.requests !== null && r.errors > r.requests) {
      r.errors = null;
      issues.push({
        row: index + 1,
        message: "Errors exceed requests; excluded from error rate",
      });
    }
    rows.push(r);
  }
  return { rows: rows.sort((a, b) => a.date.localeCompare(b.date)), issues };
}
export function summarize(rows) {
  const valid = rows.filter((r) => r.requests !== null && r.errors !== null);
  const denominator = valid.reduce((n, r) => n + r.requests, 0);
  const latencies = rows.map((r) => r.p95_ms).filter((v) => v !== null);
  return {
    requests: rows.reduce((n, r) => n + (r.requests ?? 0), 0),
    errors: valid.reduce((n, r) => n + r.errors, 0),
    errorRate: denominator
      ? (valid.reduce((n, r) => n + r.errors, 0) / denominator) * 100
      : null,
    cost: rows.reduce((n, r) => n + (r.cost_usd ?? 0), 0),
    missingCost: rows.filter((r) => r.cost_usd === null).length,
    meanDailyP95: latencies.length
      ? latencies.reduce((a, b) => a + b, 0) / latencies.length
      : null,
    samples: rows.length,
  };
}
export function dashboard(data, filters = {}) {
  const { rows, issues } = data;
  const dates = [...new Set(rows.map((r) => r.date))].sort();
  const services = [...new Set(rows.map((r) => r.service))].sort();
  const start = filters.start || dates[0],
    end = filters.end || dates.at(-1);
  const selected = rows.filter(
    (r) =>
      r.date >= start &&
      r.date <= end &&
      (!filters.service || r.service === filters.service),
  );
  const byService = services
    .filter((s) => !filters.service || s === filters.service)
    .map((service) => {
      const records = selected.filter((r) => r.service === service);
      const endMs = Date.parse(end),
        recent = records.filter(
          (r) => Date.parse(r.date) > endMs - 7 * 86400000,
        ),
        prior = records.filter(
          (r) =>
            Date.parse(r.date) > endMs - 14 * 86400000 &&
            Date.parse(r.date) <= endMs - 7 * 86400000,
        );
      const a = summarize(recent),
        b = summarize(prior);
      const trend =
        recent.length === 7 &&
        prior.length === 7 &&
        a.errorRate !== null &&
        b.errorRate !== null
          ? a.errorRate - b.errorRate
          : null;
      return {
        service,
        region: [...new Set(records.map((r) => r.region))].join(", "),
        ...summarize(records),
        trend,
        recentRate: a.errorRate,
        priorRate: b.errorRate,
      };
    })
    .filter((s) => s.samples)
    .sort((a, b) => (b.errorRate ?? -1) - (a.errorRate ?? -1));
  return {
    services,
    bounds: { start: dates[0], end: dates.at(-1) },
    range: { start, end },
    summary: summarize(selected),
    byService,
    daily: [...new Set(selected.map((r) => r.date))]
      .sort()
      .map((date) => ({
        date,
        ...summarize(selected.filter((r) => r.date === date)),
      })),
    quality: {
      inputRows:
        rows.length +
        issues.filter((i) => i.message === "Exact duplicate removed").length,
      retainedRows: rows.length,
      issues,
    },
  };
}
