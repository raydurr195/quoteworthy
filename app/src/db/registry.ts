import type { Database } from './types';

export interface DatabaseRegistry {
  getDatabase(): Promise<Database>;
  /** Swap in another database (tests use an in-memory one); null restores the platform default. */
  setDatabase(db: Database | null): void;
}

/** Opens the platform database once, on first use. A failed open is retried on the next call. */
export function databaseRegistry(open: () => Promise<Database>): DatabaseRegistry {
  let override: Database | null = null;
  let opening: Promise<Database> | null = null;
  return {
    getDatabase() {
      if (override) return Promise.resolve(override);
      if (!opening) {
        opening = open().catch((err: unknown) => {
          opening = null;
          throw err;
        });
      }
      return opening;
    },
    setDatabase(db) {
      override = db;
    },
  };
}
