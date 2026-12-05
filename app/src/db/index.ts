import * as SQLite from 'expo-sqlite';
import type { Currency, JobMeta, JobStatus, PriceObservation, PriceObservationSource, Region, RejectionReason, Unit } from '@estimate/shared';
import { databaseRegistry } from './registry';
import type { Database, StoredJob } from './types';

type Bind = string | number | null;

/**
 * Schema versions, applied in order and tracked with PRAGMA user_version.
 * Never edit a shipped entry; append a new one.
 */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE jobs (
    id TEXT PRIMARY KEY NOT NULL,
    status TEXT NOT NULL,
    quote_number INTEGER UNIQUE,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    job_type TEXT,
    client_name TEXT,
    transcript_text TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    quoted_at TEXT,
    decided_at TEXT,
    rejection_reason TEXT,
    rejection_note TEXT NOT NULL DEFAULT '',
    quoted_total_cents INTEGER,
    labour_hours_low REAL,
    labour_hours_high REAL,
    hourly_rate_cents INTEGER,
    margin_pct REAL,
    materials_low_cents INTEGER,
    materials_high_cents INTEGER,
    actual_hours REAL,
    actual_materials_cents INTEGER,
    completed_at TEXT,
    actuals_note TEXT,
    estimate_json TEXT NOT NULL,
    snapshot_json TEXT
  );
  CREATE INDEX jobs_status_created ON jobs (status, created_at);

  CREATE TABLE price_observations (
    id TEXT PRIMARY KEY NOT NULL,
    material_key TEXT NOT NULL,
    region TEXT NOT NULL,
    display_name TEXT NOT NULL,
    unit TEXT NOT NULL,
    low_cents INTEGER NOT NULL,
    high_cents INTEGER NOT NULL,
    currency TEXT NOT NULL,
    supplier TEXT,
    brand TEXT,
    source TEXT NOT NULL,
    source_url TEXT,
    observed_at TEXT NOT NULL,
    job_id TEXT
  );
  CREATE INDEX price_observations_material ON price_observations (material_key, region, observed_at DESC);

  CREATE TABLE meta (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
  `,
];

interface JobRow {
  id: string;
  status: string;
  quote_number: number | null;
  created_at: string;
  updated_at: string;
  quoted_at: string | null;
  decided_at: string | null;
  rejection_reason: string | null;
  rejection_note: string;
  actual_hours: number | null;
  actual_materials_cents: number | null;
  completed_at: string | null;
  actuals_note: string | null;
  estimate_json: string;
  snapshot_json: string | null;
}

interface PriceRow {
  id: string;
  material_key: string;
  region: string;
  display_name: string;
  unit: string;
  low_cents: number;
  high_cents: number;
  currency: string;
  supplier: string | null;
  brand: string | null;
  source: string;
  source_url: string | null;
  observed_at: string;
  job_id: string | null;
}

async function migrate(db: SQLite.SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  for (let version = row?.user_version ?? 0; version < MIGRATIONS.length; version++) {
    const sql = MIGRATIONS[version];
    await db.withTransactionAsync(async () => {
      await db.execAsync(sql);
      await db.execAsync(`PRAGMA user_version = ${version + 1}`);
    });
  }
}

/** Flat columns exist for listing and future queries; the JSON columns are the source of truth. */
function jobValues({ estimate: e, meta: m }: StoredJob): Record<string, Bind> {
  const s = m.snapshot;
  return {
    id: m.id,
    status: m.status,
    quote_number: m.quoteNumber,
    title: e.jobTitle,
    description: e.scopeSummary,
    job_type: e.jobType,
    client_name: e.client?.name ?? null,
    transcript_text: e.transcript.filter((t) => t.role === 'user').map((t) => t.text).join(' '),
    created_at: m.createdAt,
    updated_at: m.updatedAt,
    quoted_at: m.quotedAt,
    decided_at: m.decidedAt,
    rejection_reason: m.rejectionReason,
    rejection_note: m.rejectionNote,
    quoted_total_cents: s?.totalCents ?? null,
    labour_hours_low: s?.labourHours.low ?? null,
    labour_hours_high: s?.labourHours.high ?? null,
    hourly_rate_cents: s?.hourlyRateCents ?? null,
    margin_pct: s?.marginPct ?? null,
    materials_low_cents: s?.materialsCost.low ?? null,
    materials_high_cents: s?.materialsCost.high ?? null,
    actual_hours: m.actuals?.hours ?? null,
    actual_materials_cents: m.actuals?.materialsCents ?? null,
    completed_at: m.actuals?.completedAt ?? null,
    // NULL means "no actuals recorded"; an empty string is actuals with no note.
    actuals_note: m.actuals ? m.actuals.note : null,
    estimate_json: JSON.stringify(e),
    snapshot_json: s ? JSON.stringify(s) : null,
  };
}

function jobFromRow(r: JobRow): StoredJob {
  const meta: JobMeta = {
    id: r.id,
    status: r.status as JobStatus,
    quoteNumber: r.quote_number,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    quotedAt: r.quoted_at,
    decidedAt: r.decided_at,
    rejectionReason: r.rejection_reason as RejectionReason | null,
    rejectionNote: r.rejection_note,
    actuals: r.actuals_note === null ? null : { hours: r.actual_hours, materialsCents: r.actual_materials_cents, completedAt: r.completed_at, note: r.actuals_note },
    snapshot: r.snapshot_json ? JSON.parse(r.snapshot_json) : null,
  };
  return { estimate: JSON.parse(r.estimate_json), meta };
}

function priceValues(o: PriceObservation): Record<string, Bind> {
  return {
    id: o.id,
    material_key: o.materialKey,
    region: o.region,
    display_name: o.displayName,
    unit: o.unit,
    low_cents: o.unitPrice.low,
    high_cents: o.unitPrice.high,
    currency: o.currency,
    supplier: o.supplier,
    brand: o.brand,
    source: o.source,
    source_url: o.sourceUrl,
    observed_at: o.observedAt,
    job_id: o.jobId,
  };
}

function priceFromRow(r: PriceRow): PriceObservation {
  return {
    id: r.id,
    materialKey: r.material_key,
    region: r.region as Region,
    displayName: r.display_name,
    unit: r.unit as Unit,
    unitPrice: { low: r.low_cents, high: r.high_cents },
    currency: r.currency as Currency,
    supplier: r.supplier,
    brand: r.brand,
    source: r.source as PriceObservationSource,
    sourceUrl: r.source_url,
    observedAt: r.observed_at,
    jobId: r.job_id,
  };
}

/** Column names come from the fixed value builders above, never from user input. */
async function upsert(db: SQLite.SQLiteDatabase, table: 'jobs' | 'price_observations', values: Record<string, Bind>): Promise<void> {
  const cols = Object.keys(values);
  const updates = cols.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ');
  await db.runAsync(
    `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) ON CONFLICT(id) DO UPDATE SET ${updates}`,
    Object.values(values),
  );
}

async function openSqlite(): Promise<Database> {
  const db = await SQLite.openDatabaseAsync('quoteworthy.db');
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await migrate(db);
  return {
    jobs: {
      loadAll: async () => (await db.getAllAsync<JobRow>('SELECT * FROM jobs ORDER BY created_at DESC')).map(jobFromRow),
      save: (job) => upsert(db, 'jobs', jobValues(job)),
      delete: async (id) => {
        await db.runAsync('DELETE FROM jobs WHERE id = ?', [id]);
      },
      nextQuoteNumber: async () => {
        const row = await db.getFirstAsync<{ value: string }>(
          "INSERT INTO meta (key, value) VALUES ('quote_counter', '1') ON CONFLICT(key) DO UPDATE SET value = CAST(value AS INTEGER) + 1 RETURNING value",
        );
        return Number(row?.value);
      },
    },
    prices: {
      loadAll: async () => (await db.getAllAsync<PriceRow>('SELECT * FROM price_observations ORDER BY observed_at')).map(priceFromRow),
      add: (observation) => upsert(db, 'price_observations', priceValues(observation)),
      forget: async (materialKey, region) => {
        await db.runAsync('DELETE FROM price_observations WHERE material_key = ? AND region = ?', [materialKey, region]);
      },
    },
    getFlag: async (key) => (await db.getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', [`flag:${key}`]))?.value ?? null,
    setFlag: async (key, value) => {
      await db.runAsync('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [`flag:${key}`, value]);
    },
  };
}

export const { getDatabase, setDatabase } = databaseRegistry(openSqlite);
export type { Database, StoredJob } from './types';
