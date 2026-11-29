import type { SqlDatabase } from '../../../core/ports';
import { isAgentWorkTerminal, type AgentWork } from '../../../core/protocol/agent-work';
import {
  companionPrefs,
  dailyLearningGoal,
  defaultCompanionPrefs,
  type CompanionGrowth,
  type CompanionPrefs,
} from '../contract';

export type Position = { x: number; y: number };
const trialSource = 'desktop-companion-m1-trial';

export function createCompanionStore(db: SqlDatabase) {
  type Profile = CompanionGrowth & { preferences: string; position: string | null };
  db.prepare('INSERT OR IGNORE INTO companion_profile (id, preferences) VALUES (1, ?)').run('{}');
  const profile = () => db.prepare('SELECT * FROM companion_profile WHERE id=1').get() as Profile;
  const balance = () =>
    (
      db.prepare('SELECT COALESCE(SUM(amount),0) AS balance FROM companion_trial_ledger').get() as {
        balance: number;
      }
    ).balance;
  const saveWork = db.prepare(`INSERT INTO companion_work (id, timestamp, payload) VALUES (?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET timestamp=excluded.timestamp, payload=excluded.payload`);
  const readWork = () =>
    (
      db.prepare('SELECT payload FROM companion_work ORDER BY timestamp DESC LIMIT 250').all() as {
        payload: string;
      }[]
    ).map(({ payload }) => JSON.parse(payload) as AgentWork);
  const writeWork = (work: AgentWork) =>
    saveWork.run(work.taskId, work.timestamp, JSON.stringify(work));
  const claimOccurrence = db.prepare(
    'INSERT OR IGNORE INTO companion_reminders VALUES (?, ?) RETURNING id',
  );
  const grantLearningExperience = db.transaction((date: string) => {
    if (!claimOccurrence.get('learning-goal:' + date, Number.MAX_SAFE_INTEGER)) return;
    db.prepare('UPDATE companion_profile SET experience=experience+? WHERE id=1').run(
      dailyLearningGoal.experience,
    );
  });
  return {
    prefs: () =>
      companionPrefs.parse({ ...defaultCompanionPrefs, ...JSON.parse(profile().preferences) }),
    setPrefs(prefs: CompanionPrefs) {
      db.prepare('UPDATE companion_profile SET preferences=? WHERE id=1').run(
        JSON.stringify(prefs),
      );
    },
    guidance() {
      const { level, experience, mood, hunger, energy, affection } = profile();
      return { level, experience, mood, hunger, energy, affection };
    },
    stretchSession() {
      db.prepare(
        `UPDATE companion_profile
        SET energy=max(35,energy-2), hunger=max(30,hunger-3),
          experience=experience+2, affection=min(100,affection+1) WHERE id=1`,
      ).run();
    },
    rest() {
      db.prepare(
        `UPDATE companion_profile
        SET energy=min(85,energy+10), hunger=max(48,hunger) WHERE id=1`,
      ).run();
    },
    position: () => JSON.parse(profile().position ?? 'null') as Position | null,
    setPosition(position: Position | null) {
      db.prepare('UPDATE companion_profile SET position=? WHERE id=1').run(
        position && JSON.stringify(position),
      );
    },
    grantLearningExperience,
    balance,
    trialClaimed: () =>
      Boolean(
        db.prepare('SELECT 1 FROM companion_trial_ledger WHERE source_id=?').get(trialSource),
      ),
    transact(source: string, amount: number, type: string, now: number) {
      return db.transaction(() => {
        db.prepare('INSERT OR IGNORE INTO companion_trial_ledger VALUES (?, ?, ?, ?)').run(
          source,
          amount,
          type,
          now,
        );
        const next = balance();
        if (next < 0) throw new Error('本机试用贡献值不足');
        return next;
      })();
    },
    trialSource,
    claimNotice(key: string, expiry: number, now: number) {
      return db.transaction(() => {
        db.prepare('DELETE FROM companion_reminders WHERE expires <= ?').run(now);
        return Boolean(claimOccurrence.get(key, expiry));
      })();
    },
    work: readWork,
    noteWork(work: AgentWork) {
      db.transaction(() => {
        const previous = db
          .prepare(
            "SELECT json_extract(payload,'$.status') AS status FROM companion_work WHERE id=?",
          )
          .get(work.taskId) as { status: AgentWork['status'] } | undefined;
        if (previous?.status === 'completed' && work.status !== 'completed') return;
        writeWork(work);
        if (!isAgentWorkTerminal(work)) return;
        if (previous && previous.status !== 'completed' && work.status === 'completed')
          db.prepare(
            'UPDATE companion_profile SET experience=experience+4,mood=min(100,mood+2) WHERE id=1',
          ).run();
        db.prepare(
          `DELETE FROM companion_work WHERE id IN (
          SELECT id FROM companion_work WHERE json_extract(payload, '$.status') IN ('completed','failed','cancelled')
          ORDER BY timestamp DESC LIMIT -1 OFFSET 40
        )`,
        ).run();
      })();
    },
    recoverWork(now: number) {
      db.transaction(() => {
        for (const work of readWork()) {
          if (!isAgentWorkTerminal(work))
            writeWork({
              ...work,
              status: 'cancelled',
              progress: undefined,
              message: 'Dela 已重新启动，本次工作中断。',
              timestamp: now,
            });
        }
      })();
    },
  };
}
