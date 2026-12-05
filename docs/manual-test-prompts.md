# Manual test prompts

What the app takes is not a prompt in the LLM sense — it is a **spoken job description**.
`renderParseUser()` wraps whatever is said with the profile, preferences and system prompt, so the
job here is to talk like a handyman on a site. Messy and partial is what it is tuned for.

Typing works identically to speaking: speech is transcribed on-device and only text leaves the
phone, so a typed sentence exercises the same path (it is just tagged `via: 'typed'`).

Two things to watch for:

- **Use US vocabulary.** The region is `US`/California and `RETAILERS` is a US allowlist, so say
  *faucet*, *drywall*, *garbage disposal* — not tap, plasterboard, waste disposal. The seed
  fixtures in `shared/src/fixtures/` use UK terms for historical reasons; do not copy their
  phrasing.
- **Avoid the word "vanity" in mock mode.** `vanityFixture` matches on that keyword and hands back
  canned data instead of a real parse.

## The three routes

`app/src/pipeline/runEstimate.ts` ends in one of three places. One prompt each.

### 1. Happy path — full breakdown, no questions

```
Got a job out in Pasadena swapping a water heater in the garage, forty gallon
gas unit. Figure most of the day with the haul-away. Need the heater itself,
new flex connectors, a drip pan, some sheet metal for the vent, and an
expansion tank since the city wants one now.
```

This is the one to test with, because it stresses the pricing pipeline rather than one lookup:

- **"most of the day"** → labour of 6–8 hours, `stated`, per rule 2 of the system prompt.
- **Five named materials** → all `stated`, plus consumables the model adds as `assumed` (sealant,
  fittings, strapping — California requires seismic straps, so watch whether it catches that).
- Enough distinct lines to saturate `MAX_AUTO_LOOKUPS = 8` at `PRICE_CONCURRENCY = 3`.

Amber values in the breakdown are the assumptions. That is the feature working, not a bug.

### 2. Deliberately vague — triggers the follow-up question

```
Gonna redo a bathroom floor, not sure how big yet, just tile and thinset probably.
```

No sense of size, so the model should emit a candidate question of kind `"scale"`, which is asked
regardless of impact. Confirms the question screen renders, and that answering re-parses with
`parseVersion` incrementing and the answer coming back marked `stated`.

### 3. Unusable — triggers the unusable screen

```
Testing, testing. One two three.
```

Rule 7: no discernible job → `usable: false`. Confirms that path, and that nothing is saved —
unusable recordings never are.

## Testing one price lookup on its own

The materials above are also the eight cases in `npm -w server run bench:price`, which reports what
each lookup costs. To check a single one by hand:

```bash
curl -s localhost:8787/api/price -H 'content-type: application/json' -d '{
  "material":{"name":"40 gallon gas water heater","normalizedName":"gas water heater",
  "spec":"40 gallon, atmospheric vent","brand":null,"unit":"each"},
  "region":"US","currency":"USD","preferredSuppliers":[]}'
```

`npx wrangler tail` streams the deployed Worker's logs if you would rather test against production.
Each uncached lookup logs an `at: "price.usage"` line with its token counts and dollar cost.

### Reading the outcome

`source: "estimated"` is the app working as designed — `verifySources()` refuses to call anything a
`lookup` unless the cited URL was actually returned by the tooling. Which branch fired is in
`rationale`:

| `rationale` | What happened | Retryable |
|---|---|---|
| `No retailer product page found for this material.` | Search ran, returned nothing usable | no |
| `Price lookup could not search right now.` | The search tool itself errored | yes |
| `No verifiable retailer price found.` | Cited URL was not in the tool-returned set | no |
| `Could not read a price from the lookup.` | No parseable trailing JSON | no |
| `Price lookup timed out.` | Hit `PRICE_TIMEOUT_MS` | yes |
| `Price lookup did not finish.` | Burned all `MAX_TURNS` on `pause_turn` | yes |
| `Price lookup failed (<status>).` | API rejected the request | yes |
| `The model declined to look this up.` | `stop_reason: "refusal"` | yes |

A retryable failure is never cached or remembered as "not found"; a settled one is cached for
`NOT_FOUND_TTL_HOURS`.
