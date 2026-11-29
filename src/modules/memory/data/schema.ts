import type { Schema } from '../../../core/ports';

export const memorySchema: Schema = {
  tables: [
    `CREATE TABLE IF NOT EXISTS memory_records (
      id TEXT PRIMARY KEY, domain TEXT NOT NULL, type TEXT NOT NULL,
      content TEXT NOT NULL, status TEXT NOT NULL, importance REAL NOT NULL,
      confidence REAL NOT NULL, user_confirmed INTEGER NOT NULL,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL, expires_at TEXT,
      source_agent TEXT, source_conversation TEXT, source_task TEXT,
      topic TEXT, supersedes TEXT REFERENCES memory_records(id) ON DELETE SET NULL,
      revision INTEGER NOT NULL
    )`,
    'CREATE INDEX IF NOT EXISTS idx_memory_domain ON memory_records(domain,status,updated_at)',
    `CREATE TABLE IF NOT EXISTS memory_versions (
      memory_id TEXT NOT NULL REFERENCES memory_records(id) ON DELETE CASCADE,
      revision INTEGER NOT NULL, content TEXT NOT NULL, domain TEXT NOT NULL,
      type TEXT NOT NULL, status TEXT NOT NULL, updated_at TEXT NOT NULL,
      PRIMARY KEY (memory_id, revision)
    )`,
    `CREATE TABLE IF NOT EXISTS memory_uses (
      memory_id TEXT NOT NULL REFERENCES memory_records(id) ON DELETE CASCADE,
      agent TEXT NOT NULL, conversation TEXT, time TEXT NOT NULL
    )`,
    'CREATE INDEX IF NOT EXISTS idx_memory_uses ON memory_uses(memory_id,time)',
    `CREATE TABLE IF NOT EXISTS memory_access (
      agent TEXT PRIMARY KEY, automatic INTEGER NOT NULL, domains TEXT NOT NULL
    )`,
  ],
};
