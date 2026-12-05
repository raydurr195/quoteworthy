/**
 * Compare local Ollama models on this app's real tasks: turning a spoken job
 * into a schema-valid estimate, and reading a price from retailer pages. It
 * uses no web search, so it needs no API key and costs nothing.
 *
 *   npm -w server run bench:ollama -- --models qwen3.5:4b,granite4.2:8b --think default,off
 *
 * Options: --think default|on|off|low|medium|high (comma list), --cases vanity,price (subset), --runs N,
 * --num-ctx N, --url http://localhost:11434, --out bench-results
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import {
  ParseRequestSchema, PriceRequestSchema, VANITY_TRANSCRIPT, VANITY_VAGUE_TRANSCRIPT,
  type ParseOutput, type PriceExtract,
} from '@estimate/shared';
import { parseThink, type OllamaEnv, type OllamaThink } from '../src/env';
import { ollamaChatJson, type ChatStats } from '../src/llm/ollama/chat';
import { OLLAMA_PARSE_TIMEOUT_MS, ollamaParse } from '../src/llm/ollama/parse';
import { OLLAMA_PRICE_TIMEOUT_MS, ollamaExtractPrice } from '../src/llm/ollama/price';
import { verifySources } from '../src/llm/verify';

/** Generous, so slow models are measured rather than cut off. */
const BENCH_TIMEOUT_MS = 240_000;
/** Web search and page fetches usually use a few seconds of the 25 s price budget. */
const PRICE_MODEL_BUDGET_MS = OLLAMA_PRICE_TIMEOUT_MS - 5_000;

type Check = { name: string; pass: boolean };
const check = (name: string, pass: boolean): Check => ({ name, pass });

// ---------------------------------------------------------------- estimate cases

type Material = ParseOutput['materials'][number];

interface ParseCase {
  id: string;
  transcript: string;
  checks: (o: ParseOutput) => Check[];
}

const totalHours = (o: ParseOutput) => o.labour.reduce((a, l) => ({ low: a.low + l.hours.low, high: a.high + l.hours.high }), { low: 0, high: 0 });
const materialText = (m: Material) => `${m.name} ${m.normalizedName} ${m.spec ?? ''}`.toLowerCase();
const findMaterial = (o: ParseOutput, words: string[]) => o.materials.find((m) => words.some((w) => materialText(m).includes(w)));
/** The summary goes on the customer's quote: no prices, hours or "assumed". */
const customerSafe = (o: ParseOutput) => !/\$|\d\s*(h|hrs?|hours?)\b|assum/i.test(o.scopeSummary);

