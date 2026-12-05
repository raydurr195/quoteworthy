# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

npm workspaces (`shared`, `server`, `app`); run from the repo root.

```bash
npm run typecheck                    # tsc --noEmit in every workspace
npm test                             # jest in every workspace
npm -w shared test -- totals         # single suite (shared/server: plain jest)
npm -w app test -- stores            # single suite (app: jest-expo)
npm -w shared test -- -t "collapses" # single test by name

npm run dev:server                   # tsx watch, http://localhost:8787 (mock mode with no API key)
npm -w server run dev:mock           # force mock mode
LLM_MODE=ollama OLLAMA_MODEL=<pulled model> OLLAMA_API_KEY=<key> npm run dev:server  # local model + Ollama web search
npm run dev:app                      # expo start --web

npm -w app run export:web && npm run e2e   # Playwright smoke; the export must run first
```

The e2e config's `webServer` entries use bash-style env prefixes (`LLM_MODE=mock …`). Playwright spawns them through `cmd.exe` on Windows regardless of the calling shell, so they fail there. The config sets `reuseExistingServer`, so start both by hand first and `npm run e2e` will attach to them:

```bash
LLM_MODE=mock MOCK_DELAY_MS=200 PORT=8787 npx tsx server/src/index.ts &
node e2e/serve.mjs app/dist 8081 &
```

Set `PW_CHROMIUM_PATH` to use a pre-installed Chromium instead of `npx playwright install chromium`.

## Architecture

Three workspaces plus `e2e/`. `shared` is consumed as TypeScript source (`main: src/index.ts`, no build step), so app and server import the same modules directly — the app's Metro and Jest configs explicitly un-ignore `@estimate/*` for transpilation.

**The core invariant: the LLM produces structure, never money.** `server/src/llm/*` returns parsed scope, labour, materials, assumptions, ranges and follow-up candidates against Zod schemas in `shared/src/schemas/`. Every total, margin, collapse and rounding is a pure function in `shared/src/estimate/totals.ts` with tests. Confidence is likewise derived, not chosen: `confidenceFor()` in `shared/src/domain/provenance.ts` maps a `PriceSource` to high/medium/low. Never let a model-supplied value flow into a total or a confidence label.

**Provenance rides on every value.** User-visible fields are `Field<T> = { value, provenance }`, where provenance is `stated | assumed | preference | answered | corrected`. The UI renders assumed values amber and corrected values as authoritative, and `mergeParse` uses provenance to decide what survives a re-parse. A new editable field needs a `Field<T>`, not a bare value.

**Money is integer minor units** (pence/cents) throughout, carried as `Range { low, high }`; a single number is a `Range` with `low === high` (`point()`). Range arithmetic lives in `shared/src/domain/range.ts`. Collapsing a range to one number is a display/quote-time decision (`collapseMode`, `defaultCollapse`, per-line `collapse`), never a mutation of the underlying estimate.

**Pricing is three tiers, orchestrated client-side** in [app/src/pipeline/pricing.ts](app/src/pipeline/pricing.ts): the user's remembered prices (synchronous, from `pricesStore`'s price history; an aging or stale price is shown but still looked up again), then `POST /api/price` web lookups for the `MAX_AUTO_LOOKUPS` biggest-money materials at `PRICE_CONCURRENCY` at a time, then the LLM's `priceHint` as an explicitly low-confidence estimate. Server-side, a result only counts as `source: 'lookup'` when the model cited URLs actually returned by web search against the retailer allowlist in `server/src/data/retailers.ts`; otherwise it degrades to `'estimated'`. Product rules (`MAX_QUESTIONS = 2`, `IMPACT_THRESHOLD_PCT = 30`) are pinned in `shared/src/estimate/constants.ts` and asserted by tests — changing one is a product decision.

