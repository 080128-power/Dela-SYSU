import type { Schema } from '../../../core/ports';

export const plannerSchema: Schema = {
  tables: [
    `CREATE TABLE IF NOT EXISTS learning_planner_state (
      id INTEGER PRIMARY KEY CHECK(id=1), profile TEXT, project_id TEXT, proposal TEXT,
      follow_up INTEGER NOT NULL DEFAULT 0, next_check TEXT, error TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS learning_planner_audit (
      session_id TEXT NOT NULL, tool TEXT NOT NULL, permission TEXT NOT NULL,
      status TEXT NOT NULL, time TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS learning_planner_reminders (
      todo_id TEXT PRIMARY KEY, due TEXT NOT NULL
    )`,
  ],
};
