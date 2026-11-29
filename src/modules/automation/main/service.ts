import { randomUUID } from 'node:crypto';
import { emit, hostPorts } from '../../../core/ports';
import {
  automationContract,
  type AutomationJob,
  type AutomationRun,
  type AutomationSave,
  type AutomationSpec,
  type AutomationTimelineItem,
} from '../contract';
import { automationProvider, executeAutomation } from './execute';
import { nextOccurrence } from './schedule';

const interval = 15_000;
const timeout = 5 * 60_000;

interface JobRow {
  id: string;
  spec: string;
  paused: number;
  next_at: number | null;
}

function state(): AutomationJob[] {
  const db = hostPorts().database();
  return (
    db
      .prepare(
        `
    SELECT j.*, r.status, r.started_at
    FROM automation_jobs j
    LEFT JOIN automation_runs r ON r.id = (
      SELECT id FROM automation_runs WHERE job_id = j.id ORDER BY started_at DESC, rowid DESC LIMIT 1
    )
    ORDER BY j.rowid DESC
  `,
      )
      .all() as Array<
      JobRow & { status: AutomationRun['status'] | null; started_at: number | null }
    >
  ).map((row) => ({
    ...(JSON.parse(row.spec) as AutomationSpec),
    id: row.id,
    paused: row.paused === 1,
    nextAt: row.next_at,
    lastRun: row.status === null ? null : { status: row.status, startedAt: row.started_at! },
  }));
}

function history(id: string): AutomationRun[] {
  return hostPorts()
    .database()
    .prepare(
      `
    SELECT id, trigger, started_at AS startedAt, status, result, session_id AS sessionId
    FROM automation_runs WHERE job_id = ? ORDER BY started_at DESC, rowid DESC
  `,
    )
    .all(id) as AutomationRun[];
}

function timeline(): AutomationTimelineItem[] {
  return hostPorts()
    .database()
    .prepare(
      `
    SELECT r.id, r.trigger, r.started_at AS startedAt, r.status, r.session_id AS sessionId,
           json_extract(j.spec, '$.name') AS name
    FROM automation_runs r JOIN automation_jobs j ON j.id = r.job_id
    ORDER BY r.started_at DESC, r.rowid DESC
    LIMIT 50
  `,
    )
    .all() as AutomationTimelineItem[];
}

function publishRuns() {
  emit(automationContract, 'history', undefined);
  emit(automationContract, 'timeline', timeline());
}

function row(id: string): JobRow {
  const job = hostPorts()
    .database()
    .prepare('SELECT * FROM automation_jobs WHERE id = ?')
    .get(id) as JobRow | undefined;
  if (!job) throw new Error('该定时任务已不存在。');
  return job;
}

function publish() {
  const jobs = state();
  emit(automationContract, 'state', jobs);
  return jobs;
}

