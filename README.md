# Service usage dashboard

![CI](https://github.com/suchitha02/service-usage/actions/workflows/ci.yml/badge.svg)

The page an operations lead opens first: 30 days of usage for 8 services, cleaned, summarised, and pointing at whatever needs attention.

**Live:** https://service-usage-ten.vercel.app

![Dashboard](docs/screenshot.png)

## Run it

```bash
npm install
npm start        # builds the client, then serves everything at http://localhost:3000
```

Needs Node 20+. `PORT=4000 npm start` changes the port.

```bash
npm test             # 56 tests (Vitest + Supertest + Testing Library)
npm run typecheck    # strict TypeScript across server, client and tests
npm run dev:server   # API with reload, in one terminal
npm run dev:client   # Vite dev server with hot reload, in another (proxies /api to :3000)
```

## Deploy

It runs on Vercel. The built client is served as static files from `dist/client`, and `api/index.ts` exports the same Express app as a serverless function; `vercel.json` routes `/api/*` to it and bundles `data/` with it. The project is linked to this repo, so every push to `main` deploys to production and other branches get preview URLs. No environment variables are needed.

## Stack

TypeScript end to end. **Express 5** + **Zod** on the server, **React 19** + **Vite** + **Recharts** on the client, **Vitest** for tests, **GitHub Actions** for CI. The API response types live in `shared/types.ts` and are imported by both sides, so a change to the contract breaks the build instead of the page.

The data is a 241-row JSON file cleaned once at startup, so there is no database. At 100x the size I'd load it into SQLite or Postgres and aggregate in SQL.

## What the page shows

| Section | Why it's there |
|---|---|
| **Needs attention** | The page says what's wrong so nobody has to hunt. Today: `search` is degrading (error rate 0.84% → 2.70%, p95 336 → 1105 ms, started around Oct 21). **Show** filters to that service. |
| **Three decision numbers** | Error rate, p95 latency, cost per 1k requests, each with a coloured ▲/▼ for *last 7 days vs the 7 before* (red = worse, green = better). Requests and total cost sit beside them as context. |
| **Daily trend** | Four metrics, optional per-service lines, hover tooltip with exact values. **Weekends are shaded** and **missing days are gaps**, not zeros or interpolated lines. |
| **Services table** | Sortable, searchable, with status badge, sparklines and 7-day trends. Click a row to filter to that service. |
| **Data quality** | Every row we dropped, fixed or ignored, with examples. |

Also: service and date-range filters with 7d / 14d / All presets; filters live in the URL so **Copy link** gives a shareable view that survives a refresh; **Export CSV** downloads exactly the rows in the table; empty and error states everywhere; keyboard focus styles, labelled inputs, ARIA labels on charts and toggles; layout checked at 375 px wide.

## Data problems found, and what I did

The file has 241 rows. 239 are used. Nothing is changed silently: each case shows up in the Data quality panel and in `GET /api/quality`.

| Problem | What I did | Why |
|---|---|---|
| Exact duplicate `payments-api` row on Oct 12 | Dropped one copy | Counting it would double that day's traffic and cost. |
| `Payments-API` (wrong casing) on Oct 19 | Lower-cased the name, which made it collide with the real `payments-api` row for that day. The conflicting row is **dropped, not merged** | Its numbers (588k requests, 46 ms p95, $147) look nothing like payments-api (~95k, ~180 ms, ~$97). They match `web-gateway`, which has no row that day. Almost certainly a mislabelled web-gateway record, but relabelling is a guess, so I quarantined it and reported the gap. |
| `p95_ms` is null (Oct 5 media-resize, Oct 15 auth-api) | Kept the row; the latency is ignored | Traffic and errors are still real. Latency averages skip it rather than treating it as 0. |
| Negative `cost_usd` (Oct 9 search, −130.28) | Kept the row; the cost is ignored | A negative usage cost isn't plausible and I can't know the true value. Total cost shows a `*`, and cost per 1k only counts rows with a valid cost. |
| One `ledger` row for Oct 25 appears after the Oct 26 rows | Sorted by date | Order should never matter to a consumer. |
| No `web-gateway` data on Oct 19 (after the above) | Reported as a gap | Gaps are shown, never filled in. |

## Decisions worth knowing about

- **Error rate** is total errors ÷ total requests, not an average of daily rates, so busy days weigh correctly.
- **p95 can't be aggregated exactly** from daily summaries. I use a request-weighted average of daily p95s and say so on the page. The table's p95 is that approximation, not a true monthly p95.
- **Trends use exactly 7 calendar days.** Traffic roughly halves on weekends, so any other window would make a normal weekend look like a drop. For the same reason the chart shades weekends. Trends look back past the start of the selected range, so choosing "7d" still has a prior week to compare with.
- **"Getting worse" needs both a relative and an absolute jump** (errors +50% *and* +0.3 pp; p95 +30% *and* +50 ms), so a tiny service going from 0.1% to 0.2% doesn't raise an alarm. On this data only `search` is flagged and the other seven stay healthy; there are tests for both directions.
- **"Started around"** is the first of two consecutive days more than 3 standard deviations above the first-14-days baseline. A one-day blip is ignored.
- **Gaps stay gaps.** A missing day is `null` end to end and the chart does not connect across it.
- **Bad input is a 400 with a reason**, not an empty 200 (unknown service, impossible date, `from` after `to`, a range that misses the data entirely, repeated params). A range that only partly overlaps the data is fine; the missing days are gaps.
- **CSV cells that start with `=`, `+`, `-` or `@` are defused**, so a hostile service name can't run as a spreadsheet formula.

## API

| Endpoint | Returns |
|---|---|
| `GET /api/meta` | service names, first and last date |
| `GET /api/dashboard?service=search&from=2026-10-10&to=2026-10-30` | KPIs with trends, daily series, per-service rows, insights. `service` takes one name, a comma list, or `all`. |
| `GET /api/quality` | what the cleaner did |
| `GET /api/health` | liveness |

## Layout

```
shared/types.ts          API contract, imported by server and client
server/src/clean.ts      validate + normalise + dedupe + report   (pure)
server/src/metrics.ts    aggregates, trends, degradation, insights (pure)
server/src/app.ts        Express routes + Zod validation
api/index.ts             the same app as a Vercel serverless function (vercel.json routes /api/* to it)
client/src/              React app, one component per section
tests/                   clean, metrics, api, client components and helpers
data/                    the provided dataset
```

`clean.ts` and `metrics.ts` are pure functions with no I/O, so most tests are cheap and precise. The API tests drive the real Express app through Supertest.

## What I'd change with more time

**Ask the data owner about the Oct 19 row, and fix it upstream.** Everything I do about it is a workaround: if it really is web-gateway's data, the honest fix is at the source, not teaching the dashboard to guess. Beyond that, in order: the server recomputes everything per request (fine for 241 rows; I'd pre-aggregate at 100x), there is no end-to-end browser test (the component and API layers are tested, the wiring between them is only checked by hand), and the "degrading" thresholds are tuned by eye on one month of data rather than per-service baselines.