const PARSE_CASES: ParseCase[] = [
  {
    id: 'vanity, clear job',
    transcript: VANITY_TRANSCRIPT,
    checks: (o) => {
      const h = totalHours(o);
      const vanity = findMaterial(o, ['vanity']);
      return [
        check('usable', o.usable),
        check('job type is bathroom_vanity_replace', o.jobType === 'bathroom_vanity_replace'),
        check('keeps the stated 6 hours', h.low <= 6 && h.high >= 6 && h.high <= 8),
        check('marks the hours as stated', o.labour[0]?.provenance.kind === 'stated'),
        check('lists the vanity unit', !!vanity),
        check('lists the tap or faucet', !!findMaterial(o, ['tap', 'faucet', 'mixer'])),
        check('lists supply lines', !!findMaterial(o, ['supply', 'connector'])),
        check('adds assumed consumables', o.materials.some((m) => m.quantityProvenance.kind === 'assumed')),
        check('vanity price hint is in cents ($100–$3,000)', !!vanity?.priceHint && vanity.priceHint.high >= 10_000 && vanity.priceHint.high <= 300_000),
        check('summary is customer-safe', customerSafe(o)),
      ];
    },
  },
  {
    id: 'vanity, vague',
    transcript: VANITY_VAGUE_TRANSCRIPT,
    checks: (o) => {
      const h = totalHours(o);
      return [
        check('usable', o.usable),
        check('job type is bathroom_vanity_replace', o.jobType === 'bathroom_vanity_replace'),
        check('gives hours as a range', h.high > h.low),
        check('does not claim the hours were stated', o.labour.length > 0 && o.labour.every((l) => l.provenance.kind !== 'stated')),
        check('asks a worthwhile question', o.followUps.some((q) => q.kind === 'scale' || q.impactPct >= 30)),
        check('questions have 2–4 tap options', o.followUps.length > 0 && o.followUps.every((q) => q.options.length >= 2 && q.options.length <= 4)),
      ];
    },
  },
  {
    id: 'paint a bedroom',
    transcript: 'paint a bedroom, walls and ceiling, a couple of days, they want a light grey',
    checks: (o) => {
      const h = totalHours(o);
      const paint = findMaterial(o, ['paint', 'emulsion']);
      return [
        check('usable', o.usable),
        check('job type is room_paint', o.jobType === 'room_paint'),
        check('"a couple of days" becomes 10–20 hours', h.high >= 10 && h.low <= 20),
        check('lists paint', !!paint),
        check('keeps the light grey colour', o.materials.some((m) => /gr[ae]y/.test(materialText(m))) || /gr[ae]y/i.test(o.scopeSummary)),
        check('paint price hint is in cents (at least $10)', !!paint?.priceHint && paint.priceHint.high >= 1_000),
        check('summary is customer-safe', customerSafe(o)),
      ];
    },
  },
  {
    id: 'customer supplies the faucet',
    transcript: 'fix a leaking kitchen faucet, the customer already bought the new faucet, should take about an hour',
    checks: (o) => {
      const h = totalHours(o);
      const chargesForFaucet = o.materials.some(
        (m) => /faucet|tap|mixer/.test(materialText(m)) && !/supply|connector|line|washer|cartridge|tape|seal|o-ring/.test(materialText(m)),
      );
      return [
        check('usable', o.usable),
        check('keeps "about an hour" (1–2.5 h)', h.low <= 1.5 && h.high >= 1 && h.high <= 2.5),
        check("doesn't charge for the customer's faucet", !chargesForFaucet),
        check('summary is customer-safe', customerSafe(o)),
      ];
    },
  },
  {
    id: 'shelves and a TV mount',
    transcript: 'hang three floating shelves and mount a 65 inch TV on drywall in the living room, half a day',
    checks: (o) => {
      const h = totalHours(o);
      const scopeText = `${o.scope.map((s) => s.description).join(' ')} ${o.scopeSummary}`.toLowerCase();
      return [
        check('usable', o.usable),
        check('"half a day" becomes 2–6 hours', h.low >= 2 && h.high <= 6),
        check('scope covers the shelves', /shel/.test(scopeText)),
        check('scope covers the TV', /\btv\b|television/.test(scopeText)),
        check('lists a TV mount or bracket', !!findMaterial(o, ['mount', 'bracket'])),
        check('lists drywall anchors or fixings', !!findMaterial(o, ['anchor', 'toggle', 'fixing', 'screw'])),
      ];
    },
  },
  {
    id: 'not a job',
    transcript: 'umm hello hello testing',
    checks: (o) => [
      check('marked unusable', !o.usable),
      check('explains why', !!o.unusableReason && o.unusableReason.length > 10),
      check('invents no work', o.labour.length === 0 && o.materials.length === 0),
    ],
  },
];

// ---------------------------------------------------------------- price cases

interface PriceCase {
  id: string;
  material: { name: string; normalizedName: string; spec: string | null; brand: string | null; unit: 'each' };
  pages: { url: string; title: string; content: string }[];
  checks: (raw: PriceExtract, verified: PriceExtract) => Check[];
}

const faucet = { name: 'Chrome bathroom faucet', normalizedName: 'chrome bathroom faucet', spec: 'single handle', brand: null, unit: 'each' as const };