export function createAutomationService(execute = executeAutomation) {
  let active: { jobId: string; runId: string; controller: AbortController } | null = null;

  function ensureIdle(id: string) {
    if (active?.jobId === id) throw new Error('请先停止任务，或等待此次运行结束。');
  }

  function save({ id, ...spec }: AutomationSave) {
    if (id) ensureIdle(id);
    automationProvider(spec);
    const previous = id ? row(id) : null;
    const priorSpec = previous ? (JSON.parse(previous.spec) as AutomationSpec) : null;
    const nextAt = nextOccurrence(spec.schedule, Date.now());
    const scheduleChanged =
      !priorSpec || JSON.stringify(priorSpec.schedule) !== JSON.stringify(spec.schedule);
    if (scheduleChanged && nextAt === null) throw new Error('请选择未来的运行时间。');

    const paused = previous?.paused ?? 0;
    const scheduled = paused ? null : scheduleChanged ? nextAt : previous!.next_at;
    hostPorts()
      .database()
      .prepare(
        `
      INSERT INTO automation_jobs (id, spec, paused, next_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET spec = excluded.spec, next_at = excluded.next_at
    `,
      )
      .run(id ?? randomUUID(), JSON.stringify(spec), paused, scheduled);
    return publish();
  }

  function pause({ id, paused }: { id: string; paused: boolean }) {
    const job = row(id);
    if (Boolean(job.paused) === paused) return state();
    const spec = JSON.parse(job.spec) as AutomationSpec;
    const nextAt = paused ? null : nextOccurrence(spec.schedule, Date.now());
    if (!paused && nextAt === null) throw new Error('原定时间已过，请先编辑并选一个新的运行时间。');
    hostPorts()
      .database()
      .prepare('UPDATE automation_jobs SET paused = ?, next_at = ? WHERE id = ?')
      .run(Number(paused), nextAt, id);
    return publish();
  }

  function remove(id: string) {
    ensureIdle(id);
    row(id);
    hostPorts().database().prepare('DELETE FROM automation_jobs WHERE id = ?').run(id);
    publishRuns();
    return publish();
  }

  async function finish(spec: AutomationSpec, controller: AbortController, runId: string) {
    const clock = setTimeout(
      () => controller.abort(new Error('运行超过 5 分钟，已结束。')),
      timeout,
    );
    let status: AutomationRun['status'] = 'succeeded';
    let result: string;
    try {
      result = (
        await execute(spec, controller.signal, (sessionId) => {
          if (active?.runId !== runId) return;
          hostPorts()
            .database()
            .prepare('UPDATE automation_runs SET session_id = ? WHERE id = ?')
            .run(sessionId, runId);
          publishRuns();
        })
      ).slice(0, 40_000);
      controller.signal.throwIfAborted();
    } catch (error) {
      const reason = controller.signal.aborted ? controller.signal.reason : error;
      status = controller.signal.aborted && !(reason instanceof Error) ? 'stopped' : 'failed';
      result =
        typeof reason === 'string'
          ? reason
          : reason instanceof Error
            ? reason.message
            : '运行失败。';
    } finally {
      clearTimeout(clock);
    }
    if (active?.runId !== runId) return;
    active = null;
    hostPorts()
      .database()
      .prepare('UPDATE automation_runs SET status = ?, result = ? WHERE id = ?')
      .run(status, result, runId);
    publish();
    publishRuns();
  }

  function startRun(job: JobRow, trigger: AutomationRun['trigger'], now: number) {
    const db = hostPorts().database();
    const spec = JSON.parse(job.spec) as AutomationSpec;
    const runId = randomUUID();
    db.transaction(() => {
      if (trigger === 'scheduled') {
        db.prepare('UPDATE automation_jobs SET next_at = ? WHERE id = ?').run(
          nextOccurrence(spec.schedule, now),
          job.id,
        );
      }
      db.prepare(
        'INSERT INTO automation_runs (id, job_id, trigger, started_at, status) VALUES (?, ?, ?, ?, ?)',
      ).run(runId, job.id, trigger, now, 'running');
      db.prepare(
        `
        DELETE FROM automation_runs WHERE job_id = ? AND id NOT IN (
          SELECT id FROM automation_runs WHERE job_id = ? ORDER BY started_at DESC, rowid DESC LIMIT 20
        )
      `,
      ).run(job.id, job.id);
    })();
    const controller = new AbortController();
    active = { jobId: job.id, runId, controller };
    void finish(spec, controller, runId).catch((error: unknown) =>
      console.error('Automation run failed', error),
    );
    publishRuns();
    return publish();
  }

  function run(id: string) {
    if (active) throw new Error('已有任务在运行，请稍后再试。');
    return startRun(row(id), 'manual', Date.now());
  }

  function stop(id: string) {
    if (active?.jobId === id) active.controller.abort('已手动停止。');
    return state();
  }

  function tick() {
    if (active) return;
    const now = Date.now();
    const job = hostPorts()
      .database()
      .prepare(
        `
      SELECT * FROM automation_jobs WHERE paused = 0 AND next_at <= ? ORDER BY next_at, rowid LIMIT 1
    `,
      )
      .get(now) as JobRow | undefined;
    if (job) startRun(job, 'scheduled', now);
  }

  function start() {
    const db = hostPorts().database();
    const interrupt = db.prepare(`
      UPDATE automation_runs SET status = 'interrupted', result = 'Dela 退出，任务未完成。'
      WHERE status = 'running'
    `);
    interrupt.run();
    const poll = () => {
      try {
        tick();
      } catch (error) {
        console.error('Automation scheduler failed', error);
      }
    };
    poll();
    const timer = setInterval(poll, interval);
    return () => {
      clearInterval(timer);
      active?.controller.abort('Dela 已退出。');
      active = null;
      interrupt.run();
    };
  }

  return { state, history, timeline, save, pause, remove, run, stop, start };
}
