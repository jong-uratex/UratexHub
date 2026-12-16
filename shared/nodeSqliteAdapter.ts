import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type {
  SqlAllResult,
  SqlDatabase,
  SqlPreparedStatement,
  SqlRunResult,
} from './sqlTypes';

function toSqlParams(values: unknown[]): SQLInputValue[] {
  return values.map((val) => {
    if (val === undefined || val === null) return null;
    if (typeof val === 'boolean') return val ? 1 : 0;
    if (typeof val === 'number' || typeof val === 'string' || typeof val === 'bigint') {
      return val;
    }
    if (val instanceof Uint8Array) return val;
    return String(val);
  });
}

class NodeSqlitePreparedStatement implements SqlPreparedStatement {
  private readonly db: DatabaseSync;
  private readonly query: string;
  private readonly params: unknown[];

  constructor(db: DatabaseSync, query: string, params: unknown[] = []) {
    this.db = db;
    this.query = query;
    this.params = params;
  }

  bind(...values: unknown[]): SqlPreparedStatement {
    return new NodeSqlitePreparedStatement(this.db, this.query, values);
  }

  async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
    const stmt = this.db.prepare(this.query);
    const row = stmt.get(...toSqlParams(this.params)) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (colName) {
      return (row[colName] ?? null) as T | null;
    }
    return { ...row } as T;
  }

  async all<T = Record<string, unknown>>(): Promise<SqlAllResult<T>> {
    const stmt = this.db.prepare(this.query);
    const rows = stmt.all(...toSqlParams(this.params)) as Record<string, unknown>[];
    return {
      results: rows.map((row) => ({ ...row }) as T),
      success: true,
    };
  }

  async run(): Promise<SqlRunResult> {
    const stmt = this.db.prepare(this.query);
    const info = stmt.run(...toSqlParams(this.params));
    return {
      success: true,
      meta: {
        changes: Number(info.changes ?? 0),
        last_row_id: Number(info.lastInsertRowid ?? 0),
      },
    };
  }
}

export class NodeSqliteD1Adapter implements SqlDatabase {
  readonly rawDb: DatabaseSync;

  constructor(dbPath: string, schemaSql?: string) {
    if (dbPath !== ':memory:') {
      const dir = path.dirname(dbPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
    this.rawDb = new DatabaseSync(dbPath);
    this.rawDb.exec('PRAGMA foreign_keys = ON;');
    if (dbPath !== ':memory:') {
      this.rawDb.exec('PRAGMA journal_mode = WAL;');
    }
    if (schemaSql) {
      const cols = this.rawDb.prepare(`PRAGMA table_info(users)`).all() as Array<{ name?: string }>;
      if (cols.length > 0 && !cols.some((c) => c.name === 'password_hash')) {
        // Recreate local pre-password-auth tables cleanly
        this.rawDb.exec('PRAGMA foreign_keys = OFF;');
        this.rawDb.exec(`
          DROP TABLE IF EXISTS activity_logs;
          DROP TABLE IF EXISTS suite_metrics;
          DROP TABLE IF EXISTS qr_scan_events;
          DROP TABLE IF EXISTS qr_presets;
          DROP TABLE IF EXISTS short_link_clicks;
          DROP TABLE IF EXISTS short_links;
          DROP TABLE IF EXISTS signature_profiles;
          DROP TABLE IF EXISTS employee_profiles;
          DROP TABLE IF EXISTS sessions;
          DROP TABLE IF EXISTS users;
        `);
        this.rawDb.exec('PRAGMA foreign_keys = ON;');
      }
      this.rawDb.exec(schemaSql);
    }
  }

  prepare(query: string): SqlPreparedStatement {
    return new NodeSqlitePreparedStatement(this.rawDb, query);
  }

  close(): void {
    this.rawDb.close();
  }
}
