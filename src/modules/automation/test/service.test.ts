import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { AutomationSave } from '../contract';
import { automationSchema } from '../data/schema';
import { createAutomationService } from '../main/service';
import { nextOccurrence } from '../main/schedule';

const database = vi.hoisted(() => vi.fn());
vi.mock('../../../core/ports', () => ({ emit: vi.fn(), hostPorts: () => ({ database }) }));
vi.mock('../main/execute', () => ({ automationProvider: vi.fn(), executeAutomation: vi.fn() }));

let db: DatabaseSync;
let shutdown: (() => void) | undefined;
const base: AutomationSave = {
  name: '每日复习',
  instruction: '整理已给出的复习主题',
  providerId: 'test',
  model: 'fixture',
  includeTodos: false,
  schedule: { kind: 'daily', hour: 9, minute: 15 },
};

beforeEach(() => {
  db = new DatabaseSync(':memory:');
  for (const sql of automationSchema.tables) db.exec(sql);
  database.mockReturnValue({
    prepare: db.prepare.bind(db),
    transaction: (action: () => unknown) => () => {
      db.exec('BEGIN IMMEDIATE');
      try {
        action();
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  });
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 10, 23, 9, 0));
});

afterEach(() => {
  shutdown?.();
  shutdown = undefined;
  vi.useRealTimers();
  db.close();
});

it('uses local calendar time for recurring schedules and consumes one-time schedules', () => {
  const after = new Date(2026, 10, 23, 9, 15).getTime();
  expect(nextOccurrence(base.schedule, after)).toBe(new Date(2026, 10, 24, 9, 15).getTime());
  expect(nextOccurrence({ kind: 'weekly', weekday: 1, hour: 9, minute: 15 }, after)).toBe(
    new Date(2026, 10, 30, 9, 15).getTime(),
  );
  const once = { kind: 'once' as const, at: new Date(after + 60_000).toISOString() };
  expect(nextOccurrence(once, after)).toBe(after + 60_000);
  expect(nextOccurrence(once, after + 60_000)).toBeNull();
});

it('runs an overdue task once after restart and links its conversation in home and history', async () => {
  const sessionId = 'fixture-conversation';
  const execute = vi.fn(async (_spec, _signal, onSession: (id: string) => void) => {
    onSession(sessionId);
    return '复习提纲';
  });
  const original = createAutomationService(execute);
  const [job] = original.save(base);
  vi.setSystemTime(new Date(2026, 10, 26, 10, 0));
  const restarted = createAutomationService(execute);
  shutdown = restarted.start();
  await vi.advanceTimersByTimeAsync(30_000);
  expect(execute).toHaveBeenCalledOnce();
  expect(restarted.history(job!.id)).toMatchObject([
    { trigger: 'scheduled', status: 'succeeded', result: '复习提纲', sessionId },
  ]);
  expect(restarted.timeline()).toMatchObject([{ name: base.name, sessionId, status: 'succeeded' }]);
  expect(restarted.state()[0]?.nextAt).toBe(new Date(2026, 10, 27, 9, 15).getTime());
});

it('preserves the future schedule after a manual run and can pause, resume and stop', async () => {
  const execute = vi.fn(
    (_spec, signal: AbortSignal) =>
      new Promise<string>((_, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason), { once: true }),
      ),
  );
  const service = createAutomationService(execute);
  shutdown = service.start();
  const [job] = service.save(base);
  const { id, nextAt } = job!;
  service.run(id);
  expect(service.state()[0]?.nextAt).toBe(nextAt);
  expect(() => service.run(id)).toThrow();
  service.stop(id);
  await vi.advanceTimersByTimeAsync(0);
  expect(service.history(id)).toMatchObject([{ trigger: 'manual', status: 'stopped' }]);
  service.pause({ id, paused: true });
  await vi.advanceTimersByTimeAsync(16 * 60_000);
  expect(execute).toHaveBeenCalledOnce();
  service.pause({ id, paused: false });
  expect(service.state()[0]?.nextAt).toBe(new Date(2026, 10, 24, 9, 15).getTime());
  service.remove(id);
  expect(service.state()).toEqual([]);
  expect(service.history(id)).toEqual([]);
});

it('records an interrupted one-time run on process exit without replaying it on restart', async () => {
  const execute = vi.fn(() => new Promise<string>(() => {}));
  const service = createAutomationService(execute);
  const [job] = service.save({
    ...base,
    schedule: { kind: 'once', at: new Date(Date.now() + 30_000).toISOString() },
  });
  const stop = service.start();
  await vi.advanceTimersByTimeAsync(30_000);
  expect(service.history(job!.id)[0]?.status).toBe('running');
  stop();
  const restarted = createAutomationService(execute);
  shutdown = restarted.start();
  await vi.advanceTimersByTimeAsync(30_000);
  expect(execute).toHaveBeenCalledOnce();
  expect(restarted.history(job!.id)[0]?.status).toBe('interrupted');
  expect(restarted.state()[0]?.nextAt).toBeNull();
});
