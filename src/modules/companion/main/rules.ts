import type { AgentWork } from '../../../core/protocol/agent-work';
import { isAgentWorkTerminal } from '../../../core/protocol/agent-work';
import { todoTimeRange, type TodoItem } from '../../todo/contract';
import type { CompanionGrowth, CompanionMode } from '../contract';

export const minute = 60_000;
export const day = 1440 * minute;
export const breakLength = 5 * minute;

export type ActivityClock = {
  at: number;
  active: number;
  breakFor: number;
};

export function sampleActivity(clock: ActivityClock, now: number, idleSeconds: number) {
  const elapsed = now - clock.at;
  if (elapsed < 0 || elapsed > 20_000) return { at: now, active: 0, breakFor: 0 };
  const idle = idleSeconds * 1_000;
  // 60 秒无交互停止累计。系统已空闲五分钟，视为一次休息。
  const active = idle < minute;
  const breakFor = active ? 0 : Math.max(clock.breakFor + elapsed, idle);
  return {
    at: now,
    active: breakFor >= breakLength ? 0 : clock.active + (active ? elapsed : 0),
    breakFor,
  };
}

export function beijingStart(now: number): number {
  const offset = 480 * minute;
  return Math.floor((now + offset) / day) * day - offset;
}

export function summarizeTodos(items: TodoItem[], current: number) {
  const start = new Date(current);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  let today = 0;
  let overdue = 0;
  let completed = 0;
  const due: { item: TodoItem; at: number }[] = [];
  for (const item of items) {
    if (item.calendarEvent) continue;
    if (item.status === 'done') {
      const stamp = Date.parse(item.completedAt ?? '');
      if (stamp >= start.getTime() && stamp < end.getTime()) completed++;
      continue;
    }
    if (!item.time) continue;
    const [from, until] = todoTimeRange(item.time);
    if (from < end.getTime() && until >= start.getTime()) today++;
    if (item.time.kind !== 'due') continue;
    if (from < current) overdue++;
    if (from < end.getTime() + day) due.push({ item, at: from });
  }
  due.sort((a, b) => a.at - b.at || a.item.id.localeCompare(b.item.id));
  return {
    today,
    overdue,
    completed,
    items: due.slice(0, 8).map(({ item: { id, title, time, status, source } }) => ({
      id,
      title,
      time,
      status,
      source,
    })),
  };
}

export function companionMode(input: {
  work: AgentWork[];
  notice: boolean;
  quiet: boolean;
  resting: boolean;
  inactive: boolean;
  growth: CompanionGrowth;
  happy: boolean;
  now: number;
}): CompanionMode {
  const recent = input.work.filter((item) => input.now - item.timestamp < 15_000);
  if (!input.quiet && (input.notice || recent.some((item) => item.status === 'failed')))
    return 'reminding';
  const work = input.work.find((item) => !isAgentWorkTerminal(item));
  if (work) return work.status === 'thinking' || work.status === 'waiting' ? 'thinking' : 'working';
  if (!input.quiet && recent.some((item) => item.status === 'completed')) return 'celebrating';
  if (input.resting) return 'resting';
  if (input.inactive) return 'sleepy';
  if (input.happy || input.growth.mood >= 84) return 'happy';
  if (input.growth.hunger < 35) return 'hungry';
  return 'idle';
}
