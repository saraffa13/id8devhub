# Service Pulse

A morning operations briefing for eight services. Built with Codex using Node.js and vanilla HTML/CSS/JavaScript. No package installation, build step, API keys, or database required.

## Run

Install Node.js 22 or newer, then from this directory:

```sh
npm start
```

Open http://localhost:3000. Set `PORT` to use another port. The server binds to localhost. Google Fonts are optional; system fonts work offline.

```sh
npm test
```

Six automated tests cover normalization, duplicate removal, unknown values, request-weighted errors, date/service filtering, trend calculations, the supplied dataset, and HTTP responses. A browser verification attempt was blocked by the local browser tool failing to initialize; visual and interactive browser checks remain to be done.

## What to act on

- **Error rate:** sum of errors / sum of requests, using records with both counts valid. This shows user-facing failure pressure without giving small services disproportionate weight.
- **Requests:** volume for the selected range, with daily traffic to put error changes in context.
- **Spend:** recorded USD spend for the range. An asterisk clearly indicates a partial total.

Service and inclusive date filters update all metrics, chart, insights, and table. Search narrows the table by service or region. The table ranks services by error rate. The attention panel flags a rise of at least **0.2 percentage points** in request-weighted error rate in the final seven days versus the preceding seven days. Both weeks require seven daily records per service; short ranges show limited history. The threshold is a transparent heuristic, not an SLO or diagnosis.

The supplied snapshot contains **44,817,354 requests** and **168,255 errors** (about **0.3754%**). Search rises about **1.85 percentage points** in the final week, so it is the first investigation suggested. Spend is **$16,860.28**, a partial total because one cost is invalid.

## Data decisions

The original [service-usage.json](https://hiring.id8devhub.com/datasets/service-usage.json) is committed unchanged for reproducibility. The API normalizes an in-memory copy:

| Rough edge                                     | Handling                                                                                          |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `Payments-API` capitalization                  | Trim and lowercase names, yielding eight services.                                                |
| Exact duplicate for payments-api on October 12 | Remove the duplicate after name normalization so totals are not inflated.                         |
| Two missing p95 values                         | Preserve as unknown; exclude from latency average.                                                |
| Negative search cost on October 9              | Treat as invalid/unknown; show partial spend rather than assume a refund or invent a replacement. |

The 241 source rows become 240 records. Five adjustment notes are exposed in the page and API with source row numbers. Missing values never become zero. Invalid dates/identities are rejected; negative, nonnumeric or impossible counts are excluded from affected metrics. Conflicting nonidentical records are preserved rather than silently choosing a winner; production ingestion needs an explicit conflict policy.

**Latency caveat:** the table shows the arithmetic mean of available daily p95 values. It is explicitly labeled “Mean daily p95”; aggregate percentiles cannot be reconstructed from these daily summaries.

## API and structure

`GET /api/dashboard?service=search&start=2026-10-01&end=2026-10-30`

Returns available services, source bounds, selected range, summary, service breakdown, daily series, and source quality notes. Dates are ISO calendar dates and inclusive. Malformed or reversed dates return 400. A valid range with no records returns empty results. Unknown services return an empty selection. Quality notes describe the complete source dataset, independent of filters.

- `data.js`: pure normalization and aggregation functions.
- `server.js`: HTTP API and explicit static asset allowlist.
- `public/`: responsive dashboard, accessible native form controls, SVG chart with a daily values table, loading/error/empty states.
- `test/dashboard.test.js`: Node's built-in test runner; no dependencies.

## What I would change next

I would replace the shared alert threshold with service-specific SLOs and error-budget burn rates. Services have different acceptable failure rates; prioritizing by customer impact and sustained burn would make the morning queue more useful. I would also clarify whether negative costs are credits, add ingestion conflict rules, and add automated browser coverage before production use.

## Publish

This directory is a local Git repository with a documented commit history. To publish, create an empty public repository, then run:

```sh
git remote add origin https://github.com/YOUR-ACCOUNT/service-pulse.git
git push -u origin HEAD
```

No secrets, credentials or employer source code are included. Publication requires a destination repository and authenticated Git access.

## Vercel hosting

Import the repository. The committed `vercel.json` sets the preset to Other (`framework: null`), skips the build step, and serves `public/` directly. `api/dashboard.js` exposes the shared request handler as a Node.js function at `/api/dashboard`. No environment variables are needed. Local development still uses `npm start`.
