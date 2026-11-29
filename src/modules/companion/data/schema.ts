import type { Schema } from '../../../core/ports';

export const companionSchema: Schema = {
  backupOnInstall: true,
  tables: [
    `CREATE TABLE IF NOT EXISTS companion_profile (
      id INTEGER PRIMARY KEY CHECK (id=1),
      preferences TEXT NOT NULL,
      position TEXT,
      level INTEGER NOT NULL DEFAULT 1,
      experience INTEGER NOT NULL DEFAULT 0,
      mood INTEGER NOT NULL DEFAULT 72,
      hunger INTEGER NOT NULL DEFAULT 75,
      energy INTEGER NOT NULL DEFAULT 85,
      affection INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS companion_trial_ledger (
      source_id TEXT PRIMARY KEY,
      amount INTEGER NOT NULL CHECK (amount != 0),
      type TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS companion_reminders (
      id TEXT PRIMARY KEY,
      expires INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS companion_work (
      id TEXT PRIMARY KEY,
      timestamp INTEGER NOT NULL,
      payload TEXT NOT NULL
    )`,
  ],
};