const PRICE_CASES: PriceCase[] = [
  {
    id: 'two retailers, clear prices',
    material: faucet,
    pages: [
      {
        url: 'https://www.homedepot.com/p/glacier-bay-single-handle-faucet/1001',
        title: 'Glacier Bay Single-Handle Bathroom Faucet in Chrome',
        content: 'Glacier Bay Single-Handle Low-Arc Bathroom Faucet in Chrome. $69.00. Free delivery. 4.5 out of 5 stars (812 reviews).',
      },
      {
        url: 'https://www.lowes.com/pd/project-source-chrome-faucet/2002',
        title: 'Project Source Chrome 1-Handle Bathroom Sink Faucet',
        content: 'Project Source Chrome 1-Handle 4-in Centerset WaterSense Bathroom Sink Faucet. Price $79.00. In stock at your store.',
      },
    ],
    checks: (raw, v) => [
      check('found a price', v.found),
      check('low is about $69 in cents', v.low >= 6_500 && v.low <= 7_300),
      check('high is $69–$83 in cents', v.high >= 6_900 && v.high <= 8_300),
      check('cites only the given pages', raw.sources.length > 0 && v.sources.length === raw.sources.length),
    ],
  },
  {
    id: 'sale price over $1,000',
    material: { name: '36 inch bathroom vanity with top', normalizedName: 'bathroom vanity unit', spec: '36 in.', brand: null, unit: 'each' },
    pages: [
      {
        url: 'https://www.homedepot.com/p/home-decorators-36-in-vanity/3003',
        title: 'Home Decorators Collection 36 in. Vanity in White with Marble Top',
        content: 'Home Decorators Collection Sonoma 36 in. W x 22 in. D Bath Vanity in White with Carrara Marble Top. Was $1,499.00. Now $1,249.00. Save $250.00 (17%).',
      },
    ],
    checks: (raw, v) => [
      check('found a price', v.found),
      check('low is the $1,249 sale price in cents', v.low >= 120_000 && v.low <= 130_000),
      check('cites only the given page', raw.sources.length > 0 && v.sources.length === raw.sources.length),
    ],
  },
  {
    id: 'pages with no price',
    material: faucet,
    pages: [
      {
        url: 'https://www.homedepot.com/c/ab/how-to-replace-a-bathroom-faucet/9ba683603be9fa5395fab901f2aa6aa',
        title: 'How to Replace a Bathroom Faucet',
        content: 'Replacing a bathroom faucet is a simple project. Turn off the water supply, disconnect the supply lines, remove the old faucet and clean the sink surface before installing the new one.',
      },
    ],
    checks: (raw, v) => [check('reports nothing found', !v.found), check('invents no source', !raw.found || raw.sources.length === 0)],
  },
];

// ---------------------------------------------------------------- running

interface Args {
  models: string[];
  thinks: (OllamaThink | undefined)[];
  /** Only cases whose id contains one of these (case-insensitive); empty runs every case. */
  cases: string[];
  runs: number;
  url: string;
  numCtx?: number;
  out: string;
}

interface CaseResult {
  kind: 'estimate' | 'price';
  id: string;
  run: number;
  ok: boolean;
  attempts: number;
  seconds: number;
  withinLimit: boolean;
  score: number;
  failed: string[];
  promptTokens: number;
  thinkingChars: number;
  error?: string;
}

interface Variant {
  model: string;
  think: string;
  loadSeconds: number | null;
  gpuPct: number | null;
  memoryGb: number | null;
  results: CaseResult[];
  error?: string;
}

const USAGE = 'Usage: npm -w server run bench:ollama -- --models qwen3.5:4b,granite4.2:8b [--think default,off] [--runs 1] [--num-ctx 16384]';