**A live price lookup is two phases, not one agentic loop** ([server/src/llm/price.ts](server/src/llm/price.ts)). Phase one declares only `web_search` (`max_uses: 1`) and returns nothing but candidate product URLs; phase two is a **fresh conversation** carrying only the material and the chosen URLs, declaring only `web_fetch`. The reason is cost: the Messages API is stateless, so resuming through `pause_turn` re-uploads the whole conversation, and a search result set is ~8k tokens that would then be billed again on every remaining turn. Keeping them out of the fetch phase roughly halves a lookup and — because the server, not the model, decides how many searches and fetches happen — removes the tail where an uncertain model doubles the bill. `verifySources()` is given the union of both phases' tool-returned URLs, so a URL the model invents is dropped in favour of the search order. Do not merge the phases back together, and note that `clear_tool_uses_20250919` context editing is not an alternative: cleared tool results are still billed.

**One supported region.** `REGIONS` is `['US']` with the label "California", and `CURRENCIES` is `['USD']` — the unions are deliberately narrow so an unsupported region is a type error rather than a runtime surprise. California is passed to the web-search `user_location` via `RegionInfo.searchRegion`. `benchmarks.data.ts` still carries seed rates for the other countries; that data is unreachable through the `Region` type and is kept only to make re-expansion cheap. Note `memoryKey()` embeds the region in persisted price-memory keys, so changing a region key orphans users' saved corrections.

**Re-parse concurrency**: `Estimate.parseVersion` increments on every re-parse; price responses carry the version they were issued for and are dropped if stale. [shared/src/estimate/merge.ts](shared/src/estimate/merge.ts) is where corrections are protected — `corrected` fields and `user` prices always beat incoming parse output, and corrected lines are re-attached even when a new parse drops them.

**Price history is append-only.**
- `PriceObservation`s (`corrected | lookup | quoted | estimated | not_found`) are never overwritten.
- `currentPrice()` in `shared/src/learning/priceHistory.ts` picks the newest fresh price by trust: correction, then lookup, then quote.
- Staleness is derived from source and date via `STALENESS_DAYS` and is never stored. It drives remembered-price confidence.
- A `not_found` suppresses repeat searches for `NOT_FOUND_TTL_HOURS`. This matches the server caching non-`retryable` estimates; transient failures are never cached or remembered.

**Jobs.** Every saved estimate is a job (`JobMeta`, `shared/src/domain/job.ts`) moving `draft → quoted → accepted | rejected | no_response`.
- A draft becomes quoted only by sharing its quote.
- `markQuoted()` assigns a never-reused quote number (Q-0001, printed on the PDF) and stores a `QuoteSnapshot` of exactly what was sent, including the printed total.
- Re-sharing refreshes the snapshot while the job is quoted; once the customer has decided, the snapshot is frozen.
- Won jobs can record actuals, compared with `actualsComparison()`.

**Client flow**: [app/src/pipeline/runEstimate.ts](app/src/pipeline/runEstimate.ts) creates the estimate, parses, then routes to a follow-up question, the breakdown, or the unusable screen; the Expo Router screens under [app/app/estimate/](app/app/estimate/) mirror those states. State lives in zustand stores:
- `estimatesStore` (jobs and their quote/decision state) and `pricesStore` (append-only price observations) write through to [app/src/db](app/src/db). That is expo-sqlite on native, localStorage on web, and an in-memory database in tests via `setDatabase()`. Both stores hydrate in the root layout after `migrateLegacy()`.
- `profileStore` and `learningStore` persist over AsyncStorage. `learningStore` holds brand, supplier and quantity preferences, and is the only place corrections become durable preferences.
- Unusable and failed recordings are never saved. Speech is transcribed on-device — only text leaves the phone.

