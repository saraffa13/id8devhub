import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { cleanData, summarize, dashboard } from "../data.js";
import { server } from "../server.js";
const base = {
  date: "2026-10-01",
  service: "auth",
  region: "test",
  requests: 100,
  errors: 2,
  p95_ms: 20,
  cost_usd: 1,
};
test("normalizes service names, removes exact duplicates and retains unknowns", () => {
  const data = cleanData([
    base,
    { ...base, service: " AUTH " },
    { ...base, date: "2026-10-02", p95_ms: null, cost_usd: -5 },
  ]);
  assert.equal(data.rows.length, 2);
  assert.equal(data.rows[1].p95_ms, null);
  assert.equal(data.rows[1].cost_usd, null);
  assert.equal(summarize(data.rows).missingCost, 1);
});
test("weights errors by requests; missing values never become zero", () => {
  const result = summarize(
    cleanData([base, { ...base, requests: 900, errors: 90, p95_ms: null }])
      .rows,
  );
  assert.equal(result.errorRate, 9.2);
  assert.equal(result.meanDailyP95, 20);
  const invalid = summarize(cleanData([{ ...base, errors: 101 }]).rows);
  assert.equal(invalid.errorRate, null);
});
test("filters inclusively and compares complete consecutive weeks", () => {
  const rows = Array.from({ length: 14 }, (_, i) => ({
    ...base,
    date: `2026-10-${String(i + 1).padStart(2, "0")}`,
    errors: i < 7 ? 1 : 3,
  }));
  const d = dashboard(cleanData(rows));
  assert.equal(d.byService[0].trend, 2);
  const filtered = dashboard(cleanData(rows), {
    start: "2026-10-02",
    end: "2026-10-14",
    service: "auth",
  });
  assert.equal(filtered.daily.length, 13);
  assert.equal(filtered.byService[0].trend, null);
  assert.equal(
    dashboard(cleanData(rows), { service: "missing" }).summary.errorRate,
    null,
  );
});
test("bundled source becomes eight services and 240 daily records", async () => {
  const raw = JSON.parse(
    await readFile(new URL("../service-usage.json", import.meta.url), "utf8"),
  );
  const d = dashboard(cleanData(raw));
  assert.equal(raw.length, 241);
  assert.equal(d.services.length, 8);
  assert.equal(d.quality.retainedRows, 240);
  assert.equal(d.quality.issues.length, 5);
  assert.equal(d.daily.length, 30);
  assert.equal(d.summary.missingCost, 1);
  console.log("Dataset summary:", JSON.stringify(d.summary));
  console.log(
    "Signals:",
    JSON.stringify(
      d.byService
        .filter((s) => s.trend >= 0.2)
        .map((s) => ({ service: s.service, trend: s.trend })),
    ),
  );
});
test("HTTP serves the page, applies filters, and rejects invalid dates and paths", async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const root = `http://127.0.0.1:${server.address().port}`;
    const page = await fetch(root);
    assert.equal(page.status, 200);
    assert.match(page.headers.get("content-type"), /text\/html/);
    const html = await page.text();
    assert.match(html, /<!doctype html>/i);
    assert.match(html, /id="content"/);
    assert.match(html, /src="\/app.js"/);
    for (const asset of ["app.js", "style.css"]) {
      const response = await fetch(`${root}/${asset}`);
      assert.equal(response.status, 200);
      assert.ok((await response.text()).length > 100);
    }
    const response = await fetch(
      root + "/api/dashboard?service=search&start=2026-10-01&end=2026-10-07",
    );
    const data = await response.json();
    assert.equal(data.byService.length, 1);
    assert.equal(data.daily.length, 7);
    for (const query of [
      "start=2026-02-30",
      "start=2026-10-20&end=2026-10-01",
      "start=oops",
    ])
      assert.equal((await fetch(root + "/api/dashboard?" + query)).status, 400);
    assert.equal((await fetch(root + "/missing")).status, 404);
    assert.equal((await fetch(root, { method: "POST" })).status, 405);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("Vercel serves static frontend and exposes the shared API handler", async () => {
  const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.equal(config.framework, null);
  assert.equal(config.outputDirectory, "public");
  assert.equal(config.rewrites, undefined);
  const { default: handler } = await import("../api/dashboard.js");
  const { handleRequest } = await import("../server.js");
  assert.equal(handler, handleRequest);
  let status;
  let body;
  await handler({method: "GET", url: "/api/dashboard?service=search"}, {
    setHeader() {},
    writeHead(code) { status = code; },
    end(value) { body = JSON.parse(value); },
  });
  assert.equal(status, 200);
  assert.equal(body.byService.length, 1);
  assert.equal(body.byService[0].service, "search");
});
