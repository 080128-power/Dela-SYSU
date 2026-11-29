import type { Schema } from '../../../core/ports';

export const campusSchema: Schema = {
  tables: [
    `CREATE TABLE IF NOT EXISTS campus_assistant_profile (id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS campus_assistant_sources (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, institution TEXT NOT NULL, department TEXT NOT NULL,
      category TEXT NOT NULL, kind TEXT NOT NULL, original_url TEXT, url TEXT,
      published TEXT, effective TEXT, expires TEXT, imported TEXT NOT NULL, paragraphs TEXT NOT NULL,
      file_name TEXT
    )`,
    'CREATE INDEX IF NOT EXISTS idx_campus_assistant_sources ON campus_assistant_sources(institution,published,imported)',
    `CREATE TABLE IF NOT EXISTS campus_assistant_cases (
      id TEXT PRIMARY KEY, data TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS campus_assistant_proposals (
      id TEXT PRIMARY KEY, data TEXT NOT NULL, applied_case TEXT, created TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS campus_assistant_audit (
      session_id TEXT NOT NULL, tool TEXT NOT NULL, permission TEXT NOT NULL,
      status TEXT NOT NULL, time TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS campus_assistant_reminders (
      case_id TEXT PRIMARY KEY, key TEXT NOT NULL
    )`,
  ],
};