**Server** is Hono with `/api/parse`, `/api/price` and `/api/health`. Routes only talk to an `LlmProvider` ([server/src/llm/provider.ts](server/src/llm/provider.ts)) chosen from `readEnv()`'s mode:
- `live` is Anthropic.
- `mock` serves fixtures from `shared/src/fixtures/`. It's the default when there's no `ANTHROPIC_API_KEY`, so the whole app runs and tests with no network.
- `ollama` is used only when `LLM_MODE=ollama`, and needs `OLLAMA_MODEL` and `OLLAMA_API_KEY`. It parses on a local model via `/api/chat` with a JSON-schema `format`; Ollama Cloud models don't support structured output. It prices through a fixed search → fetch → extract pipeline over Ollama's hosted web search, filtered to the retailer allowlist. Small local models confuse cents and dollars, so Ollama prompts ask for dollars and `server/src/llm/ollama/money.ts` converts to cents at the edge (a previous parse sent back to the model is converted to dollars too). Compare models with `npm -w server run bench:ollama`.

Both live providers go through `verifySources()` in `server/src/llm/verify.ts`. Route tests build the app via `createApp(env, provider?)` instead of booting a server; the Ollama tests fake `fetch`.

**Deployment is one Worker serving both halves.** `server/src/worker.ts` routes `/api/*` to the
same `createApp` the Node entry uses and hands everything else to the `ASSETS` binding
(`wrangler.toml`, `app/dist`, SPA fallback), so the app and API share an origin — no CORS, and one
Access session cookie covers both. `src/index.ts` stays the Node entry and is never imported by the
Worker, because it pulls in `node:fs`/`node:https` for local TLS. `readEnv` already takes its source
as an argument, so the Worker passes Cloudflare's `env` instead of `process.env`.

**Access control is opt-in and off by default.** `API_TOKEN` guards `/api/parse` and `/api/price`
via `server/src/middleware/auth.ts`; unset, both stay open, which is what local dev, the tests, the
Playwright smoke run and a fresh clone all depend on. `/api/health` is never guarded, because the
About screen reads it. CORS registers before the token check so preflights are answered rather than
rejected, and `ALLOWED_ORIGINS` narrows it when set. The token compare is hand-written constant-time
rather than `node:crypto` so the same code runs on Node and Workers. The recommended production
setup is Cloudflare Access in front of the Worker instead, which needs no client-side secret —
`EXPO_PUBLIC_API_TOKEN` is inlined into the bundle and is a lock, not authentication.

**Quote rendering** is a single HTML string from `shared/src/pdf/renderQuoteHtml.ts`, feeding both native `expo-print` and the web print dialog; it deliberately strips rate, margin, confidence and assumptions.

**The web shell lives in `app/public/`.** `web.output` is `"single"`, so `app/+html.tsx` is never rendered — Expo still offers it as a `expo customize` template and it does nothing here. `app/public/index.html` replaces the vendored template instead, and the rest of `app/public/` is copied into `dist/` verbatim. The CLI injects the bundle script and meta tags by replacing the **first** occurrence of the lang placeholder, the title placeholder and the closing `head` tag, so never repeat any of the three earlier in the file — a comment counts, and the app ships without its script tag. `theme-color` and the meta description come from `expo.web` in `app.json`; only `lang`, `description`, `themeColor` and `favicon` are still honoured there, as the legacy `expo.web` PWA fields died with the webpack config. `sw.js` caches at runtime and reads the shell at install time to find the content-hashed bundle; bump its `CACHE_VERSION` when its behaviour changes.

**HTTPS is opt-in, for testing on a phone.** Browsers only expose the microphone and register service workers on a secure context, and a LAN address is not one — iOS has no override flag, so neither feature can be tested on a phone over plain HTTP. Give `e2e/serve.mjs` `--cert`/`--key` and the server `TLS_CERT`/`TLS_KEY` (both halves, or neither) and each serves TLS; `apiBaseUrl()` derives the API origin from `window.location`, so one certificate covering the LAN IP and localhost needs no rebuild when the address changes. It stays off by default because the Playwright config hardcodes plain HTTP. Generate certs with `mkcert`, keep them in the gitignored `certs/`, and remember that trusting the CA on an iPhone needs both the profile install *and* Settings → General → About → Certificate Trust Settings.
