# Quoteworthy

Speak a job, get a priced estimate. A mobile app for solo handymen and small-trade
contractors: describe the work out loud, and the app turns it into a structured,
priced breakdown you can correct with one tap, then a clean PDF for the customer.

## What it does

- **Record and go.** Tap the mic and talk naturally ("replacing a bathroom vanity,
  maybe six hours, need the vanity unit, taps, new supply lines"). Speech is
  transcribed on the device; only the text goes to the server.
- **Never interrogates.** Gaps are filled with labelled assumptions ("A basin tap
  needs one hot and one cold supply line"). Vague speech becomes ranges ("a couple
  hours" → 2–3 h). At most two follow-up questions, one at a time, only when the
  price genuinely swings (scale unknown, or more than ~30%).
- **Private breakdown.** Labour × your rate, each material with a current price
  and a confidence indicator, subtotals, margin, and a flag when you're pricing
  below typical for the job type and region. Assumed values are amber, estimated
  prices are marked "≈". Every number is editable inline. Collapse ranges to one
  number when you're ready to quote.
- **Honest prices.** Three tiers: prices you've corrected before, web lookups at
  regional trade retailers (with the source), then an estimated range with low
  confidence. A guess is never dressed up as a lookup.
- **Customer PDF.** Same data, stripped of rate, margin, confidence and
  assumptions: a scope paragraph, clean line items, a total, your business details.
- **Learns you.** Corrected prices, preferred brands, suppliers and typical
  quantities are remembered on-device and applied next time.

## Layout

```
shared/   Domain model, Zod schemas, all estimate maths, learning, quote HTML, fixtures  (Jest)
server/   Hono API: POST /api/parse, POST /api/price. Claude in live mode, fixtures in mock mode (Jest)
app/      Expo SDK 57 app (iOS, Android, web) with Expo Router                         (jest-expo)
e2e/      Playwright smoke test against the exported web build + mock server
```

The LLM produces structure, assumptions, ranges and follow-up candidates. It never
produces totals; those are pure functions in `shared/` with tests.

## Run it

```bash
npm install

# 1. Server. With no ANTHROPIC_API_KEY it runs in mock mode (fixture estimates, no network).
npm run dev:server                         # http://localhost:8787
ANTHROPIC_API_KEY=sk-ant-... npm run dev:server   # live: Claude parse + web-search pricing

# 2. App (web is quickest to try)
npm run dev:app                            # Expo dev server; press w for web

# Phone: install a dev build (on-device speech needs native code, so not Expo Go)
cd app && npx expo run:ios      # or: npx expo run:android
# Point the app at your server if it isn't on the same machine:
EXPO_PUBLIC_API_URL=http://192.168.1.20:8787 npx expo start
```

Mock mode understands a few transcripts well: anything mentioning "vanity",
"paint", the vague "bathroom vanity swap, not sure how long" (triggers one question),
and "umm hello hello testing" (unusable). Everything else gets a generic estimate.

## Test

```bash
npm run typecheck                 # all workspaces
npm test                          # shared + server + app unit tests
npm -w app run export:web && npm run e2e   # Playwright smoke test (starts mock server + static server)
```

Set `PW_CHROMIUM_PATH` to use a pre-installed Chromium instead of downloading one.

For trying the app by hand, [docs/manual-test-prompts.md](docs/manual-test-prompts.md) has one
spoken job description per route, and how to read a price lookup's outcome.

```bash
ANTHROPIC_API_KEY=sk-... npm -w server run bench:price   # what a real lookup costs (billable)
npm -w server run bench:ollama                           # compare local models (free)
```

## Configuration

Copy `.env.example` to `.env` and fill in what you need; every value is optional.

| Variable | Where | Meaning |
|---|---|---|
| `ANTHROPIC_API_KEY` | server | Enables live mode. Absent → mock mode. |
| `LLM_MODE` | server | Force `live`, `mock` or `ollama`. |
| `ANTHROPIC_MODEL` | server | Default `claude-opus-5`. |
| `PORT` | server | Default `8787`. |
| `API_TOKEN` | server | Requires `Authorization: Bearer …` on `/api/parse` and `/api/price`. Unset leaves them open. |
| `ALLOWED_ORIGINS` | server | Comma-separated CORS allowlist. Unset allows any origin. |
| `TLS_CERT` / `TLS_KEY` | server | Serve HTTPS. Both or neither. See *Testing on a phone*. |
| `EXPO_PUBLIC_API_URL` | app | Server base URL. Defaults to the current host on port 8787. |
| `EXPO_PUBLIC_API_TOKEN` | app | Must match the server's `API_TOKEN`. Readable in the shipped bundle. |

## Deploy your own

The server is stateless — every job and price lives on the device — so hosting it is one small
Worker and nothing to back up.

```bash
npm -w app run export:web                      # [assets] serves app/dist, so export first
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler deploy
```

`wrangler.toml` puts the API and the web app on **one origin**: `/api/*` goes to the Hono app,
everything else to the static export. Same-origin means no CORS to configure and one session
cookie covers both.

Pick one way to keep strangers out, because an open deployment spends your Anthropic credit:

- **Cloudflare Access** (recommended, free): Zero Trust → Access → Applications, add the Worker,
  and allow only the email addresses that should reach it. It rejects unauthenticated requests at
  the edge, before the Worker runs, and covers the `workers.dev` hostname, any custom domain and
  preview URLs. No client-side secret, and no `API_TOKEN` needed.
- **`API_TOKEN`**: set it as a secret, and build the app with a matching `EXPO_PUBLIC_API_TOKEN`.
  Simpler, but the token ships inside the bundle, so treat it as a lock on the front door rather
  than real authentication.

Either way, **set a spend limit on your Anthropic key**. A bug in your own code can run up a bill
as fast as a stranger can.

> The app stores everything in browser storage keyed to the origin, so moving the deployment to a
> different hostname later will leave saved jobs and price history behind. Choose the address
> before anyone starts using it for real.

## How pricing confidence works

| Source | Confidence | Shown as |
|---|---|---|
| A price you corrected | high | "your price" |
| Web lookup, 2+ sources agreeing within 15% | high | "looked up · Retailer" |
| Web lookup, one source, or sources disagree | medium | "one source" / "prices vary" |
| Price implicitly confirmed by a past quote | medium | "from a past quote" |
| No verifiable source | low | "≈ estimated", slate, dotted |

## Notes and limits

- Web lookups use Claude's server-side web search restricted to an allowlist of
  trade retailers per region (`server/src/data/retailers.ts`). Results are only
  treated as verified when the cited URL was actually returned by the search.
- Typical-rate benchmarks in `shared/src/data/benchmarks.data.ts` are indicative
  seed values, labelled as such in the UI.
- On web, the PDF step opens the browser print dialog (save as PDF). On iOS and
  Android it produces a real PDF and opens the share sheet.
