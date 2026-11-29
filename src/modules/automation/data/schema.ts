import type { Schema } from '../../../core/ports';

export const automationSchema: Schema = {
  tables: [
    `CREATE TABLE IF NOT EXISTS automation_jobs (
      id TEXT PRIMARY KEY,
      spec TEXT NOT NULL,
      paused INTEGER NOT NULL,
      next_at INTEGER
    )`,
    `CREATE TABLE IF NOT EXISTS automation_runs (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL REFERENCES automation_jobs(id) ON DELETE CASCADE,
      trigger TEXT NOT NULL,
      started_at INTEGER NOT NULL,
      status TEXT NOT NULL,
      result TEXT,
      session_id TEXT
    )`,
    'CREATE INDEX IF NOT EXISTS idx_automation_runs_job ON automation_runs(job_id, started_at DESC)',
  ],
  migrations: {
    '20261126-link-automation-conversations': (db) => {
      db.exec('ALTER TABLE automation_runs ADD COLUMN session_id TEXT');
    },
  },
};
