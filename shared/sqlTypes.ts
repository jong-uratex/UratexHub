export interface SqlRunResult {
  success?: boolean;
  meta?: {
    changes?: number;
    last_row_id?: number;
  };
}

export interface SqlAllResult<T = Record<string, unknown>> {
  results: T[];
  success?: boolean;
}

export interface SqlPreparedStatement {
  bind(...values: unknown[]): SqlPreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<SqlAllResult<T>>;
  run(): Promise<SqlRunResult>;
}

export interface SqlDatabase {
  prepare(query: string): SqlPreparedStatement;
}