## How this was built

I designed and directed this project, and used Codex for most of the code and Claude for the dashboard layout to write the code. I set the plan, made the decisions on how to handle the data and calculate the metrics, reviewed every step against the raw data, and sent back what was wrong. The AI wrote code quickly; deciding what was correct was my job.

Data decisions I made. The `Payments-API` row on Oct 19 has 588k requests, 46 ms p95 and $147. That looks nothing like payments-api (about 95k, 180 ms, $97) and matches web-gateway, which has no row that day. Lower-casing the name made it collide with the real payments-api row. I decided to keep the correctly spelled row and drop and report the other one, because relabelling it as web-gateway would be a guess. I applied the same rule (never change data silently, always report it) to the duplicate on Oct 12, the two null p95 values, the negative cost on Oct 9 and the out-of-order ledger row. All of them appear in the Data quality panel.

Metric choices. I chose total errors ÷ total requests over an average of daily rates, so busy days weigh correctly. p95 can't be rebuilt from daily summaries, so I used a request-weighted average and labelled it as an approximation on the page. Cost per 1k counts only rows with a valid cost. Trends use exactly 7 days because weekend traffic roughly halves. A service is flagged as getting worse only if it has both a relative and an absolute jump, so tiny services don't raise false alarms.

Checked by hand. I checked the `search` alert against the raw rows. Daily error rate goes from 0.62% on Oct 20 (1,764 / 282,377) to 3.59% on Oct 30 (9,911 / 276,439). Weekly, it goes from 0.84% to 2.70%, which matches the alert. p95 leaves its normal range on Oct 21 (335 ms, up from about 250), which matches "started around Oct 21".

Problems I found in the generated version and had fixed:
- The "7d" preset showed no trend, because there was no prior week inside the range. Trends now look back past the start of the range.
- Smoothed chart lines could overshoot the real values. I switched them to straight segments.
- Weekend shading drew Saturday and Sunday as two overlapping bands. They are now one band.
- On a 375 px phone screen, the table made the page scroll sideways. Fixed.
- Auto-scaled sparklines made normal noise look like spikes. They now start at zero.
- The date inputs were blank until you chose a range. They now show the real range.

Where my review was thinner. I checked the data handling and metrics closely, with a test for each data problem and a hand check of the `search` numbers. I checked the React components and styling less. They are covered by 8 component tests and by clicking through the page in Chrome at desktop width and at 375 px. I did not test other browsers, use a screen reader or check colour contrast. There is no end-to-end browser test. The "getting worse" thresholds are tuned by eye on one month of data.
