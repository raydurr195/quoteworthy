/**
 * Measure what a live price lookup actually costs, per material and per estimate.
 *
 * This calls `livePrice` directly with real web search and real page fetches, so **it spends
 * money** — roughly the per-estimate figure it prints at the end. Nothing is mocked; that is the
 * point. The two-phase split in `src/llm/price.ts` was designed against a model of these numbers,
 * and this is how that model gets checked.
 *
 *   ANTHROPIC_API_KEY=sk-... npm -w server run bench:price
 *   ANTHROPIC_API_KEY=sk-... npm -w server run bench:price -- --model claude-opus-5 --save
 *
 * Options: --model <id> (default claude-sonnet-5), --cases <substring,...>, --runs N, --save
 *
 * Read the `cacheRead` column first. If it is 0 across every lookup, the top-level `cache_control`
 * in `runPhase` is not caching — the per-phase prefix is small and the minimum cacheable prefix is
 * model-dependent — and the prefix-caching comment there is claiming a saving that is not real.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { MAX_AUTO_LOOKUPS, type PriceRequest } from '@estimate/shared';
import { livePrice } from '../src/llm/price';
import { costUsd, emptyUsage, mergeUsage, ratesFor, type LookupUsage } from '../src/llm/usage';

const DEFAULT_MODEL = 'claude-sonnet-5';

/**
 * The materials from the water-heater test job — the happy-path spoken prompt in
 * `docs/manual-test-prompts.md`. Eight of them, matching MAX_AUTO_LOOKUPS, so the total is what
 * one real estimate costs rather than a single lookup scaled up by arithmetic.
 */
const MATERIALS: PriceRequest['material'][] = [
  { name: '40 gallon gas water heater', normalizedName: 'gas water heater', spec: '40 gallon, atmospheric vent', brand: null, unit: 'each' },
  { name: 'Water heater expansion tank', normalizedName: 'expansion tank', spec: '2 gallon, 3/4 in. NPT', brand: null, unit: 'each' },
  { name: 'Water heater drip pan', normalizedName: 'water heater drain pan', spec: '24 in. aluminium', brand: null, unit: 'each' },
  { name: 'Stainless steel water heater flex connector', normalizedName: 'water heater flex connector', spec: '3/4 in. x 24 in.', brand: null, unit: 'each' },
  { name: 'Corrugated gas connector', normalizedName: 'gas flex connector', spec: '1/2 in. x 24 in.', brand: null, unit: 'each' },
  { name: 'Galvanised vent pipe', normalizedName: 'galvanised vent pipe', spec: '3 in. x 5 ft', brand: null, unit: 'each' },
  { name: 'Water heater seismic strap kit', normalizedName: 'water heater strap kit', spec: 'California code', brand: null, unit: 'each' },
  { name: 'Pipe thread sealant', normalizedName: 'pipe thread sealant', spec: 'PTFE, 1/4 in. x 520 in.', brand: null, unit: 'each' },
];

interface Row {
  material: string;
  source: 'lookup' | 'estimated';
  rationale: string;
  low: number;
  high: number;
  usage: LookupUsage;
  usd: number | null;
  ms: number;
}

function parseArgs(argv: string[]) {
  const get = (flag: string) => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  return {
    model: get('--model') ?? DEFAULT_MODEL,
    cases: get('--cases')?.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
    runs: Number(get('--runs') ?? 1),
    save: argv.includes('--save'),
    out: get('--out') ?? 'bench-results',
  };
}

const money = (v: number | null) => (v === null ? '     ?' : '$' + v.toFixed(4));
const pad = (v: string | number, w: number) => String(v).padStart(w);

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error('ANTHROPIC_API_KEY is required: this benchmark makes real, billable lookups.');
    process.exit(1);
  }
  if (!ratesFor(args.model)) {
    console.error(`No rates known for ${args.model}; add it to RATES in src/llm/usage.ts to get dollar figures.`);
  }

  const chosen = args.cases
    ? MATERIALS.filter((m) => args.cases!.some((c) => m.normalizedName.toLowerCase().includes(c)))
    : MATERIALS;
  if (!chosen.length) {
    console.error('No materials matched --cases.');
    process.exit(1);
  }

  const client = new Anthropic({ apiKey });
  const rows: Row[] = [];

  console.log(`model ${args.model}   materials ${chosen.length}   runs ${args.runs}\n`);
  console.log('material                        src        low    high  calls  search    in    out  cacheR  cacheW      cost     ms');

  for (let run = 0; run < args.runs; run++) {
    for (const material of chosen) {
      const req: PriceRequest = { material, region: 'US', currency: 'USD', preferredSuppliers: [] };
      const started = Date.now();
      const outcome = await livePrice(client, args.model, req);
      const ms = Date.now() - started;
      const usage = outcome.usage ?? emptyUsage();
      const source = outcome.found && outcome.sources.length > 0 ? 'lookup' : 'estimated';
      const usd = costUsd(usage, args.model);
      rows.push({ material: material.normalizedName, source, rationale: outcome.rationale, low: outcome.low, high: outcome.high, usage, usd, ms });
      console.log(
        [
          material.normalizedName.slice(0, 30).padEnd(30),
          source.padEnd(9),
          pad((outcome.low / 100).toFixed(2), 7),
          pad((outcome.high / 100).toFixed(2), 7),
          pad(usage.calls, 6),
          pad(usage.searches, 7),
          pad(usage.inputTokens, 6),
          pad(usage.outputTokens, 6),
          pad(usage.cacheReadTokens, 7),
          pad(usage.cacheWriteTokens, 7),
          pad(money(usd), 10),
          pad(ms, 6),
        ].join(' '),
      );
    }
  }

  const total = rows.reduce((acc, r) => mergeUsage(acc, r.usage), emptyUsage());
  const totalUsd = costUsd(total, args.model);
  const looked = rows.filter((r) => r.source === 'lookup').length;
  const perLookup = totalUsd === null ? null : totalUsd / rows.length;

  console.log('\n--- totals over %d lookups ---', rows.length);
  console.log('verified as `lookup`   %d / %d', looked, rows.length);
  console.log('API calls per lookup   %s', (total.calls / rows.length).toFixed(1));
  console.log('searches per lookup    %s', (total.searches / rows.length).toFixed(1));
  console.log('tokens                 in %d, out %d, cache read %d, cache write %d', total.inputTokens, total.outputTokens, total.cacheReadTokens, total.cacheWriteTokens);
  console.log('cost per lookup        %s', money(perLookup));
  console.log('cost per estimate      %s   (%d lookups at MAX_AUTO_LOOKUPS)', money(perLookup === null ? null : perLookup * MAX_AUTO_LOOKUPS), MAX_AUTO_LOOKUPS);
  if (total.cacheReadTokens === 0) {
    console.log('\nNOTE cache reads were 0, so prefix caching is not engaging on this model.');
  }
  const failed = rows.filter((r) => r.source !== 'lookup');
  if (failed.length) {
    console.log('\nnot verified:');
    for (const r of failed) console.log('  %s — %s', r.material, r.rationale);
  }

  if (args.save) {
    mkdirSync(args.out, { recursive: true });
    const base = join(args.out, `price-${new Date().toISOString().replace(/[:.]/g, '-')}`);
    writeFileSync(`${base}.json`, JSON.stringify({ model: args.model, runs: args.runs, rows, total, totalUsd }, null, 2));
    console.log('\nsaved %s.json', base);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
