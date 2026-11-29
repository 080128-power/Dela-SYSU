import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publishAgentWork } from '../../../core/agent/work-events';
import type { AgentWork } from '../../../core/protocol/agent-work';
import type { TodoItem } from '../../todo/contract';
import { companionPatch, dailyLearningGoal } from '../contract';
import { companionSchema } from '../data/schema';
import { beijingStart, companionMode, minute, sampleActivity } from '../main/rules';
import { createCompanionService } from '../main/service';
import { createCompanionStore } from '../main/store';

const instant = Date.parse('2026-11-28T16:10:00Z');
const todo = (id: string, relative: number, extra: Partial<TodoItem> = {}): TodoItem => ({
  id,
  title: id,
  source: 'personal',
  status: 'open',
  notes: '',
  createdAt: new Date(instant).toISOString(),
  time: { kind: 'due', at: new Date(instant + relative * minute).toISOString() },
  readAt: null,
  completedAt: null,
  ...extra,
});

describe('desktop companion', () => {
  let db: Database.Database;
  let idle: number;
  let stop: () => void;

  beforeEach(() => {
    db = new Database(':memory:');
    for (const sql of companionSchema.tables) db.exec(sql);
    idle = 0;
    vi.useFakeTimers();
    vi.setSystemTime(instant);
  });
  afterEach(() => {
    stop?.();
    db.close();
    vi.useRealTimers();
  });

  function start(options: Partial<Parameters<typeof createCompanionService>[0]> = {}) {
    const service = createCompanionService({
      db,
      now: Date.now,
      idleSeconds: () => idle,
      lessons: () => [],
      todos: () => [],
      publish: () => {},
      ...options,
    });
    stop = service.start();
    service.show();
    return { service, state: () => service.snapshot(false, false) };
  }

  it('starts legacy profiles with Qiqi and persists a new choice without changing other preferences', () => {
    db.prepare('INSERT INTO companion_profile (id, preferences) VALUES (1, ?)').run(
      JSON.stringify({ size: 132, quiet: true }),
    );
    const { service, state } = start();
    expect(state().prefs).toMatchObject({ pet: 'qiqi', size: 132, quiet: true });
    service.setPrefs(companionPatch.parse({ pet: 'wanwan' }));
    expect(state().prefs.pet).toBe('wanwan');
    expect(createCompanionStore(db).prefs()).toMatchObject({
      pet: 'wanwan',
      size: 132,
      quiet: true,
    });
    expect(companionPatch.safeParse({ pet: 'other' }).success).toBe(false);
  });

  it('counts only active time, resets after a real break and ignores large gaps', () => {
    expect(sampleActivity({ at: 0, active: 5_000, breakFor: 0 }, 5_000, 0).active).toBe(10_000);
    expect(sampleActivity({ at: 0, active: 5_000, breakFor: 0 }, 5_000, 75).active).toBe(5_000);
    expect(sampleActivity({ at: 0, active: 5_000, breakFor: 0 }, 5_000, 300).active).toBe(0);
    expect(sampleActivity({ at: 0, active: 5_000, breakFor: 0 }, 500_000, 0).active).toBe(0);
    expect(beijingStart(instant)).toBe(Date.parse('2026-11-28T16:00:00Z'));
  });

  it('offers an activity break once, honors quiet mode, and resets after resting', () => {
    const { service, state } = start();
    expect(companionPatch.parse({ quiet: true })).toEqual({ quiet: true });
    service.setPrefs({ activityMinutes: 1, waterEnabled: false, quiet: true });
    vi.advanceTimersByTime(minute);
    expect(state().notices).toHaveLength(0);
    service.setPrefs({ quiet: false });
    vi.advanceTimersByTime(5_000);
    const [notice] = state().notices;
    expect(notice?.kind).toBe('rest');
    service.respond(notice!.key, 'done');
    expect(state().mode).toBe('resting');
    expect(state().activeMinutes).toBe(0);
    vi.advanceTimersByTime(4 * minute);
    expect(state().activeMinutes).toBe(0);
    expect(state().notices).toHaveLength(0);
    vi.advanceTimersByTime(2 * minute);
    expect(state().activeMinutes).toBe(1);
    expect(state().notices[0]?.kind).toBe('rest');
    service.hide();
    vi.advanceTimersByTime(10 * minute);
    expect(state().notices).toHaveLength(0);
  });

  it('confirms and snoozes hydration and avoids catch-up after suspend', () => {
    const { service, state } = start();
    service.setPrefs({ waterMinutes: 1, activityEnabled: false, spacingMinutes: 1 });
    vi.advanceTimersByTime(minute);
    let notice = state().notices[0]!;
    expect(notice.kind).toBe('water');
    service.respond(notice.key, 'later');
    vi.advanceTimersByTime(9 * minute);
    expect(state().notices).toHaveLength(0);
    vi.advanceTimersByTime(minute);
    notice = state().notices[0]!;
    service.respond(notice.key, 'done');
    expect(state().notices).toHaveLength(0);
    expect(state().mode).toBe('happy');
    service.suspend();
    vi.advanceTimersByTime(64 * minute);
    service.resume();
    expect(state().notices).toHaveLength(0);
    expect(state().activeMinutes).toBe(0);
  });

  it('uses provided course and task sources and deduplicates course reminders across restart', () => {
    const startAt = new Date(instant + 15 * minute).toISOString();
    const lesson = {
      id: 7,
      title: '大学物理',
      location: '测试教学楼',
      startAt,
      endAt: new Date(instant + 60 * minute).toISOString(),
    };
    const options = {
      lessons: () => [lesson],
      todos: () => [
        todo('已逾期', -5),
        todo('即将截止', 20),
        todo('课表', 0, { calendarEvent: true }),
        todo('已完成', 1, { status: 'done', completedAt: new Date(instant).toISOString() }),
      ],
    };
    let fixture = start(options);
    expect(fixture.state().next).toEqual(lesson);
    expect(fixture.state().today).toEqual([lesson]);
    expect(fixture.state().todo).toMatchObject({ overdue: 1, completed: 1 });
    expect(fixture.state().notices).toHaveLength(1);
    expect(fixture.state().notices[0]?.kind).toBe('course');
    stop();
    fixture = start(options);
    expect(fixture.state().notices.some(({ kind }) => kind === 'course')).toBe(false);
    vi.advanceTimersByTime(10 * minute);
    expect(fixture.state().notices.some(({ kind }) => kind === 'course')).toBe(true);
    expect(
      fixture
        .state()
        .notices.some(({ kind, targetId }) => kind === 'todo' && targetId === '即将截止'),
    ).toBe(true);
  });

  it('accepts real status events, honors state priority, recovers interrupted work', () => {
    const { service, state } = start();
    const event: AgentWork = {
      agentId: 'learning-planner',
      agentName: '学习规划与备考',
      taskId: 'fixture',
      taskTitle: '复习计划',
      sessionId: 'test-session',
      projectId: null,
      status: 'thinking',
      message: '正在思考',
      timestamp: Date.now(),
    };
    publishAgentWork(event);
    expect(state().mode).toBe('thinking');
    expect(state().work[0]?.progress).toBeUndefined();
    publishAgentWork({ ...event, status: 'progress', message: '正在执行工具' });
    expect(state().mode).toBe('working');
    publishAgentWork({ ...event, status: 'completed', message: '已完成' });
    expect(state().mode).toBe('celebrating');
    expect(state().growth.experience).toBe(4);
    publishAgentWork({ ...event, status: 'completed', message: '已完成' });
    expect(state().growth.experience).toBe(4);
    publishAgentWork({ ...event, taskId: 'restored' });
    stop();
    const restarted = start();
    expect(restarted.state().work).toContainEqual(
      expect.objectContaining({ taskId: 'restored', status: 'cancelled' }),
    );
    const growth = service.store.guidance();
    expect(
      companionMode({
        work: [event],
        notice: true,
        quiet: false,
        resting: false,
        inactive: false,
        happy: false,
        growth,
        now: instant,
      }),
    ).toBe('reminding');
  });

  it('retains daily learning experience across restarts and awards each local date only once', () => {
    const { tasks, experience } = dailyLearningGoal;
    const completedAt = new Date(instant).toISOString();
    let items = Array.from({ length: tasks }, (_, index) =>
      todo('学习待办 ' + index, 0, { status: 'done', completedAt }),
    );
    const options = { todos: () => items };
    let fixture = start(options);
    expect(fixture.state().growth.experience).toBe(experience);
    fixture.service.refresh();
    expect(fixture.state().growth.experience).toBe(experience);
    stop();
    fixture = start(options);
    expect(fixture.state().growth.experience).toBe(experience);

    const next = new Date(instant);
    next.setDate(next.getDate() + 1);
    vi.setSystemTime(next);
    fixture.service.refresh();
    expect(fixture.state().todo.completed).toBe(0);
    expect(fixture.state().growth.experience).toBe(experience);
    items = items.map((item) => ({ ...item, completedAt: next.toISOString() }));
    fixture.service.refresh();
    expect(fixture.state().growth.experience).toBe(2 * experience);
    expect(fixture.state().trialBalance).toBe(0);
  });

  it('deduplicates concurrent trial requests and rolls back insufficient redemptions', async () => {
    const { service, state } = start();
    await Promise.all(Array.from({ length: 12 }, async () => service.trial()));
    expect(state().trialBalance).toBe(30);
    expect(service.store.transact('demo-spend', -20, '测试', instant)).toBe(10);
    expect(service.store.transact('demo-spend', -20, '测试', instant)).toBe(10);
    expect(() => service.store.transact('demo-invalid', -15, '测试', instant)).toThrow('不足');
    expect(state().trialBalance).toBe(10);
    expect(db.prepare('SELECT COUNT(*) AS count FROM companion_trial_ledger').get()).toEqual({
      count: 2,
    });
  });
});