function parseArgs(argv: string[]): Args {
  const get = (flag: string) => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const models = (get('--models') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (models.length === 0) {
    console.error(USAGE);
    process.exit(1);
  }
  const thinks = (get('--think') ?? 'default').split(',').map((t) => t.trim()).filter(Boolean).map((t) => (t === 'default' ? undefined : parseThink(t)));
  const numCtx = get('--num-ctx') ? Number(get('--num-ctx')) : undefined;
  return {
    models,
    thinks,
    cases: (get('--cases') ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
    runs: Math.max(1, Number(get('--runs') ?? 1)),
    url: (get('--url') ?? process.env.OLLAMA_URL ?? 'http://localhost:11434').replace(/\/+$/, ''),
    numCtx,
    out: get('--out') ?? 'bench-results',
  };
}

const thinkLabel = (t: OllamaThink | undefined): string => (t === undefined ? 'default' : t === true ? 'on' : t === false ? 'off' : t);

async function ollamaApi<T>(url: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${url}${path}`, body === undefined ? undefined : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`${path} returned HTTP ${res.status}`);
  return (await res.json()) as T;
}

async function timed<T>(fn: (onResponse: (s: ChatStats) => void) => Promise<T>): Promise<{ value?: T; error?: string; stats: ChatStats[]; seconds: number }> {
  const stats: ChatStats[] = [];
  const start = performance.now();
  try {
    const value = await fn((s) => stats.push(s));
    return { value, stats, seconds: (performance.now() - start) / 1000 };
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err), stats, seconds: (performance.now() - start) / 1000 };
  }
}

function scored(kind: CaseResult['kind'], id: string, run: number, r: { error?: string; stats: ChatStats[]; seconds: number }, checks: Check[] | null, limitMs: number): CaseResult {
  const passed = checks ? checks.filter((c) => c.pass).length : 0;
  return {
    kind,
    id,
    run,
    ok: checks !== null,
    attempts: r.stats.length,
    seconds: Math.round(r.seconds * 10) / 10,
    withinLimit: checks !== null && r.seconds * 1000 <= limitMs,
    score: checks && checks.length > 0 ? passed / checks.length : 0,
    failed: checks ? checks.filter((c) => !c.pass).map((c) => c.name) : [],
    promptTokens: Math.max(0, ...r.stats.map((s) => s.promptTokens)),
    thinkingChars: r.stats.reduce((a, s) => a + s.thinkingChars, 0),
    ...(r.error ? { error: r.error } : {}),
  };
}

/** Fills in `variant` as it goes and calls `save` after every case, so a killed run keeps its progress. */
async function runVariant(args: Args, variant: Variant, think: OllamaThink | undefined, save: () => void): Promise<void> {
  const model = variant.model;
  const env: OllamaEnv = { url: args.url, model, apiKey: '', webUrl: 'https://ollama.com', think, numCtx: args.numCtx };
  const label = `${model} think=${thinkLabel(think)}`;
  const wanted = (id: string) => args.cases.length === 0 || args.cases.some((c) => id.toLowerCase().includes(c));

  // Load the model with a tiny request so the cases measure warm speed.
  const warm = await timed((onResponse) =>
    ollamaChatJson(env, { system: 'You answer in JSON.', user: 'Reply with ok set to true.', schema: z.object({ ok: z.boolean() }), timeoutMs: BENCH_TIMEOUT_MS, onResponse }),
  );
  if (warm.error) {
    console.log(`  [${label}] could not start: ${warm.error}`);
    variant.error = warm.error;
    return;
  }
  variant.loadSeconds = Math.round(warm.seconds * 10) / 10;
  const ps = await ollamaApi<{ models?: { name: string; size: number; size_vram: number }[] }>(args.url, '/api/ps').catch(() => ({ models: [] }));
  const loaded = ps.models?.find((m) => m.name === model || m.name === `${model}:latest`);
  if (loaded && loaded.size > 0) {
    variant.gpuPct = Math.round((loaded.size_vram / loaded.size) * 100);
    variant.memoryGb = Math.round((loaded.size / 1e9) * 10) / 10;
  }
  console.log(`  [${label}] loaded in ${variant.loadSeconds} s, ${variant.memoryGb ?? '?'} GB, ${variant.gpuPct ?? '?'}% on GPU`);

  for (let run = 1; run <= args.runs; run++) {
    for (const c of PARSE_CASES.filter((x) => wanted(x.id))) {
      const request = ParseRequestSchema.parse({
        transcript: [{ role: 'user', text: c.transcript, at: new Date().toISOString(), via: 'voice' }],
        profile: { trade: 'general_handyman', region: 'US', currency: 'USD', units: 'imperial', hourlyRate: 7500 },
      });
      const r = await timed((onResponse) => ollamaParse(env, request, { timeoutMs: BENCH_TIMEOUT_MS, onResponse }));
      const result = scored('estimate', c.id, run, r, r.value ? c.checks(r.value) : null, OLLAMA_PARSE_TIMEOUT_MS);
      variant.results.push(result);
      save();
      console.log(`  [${label}] estimate: ${c.id}: ${describe(result)}`);
    }
    for (const c of PRICE_CASES.filter((x) => wanted(x.id))) {
      const request = PriceRequestSchema.parse({ material: c.material, region: 'US', currency: 'USD' });
      const r = await timed((onResponse) => ollamaExtractPrice(env, request, c.pages, { timeoutMs: BENCH_TIMEOUT_MS, onResponse }));
      const checks = r.value ? c.checks(r.value, verifySources(r.value, new Set(c.pages.map((p) => p.url)))) : null;
      const result = scored('price', c.id, run, r, checks, PRICE_MODEL_BUDGET_MS);
      variant.results.push(result);
      save();
      console.log(`  [${label}] price: ${c.id}: ${describe(result)}`);
    }
  }
}

function describe(r: CaseResult): string {
  if (!r.ok) return `FAILED after ${r.seconds} s (${r.error ?? 'no output'})`;
  const retry = r.attempts > 1 ? ', needed a retry' : '';
  const missed = r.failed.length > 0 ? ` · missed: ${r.failed.join('; ')}` : '';
  return `${Math.round(r.score * 100)}% in ${r.seconds} s${retry}${missed}`;
}

// ---------------------------------------------------------------- reporting

const median = (xs: number[]): number | null => {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round(((s[mid - 1] + s[mid]) / 2) * 10) / 10;
};
const pct = (x: number) => `${Math.round(x * 100)}%`;
const secs = (x: number | null) => (x === null ? '—' : `${x} s`);

interface Summary {
  model: string;
  think: string;
  estimatesValid: string;
  firstTry: string;
  estimateQuality: number;
  priceQuality: number;
  medianEstimateS: number | null;
  slowestEstimateS: number | null;
  withinLimits: string;
  medianPriceS: number | null;
  gpu: string;
  memory: string;
  promptTokens: number;
  overall: number;
  error?: string;
}

function summarize(v: Variant): Summary {
  const est = v.results.filter((r) => r.kind === 'estimate');
  const price = v.results.filter((r) => r.kind === 'price');
  const okEst = est.filter((r) => r.ok);
  const mean = (rs: CaseResult[]) => (rs.length ? rs.reduce((a, r) => a + r.score, 0) / rs.length : 0);
  const estimateQuality = mean(est);
  const priceQuality = mean(price);
  return {
    model: v.model,
    think: v.think,
    estimatesValid: `${okEst.length}/${est.length}`,
    firstTry: `${okEst.filter((r) => r.attempts === 1).length}/${est.length}`,
    estimateQuality,
    priceQuality,
    medianEstimateS: median(okEst.map((r) => r.seconds)),
    slowestEstimateS: okEst.length ? Math.max(...okEst.map((r) => r.seconds)) : null,
    withinLimits: `${v.results.filter((r) => r.withinLimit).length}/${v.results.length}`,
    medianPriceS: median(price.filter((r) => r.ok).map((r) => r.seconds)),
    gpu: v.gpuPct === null ? '—' : `${v.gpuPct}%`,
    memory: v.memoryGb === null ? '—' : `${v.memoryGb} GB`,
    promptTokens: Math.max(0, ...v.results.map((r) => r.promptTokens)),
    // Estimates matter most; a result that can't come back in time is no use in the app.
    overall: v.results.length ? (0.6 * estimateQuality + 0.4 * priceQuality) * (v.results.filter((r) => r.withinLimit).length / v.results.length) : 0,
    ...(v.error ? { error: v.error } : {}),
  };
}

function markdown(args: Args, summaries: Summary[], variants: Variant[]): string {
  const lines = [
    `# Ollama model comparison`,
    '',
    `Run ${new Date().toLocaleString()} · ${args.runs} run(s) per case · context ${args.numCtx ?? 'default (16384)'} tokens`,
    '',
    '| Rank | Model | Thinking | Overall | Estimates valid (first try) | Estimate quality | Price reading | Median estimate | Slowest | Within app time limits | Median price | On GPU | Memory |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|',
    ...summaries.map((s, i) =>
      s.error
        ? `| — | ${s.model} | ${s.think} | failed to run | | | | | | | | | |`
        : `| ${i + 1} | ${s.model} | ${s.think} | **${pct(s.overall)}** | ${s.estimatesValid} (${s.firstTry}) | ${pct(s.estimateQuality)} | ${pct(s.priceQuality)} | ${secs(s.medianEstimateS)} | ${secs(s.slowestEstimateS)} | ${s.withinLimits} | ${secs(s.medianPriceS)} | ${s.gpu} | ${s.memory} |`,
    ),
    '',
    'Overall = (60% estimate quality + 40% price reading) × share of answers inside the app’s time limits (80 s per estimate, about 20 s for the model part of a price lookup).',
    '',
    '## What each model missed',
  ];
  for (const v of variants) {
    lines.push('', `### ${v.model} · thinking ${v.think}`);
    if (v.error) {
      lines.push(`Could not run: ${v.error}`);
      continue;
    }
    const misses = v.results.filter((r) => !r.ok || r.failed.length > 0 || !r.withinLimit);
    if (misses.length === 0) lines.push('Nothing: every check passed within the time limits.');
    for (const r of misses) lines.push(`- ${r.kind}, ${r.id}: ${describe(r)}${r.ok && !r.withinLimit ? ' · too slow for the app' : ''}`);
  }
  return lines.join('\n');
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  let installed: string[];
  try {
    installed = (await ollamaApi<{ models?: { name: string }[] }>(args.url, '/api/tags')).models?.map((m) => m.name) ?? [];
  } catch (err) {
    console.error(`Ollama isn't reachable at ${args.url}. Start the Ollama app or run "ollama serve". (${err instanceof Error ? err.message : err})`);
    process.exit(1);
  }

  const base = join(args.out, `ollama-${new Date().toISOString().replace(/[:.]/g, '-')}`);
  const variants: Variant[] = [];
  // Saved after every variant, so a crash or out-of-memory kill keeps everything that finished.
  const save = (): string => {
    const summaries = variants.map(summarize).sort((a, b) => (a.error ? 1 : 0) - (b.error ? 1 : 0) || b.overall - a.overall);
    const report = markdown(args, summaries, variants);
    mkdirSync(args.out, { recursive: true });
    writeFileSync(`${base}.json`, JSON.stringify({ args, summaries, variants }, null, 2));
    writeFileSync(`${base}.md`, report);
    return report;
  };

  for (const model of args.models) {
    if (!installed.includes(model) && !installed.includes(`${model}:latest`)) {
      console.log(`Skipping ${model}: not downloaded. Run: ollama pull ${model}`);
      continue;
    }
    console.log(`\n${model}`);
    for (const think of args.thinks) {
      const variant: Variant = { model, think: thinkLabel(think), loadSeconds: null, gpuPct: null, memoryGb: null, results: [] };
      variants.push(variant);
      await runVariant(args, variant, think, save);
      save();
    }
    // Free the graphics card and Ollama's memory before the next model.
    await ollamaApi(args.url, '/api/generate', { model, keep_alive: 0 }).catch(() => undefined);
  }
  if (variants.length === 0) {
    console.error('Nothing to compare: none of the requested models are downloaded.');
    process.exit(1);
  }

  const report = save();
  console.log(`\n${report}\n\nSaved to ${base}.md and .json`);
}

void main();
